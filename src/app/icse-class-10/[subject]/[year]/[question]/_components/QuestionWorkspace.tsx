"use client";

// The question sheet, the answer box and, once marked, the result. Used on the
// public question pages. The question arrives as props so it is in the page's
// HTML; only the marking needs JavaScript.
//
// The unsent answer is kept on this device under the same key /evaluate reads
// (src/lib/drafts.ts), so it is waiting there if the visitor signs up first.

import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { FeedbackResult } from "@/app/(protected)/evaluate/_components/EvaluationFeedback";
import {
  mcqOptionLabel,
  mcqOptionValue,
  type Question,
} from "@/app/(protected)/evaluate/_lib/question";
import { ContextBlock, FigureSlot, FigureViewer } from "@/app/(protected)/_components/QuestionSheetParts";
import { EVENTS } from "@/lib/analytics/events";
import { track } from "@/lib/analytics/track";
import { clearDraft, readDraft, saveDraft } from "@/lib/drafts";
import { isSubjectiveGraded } from "@/lib/question-format";
import { requestJson } from "@/lib/request";
import { btnPrimary, btnSecondary, errorAlert, inputBase, sheet, sheetBody, sheetFoot, sheetQuestionText, sheetTop } from "@/lib/ui";

// Only needed after an answer is marked, so it stays out of the first load.
const EvaluationFeedback = dynamic(() =>
  import("@/app/(protected)/evaluate/_components/EvaluationFeedback").then((m) => m.EvaluationFeedback),
);

const USED_KEY = "be_guest_used";
const MAX_ANSWER_CHARS = 6000;
// Refusals that only an account gets past; the answer box gives way to sign-up.
const NEEDS_ACCOUNT = ["visitor", "network", "daily", "unavailable", "signed_in"];

type Marking =
  | { state: "idle" }
  | { state: "marking" }
  | { state: "marked"; result: FeedbackResult; answer: string }
  | { state: "failed"; message: string; code: string | null };

const noSubscription = () => () => {};

function readUsed(): boolean {
  try {
    return window.localStorage.getItem(USED_KEY) === "1";
  } catch {
    return false;
  }
}

function writeUsed() {
  try {
    window.localStorage.setItem(USED_KEY, "1");
  } catch {
    // The server keeps the real count; this only saves a wasted attempt.
  }
}

