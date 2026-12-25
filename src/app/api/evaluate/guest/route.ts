// POST /api/evaluate/guest — one marked answer without an account.
//
// Marked by the same code as a signed-in student's (gradeSingleAnswer), but
// nothing is saved: not the answer, not the result. No credits are involved;
// the limits are in src/lib/guest-marking/service.ts.
//
// Order matters, as it does in /api/evaluate: everything that can refuse the
// request comes first, then the claim, then the model call. A failed marking
// hands the free answer back.
//
// There is no parental-consent gate here because there is no account to hold a
// consent record. A signed-in student is refused instead, so a parent's
// withdrawal can't be sidestepped through this route.

import { after, NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { EVENTS, FAILURE_STAGES } from "@/lib/analytics/events";
import { recordServerEvent } from "@/lib/analytics/server";
import {
  claimGuestMark,
  GUEST_COOKIE,
  GUEST_COOKIE_MAX_AGE,
  guestMarkingEnabled,
  refundGuestMark,
  resolveVisitor,
  type GuestRefusal,
  type GuestVisitor,
} from "@/lib/guest-marking/service";
import { gradeSingleAnswer, MARKING_SELECT, type QuestionForMarking } from "@/lib/practice-sets/mark";
import { isSubjectiveGraded } from "@/lib/question-format";
import { createAdminClient, createClient } from "@/lib/supabase/server";

export const maxDuration = 60;

// Time for the free-provider chain. The marker may run 20 s past it.
const GRADING_BUDGET_MS = 32_000;
// A long composition is about 3,000 characters.
const MAX_ANSWER_CHARS = 6_000;
const MAX_BODY_BYTES = 40_000;

const BodySchema = z.object({
  question_id: z.uuid(),
  answer: z.string().trim().min(1).max(MAX_ANSWER_CHARS),
});

const REFUSALS: Record<GuestRefusal, { status: number; error: string }> = {
  visitor: {
    status: 429,
    error: "You’ve used your free answer. Create a free account to keep going.",
  },
  network: {
    status: 429,
    error: "Your network has used today’s free answers. Create a free account to have this one marked.",
  },
  daily: {
    status: 429,
    error: "Today’s free answers have all been used. Create a free account to have this one marked.",
  },
  unavailable: {
    status: 503,
    error: "Marking without an account isn’t available right now. Create a free account to have this one marked.",
  },
};

function fail(status: number, error: string, code: string) {
  return NextResponse.json({ error, code }, { status });
}

function refuse(reason: GuestRefusal) {
  return fail(REFUSALS[reason].status, REFUSALS[reason].error, reason);
}

type QuestionRow = QuestionForMarking & {
  year: number;
  question_number: string;
  diagram_required: boolean | null;
  diagram_url: string | null;
  diagram_source: string | null;
  subjects: { name: string } | { name: string }[] | null;
};

export async function POST(req: NextRequest) {
  if (!guestMarkingEnabled()) return refuse("unavailable");

  // Browsers always send this header. Another site can't use a visitor's
  // browser to spend their free answer.
  const site = req.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return fail(403, "Request not allowed.", "bad_request");

  // ─── Input ─────────────────────────────────────────────────────────────────
  let body: z.infer<typeof BodySchema>;
  try {
    const raw = await req.text();
    if (raw.length > MAX_BODY_BYTES) throw new Error("too large");
    const parsed = BodySchema.safeParse(JSON.parse(raw));
    if (!parsed.success) throw new Error("invalid");
    body = parsed.data;
  } catch {
    return fail(
      400,
      `Write an answer of up to ${MAX_ANSWER_CHARS.toLocaleString("en-IN")} characters, then try again.`,
      "bad_request",
    );
  }

  // ─── Signed in? Use the real thing ─────────────────────────────────────────
  // A session cookie we couldn't verify counts as signed in: refuse, don't guess.
  const hasSession = req.cookies.getAll().some((c) => /^sb-.+-auth-token(\.\d+)?$/.test(c.name));
  if (hasSession) {
    try {
      const { data, error } = await (await createClient()).auth.getUser();
      if (data.user || error) {
        return fail(409, "You have an account. Open this question in your practice area to have it marked.", "signed_in");
      }
    } catch (err) {
      console.error("[BoardEdge] guest mark auth check failed:", err);
      return refuse("unavailable");
    }
  }

  // ─── Question ──────────────────────────────────────────────────────────────
  const { data, error } = await createAdminClient()
    .from("questions")
    .select(
      `${MARKING_SELECT}, year, question_number, diagram_required, diagram_url, diagram_source, subjects ( name )`,
    )
    .eq("id", body.question_id)
    .maybeSingle();
  if (error) {
    console.error("[BoardEdge] guest mark question read failed:", error.message);
    return refuse("unavailable");
  }
  const q = data as unknown as QuestionRow | null;
  const subject = (Array.isArray(q?.subjects) ? q.subjects[0] : q?.subjects)?.name;
  if (!q || !subject || !q.question_text?.trim()) {
    return fail(404, "We couldn’t find that question.", FAILURE_STAGES.QUESTION_NOT_FOUND);
  }
  // Same rules as /api/evaluate.
  const missingFigure = q.diagram_required && !q.diagram_url && q.diagram_source !== "physical_map";
  if (q.diagram_source === "ocr_pending" || q.question_type === "diagram" || missingFigure) {
    return fail(400, "This question needs a drawing, which BoardEdge can’t mark yet.", FAILURE_STAGES.UNGRADABLE_QUESTION);
  }
  const written = isSubjectiveGraded(q);
  const scheme = Array.isArray(q.marking_schemes) ? q.marking_schemes[0] : q.marking_schemes;
  if (!scheme || (!written && !(q.correct_option ?? q.correct_answer))) {
    return fail(404, "We don’t have a marking scheme for this question yet.", FAILURE_STAGES.SCHEME_NOT_FOUND);
  }

  // ─── Claim, then mark ──────────────────────────────────────────────────────
  let visitor: GuestVisitor;
  try {
    visitor = resolveVisitor(req.cookies.get(GUEST_COOKIE)?.value);
  } catch (err) {
    // No signing secret configured: nothing can be limited, so nothing is marked.
    console.error("[BoardEdge] guest marking misconfigured:", err instanceof Error ? err.message : err);
    return refuse("unavailable");
  }
  const withCookie = (res: NextResponse) => {
    res.cookies.set(GUEST_COOKIE, visitor.cookie, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: GUEST_COOKIE_MAX_AGE,
    });
    return res;
  };
  // x-real-ip is set by Vercel itself; x-forwarded-for covers other hosts.
  const ip =
    req.headers.get("x-real-ip")?.trim() ||
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "unknown";

  const properties = {
    subject,
    year: q.year,
    question_number: q.question_number,
    question_type: q.question_type,
    is_subjective: written,
  };

  const claim = await claimGuestMark({ visitorId: visitor.id, ip, questionId: q.id });
  if (!claim.ok) {
    const { reason } = claim;
    after(() =>
      recordServerEvent({ eventName: EVENTS.GUEST_MARK_REFUSED, properties: { ...properties, reason } }),
    );
    return withCookie(refuse(reason));
  }

  const startedAt = Date.now();
  try {
    const evaluation = await gradeSingleAnswer(subject, q, body.answer, {
      deadline: startedAt + GRADING_BUDGET_MS,
      label: "guest",
    });
    after(() =>
      recordServerEvent({
        eventName: EVENTS.GUEST_MARK_COMPLETED,
        properties: {
          ...properties,
          marks_awarded: evaluation.marks_awarded,
          total_marks: evaluation.total_marks,
          duration_ms: Date.now() - startedAt,
        },
      }),
    );
    // Credits mean nothing without an account, so those fields stay out.
    const { token_cost: _cost, tokens_remaining: _left, ...result } = evaluation;
    void _cost;
    void _left;
    return withCookie(NextResponse.json(result));
  } catch (err) {
    console.error("[BoardEdge] guest marking failed:", err instanceof Error ? err.message : err);
    await refundGuestMark(claim.claimId);
    after(() =>
      recordServerEvent({
        eventName: EVENTS.GUEST_MARK_REFUSED,
        properties: { ...properties, reason: "marking_failed" },
      }),
    );
    return withCookie(
      fail(502, "We couldn’t mark that just now. Your free answer hasn’t been used, so please try again.", "marking_failed"),
    );
  }
}
