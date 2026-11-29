"use client";

import { useCallback, useEffect, useMemo, useState, useRef } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import {
  btnPrimary,
  cardPadded,
  errorAlert,
  inputBase,
  pageShellWide,
  sectionLabel,
  sheet,
  sheetBody,
  sheetFoot,
  sheetQuestionText,
  sheetTop,
  creditCountClass,
} from "@/lib/ui";
import {
  WEEKLY_CREDIT_LIMIT,
  CREDIT_COST_SUBJECTIVE,
  CREDIT_COST_OBJECTIVE,
  REFERRAL_QUALIFY_AT,
  REFERRAL_WEEKLY_BONUS,
} from "@/lib/constants";
import { ShareInvite } from "@/app/_components/ShareInvite";
import { ErrorState } from "@/app/_components/states/ErrorState";
import { Skeleton } from "@/app/_components/states/Skeleton";
import { EVENTS, FAILURE_STAGES } from "@/lib/analytics/events";
import { track } from "@/lib/analytics/track";
import { isSubjectiveGraded } from "@/lib/question-format";
import { requestJson } from "@/lib/request";
import { clearDraft, readDraft, saveDraft } from "@/lib/drafts";
import { QuestionPicker } from "./_components/QuestionPicker";
import { HandwrittenAnswer } from "./_components/HandwrittenAnswer";
import { EvaluationFeedback, EvaluationFeedbackSkeleton } from "./_components/EvaluationFeedback";
import { ExpectedMarksField } from "./_components/ExpectedMarksField";
import { markOptions, type ExpectedMarks } from "./_lib/expected-marks";
import { buildFeedbackView, formatMarks } from "./_lib/feedback";
import { ContextBlock, FigureSlot, FigureViewer } from "../_components/QuestionSheetParts";
import {
  diagramState,
  hasFigureContext,
  isDiagramBlocked,
  mcqOptionLabel,
  mcqOptionValue,
  QUESTION_SELECT,
  SUBJECTS,
  totalMarksOf,
  type Question,
} from "./_lib/question";

// ─── Feedback issue tags ──────────────────────────────────────────
// Fixed vocabulary, mirrored by the allowlist in /api/feedback. Free text still
// goes in the comment box; these exist so the same complaint can be counted
// across hundreds of submissions instead of read one at a time.
const ISSUE_TAGS = [
  { value: "wrong_marks",        label: "Wrong marks" },
  { value: "wrong_model_answer", label: "Model answer wrong" },
  { value: "missed_my_point",    label: "Missed my point" },
  { value: "too_harsh",          label: "Too harsh" },
  { value: "too_lenient",        label: "Too lenient" },
  { value: "confusing_feedback", label: "Confusing" },
] as const;

// ─── Types ────────────────────────────────────────────────────────────────────

interface EvaluationResult {
  marks_awarded: number;
  total_marks: number;
  // marking_points[] is what the API returns now; points_hit/points_missed are
  // retired and survive here only so evaluations persisted before the change
  // still render. Both are optional — never read either without a fallback.
  marking_points?: {
    point: string;
    marks: number;
    status: "awarded" | "partial" | "missed";
    marks_awarded: number;
    matched_text: string | null;
    anchor: { start: number; end: number } | null;
  }[];
  points_hit?: string[];
  points_missed?: string[];
  conceptual_errors: string[];
  // Exam-style slips (units, prescribed wording…). Optional: the API has always
  // sent it, but it was never declared or rendered here, and it isn't stored,
  // so only a just-graded result carries it — never read it without a fallback.
  icse_style_issues?: string[];
  // Components the examiner could not see in typed text (a diagram, a map).
  unassessable_components?: string[];
  model_answer: string;
  model_answer_source: "verified" | "ai_generated";
  examiner_feedback: string;
  improvement_tips: string[];
  is_objective?: boolean;
  correct_answer?: string;
  is_correct?: boolean;
  token_cost: number;
  tokens_remaining: number;
}

// ─── Constants ────────────────────────────────────────────────────────────────

const NON_OCR_LOADING_MESSAGES = [
  "Analyzing text structure…",
  "Hunting for those precious keywords…",
  "Evaluating conceptual clarity and depth…",
  "Finalizing your score…",
];

// Reads that should answer in a second or two get a short leash, so a stalled
// connection becomes a retryable error instead of a spinner that never ends.
const READ_TIMEOUT_MS = 15_000;

// Marking is a model call, not a read. This is deliberately well past a normal
// run: its only job is to stop an unbounded wait, not to cut off slow marking
// (the server may still finish and charge for a request the browser gave up
// on, which is why the timeout message sends the student to Results first).
const EVALUATE_TIMEOUT_MS = 90_000;

// A subject's id never changes within a session; remembering it saves one round
// trip every time a student comes back to a subject they've already opened.
const subjectIdCache = new Map<string, string | number>();

/** The student's remaining credits, or null when they couldn't be read. */
async function loadBalance(): Promise<number | null> {
  const res = await requestJson<{ tokens_remaining?: number }>("/api/usage", {}, { timeoutMs: READ_TIMEOUT_MS });
  return res.ok ? (res.data.tokens_remaining ?? WEEKLY_CREDIT_LIMIT) : null;
}

// ─── Sub-components ───────────────────────────────────────────────────────────

// Only the remaining count is coloured. The per-question cost beside it stays
// neutral, so the colour always answers "how much do I have left", never
// "what does this cost". Bands are absolute, not proportional: 13+ / 7–12 / <7.
function TokenBadge({
  tokensRemaining,
  failed,
  onRetry,
  tokenCost,
}: {
  /** null until the balance has been read — never a guessed number. */
  tokensRemaining: number | null;
  failed: boolean;
  onRetry: () => void;
  tokenCost: number;
}) {
  if (tokensRemaining === null) {
    // The server enforces credits on every request regardless; this is only the
    // readout. Unknown stays unknown rather than showing the full allowance.
    return failed ? (
      <p className="m-0 text-center text-[10px] font-semibold text-muted-foreground">
        Credit balance unavailable ·{" "}
        <button type="button" onClick={onRetry} className="underline underline-offset-2 hover:text-foreground">
          Retry
        </button>
        {tokenCost > 0 && (
          <> · costs <span className="font-semibold text-foreground">{tokenCost}</span></>
        )}
      </p>
    ) : (
      <div className="flex justify-center" role="status" aria-label="Checking your credits">
        <Skeleton className="h-3 w-36" />
      </div>
    );
  }
  return (
    <p className="m-0 text-center text-[10px] font-semibold text-muted-foreground">
      <span className={creditCountClass(tokensRemaining)}>{tokensRemaining}</span>
      {" "}credit{tokensRemaining !== 1 ? "s" : ""} left this week
      {tokenCost > 0 && (
        <> · costs <span className="font-semibold text-foreground">{tokenCost}</span></>
      )}
    </p>
  );
}