export function QuestionWorkspace({
  subject,
  question,
  guestMarking,
  suggested,
}: {
  subject: string;
  question: Question & { marks: number | null };
  /** Whether a visitor can have an answer marked here at all. */
  guestMarking: boolean;
  suggested: { href: string; note: string } | null;
}) {
  const router = useRouter();
  const [typed, setTyped] = useState<string | null>(null);
  const [marking, setMarking] = useState<Marking>({ state: "idle" });
  const [zoomed, setZoomed] = useState(false);
  const resultRef = useRef<HTMLDivElement>(null);
  // Both live in this browser, so the server render assumes neither exists.
  const draft = useSyncExternalStore(noSubscription, () => readDraft(question.id), () => "");
  const used = useSyncExternalStore(noSubscription, readUsed, () => false);

  const answer = typed ?? draft;
  const written = isSubjectiveGraded(question);
  const needsAccount =
    !guestMarking ||
    (used && marking.state !== "marked") ||
    (marking.state === "failed" && NEEDS_ACCOUNT.includes(marking.code ?? ""));
  const practiceHref = `/evaluate?subject=${encodeURIComponent(subject)}&q=${question.id}`;

  useEffect(() => {
    if (marking.state === "marked") resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [marking.state]);

  const change = (value: string) => {
    setTyped(value);
    saveDraft(question.id, value);
    if (marking.state === "failed") setMarking({ state: "idle" });
  };

  const submit = async () => {
    const text = answer.trim();
    if (!text || marking.state === "marking") return;
    setTyped(answer);
    setMarking({ state: "marking" });
    const res = await requestJson<Record<string, unknown>>(
      "/api/evaluate/guest",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question_id: question.id, answer: text }),
      },
      { timeoutMs: 65_000 },
    );
    if (res.ok) {
      clearDraft(question.id);
      writeUsed();
      setMarking({ state: "marked", result: res.data as unknown as FeedbackResult, answer: text });
      return;
    }
    const code = typeof res.data?.code === "string" ? res.data.code : null;
    if (code === "visitor") writeUsed();
    setMarking({ state: "failed", message: res.message, code });
  };

  const cta = (placement: string) => (
    <Link
      href="/signup"
      onClick={() => track(EVENTS.LANDING_CTA_CLICKED, { placement, target: "/signup" })}
      className={`${btnPrimary} h-11 px-5`}
    >
      Create a free account
    </Link>
  );

  return (
    <>
      {zoomed && question.diagram_url ? (
        <FigureViewer
          src={question.diagram_url}
          label={`Figure for Question ${question.question_number}`}
          onClose={() => setZoomed(false)}
        />
      ) : null}

      <div className="grid items-start gap-6 lg:grid-cols-2">
        {/* ─── Question ──────────────────────────────────────────────────── */}
        <article className={sheet}>
          <div className={sheetTop}>
            <span className="text-xs font-bold">Question {question.question_number}</span>
            {question.marks !== null ? (
              <span className="ml-auto text-xs font-semibold tabular-nums">
                [{question.marks}]<span className="sr-only"> marks</span>
              </span>
            ) : null}
          </div>
          <div className={sheetBody}>
            <ContextBlock subject={subject} q={question} />
            <p className={`${sheetQuestionText} whitespace-pre-line`}>{question.question_text}</p>
            <FigureSlot q={question} onZoom={() => setZoomed(true)} />
          </div>
          <div className={sheetFoot}>
            <span className="ml-auto">
              ICSE {subject} · {question.year}
            </span>
          </div>
        </article>

        {/* ─── Answer ────────────────────────────────────────────────────── */}
        {marking.state === "marked" ? (
          <div className="rounded-2xl border border-border bg-card p-6">
            <h2 className="text-xs font-medium text-muted-foreground">Your answer</h2>
            <p className="mt-2 whitespace-pre-line leading-relaxed text-foreground">{marking.answer}</p>
          </div>
        ) : (
          <form
            className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-6"
            onSubmit={(e) => {
              e.preventDefault();
              if (!needsAccount) void submit();
            }}
          >
            <AnswerField question={question} value={answer} onChange={change} disabled={marking.state === "marking"} />

            {marking.state === "failed" ? (
              <p className={errorAlert} role="alert">
                {marking.message}
              </p>
            ) : null}

            {needsAccount ? (
              <div className="flex flex-col gap-3">
                {marking.state !== "failed" ? (
                  <p className="text-sm leading-relaxed text-muted-foreground">
                    {guestMarking
                      ? "You’ve used your free answer. "
                      : "Marking needs a free account. "}
                    Anything you write here stays on this device and will be waiting when you open this question after
                    signing up.
                  </p>
                ) : null}
                <div className="flex flex-wrap gap-3">
                  {marking.state === "failed" && marking.code === "signed_in" ? null : cta("question_page")}
                  <Link href={practiceHref} prefetch={false} className={`${btnSecondary} h-11 px-5`}>
                    {marking.state === "failed" && marking.code === "signed_in"
                      ? "Open in my practice area"
                      : "I have an account"}
                  </Link>
                </div>
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                <button
                  type="submit"
                  disabled={!answer.trim() || marking.state === "marking"}
                  className={`${btnPrimary} h-11 self-start px-5`}
                >
                  {marking.state === "marking" ? "Marking your answer…" : "Mark my answer"}
                </button>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  You can have one answer marked without an account.{" "}
                  {written ? "It’s sent to our AI provider to be marked, and we don’t save it." : "We don’t save it."}{" "}
                  Leave out names and personal details.{" "}
                  <Link href="/privacy#marking-without-an-account" prefetch={false} className="underline underline-offset-2">
                    How we handle it
                  </Link>
                </p>
                <Link
                  href={practiceHref}
                  prefetch={false}
                  className="self-start text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground"
                >
                  I have an account
                </Link>
              </div>
            )}
          </form>
        )}
      </div>

      {/* ─── Result ──────────────────────────────────────────────────────── */}
      <div ref={resultRef} className="scroll-mt-20" aria-live="polite">
        {marking.state === "marked" ? (
          <div className="mt-8">
            <EvaluationFeedback
              result={marking.result}
              expected={null}
              questionLabel={`Question ${question.question_number}`}
              studentAnswer={marking.answer}
              similar={{
                label: suggested ? "Try a similar question" : "Browse questions",
                note: suggested?.note ?? null,
                onClick: () => router.push(suggested?.href ?? "/icse-class-10"),
              }}
            >
              <section className="mt-10 rounded-2xl border border-accent/25 bg-accent-subtle p-6 sm:p-8">
                <h2 className="font-display text-2xl text-foreground">Keep going with a free account</h2>
                <p className="mt-2 max-w-[60ch] leading-relaxed text-foreground/85">
                  This result isn’t saved and will be gone when you leave the page. With an account you get free marking
                  every week, and your answers and marks are kept so you can see what to fix.
                </p>
                <div className="mt-5">{cta("question_page_result")}</div>
              </section>
            </EvaluationFeedback>
          </div>
        ) : null}
      </div>
    </>
  );
}

