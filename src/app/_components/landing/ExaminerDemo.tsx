"use client";

// "Be the examiner": the visitor guesses a sample answer's mark, then sees
// how it scored. All of it comes from src/app/_data/demo.ts; nothing is sent
// to a model and there is nothing to sign up for.
//
// guess → marking (a short staged pause) → marked (then, optionally, rewrite)
//
// There is deliberately no free-text box. Nothing here could mark it, and a
// made-up score would break the one thing the product promises.

import { useEffect, useRef, useState } from "react";
import { Check, RotateCcw, X } from "lucide-react";
import { DEMO_SAMPLES, markRuns, type DemoSample } from "@/app/_data/demo";
import { EVENTS } from "@/lib/analytics/events";
import { track } from "@/lib/analytics/track";
import { Cta } from "./Cta";
import { useReducedMotion } from "./motion";
import { MarkedAnswer, QuestionTag, ScoreRing } from "./parts";
import { TabList, TabPanel, pillList, pillTab } from "./Tabs";

type Stage = "guess" | "marking" | "marked";
type Detail = "points" | "feedback" | "model";

const DETAIL_ITEMS: { id: Detail; content: string }[] = [
  { id: "points", content: "Marks" },
  { id: "feedback", content: "Feedback" },
  { id: "model", content: "Model answer" },
];

const SAMPLE_ITEMS = DEMO_SAMPLES.map((s) => ({ id: s.id, content: s.tab }));

const MARKING_STEPS = ["Reading the answer", "Opening this question’s scheme", "Checking each point"];
const MARKING_STEP_MS = 550;

const NUMBER_WORDS = ["zero", "one", "two", "three"];

function verdict(sample: DemoSample, guess: number): string {
  const { awarded, total } = sample;
  if (guess === awarded) return `Spot on. It earned ${awarded} of ${total}.`;
  if (guess > awarded) return `You gave it ${guess}. It earned ${awarded} of ${total}.`;
  return `You were stricter than the scheme. It earned ${awarded} of ${total}.`;
}

// ─── Results ─────────────────────────────────────────────────────────────────

