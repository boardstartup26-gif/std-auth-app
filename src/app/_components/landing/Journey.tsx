"use client";

// The learning cycle, followed through one question. On wide screens the
// answer stays pinned on the left and changes as each step is scrolled to.
// On phones each step shows its own result line instead, because a pinned
// panel would use up half the screen.
//
// Every step is ordinary text in the server HTML. Scrolling only changes
// which one is highlighted.

import { useEffect, useRef, useState } from "react";
import { DEMO_SAMPLES } from "@/app/_data/demo";
import { QuestionTag, ScoreRing } from "./parts";

const sample = DEMO_SAMPLES[0];

const STEPS = [
  {
    title: "Practise",
    body: "Choose a real past-paper question and write your answer.",
    result: "Your first answer is in",
  },
  {
    title: "Evaluate",
    body: "Get it marked against that question’s official scheme.",
    result: `${sample.awarded} of ${sample.total} marks`,
  },
  {
    title: "Identify mistakes",
    body: "See exactly what cost you the mark. Here, the tube needed its proper name.",
    result: `Missing: ${sample.missingTerms[0]}`,
  },
  {
    title: "Improve",
    body: "Compare your answer with the model answer, then practise your weak chapters with a Fix List.",
    result: "You know what to change",
  },
  {
    title: "Reattempt",
    body: "Try the question again without looking. BoardEdge reminds you after about one, three and seven days.",
    result: `${sample.total} of ${sample.total} marks`,
  },
  {
    title: "Track progress",
    body: "The mark you won back counts towards your gain and your streak. Then choose what to fix next.",
    result: "+1 mark won back",
  },
];

const REATTEMPT = 4;

function ScriptCard({ step }: { step: number }) {
  const rewritten = step >= REATTEMPT;
  const [before, after] = sample.answer.split("a tube");
  const [newBefore, newAfter] = sample.rewrite.answer.split("the Eustachian tube");

  return (
    <div className="lp-frame p-8">
      <div className="flex min-h-16 items-start justify-between gap-4">
        <div>
          <QuestionTag {...sample} />
          <p className="mt-1 text-[14px] text-ink-muted">{rewritten ? "Second attempt" : "First attempt"}</p>
        </div>
        {step >= 1 ? (
          <ScoreRing
            key={rewritten ? "second" : "first"}
            awarded={rewritten ? sample.total : sample.awarded}
            total={sample.total}
            delay={100}
          />
        ) : null}
      </div>
      <div className="lp-script mt-5 min-h-[10rem] border-l-2 border-accent/50 pl-5">
        {rewritten ? (
          <p key="second" className="lp-hand lp-enter text-lg text-ink">
            {newBefore}
            <mark className="lp-mark" data-tone="awarded" style={{ "--d": "500ms" } as React.CSSProperties}>
              the Eustachian tube
            </mark>
            {newAfter}
          </p>
        ) : (
          <p className="lp-hand text-lg text-ink">
            {before}
            {step >= 2 ? (
              <mark className="lp-mark" data-tone="missed">
                a tube
              </mark>
            ) : (
              "a tube"
            )}
            {after}
          </p>
        )}
      </div>
      <p
        key={step}
        className={`lp-enter mt-6 border-t border-rule pt-5 font-display text-2xl font-semibold tracking-[-0.01em] ${
          rewritten ? "text-awarded" : step >= 1 ? "text-accent" : "text-ink"
        }`}
      >
        {STEPS[step].result}
      </p>
    </div>
  );
}

export function Journey() {
  const [active, setActive] = useState(0);
  const list = useRef<HTMLOListElement>(null);

  useEffect(() => {
    const items = list.current?.querySelectorAll<HTMLElement>("[data-step]");
    if (!items?.length) return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) setActive(Number((e.target as HTMLElement).dataset.step));
        }
      },
      // A thin line just above the middle: the step crossing it is current.
      { rootMargin: "-45% 0px -54% 0px" },
    );
    items.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);

  return (
    <div className="grid gap-x-20 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="hidden lg:block">
        {/* Repeats what the steps say, so it's hidden from screen readers. */}
        <div className="sticky top-[calc(50vh-14rem)]" aria-hidden>
          <ScriptCard step={active} />
          <p className="mt-5 text-[12.5px] text-ink-muted">Prepared sample, using a real 2025 question.</p>
        </div>
      </div>

      <ol ref={list} className="relative">
        {/* The line is drawn as far as the current step. */}
        <span aria-hidden className="absolute bottom-10 left-[1.1875rem] top-6 w-0.5 bg-rule">
          <span
            className="block h-full w-full origin-top bg-accent transition-transform duration-500 ease-editorial"
            style={{ transform: `scaleY(${active / (STEPS.length - 1)})` }}
          />
        </span>
        {STEPS.map((s, i) => {
          const reached = i <= active;
          return (
            <li
              key={s.title}
              data-step={i}
              aria-current={i === active ? "step" : undefined}
              className="relative grid grid-cols-[2.5rem_minmax(0,1fr)] gap-x-5 pb-12 last:pb-0 sm:gap-x-7 lg:min-h-[15rem] lg:last:min-h-[12rem]"
            >
              <span
                aria-hidden
                className={`z-10 grid h-10 w-10 place-items-center rounded-full border-2 bg-bg font-display text-lg font-semibold tabular-nums transition-colors duration-500 ${
                  reached ? "border-accent text-accent" : "border-rule text-ink-muted"
                }`}
              >
                {i + 1}
              </span>
              <div>
                <h3 className="lp-h3 pt-0.5">{s.title}</h3>
                <p className="mt-2 max-w-[42ch] text-[16px] leading-relaxed text-ink-muted">{s.body}</p>
                <p
                  className={`mt-3 text-[15px] font-semibold lg:hidden ${i >= REATTEMPT ? "text-awarded" : "text-accent"}`}
                >
                  {s.result}
                </p>
              </div>
            </li>
          );
        })}
      </ol>
      <p className="mt-8 text-[12.5px] text-ink-muted lg:hidden">Prepared sample, using a real 2025 question.</p>
    </div>
  );
}