const textareaClass = `${inputBase} w-full px-3 py-2.5 disabled:bg-card/50`;

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function EvaluatePage() {
  const supabase = createClient();
  const router   = useRouter();

  // ─── Deep link ──────────────────────────────────────────────
  //
  // /evaluate?subject=History&q=<question id>&src=notification opens that
  // question directly. Reattempt prompts (in-app and email) link here, and a
  // prompt that dropped the student on an empty picker would ask them to find
  // the question again themselves. `src` rides along into QUESTION_SELECTED
  // and ANSWER_SUBMITTED so a return can be credited to what caused it.
  //
  // Read once, into initial state and refs. The page is dynamically rendered
  // (see evaluate/layout.tsx), so the server render sees the same params and
  // the initial state matches on hydration.
  const searchParams = useSearchParams();
  const [initialSubject] = useState(() => {
    const s = searchParams.get("subject");
    return s && (SUBJECTS as readonly string[]).includes(s) ? s : "";
  });
  const pendingQuestionRef = useRef<string | null>(initialSubject ? searchParams.get("q") : null);
  const returnSourceRef = useRef<string | null>(searchParams.get("src")?.slice(0, 32) ?? null);

  const [subject,           setSubject]           = useState(initialSubject);
  const [selectedQuestionId, setSelectedQuestionId] = useState("");
  const [studentAnswer,     setStudentAnswer]     = useState("");
  // True while the answer box holds text restored from this device's saved
  // draft, so the student is told where unexpected words came from.
  const [draftRestored,     setDraftRestored]     = useState(false);
  const [questions,         setQuestions]         = useState<Question[]>([]);
  const [loadingQuestions,  setLoadingQuestions]  = useState(Boolean(initialSubject));
  // Distinct from "no questions": the fetch failed, so say that, and offer retry.
  const [questionsError,    setQuestionsError]    = useState(false);
  const [reloadKey,         setReloadKey]         = useState(0);
  const [evaluating,        setEvaluating]        = useState(false);
  const [result,            setResult]            = useState<EvaluationResult | null>(null);
  const [error,             setError]             = useState<string | null>(null);
  // Whether sending the same answer again can sensibly succeed (a dropped
  // connection, a server fault) as opposed to a refusal (limit, consent).
  const [errorRetryable,    setErrorRetryable]    = useState(false);
  const [tokensRemaining,   setTokensRemaining]   = useState<number | null>(null);
  const [tokensFailed,      setTokensFailed]      = useState(false);
  const [limitReached,      setLimitReached]      = useState(false);
  const [feedbackText,      setFeedbackText]      = useState("");
  const [feedbackSent,      setFeedbackSent]      = useState(false);
  const [feedbackStatus,    setFeedbackStatus]    = useState<"idle" | "sending" | "error">("idle");
  const questionOpenedAt = useRef<number | null>(null);
  const [evalRating,        setEvalRating]        = useState<"up" | "down" | null>(null);
  const [evalFeedbackText,  setEvalFeedbackText]  = useState("");
  const [evalIssueTags,     setEvalIssueTags]     = useState<string[]>([]);
  const [evalFeedbackStatus, setEvalFeedbackStatus] = useState<"idle" | "submitting" | "success" | "error">("idle");
  const [loadingMessageIndex, setLoadingMessageIndex] = useState(0);
  const [zoomedFigure,      setZoomedFigure]      = useState<string | null>(null);
  const [reportOpen,        setReportOpen]        = useState(false);
  const [reportText,        setReportText]        = useState("");
  const [reportSent,        setReportSent]        = useState(false);
  const [reportFailed,      setReportFailed]      = useState(false);
  // Written questions only: type the answer, or photograph a handwritten one.
  const [answerMode,        setAnswerMode]        = useState<"type" | "photo">("type");
  // What the student expects the typed answer to get. null = not chosen yet,
  // which is how every attempt starts. Cleared once a result arrives.
  const [expected,          setExpected]          = useState<ExpectedMarks | null>(null);
  // The expectation the shown result is compared with. Separate from the above
  // so choosing again for a retry can't rewrite the result on screen.
  const [resultExpected,    setResultExpected]    = useState<ExpectedMarks | null>(null);
  const resultRef = useRef<HTMLDivElement>(null);
  const answerRef = useRef<HTMLTextAreaElement>(null);
  // Set by "Retry with guidance": what the last attempt lost marks on, kept
  // beside the editor while the student revises (the feedback itself is
  // cleared on resubmit). Cleared by a new result or a change of question.
  const [retryGuidance, setRetryGuidance] = useState<{ score: string; points: string[] } | null>(null);

  // ─── Abandonment tracking ───────────────────────────────────
  //
  // The interesting drop-off is not the one we can see — it is the student who
  // opened a question, maybe typed a little, and left. That never reaches the
  // server, so it has to be caught here, and in a ref rather than state: the
  // pagehide and unmount handlers below run outside React's render cycle and
  // would otherwise close over a stale snapshot.
  const attemptRef = useRef<{
    questionId: string;
    questionNumber: string;
    subject: string;
    year: number;
    openedAt: number;
    typedChars: number;
    startedTyping: boolean;
    submitted: boolean;
    reported: boolean;
    /** What brought the student to this question: "notification", "email", or null. */
    source: string | null;
  } | null>(null);

  const flushAbandonment = useCallback((reason: string) => {
    const attempt = attemptRef.current;
    if (!attempt || attempt.submitted || attempt.reported) return;
    // Latched, so a page that both unmounts and fires pagehide reports once.
    attempt.reported = true;

    track(
      EVENTS.EVALUATION_ABANDONED,
      {
        stage: attempt.startedTyping ? "answer_started" : "question_selected",
        reason,
        question_id: attempt.questionId,
        question_number: attempt.questionNumber,
        subject: attempt.subject,
        year: attempt.year || null,
        chars_typed: attempt.typedChars,
        dwell_ms: Date.now() - attempt.openedAt,
      },
      // The document may be going away; only a beacon is guaranteed to leave.
      { beacon: true },
    );
  }, []);

  useEffect(() => {
    // pagehide only — not visibilitychange. Switching tabs is not abandoning a
    // question, and treating it as one would drown the real signal.
    const onPageHide = () => flushAbandonment("page_hidden");
    window.addEventListener("pagehide", onPageHide);
    return () => {
      window.removeEventListener("pagehide", onPageHide);
      flushAbandonment("navigated_away");
    };
  }, [flushAbandonment]);

  /**
   * Every answer input routes through here so the first keystroke (or first
   * option click) is recorded exactly once per question. "Selected a question"
   * and "actually attempted it" are different funnel steps, and the gap between
   * them is worth seeing.
   */
  const handleAnswerChange = useCallback((value: string) => {
    setStudentAnswer(value);
    setDraftRestored(false);
    const attempt = attemptRef.current;
    if (!attempt) return;
    // Kept on this device as it's typed (never sent anywhere), so an answer
    // survives a failed request, a refresh, or an error boundary resetting the page.
    saveDraft(attempt.questionId, value);
    attempt.typedChars = value.length;
    if (!attempt.startedTyping && value.trim().length > 0) {
      attempt.startedTyping = true;
      track(EVENTS.ANSWER_TYPING_STARTED, {
        question_id: attempt.questionId,
        question_number: attempt.questionNumber,
        subject: attempt.subject,
        year: attempt.year || null,
        time_to_first_input_ms: Date.now() - attempt.openedAt,
      });
    }
  }, []);

  // ─── Auth ─────────────────────────────────────────────────────────────────

  // Runs alongside the page, not in front of it. This used to hold the whole
  // screen on "Checking session…" until a round trip to Supabase returned —
  // for a route middleware has already refused to anyone signed out. The
  // check itself is unchanged and still redirects; it just no longer makes
  // every student stare at a blank page first. Every API route re-checks the
  // session on its own, so nothing is reachable in the meantime.
  useEffect(() => {
    async function checkAuth() {
      const { data: { user }, error } = await supabase.auth.getUser();
      if (user && !error) return;
      // A dropped connection is not a signed-out student. Supabase reports it
      // as a retryable fetch error; treating it like a bad session used to log
      // people out (and drop them on /login) every time their wifi blinked.
      if (error?.name === "AuthRetryableFetchError") return;
      await supabase.auth.signOut();
      router.push("/login");
    }
    checkAuth();
  }, [router, supabase.auth]);

  // ─── Token fetch ──────────────────────────────────────────────────────────

  useEffect(() => {
    let cancelled = false;
    loadBalance().then((balance) => {
      if (cancelled) return;
      if (balance === null) setTokensFailed(true);
      else setTokensRemaining(balance);
    });
    return () => { cancelled = true; };
  }, []);

  const retryTokens = useCallback(() => {
    setTokensFailed(false);
    loadBalance().then((balance) => {
      if (balance === null) setTokensFailed(true);
      else setTokensRemaining(balance);
    });
  }, []);

  /**
   * Opens the attempt record for a question: the abandonment ref, the
   * time-to-submit clock, and QUESTION_SELECTED. Shared by a picker click and
   * a deep link, so both are measured identically.
   */
  const beginAttempt = useCallback((q: Question, source: string | null) => {
    questionOpenedAt.current = Date.now();
    attemptRef.current = {
      questionId: q.id,
      questionNumber: q.question_number,
      subject,
      year: q.year,
      openedAt: Date.now(),
      typedChars: 0,
      startedTyping: false,
      submitted: false,
      reported: false,
      source,
    };
    track(EVENTS.QUESTION_SELECTED, {
      question_id: q.id,
      question_number: q.question_number,
      subject,
      year: q.year,
      paper: q.paper,
      question_type: q.question_type,
      is_subjective: q.is_subjective,
      source,
    });
  }, [subject]);

  // ─── Loading a subject's questions ──────────────────────────
  //
  // All of a subject's questions (every year and paper) load in one query;
  // QuestionPicker narrows them without going back to the network, and
  // year/paper surface as metadata on each row in Browse.
  //
  // Nothing is reset here. The picker is remounted on a subject change by its
  // key, which clears its own filters, and handleSubjectChange clears what
  // belongs to the page — so this effect only fetches, and the cascade of
  // setState calls that used to live in it is gone.

  useEffect(() => {
    if (!subject) return;
    let cancelled = false;

    // Any failure ends the same way: stop the loading state, say the fetch
    // failed (not "there are none"), and let the student retry. Before this the
    // function had no error path, so a failed request left `loadingQuestions`
    // true forever — a spinner that never resolved.
    const fail = () => {
      if (cancelled) return;
      setQuestionsError(true);
      setLoadingQuestions(false);
    };

    async function fetchQuestions() {
      try {
        let subjectId = subjectIdCache.get(subject);
        if (subjectId === undefined) {
          const { data: subjectRow, error: subjectError } = await supabase
            .from("subjects")
            .select("id")
            .eq("name", subject)
            .abortSignal(AbortSignal.timeout(READ_TIMEOUT_MS))
            .single();
          if (cancelled) return;
          // PGRST116 is "no such row" — a subject with no data, not a failure.
          if (subjectError && subjectError.code !== "PGRST116") return fail();
          if (!subjectRow) { setLoadingQuestions(false); return; }
          subjectId = subjectRow.id as string | number;
          subjectIdCache.set(subject, subjectId);
        }

        const { data, error: questionsFetchError } = await supabase
          .from("questions")
          .select(QUESTION_SELECT)
          .eq("subject_id", subjectId)
          .order("year", { ascending: false })
          .order("question_number", { ascending: true })
          .abortSignal(AbortSignal.timeout(READ_TIMEOUT_MS));
        // Two subjects picked in quick succession would otherwise race, and the
        // slower query would overwrite the faster one's results.
        if (cancelled) return;
        if (questionsFetchError) return fail();

        const loaded = (data ?? []) as unknown as Question[];
        setQuestions(loaded);
        setLoadingQuestions(false);

        // A deep-linked question opens once, on the first load of its subject.
        const pending = pendingQuestionRef.current;
        if (pending) {
          pendingQuestionRef.current = null;
          const match = loaded.find((q) => q.id === pending);
          if (match) {
            setSelectedQuestionId(match.id);
            const draft = readDraft(match.id);
            setStudentAnswer(draft);
            setDraftRestored(Boolean(draft));
            beginAttempt(match, returnSourceRef.current);
          }
          // Drop the params so a refresh, or a later subject change, doesn't
          // reopen the linked question. Next keeps its router in sync with the
          // native history API.
          window.history.replaceState(null, "", "/evaluate");
        }
      } catch {
        fail();
      }
    }

    fetchQuestions();
    return () => { cancelled = true; };
    // reloadKey is the Retry button: bumping it re-runs this fetch.
  }, [subject, supabase, beginAttempt, reloadKey]);

  const handleRetryQuestions = useCallback(() => {
    setQuestionsError(false);
    setLoadingQuestions(true);
    setReloadKey((k) => k + 1);
  }, []);

  // selectedQuestion is derived, not stored: two sources of truth for "which
  // question is open" is how the answer box could end up attached to a
  // different question than the sheet above it.
  const selectedQuestion = questions.find((q) => q.id === selectedQuestionId) ?? null;

  const handleSubjectChange = useCallback((next: string) => {
    flushAbandonment("switched_question");
    attemptRef.current = null;
    setSubject(next);
    setQuestions([]);
    setLoadingQuestions(Boolean(next));
    setQuestionsError(false);
    setSelectedQuestionId("");
    setStudentAnswer(""); setDraftRestored(false); setResult(null); setError(null);
    setRetryGuidance(null); setExpected(null);
  }, [flushAbandonment]);

  /** Step 5 commits a question — or, with "", reopens Browse. */
  const handleSelectQuestion = useCallback((id: string, source: string | null = null) => {
    // Moving off a question without submitting is itself a drop-off, and has
    // to be reported before the ref is overwritten.
    flushAbandonment("switched_question");

    setSelectedQuestionId(id);
    // Pick up where a failed request, refresh or crash left off on this question.
    const draft = id ? readDraft(id) : "";
    setStudentAnswer(draft); setDraftRestored(Boolean(draft)); setResult(null); setError(null);
    setRetryGuidance(null); setExpected(null);
    // Reset the figure-report form too, or a report typed for one question
    // would carry over — and worse, the "we'll review this" acknowledgement
    // would still be showing against a different figure.
    setReportOpen(false); setReportText(""); setReportSent(false); setReportFailed(false); setZoomedFigure(null);
    setAnswerMode("type");

    const q = id ? questions.find((x) => x.id === id) ?? null : null;
    if (!q) {
      attemptRef.current = null;
      questionOpenedAt.current = null;
      return;
    }

    beginAttempt(q, source);
  }, [flushAbandonment, questions, beginAttempt]);

  // Written answers only: an objective answer is simply right or wrong, so
  // there is nothing to judge. Also skipped when the total isn't known.
  const asksExpected = Boolean(
    selectedQuestion &&
    isSubjectiveGraded(selectedQuestion) &&
    markOptions(totalMarksOf(selectedQuestion)).length
  );

  // ─── Loading message rotation (non-OCR path only — no upload path exists yet) ─

  // The reset lives in handleSubmit, not here: setting state in an effect body
  // only to undo it is a cascading render for no gain.
  useEffect(() => {
    if (!evaluating) return;
    const interval = setInterval(() => {
      setLoadingMessageIndex((i) => Math.min(i + 1, NON_OCR_LOADING_MESSAGES.length - 1));
    }, 2500);
    return () => clearInterval(interval);
  }, [evaluating]);

  // ─── Submit ───────────────────────────────────────────────────────────────

  // useCallback, not a bare function: the timing calls below read the clock,
  // and a function declared in the render body is not, to the compiler, an
  // event handler — so Date.now() there reads as an impure call during render.
  const handleSubmit = useCallback(async () => {
    if (!subject || !selectedQuestion || !studentAnswer.trim()) return;
    if (asksExpected && expected === null) return;

    const timeToSubmit = questionOpenedAt.current ? Date.now() - questionOpenedAt.current : null;
    // Closes the abandonment window for this question before any await, so a
    // slow evaluation cannot be reported as a walk-away.
    if (attemptRef.current) attemptRef.current.submitted = true;

    track(EVENTS.ANSWER_SUBMITTED, {
      question_id: selectedQuestion.id,
      question_number: selectedQuestion.question_number,
      subject,
      year: selectedQuestion.year,
      paper: selectedQuestion.paper,
      question_type: selectedQuestion.question_type,
      is_subjective: selectedQuestion.is_subjective,
      answer_length: studentAnswer.trim().length,
      time_to_submit_ms: timeToSubmit,
      source: attemptRef.current?.source ?? null,
    });
    if (expected !== null) {
      track(EVENTS.EXPECTED_MARKS_CHOSEN, {
        choice: expected === "unsure" ? "unsure" : "mark",
        input_mode: "typed",
      });
    }

    setEvaluating(true); setResult(null); setError(null); setErrorRetryable(false); setLoadingMessageIndex(0);
    setLimitReached(false); setFeedbackText(""); setFeedbackSent(false); setFeedbackStatus("idle");
    setEvalRating(null); setEvalFeedbackText(""); setEvalIssueTags([]); setEvalFeedbackStatus("idle");

    // The answer is never cleared on failure: `studentAnswer` stays in state and
    // in this device's draft until a result actually comes back.
    const res = await requestJson<EvaluationResult>(
      "/api/evaluate",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question_number: selectedQuestion.question_number,
          year: selectedQuestion.year,
          paper: selectedQuestion.paper,
          subject,
          student_answer: studentAnswer,
        }),
      },
      {
        timeoutMs: EVALUATE_TIMEOUT_MS,
        // `network` and `timeout` are the two failures where the server may
        // have finished (and charged) a request the browser never heard back
        // about — so those messages point to Results before a second attempt,
        // rather than promising the answer wasn't marked. `offline` is the
        // opposite: nothing was sent. Server-sent messages (quota, consent,
        // validation, "token refunded") are left alone and win over generic copy.
        messages: {
          offline: "You’re offline, so nothing was sent. Reconnect and try again.",
          network:
            "We lost the connection while marking your answer. If it went through, it will be in your Results — check there before trying again.",
          timeout:
            "Marking is taking longer than usual. If it finishes, it will appear in your Results — check there before trying again.",
        },
      },
    );

    if (!res.ok) {
      if (res.status === 429) setLimitReached(true);
      // A persist failure (500) refunds the reserved token server-side and
      // reports the balance back here too — without this the badge kept
      // showing the reservation spent, so a retry looked free when it
      // wasn't, or the student assumed they'd been charged when they hadn't.
      const remaining = res.data?.tokens_remaining;
      if (typeof remaining === "number") setTokensRemaining(remaining);
      setError(res.message);
      setErrorRetryable(res.retryable);
      // The only failures the server cannot see for itself. Every other stage —
      // quota, Anthropic, parse, persist — is recorded in /api/evaluate, where
      // the actual cause is known; reporting those here too would double-count
      // them in the error panel.
      if (res.kind === "network" || res.kind === "offline" || res.kind === "timeout") {
        track(EVENTS.EVALUATION_FAILED, {
          failure_stage: FAILURE_STAGES.NETWORK_ERROR,
          question_id: selectedQuestion.id,
          subject,
          year: selectedQuestion.year,
        });
      }
    } else {
      // Marked and saved server-side: only now is the local draft redundant.
      clearDraft(selectedQuestion.id);
      setResult(res.data);
      setResultExpected(expected);
      setExpected(null);
      setRetryGuidance(null);
      if (res.data.tokens_remaining !== undefined) setTokensRemaining(res.data.tokens_remaining);
      // The feedback renders full-width below the editor: bring it into view,
      // as the handwritten path already does.
      requestAnimationFrame(() => resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
    }
    setEvaluating(false);
  }, [subject, selectedQuestion, studentAnswer, asksExpected, expected]);

  // ─── Handwritten answers ──────────────────────────────────────────────────
  //
  // HandwrittenAnswer owns the upload → review → confirm flow; the page keeps
  // the telemetry and shows the result exactly as it does for a typed answer.

  const handleHandwrittenUpload = useCallback((pages: number) => {
    if (!selectedQuestion) return;
    const timeToSubmit = questionOpenedAt.current ? Date.now() - questionOpenedAt.current : null;
    if (attemptRef.current) attemptRef.current.submitted = true;
    track(EVENTS.ANSWER_SUBMITTED, {
      question_id: selectedQuestion.id,
      question_number: selectedQuestion.question_number,
      subject,
      year: selectedQuestion.year,
      paper: selectedQuestion.paper,
      question_type: selectedQuestion.question_type,
      is_subjective: selectedQuestion.is_subjective,
      input_mode: "handwritten",
      pages,
      time_to_submit_ms: timeToSubmit,
      source: attemptRef.current?.source ?? null,
    });
    setResult(null); setError(null); setLimitReached(false);
    setFeedbackText(""); setFeedbackSent(false);
    setEvalRating(null); setEvalFeedbackText(""); setEvalIssueTags([]); setEvalFeedbackStatus("idle");
  }, [selectedQuestion, subject]);

  const handleHandwrittenResult = useCallback((
    data: EvaluationResult & { transcript: string },
    expectedMarks: ExpectedMarks | null,
  ) => {
    // The confirmed transcript is the answer on record, so it is what the
    // rest of the page (feedback, reattempts) treats as the student's answer.
    setStudentAnswer(data.transcript);
    setResult(data);
    setResultExpected(expectedMarks);
    setExpected(null);
    setRetryGuidance(null);
    requestAnimationFrame(() => resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }, []);

  // ─── Eval quality feedback ────────────────────────────────────────────────

  // Figure reports reuse /api/feedback rather than adding a table — the
  // volume is low and what matters is that a wrong figure reaches us at all.
  // The question is identified in the message body so it can be acted on.
  async function handleReportFigure() {
    if (!reportText.trim() || !selectedQuestion) return;
    setReportFailed(false);
    const res = await requestJson("/api/feedback", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        message: `[FIGURE REPORT] ${subject} ${selectedQuestion.year} Q${selectedQuestion.question_number} `
          + `(source=${selectedQuestion.diagram_source ?? "none"}, url=${selectedQuestion.diagram_url ?? "none"}): `
          + reportText.trim(),
      }),
    }, { timeoutMs: READ_TIMEOUT_MS });
    // "Thanks" only once the report has actually been accepted. A failure keeps
    // the typed report in the box and says so, instead of looking like nothing happened.
    if (res.ok) setReportSent(true);
    else setReportFailed(true);
  }

  // The "why do you need more credits" note on the limit screen. Same rule:
  // it only says "Thanks" after the server has it.
  async function handleLimitFeedback() {
    if (!feedbackText.trim()) return;
    setFeedbackStatus("sending");
    const res = await requestJson("/api/feedback", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: feedbackText }),
    }, { timeoutMs: READ_TIMEOUT_MS });
    if (res.ok) {
      setFeedbackSent(true);
      setFeedbackStatus("idle");
    } else {
      setFeedbackStatus("error");
    }
  }

  async function handleEvalFeedbackSubmit() {
    if (!evalRating || evalFeedbackText.trim().length < 3) return;
    setEvalFeedbackStatus("submitting");
    try {
      const formattedMessage = `[${evalRating === "up" ? "👍" : "👎"}] ${evalFeedbackText.trim()}`;
      const res = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        // rating and tags travel as structured fields as well as inside the
        // message, so they can be counted without parsing prose back out.
        body: JSON.stringify({
          message: formattedMessage,
          rating: evalRating,
          tags: evalIssueTags,
          source: "evaluation_result",
        }),
      });
      if (!res.ok) throw new Error();
      setEvalFeedbackStatus("success");
    } catch {
      setEvalFeedbackStatus("error");
    }
  }

  // ─── After the feedback: retry this question, or move to a similar one ────

  // "Retry with guidance" is the existing workflow, not a new one: the answer
  // stays in the editor to be revised, a note beside it lists what the last
  // attempt lost marks on, and Evaluate resubmits through /api/evaluate at the
  // normal credit cost. beginAttempt restarts the attempt clock and records
  // the reopen with source "retry".
  const handleRetryWithGuidance = useCallback(() => {
    if (!selectedQuestion || !result) return;
    const view = buildFeedbackView(result, studentAnswer);
    const points = view.lostRows.length ? view.lostRows.map((r) => r.point) : view.nextCorrections;
    setRetryGuidance({
      score: `${formatMarks(result.marks_awarded)}/${formatMarks(result.total_marks)}`,
      points: points.slice(0, 6),
    });
    setAnswerMode("type");
    beginAttempt(selectedQuestion, "retry");
    requestAnimationFrame(() => {
      answerRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      answerRef.current?.focus({ preventScroll: true });
    });
  }, [selectedQuestion, result, studentAnswer, beginAttempt]);

  // "Practice similar question" stays inside this page's own flow: another
  // real past-paper question of the same kind from the same topic, else the
  // same chapter, that can be graded. It walks forward through the subject's
  // list, so pressing it again moves on rather than bouncing between two.
  // With nothing similar loaded, the action reopens the picker instead.
  const similarQuestion = useMemo(() => {
    if (!selectedQuestion) return null;
    const written = isSubjectiveGraded(selectedQuestion);
    const usable = (q: Question) =>
      q.id !== selectedQuestion.id &&
      isSubjectiveGraded(q) === written &&
      Boolean(q.question_text?.trim()) &&
      !isDiagramBlocked(q);
    const sameTopic = selectedQuestion.topic
      ? questions.filter((q) => usable(q) && q.chapter === selectedQuestion.chapter && q.topic === selectedQuestion.topic)
      : [];
    const sameChapter = selectedQuestion.chapter
      ? questions.filter((q) => usable(q) && q.chapter === selectedQuestion.chapter)
      : [];
    const pool = sameTopic.length ? sameTopic : sameChapter;
    if (!pool.length) return null;
    const here = questions.findIndex((q) => q.id === selectedQuestion.id);
    return pool.find((q) => questions.indexOf(q) > here) ?? pool[0];
  }, [selectedQuestion, questions]);

  const handlePracticeSimilar = useCallback(() => {
    handleSelectQuestion(similarQuestion?.id ?? "", similarQuestion ? "similar" : null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [handleSelectQuestion, similarQuestion]);

  const tokenCost = selectedQuestion
    ? (isSubjectiveGraded(selectedQuestion) ? CREDIT_COST_SUBJECTIVE : CREDIT_COST_OBJECTIVE)
    : 0;
  const canSubmit = Boolean(
    subject && selectedQuestion && studentAnswer.trim() &&
    !evaluating && !isDiagramBlocked(selectedQuestion) &&
    (!asksExpected || expected !== null)
  );

  // ─── Auth gate ────────────────────────────────────────────────────────────

  // ─── Render ───────────────────────────────────────────────────────────────

  return (
    <div className={pageShellWide}>

      {zoomedFigure && selectedQuestion && (
        <FigureViewer
          src={zoomedFigure}
          label={`Figure — ${subject} ${selectedQuestion.year} Q${selectedQuestion.question_number}`}
          onClose={() => setZoomedFigure(null)}
        />
      )}

      <header className="mb-8">
        <p className={sectionLabel}>Practice</p>
        <h1 className="display-section mt-2">Questions</h1>
        <p className="mt-4 max-w-[var(--measure)] text-muted-foreground">
          Narrow down to a past-paper question, write your answer, and see exactly which
          marking points earned marks and which did not.
        </p>
      </header>

      {/* Steps 1–5 of handoff §12. The picker is keyed on subject so a new
          subject remounts it, resetting chapter/topic/format/year/search
          without an effect that watches for the change and undoes itself. */}
      <QuestionPicker
        key={subject}
        subject={subject}
        onSubjectChange={handleSubjectChange}
        questions={questions}
        loading={loadingQuestions}
        loadError={questionsError}
        onRetry={handleRetryQuestions}
        selectedId={selectedQuestionId}
        onSelect={handleSelectQuestion}
      />

      {/* Sheet on the left, answer on the right. The sheet is wider — it holds
          the question and its figure, which is what the student reads. */}
      <div className="grid gap-4 lg:grid-cols-[1.32fr_1fr] lg:items-start">

        {/* ── The paper sheet ── */}
        {selectedQuestion && (
          <div className={sheet}>
            <div className={sheetTop}>
              <span className="text-xs font-medium tracking-tight text-paper-ink">
                Q{selectedQuestion.question_number}
              </span>
              {selectedQuestion.topic && (
                <span className="text-[10px] tracking-wide text-paper-ink-soft">
                  {selectedQuestion.topic}
                </span>
              )}
              {totalMarksOf(selectedQuestion) != null && (
                <span className="ml-auto whitespace-nowrap rounded border border-[#BDBBAD] bg-paper px-2 py-0.5 text-[11px] font-semibold text-[#33322B]">
                  {totalMarksOf(selectedQuestion)} mark{totalMarksOf(selectedQuestion) === 1 ? "" : "s"}
                </span>
              )}
            </div>

            <div className={sheetBody}>
              {subject && <ContextBlock subject={subject} q={selectedQuestion} />}

              {selectedQuestion.question_text?.trim() ? (
                <p className={`${sheetQuestionText} whitespace-pre-line`}>{selectedQuestion.question_text}</p>
              ) : (
                <p className="m-0 text-sm italic leading-relaxed text-paper-ink-soft">
                  Question text not yet available. Refer to your physical question paper.
                </p>
              )}

              <FigureSlot
                q={selectedQuestion}
                onZoom={() => selectedQuestion.diagram_url && setZoomedFigure(selectedQuestion.diagram_url)}
              />
            </div>

            <div className={sheetFoot}>
              {hasFigureContext(selectedQuestion) && (
                <span className="font-bold text-[#383730]">
                  Figure wrong or missing?{" "}
                  <button
                    type="button"
                    onClick={() => setReportOpen((v) => !v)}
                    className="underline decoration-1 underline-offset-2 transition-colors hover:text-cursor"
                  >
                    Report it
                  </button>
                </span>
              )}
              <span className="ml-auto">
                ICSE {subject} · {selectedQuestion.year}
              </span>
            </div>

            {/* A student flagging a bad crop or a leaked answer is the only QA
                loop that scales past manual re-audit of every figure. */}
            {reportOpen && hasFigureContext(selectedQuestion) && (
              <div className="border-t border-paper-rule bg-paper-foot px-4 py-3">
                {reportSent ? (
                  <p className="m-0 text-[10px] text-[#2F6B3D]">
                    Thanks — we&apos;ll review this figure.
                  </p>
                ) : (
                  <div className="flex flex-col gap-2">
                    <textarea
                      value={reportText}
                      onChange={(e) => setReportText(e.target.value)}
                      rows={2}
                      placeholder="What's wrong? e.g. cut off, wrong figure, shows the answer…"
                      className="w-full rounded border border-paper-rule bg-white px-2.5 py-2 text-xs text-paper-ink outline-none focus:border-cursor"
                    />
                    <button
                      type="button"
                      onClick={handleReportFigure}
                      disabled={!reportText.trim()}
                      className="self-start rounded border border-[#BDBBAD] bg-white px-3 py-1.5 text-[10px] font-bold text-[#2F2E28] transition-colors hover:border-cursor disabled:opacity-40"
                    >
                      Send report
                    </button>
                    {reportFailed && (
                      <p className="m-0 text-[10px] text-status-wrong" role="alert">
                        We couldn&apos;t send that. Your note is still here — please try again.
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Right column — answer + results */}
        <div className="flex flex-col gap-4">

          {/* Answer input */}
          {selectedQuestion && (
            <div className={cardPadded}>
              <h2 className={sectionLabel}>Your answer</h2>

              {isDiagramBlocked(selectedQuestion) ? (
                <div className="mt-6 rounded-xl border border-border bg-card/60 px-4 py-4 text-sm leading-relaxed text-muted-foreground">
                  {diagramState(selectedQuestion) === "ocr" ? (
                    <>
                      This question asks you to <span className="font-semibold text-foreground/90">draw</span>, and
                      grading a drawing needs handwriting recognition — which isn&apos;t built yet.
                      For now, try a written question from the same paper.
                    </>
                  ) : (
                    <>
                      We haven&apos;t sourced the figure for this question yet, so it can&apos;t be graded fairly.
                      For now, try another question from the same paper.
                    </>
                  )}
                </div>
              ) : (
              <div className="mt-6 flex flex-col gap-6">

                {/* MCQ */}
                {selectedQuestion.question_type === "mcq" && selectedQuestion.options?.length ? (
                  <div className="flex flex-col gap-3">
                    <label className="text-xs font-medium text-muted-foreground">Select the correct option</label>
                    <div className="space-y-2">
                      {selectedQuestion.options.map((opt, i) => {
                        const value = mcqOptionValue(opt);
                        const label = mcqOptionLabel(opt);
                        return (
                        <label
                          key={i}
                          className={`flex cursor-pointer items-center gap-3 rounded-xl border px-4 py-3 text-sm transition-colors ${
                            studentAnswer === value
                              ? "border-accent bg-accent/10 text-accent"
                              : "border-border bg-card text-foreground/90 hover:bg-border/40"
                          }`}
                        >
                          <input type="radio" name="mcq_answer" value={value} checked={studentAnswer === value} onChange={(e) => handleAnswerChange(e.target.value)} className="sr-only" />
                          {label}
                        </label>
                        );
                      })}
                    </div>
                  </div>

                /* True / False */
                ) : selectedQuestion.question_type === "true_false" ? (
                  <div className="flex flex-col gap-3">
                    <label className="text-xs font-medium text-muted-foreground">Select True or False</label>
                    <div className="flex gap-3">
                      {["True", "False"].map((opt) => (
                        <button
                          key={opt} type="button" onClick={() => handleAnswerChange(opt)}
                          className={`flex-1 rounded-xl border px-4 py-3 text-sm font-medium transition-colors ${
                            studentAnswer === opt ? "border-accent bg-accent/10 text-accent" : "border-border bg-card text-foreground/90 hover:bg-border/40"
                          }`}
                        >
                          {opt}
                        </button>
                      ))}
                    </div>
                  </div>

                /* Fill-blank / match / plain objective (no specific type) */
                ) : selectedQuestion.question_type === "fill_in_blank" ||
                    selectedQuestion.question_type === "match" ||
                    (!selectedQuestion.question_type && !selectedQuestion.is_subjective) ? (
                  <div className="flex flex-col gap-2">
                    <label className="text-xs font-medium text-muted-foreground">
                      {selectedQuestion.question_type === "match" ? "Enter your answer as: A-1, B-2, C-3, D-4" : "Enter your answer"}
                    </label>
                    <input
                      type="text" value={studentAnswer} onChange={(e) => handleAnswerChange(e.target.value)}
                      placeholder={selectedQuestion.question_type === "match" ? "e.g. A-3, B-1, C-4, D-2" : "Type your answer…"}
                      className={`${inputBase} h-10 w-full px-3`}
                    />
                  </div>

                /* Subjective */
                ) : (
                  <div className="flex flex-col gap-3">
                    <div className="grid grid-cols-2 rounded-xl border border-border bg-card p-1 text-sm" role="tablist" aria-label="How to answer">
                      {(["type", "photo"] as const).map((mode) => (
                        <button
                          key={mode}
                          type="button"
                          role="tab"
                          aria-selected={answerMode === mode}
                          onClick={() => setAnswerMode(mode)}
                          disabled={evaluating}
                          className={`rounded-lg px-3 py-2 font-medium transition-colors ${
                            answerMode === mode ? "bg-accent-subtle text-accent" : "text-muted-foreground hover:text-foreground"
                          }`}
                        >
                          {mode === "type" ? "Type it" : "Photo of handwriting"}
                        </button>
                      ))}
                    </div>
                    {answerMode === "type" ? (
                      <>
                        <label className="text-xs font-medium text-muted-foreground">Write your answer</label>
                        {draftRestored && (
                          <p className="m-0 text-xs text-muted-foreground" role="status">
                            Restored your unsent draft from this device.{" "}
                            <button
                              type="button"
                              onClick={() => {
                                clearDraft(selectedQuestion.id);
                                setStudentAnswer("");
                                setDraftRestored(false);
                              }}
                              className="underline underline-offset-2 hover:text-foreground"
                            >
                              Start fresh
                            </button>
                          </p>
                        )}
                        {retryGuidance && (
                          <div className="rounded-xl border border-accent/25 bg-accent-subtle px-4 py-3 text-xs leading-relaxed text-foreground/90" role="note">
                            <p className="m-0 font-semibold text-foreground">
                              Retrying with guidance · your last attempt scored {retryGuidance.score}
                            </p>
                            {retryGuidance.points.length > 0 && (
                              <>
                                <p className="m-0 mt-1 text-muted-foreground">Revise your answer below so it covers:</p>
                                <ul className="m-0 mt-1.5 list-disc space-y-1 pl-4">
                                  {retryGuidance.points.map((p, i) => (
                                    <li key={i}>{p}</li>
                                  ))}
                                </ul>
                              </>
                            )}
                          </div>
                        )}
                        <textarea
                          ref={answerRef}
                          value={studentAnswer} onChange={(e) => handleAnswerChange(e.target.value)} rows={8}
                          disabled={!selectedQuestion.question_text?.trim()}
                          placeholder={selectedQuestion.question_text?.trim() ? "Write your detailed answer here…" : "Question text not available — evaluation unavailable until added."}
                          className={textareaClass}
                        />
                      </>
                    ) : (
                      <HandwrittenAnswer<EvaluationResult>
                        key={selectedQuestion.id}
                        question={{
                          subject,
                          year: selectedQuestion.year,
                          paper: selectedQuestion.paper,
                          question_number: selectedQuestion.question_number,
                        }}
                        disabled={!selectedQuestion.question_text?.trim()}
                        totalMarks={totalMarksOf(selectedQuestion)}
                        onUploadStart={handleHandwrittenUpload}
                        onTokens={setTokensRemaining}
                        onResult={handleHandwrittenResult}
                      />
                    )}
                  </div>
                )}

                {!(isSubjectiveGraded(selectedQuestion) && answerMode === "photo") && (
                  <>
                    {asksExpected && (
                      <ExpectedMarksField
                        key={selectedQuestion.id}
                        total={totalMarksOf(selectedQuestion)}
                        value={expected}
                        onChange={setExpected}
                        disabled={evaluating}
                      />
                    )}
                    <button onClick={handleSubmit} disabled={!canSubmit} className={btnPrimary}>
                      {evaluating ? "Evaluating…" : "Evaluate"}
                    </button>
                    {/* With an answer written, this is the only thing holding
                        the button back, so say so. */}
                    {asksExpected && expected === null && studentAnswer.trim() && !evaluating && (
                      <p className="m-0 text-center text-xs text-muted-foreground" role="status">
                        Choose a mark or “Not sure” before you evaluate.
                      </p>
                    )}
                  </>
                )}
                <TokenBadge
                  tokensRemaining={tokensRemaining}
                  failed={tokensFailed}
                  onRetry={retryTokens}
                  tokenCost={tokenCost}
                />
                {evaluating && (
                  <p className="text-center text-xs text-muted-foreground">
                    {NON_OCR_LOADING_MESSAGES[loadingMessageIndex]}
                  </p>
                )}
                {/* The evaluation renders full-width below the fold, so without
                    this the page looks like nothing happened on submit. */}
                {result && !evaluating && (
                  <button
                    type="button"
                    onClick={() => resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })}
                    className="text-center text-xs font-semibold text-accent underline decoration-1 underline-offset-2 transition-colors hover:text-accent-hover"
                  >
                    ↓ Scroll down to see your evaluation
                  </button>
                )}
              </div>
              )}
            </div>
          )}

          {/* Error */}
          {error && (
            <div className="space-y-4">
              {limitReached ? (
                <div className={errorAlert}>{error}</div>
              ) : (
                <ErrorState
                  title="Your answer wasn’t marked"
                  message={errorRetryable ? `${error} Your answer is still here.` : error}
                  onRetry={errorRetryable ? () => void handleSubmit() : undefined}
                  retrying={evaluating}
                />
              )}
              {limitReached && (
                <div className="rounded-lg border border-status-correct/40 bg-status-correct-subtle px-5 py-5">
                  <p className="font-display text-lg leading-snug text-foreground">
                    Get {REFERRAL_WEEKLY_BONUS} more credits every week — for good
                  </p>
                  <p className="mt-1 mb-4 text-sm text-muted-foreground">
                    Invite a classmate. Once they&rsquo;ve had {REFERRAL_QUALIFY_AT} answers marked, you both get +{REFERRAL_WEEKLY_BONUS} a week, permanently.
                  </p>
                  <ShareInvite surface="out_of_credits" />
                </div>
              )}
              {limitReached && (
                <div className={cardPadded}>
                  {feedbackSent ? (
                    <p className="text-sm text-status-correct">Thanks — we&apos;ll take a look.</p>
                  ) : (
                    <div className="flex flex-col gap-4">
                      <p className="text-xs font-medium text-muted-foreground">
                        Help us prioritise — why do you need more evaluations today?
                      </p>
                      <textarea value={feedbackText} onChange={(e) => setFeedbackText(e.target.value)} placeholder="E.g., exam prep, testing different approaches…" rows={2} className={textareaClass} />
                      <button
                        onClick={() => void handleLimitFeedback()}
                        disabled={feedbackStatus === "sending"}
                        className={`${btnPrimary} self-start`}
                      >
                        {feedbackStatus === "sending" ? "Sending…" : "Send feedback"}
                      </button>
                      {feedbackStatus === "error" && (
                        <p className="m-0 text-xs text-status-wrong" role="alert">
                          We couldn&apos;t send that. Your note is still here — please try again.
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

        </div>
      </div>

      {/* Result — full width, below the split: the feedback needs the whole
          page. While a typed answer is being marked, its skeleton holds the
          slot so the page visibly responds to the submit. */}
      {evaluating && !result && (
        <div className="mt-8">
          <EvaluationFeedbackSkeleton />
        </div>
      )}
      {result && (
        <div ref={resultRef} className="mt-8 scroll-mt-6">
          <EvaluationFeedback
            result={result}
            expected={resultExpected}
            questionLabel={selectedQuestion ? `Question ${selectedQuestion.question_number}` : "Your answer"}
            studentAnswer={studentAnswer}
            // Rewriting teaches nothing once the marks are full, or once an
            // objective answer's key has been shown.
            onRetry={
              selectedQuestion && !result.is_objective && result.marks_awarded < result.total_marks
                ? handleRetryWithGuidance
                : undefined
            }
            retryCost={tokenCost}
            similar={
              similarQuestion
                ? {
                    label: "Practice similar question",
                    note: `Another ${
                      similarQuestion.topic && similarQuestion.topic === selectedQuestion?.topic
                        ? similarQuestion.topic
                        : similarQuestion.chapter
                    } question · ${similarQuestion.year}`,
                    onClick: handlePracticeSimilar,
                  }
                : { label: "Pick another question", note: null, onClick: handlePracticeSimilar }
            }
          >
              <div className="mt-10 space-y-8">

                {/* Challenge a friend — only on a written answer that went
                    well, the moment a student is most likely to show it off.
                    The link carries the question, never the score or name. */}
                {!result.is_objective && result.total_marks > 0 &&
                  result.marks_awarded / result.total_marks >= 0.7 && selectedQuestion && (
                  <div className="flex flex-wrap items-center justify-between gap-4 border-t border-border pt-6">
                    <div className="max-w-[var(--measure)]">
                      <p className="font-display text-lg leading-snug text-foreground">Think a friend can beat that?</p>
                      <p className="mt-1 text-sm text-muted-foreground">
                        Send them this question. If they join, you both get +{REFERRAL_WEEKLY_BONUS} credits a week.
                      </p>
                    </div>
                    <ShareInvite
                      surface="result"
                      compact
                      questionId={selectedQuestion.id}
                      challenge={`I got ${result.marks_awarded}/${result.total_marks} on this ${subject} board question — can you beat it?`}
                    />
                  </div>
                )}

                {/* Eval quality feedback */}
                <div className="border-t border-border pt-6">
                  {evalFeedbackStatus === "success" ? (
                    <div className="flex items-center justify-center gap-2 rounded-xl bg-status-correct-subtle py-4 text-sm font-medium text-status-correct">
                      <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                      </svg>
                      Thank you! Your feedback helps improve the AI.
                    </div>
                  ) : (
                    <div className="space-y-4">
                      <div className="flex items-center justify-between">
                        <h3 className="text-sm font-medium text-foreground">Was this evaluation accurate?</h3>
                        <div className="flex gap-2">
                          {(["up", "down"] as const).map((r) => (
                            <button
                              key={r} onClick={() => setEvalRating(r)}
                              className={`rounded-lg border px-3 py-1.5 transition-colors ${
                                evalRating === r ? "border-accent bg-accent/10 text-accent" : "border-border bg-card text-muted-foreground hover:bg-border/40"
                              }`}
                            >
                              {r === "up" ? "👍" : "👎"}
                            </button>
                          ))}
                        </div>
                      </div>

                      {evalRating && (
                        <div className="flex flex-col gap-3">
                          {/* Only shown on a thumbs-down: asking a happy
                              student to categorise what went wrong reads as an
                              accusation that something did. */}
                          {evalRating === "down" && (
                            <div className="flex flex-wrap gap-2">
                              {ISSUE_TAGS.map((tag) => {
                                const active = evalIssueTags.includes(tag.value);
                                return (
                                  <button
                                    key={tag.value}
                                    type="button"
                                    aria-pressed={active}
                                    onClick={() =>
                                      setEvalIssueTags((prev) =>
                                        prev.includes(tag.value)
                                          ? prev.filter((t) => t !== tag.value)
                                          : [...prev, tag.value],
                                      )
                                    }
                                    className={`rounded-full border px-3 py-1 text-xs transition-colors ${
                                      active
                                        ? "border-accent bg-accent/10 text-accent"
                                        : "border-border bg-card text-muted-foreground hover:bg-border/40"
                                    }`}
                                  >
                                    {tag.label}
                                  </button>
                                );
                              })}
                            </div>
                          )}
                          <textarea
                            value={evalFeedbackText} onChange={(e) => setEvalFeedbackText(e.target.value)}
                            placeholder="What did the AI get right or wrong?"
                            className={`${textareaClass} resize-none`} rows={2}
                          />
                          <div className="flex items-center justify-between">
                            <span className="text-xs text-status-wrong">
                              {evalFeedbackStatus === "error" && "Something went wrong. Try again."}
                            </span>
                            <button
                              onClick={handleEvalFeedbackSubmit}
                              disabled={evalFeedbackText.trim().length < 3 || evalFeedbackStatus === "submitting"}
                              className="rounded-lg bg-accent px-4 py-2 text-xs font-medium text-background transition-colors hover:bg-accent-hover disabled:opacity-50"
                            >
                              {evalFeedbackStatus === "submitting" ? "Sending…" : "Submit feedback"}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>

              </div>
          </EvaluationFeedback>
        </div>
      )}
    </div>
  );
}