function Points({ sample }: { sample: DemoSample }) {
  return (
    <>
      <ol className="space-y-3">
        {sample.points.map((p, i) => {
          const awarded = p.status === "awarded";
          return (
            <li
              key={p.point}
              className="lp-enter grid grid-cols-[1.5rem_minmax(0,1fr)_auto] gap-x-3"
              style={{ "--i": i + 1 } as React.CSSProperties}
            >
              <span
                className={`mt-0.5 grid h-6 w-6 place-items-center rounded-full ${
                  awarded ? "bg-awarded-subtle text-awarded" : "bg-accent-subtle text-accent"
                }`}
              >
                {awarded ? (
                  <Check size={14} strokeWidth={3} aria-label="Awarded" />
                ) : (
                  <X size={14} strokeWidth={3} aria-label="Missed" />
                )}
              </span>
              <div className="min-w-0">
                <p className="text-[14.5px] leading-snug text-ink">{p.point}</p>
                {p.why ? <p className="mt-1 text-[13.5px] leading-snug text-ink-muted">{p.why}</p> : null}
              </div>
              <span className={`text-[15px] font-semibold tabular-nums ${awarded ? "text-awarded" : "text-ink-muted"}`}>
                {awarded ? "+1" : "0"}
              </span>
            </li>
          );
        })}
      </ol>
      <div className="mt-5 border-t border-rule pt-4">
        <p className="text-[13.5px] font-semibold text-ink">
          {sample.missingTerms.length === 1 ? "Missing keyword" : "Missing from the answer"}
        </p>
        <ul className="mt-2.5 flex flex-wrap gap-2">
          {sample.missingTerms.map((t) => (
            <li
              key={t}
              className="rounded-lg border border-dashed border-accent bg-accent-subtle px-3 py-1.5 text-[13.5px] font-medium text-ink"
            >
              {t}
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}

function Feedback({ sample }: { sample: DemoSample }) {
  return (
    <div className="space-y-5">
      <div>
        <p className="text-[13.5px] font-semibold text-ink">Examiner feedback</p>
        <p className="mt-1.5 text-[15px] leading-relaxed text-ink">{sample.feedback}</p>
      </div>
      <div className="border-l-2 border-awarded pl-4">
        <p className="text-[13.5px] font-semibold text-ink">Next time</p>
        <p className="mt-1.5 text-[15px] leading-relaxed text-ink-muted">{sample.tip}</p>
      </div>
    </div>
  );
}

function ModelAnswer({ sample }: { sample: DemoSample }) {
  return (
    <div>
      <p className="text-[13.5px] font-semibold text-ink">
        Model answer{" "}
        <span className="font-normal text-ink-muted">
          ({sample.modelAnswerSource === "verified" ? "Verified" : "AI generated"})
        </span>
      </p>
      <p className="mt-2 whitespace-pre-line text-[15px] leading-relaxed text-ink">{sample.modelAnswer}</p>
    </div>
  );
}

// ─── Demo ────────────────────────────────────────────────────────────────────

export function ExaminerDemo() {
  const [sampleId, setSampleId] = useState(DEMO_SAMPLES[0].id);
  const [stage, setStage] = useState<Stage>("guess");
  const [guess, setGuess] = useState<number | null>(null);
  const [tick, setTick] = useState(0);
  const [detail, setDetail] = useState<Detail>("points");
  const [rewritten, setRewritten] = useState(false);
  const reduced = useReducedMotion();
  const sheet = useRef<HTMLDivElement>(null);
  const result = useRef<HTMLDivElement>(null);

  const sample = DEMO_SAMPLES.find((s) => s.id === sampleId) ?? DEMO_SAMPLES[0];
  const marked = stage === "marked";

  // The staged pause. Skipped entirely under reduced motion (see submit).
  useEffect(() => {
    if (stage !== "marking") return;
    const timer = window.setTimeout(() => {
      if (tick + 1 < MARKING_STEPS.length) setTick(tick + 1);
      else setStage("marked");
    }, MARKING_STEP_MS);
    return () => window.clearTimeout(timer);
  }, [stage, tick]);

  // The button that had focus is gone by now, so move focus to the result.
  // preventScroll: the visitor is already looking at this card.
  useEffect(() => {
    if (marked) result.current?.focus({ preventScroll: true });
  }, [marked]);

  function reset() {
    setStage("guess");
    setGuess(null);
    setTick(0);
    setDetail("points");
    setRewritten(false);
  }

  function selectSample(id: string) {
    if (id === sampleId) return;
    setSampleId(id);
    reset();
    track(EVENTS.LANDING_DEMO_USED, { action: "sample_selected", sample: id });
  }

  function submit() {
    if (guess === null) return;
    track(EVENTS.LANDING_DEMO_USED, {
      action: "marked",
      sample: sample.id,
      guess,
      correct: guess === sample.awarded,
    });
    setTick(0);
    setStage(reduced ? "marked" : "marking");
  }

  function openDetail(id: Detail) {
    setDetail(id);
    track(EVENTS.LANDING_DEMO_USED, { action: "detail_opened", sample: sample.id, detail: id });
  }

  function toggleRewrite() {
    const next = !rewritten;
    setRewritten(next);
    if (next) track(EVENTS.LANDING_DEMO_USED, { action: "rewrite_shown", sample: sample.id });
    // On a phone the answer sits above the button that changes it.
    sheet.current?.scrollIntoView({ block: "nearest", behavior: reduced ? "auto" : "smooth" });
  }

  const answerRuns = rewritten
    ? markRuns(sample.rewrite.answer, sample.rewrite.added)
    : markRuns(sample.answer, sample.points.map((p) => p.quote));

  return (
    <div>
      <div className="flex justify-start sm:justify-center">
        <TabList
          base="demo"
          label="Choose a sample question"
          items={SAMPLE_ITEMS}
          value={sampleId}
          onSelect={selectSample}
          className={pillList}
          tabClassName={pillTab}
        />
      </div>

      <TabPanel
        base="demo"
        active={sampleId}
        className="lp-frame mt-6 grid overflow-hidden lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]"
      >
        {/* ─── The script ─────────────────────────────────────────────── */}
        <div ref={sheet} className="flex min-w-0 scroll-mt-24 flex-col p-5 sm:p-8 lg:p-10">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <QuestionTag {...sample} />
              <p className="mt-2 text-[17px] font-semibold leading-snug text-ink">{sample.question}</p>
            </div>
            {marked ? (
              <ScoreRing
                key={rewritten ? "rewrite" : "first"}
                awarded={rewritten ? sample.total : sample.awarded}
                total={sample.total}
                delay={500}
              />
            ) : null}
          </div>

          <p className="mt-7 text-[13.5px] font-medium text-ink-muted">
            {rewritten ? "Our rewrite of the answer" : "The sample answer"}
          </p>
          {/* Grows to fill the sheet, so the ruled lines run on like a booklet. */}
          <div className="lp-script mt-2 flex-1 border-l-2 border-accent/50 pl-4 sm:pl-5 lg:[--line:2.5rem]">
            <p className="lp-hand text-[17px] text-ink sm:text-lg lg:text-[1.3125rem]">
              {marked ? (
                // Keyed so the highlighter replays when the answer changes.
                <MarkedAnswer
                  key={rewritten ? "rewrite" : "first"}
                  runs={answerRuns}
                  toneOf={(m) => (rewritten ? "awarded" : sample.points[m].status)}
                />
              ) : (
                sample.answer
              )}
            </p>
          </div>
        </div>

        {/* ─── The examiner’s side ────────────────────────────────────── */}
        <div className="flex min-w-0 flex-col border-t border-rule bg-bg p-5 sm:p-8 lg:min-h-[34rem] lg:border-l lg:border-t-0 lg:p-10">
          {stage === "guess" ? (
            <div className="my-auto">
              <h3 className="lp-h3">How many marks would you give it?</h3>
              <div
                role="radiogroup"
                aria-label="Your mark for this answer"
                className="mt-6 grid auto-cols-fr grid-flow-col gap-2.5"
              >
                {Array.from({ length: sample.total + 1 }, (_, n) => (
                  <label
                    key={n}
                    className="grid h-16 cursor-pointer place-items-center rounded-xl border border-rule bg-surface font-display text-2xl font-semibold tabular-nums text-ink transition-[border-color,background-color,transform] hover:border-ink/40 active:scale-[0.97] has-[:checked]:border-accent has-[:checked]:bg-accent-subtle has-[:checked]:text-accent has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent"
                  >
                    <input
                      type="radio"
                      name="demo-guess"
                      value={n}
                      checked={guess === n}
                      onChange={() => setGuess(n)}
                      aria-label={`${NUMBER_WORDS[n]} out of ${NUMBER_WORDS[sample.total]}`}
                      className="sr-only"
                    />
                    {n}
                  </label>
                ))}
              </div>
              <button
                type="button"
                onClick={submit}
                disabled={guess === null}
                className="lp-btn mt-4 h-14 w-full cursor-pointer rounded-xl text-base font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed"
              >
                {guess === null ? "Pick a mark first" : "Submit for marking"}
              </button>
            </div>
          ) : null}

          {stage === "marking" ? (
            <div className="my-auto" role="status">
              <h3 className="lp-h3">Marking…</h3>
              <ul className="mt-6 space-y-4">
                {MARKING_STEPS.map((label, i) => (
                  <li
                    key={label}
                    className={`flex items-center gap-3 text-[15px] transition-colors duration-300 ${
                      i <= tick ? "text-ink" : "text-ink-muted"
                    }`}
                  >
                    <span
                      aria-hidden
                      className={`grid h-6 w-6 place-items-center rounded-full border transition-colors duration-300 ${
                        i < tick ? "border-awarded bg-awarded-subtle text-awarded" : "border-rule"
                      }`}
                    >
                      {i < tick ? <Check size={14} strokeWidth={3} /> : null}
                    </span>
                    {label}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {marked ? (
            <>
              <div ref={result} tabIndex={-1} className="outline-none">
                <h3 className="lp-h3">
                  {rewritten
                    ? `Rewritten, it earns ${sample.total} of ${sample.total}.`
                    : verdict(sample, guess ?? sample.awarded)}
                </h3>
              </div>

              {rewritten ? (
                <p className="mt-4 text-[15px] leading-relaxed text-ink-muted">
                  The highlighted words are what changed. On BoardEdge, you write the new version yourself, and the marks
                  you win back count towards your Reattempt Gain.
                </p>
              ) : (
                <>
                  <TabList
                    base="demo-detail"
                    label="Marking details"
                    items={DETAIL_ITEMS}
                    value={detail}
                    onSelect={openDetail}
                    className="mt-5 flex gap-5 border-b border-rule"
                    tabClassName={(selected) =>
                      `-mb-px min-h-11 border-b-2 text-sm font-medium transition-colors ${
                        selected ? "border-accent text-ink" : "border-transparent text-ink-muted hover:text-ink"
                      }`
                    }
                  />
                  <TabPanel base="demo-detail" active={detail} className="mt-5">
                    <div key={detail} className="lp-enter">
                      {detail === "points" ? <Points sample={sample} /> : null}
                      {detail === "feedback" ? <Feedback sample={sample} /> : null}
                      {detail === "model" ? <ModelAnswer sample={sample} /> : null}
                    </div>
                  </TabPanel>
                </>
              )}

              <div className="mt-auto space-y-2 pt-8">
                <button
                  type="button"
                  onClick={toggleRewrite}
                  className="h-12 w-full cursor-pointer rounded-xl border border-rule bg-surface text-[15px] font-medium text-ink transition-colors hover:border-ink/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                >
                  {rewritten ? "Back to the first answer" : "See it rewritten for full marks"}
                </button>
                <Cta placement="demo_result" arrow className="w-full">
                  Mark your own answer
                </Cta>
                <button
                  type="button"
                  onClick={reset}
                  className="mx-auto flex min-h-11 cursor-pointer items-center gap-1.5 rounded px-3 text-[13.5px] font-medium text-ink-muted transition-colors hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
                >
                  <RotateCcw size={14} aria-hidden /> Start again
                </button>
              </div>
            </>
          ) : null}
        </div>
      </TabPanel>

      <p className="mx-auto mt-5 max-w-3xl text-[13px] leading-relaxed text-ink-muted sm:text-center">
        {sample.kind === "recorded"
          ? "Saved sample. This is a real BoardEdge evaluation of an answer our founder wrote, recorded earlier. The rewrite and its mark are ours. Nothing is being marked live."
          : "Prepared sample. The question and its marking scheme are from a real ICSE paper. We wrote the answers and marked them against that scheme in advance. Nothing is being marked live."}
      </p>
    </div>
  );
}