// ─── Answer field ────────────────────────────────────────────────────────────
// The same input for each question type as /evaluate, submitting the same values.

function AnswerField({
  question,
  value,
  onChange,
  disabled,
}: {
  question: Question;
  value: string;
  onChange: (value: string) => void;
  disabled: boolean;
}) {
  const label = "text-sm font-medium text-foreground";
  const choices =
    question.question_type === "mcq" && question.options?.length
      ? question.options.map((o) => ({ value: mcqOptionValue(o), label: mcqOptionLabel(o) }))
      : question.question_type === "true_false"
        ? ["True", "False"].map((v) => ({ value: v, label: v }))
        : null;

  if (choices) {
    return (
      <fieldset disabled={disabled} className="flex flex-col gap-2">
        <legend className={`${label} mb-2`}>Choose your answer</legend>
        {choices.map((c, i) => (
          <label
            key={i}
            className={`flex cursor-pointer items-center gap-3 rounded-xl border px-4 py-3 text-sm transition-colors focus-within:ring-1 focus-within:ring-accent ${
              value === c.value
                ? "border-accent bg-accent/10 text-accent"
                : "border-border bg-card text-foreground/90 hover:bg-border/40"
            }`}
          >
            <input
              type="radio"
              name="answer"
              value={c.value}
              checked={value === c.value}
              onChange={() => onChange(c.value)}
              className="sr-only"
            />
            {c.label}
          </label>
        ))}
      </fieldset>
    );
  }

  const isMatch = question.question_type === "match";
  if (
    question.question_type === "fill_in_blank" ||
    isMatch ||
    (!question.question_type && !question.is_subjective)
  ) {
    return (
      <div className="flex flex-col gap-2">
        <label htmlFor="answer" className={label}>
          {isMatch ? "Write your answer as A-1, B-2, C-3" : "Your answer"}
        </label>
        <input
          id="answer"
          type="text"
          autoComplete="off"
          value={value}
          maxLength={MAX_ANSWER_CHARS}
          disabled={disabled}
          onChange={(e) => onChange(e.target.value)}
          className={`${inputBase} h-11 w-full`}
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <label htmlFor="answer" className={label}>
        Your answer
      </label>
      <textarea
        id="answer"
        rows={10}
        value={value}
        maxLength={MAX_ANSWER_CHARS}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Write it as you would in the exam"
        className={`${inputBase} w-full resize-y py-3 leading-relaxed`}
      />
    </div>
  );
}
