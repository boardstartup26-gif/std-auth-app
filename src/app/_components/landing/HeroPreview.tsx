"use client";

// The hero's product preview: the whole loop in four tabs. It plays through
// once, then rests on the marked answer. Choosing a tab stops it, and the
// button pauses or replays it (WCAG 2.2.2). It doesn't play under reduced
// motion or while off screen.
//
// The first tab is server-rendered, so the product is visible before any
// JavaScript arrives.

import { useEffect, useRef, useState } from "react";
import { Check, Pause, Play } from "lucide-react";
import { DEMO_SAMPLES, markRuns } from "@/app/_data/demo";
import { LEAK_PROFILES, RECOVERY_WEEKS, priorityOf } from "@/app/_data/illustrative";
import { EVENTS } from "@/lib/analytics/events";
import { track } from "@/lib/analytics/track";
import { useInView, useReducedMotion } from "./motion";
import { MarkedAnswer, QuestionTag, ScoreRing } from "./parts";
import { TabList, TabPanel } from "./Tabs";

const STEPS = ["mark", "find", "fix", "track"] as const;
type Step = (typeof STEPS)[number];
const STEP_MS = 4200;

const LABELS: Record<Step, string> = { mark: "Mark", find: "Find", fix: "Fix", track: "Track" };

const TAB_ITEMS = STEPS.map((id) => ({ id, content: LABELS[id] }));

const sample = DEMO_SAMPLES[0];
const runs = markRuns(sample.answer, sample.points.map((p) => p.quote));
const profile = LEAK_PROFILES[0];

const panelTitle = "font-display text-xl font-semibold tracking-[-0.01em] text-ink";

function MarkPanel() {
  return (
    <>
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <QuestionTag {...sample} />
          <p className="mt-2 text-[14.5px] font-semibold leading-snug text-ink">{sample.question}</p>
        </div>
        <ScoreRing awarded={sample.awarded} total={sample.total} delay={1300} />
      </div>
      <div className="lp-script mt-4 border-l-2 border-accent/50 pl-4">
        <p className="lp-hand text-[16.5px] text-ink">
          <MarkedAnswer runs={runs} toneOf={(m) => sample.points[m].status} />
        </p>
      </div>
      <p
        className="lp-enter mt-5 rounded-xl bg-accent-subtle px-4 py-3 text-[13.5px] leading-snug text-ink"
        style={{ "--i": 16 } as React.CSSProperties}
      >
        <span className="font-semibold text-accent">Keyword missing:</span> Eustachian tube. Naming it earns the second mark.
      </p>
    </>
  );
}

function FindPanel() {
  const lost = profile.chapters.reduce((s, c) => s + c.lost, 0);
  const possible = profile.chapters.reduce((s, c) => s + c.possible, 0);
  return (
    <>
      <p className={panelTitle}>Leakage Map</p>
      <p className="mt-1 text-[13.5px] text-ink-muted">
        {profile.subject}: {lost} of {possible} marks lost. Most of them are in one chapter.
      </p>
      <ul className="mt-7 space-y-6">
        {profile.chapters.map((c, i) => {
          const pct = Math.round((c.lost / c.possible) * 100);
          return (
            <li key={c.name}>
              <div className="flex items-baseline justify-between text-[14.5px]">
                <span className="font-medium text-ink">{c.name}</span>
                <span className="font-semibold tabular-nums text-accent">−{c.lost} marks</span>
              </div>
              <div className="mt-2 h-3 overflow-hidden rounded-full bg-rule">
                <div className="h-full" style={{ width: `${pct}%` }}>
                  <div
                    className="lp-grow-x h-full rounded-full bg-accent"
                    style={{ "--i": i + 1 } as React.CSSProperties}
                  />
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}

function FixPanel() {
  const weak = profile.chapters.filter((c) => priorityOf(c.lost / c.possible) !== "Low").map((c) => c.name);
  const tasks = [
    { title: `Rewrite ${profile.rewrite.label}`, done: true },
    { title: `Practise ${weak.join(" and ")}`, done: false },
    { title: profile.habit.title, done: false },
  ];
  return (
    <>
      <p className={panelTitle}>Weekly Board Plan</p>
      <p className="mt-1 text-[13.5px] text-ink-muted">Three tasks, picked from the marks you’re losing.</p>
      <ol className="mt-5 divide-y divide-rule">
        {tasks.map((t, i) => (
          <li
            key={t.title}
            className="lp-enter flex items-center gap-3.5 py-4"
            style={{ "--i": i * 2 } as React.CSSProperties}
          >
            <span
              className={`grid h-7 w-7 shrink-0 place-items-center rounded-full border text-[13px] tabular-nums ${
                t.done ? "border-awarded bg-awarded-subtle text-awarded" : "border-rule text-ink-muted"
              }`}
            >
              {t.done ? <Check size={15} strokeWidth={2.75} aria-hidden /> : i + 1}
            </span>
            <span className={`text-[14.5px] font-medium ${t.done ? "text-ink-muted" : "text-ink"}`}>
              {t.title}
              {t.done ? <span className="sr-only"> (done)</span> : null}
            </span>
          </li>
        ))}
      </ol>
    </>
  );
}

function TrackPanel() {
  const gains = RECOVERY_WEEKS.map((w) => w.best - w.first);
  const total = gains.reduce((a, b) => a + b, 0);
  const max = Math.max(...gains);
  return (
    <>
      <div className="flex items-end justify-between gap-4">
        <div>
          <p className={panelTitle}>Marks won back</p>
          <p className="mt-1 text-[13.5px] text-ink-muted">By rewriting answers that fell short.</p>
        </div>
        <p className="font-display text-5xl font-semibold tabular-nums leading-none text-awarded">+{total}</p>
      </div>
      <div className="mt-7 grid h-40 grid-cols-6 items-end gap-2.5 border-b border-rule" aria-hidden>
        {gains.map((g, i) => (
          <div
            key={i}
            className="lp-grow-y rounded-t-lg bg-awarded"
            style={{ height: `${(g / max) * 100}%`, animationDelay: `${i * 110}ms` }}
          />
        ))}
      </div>
      <p className="mt-4 text-[14.5px] text-ink">
        <span className="font-semibold">{gains.length}-week streak.</span>{" "}
        <span className="text-ink-muted">Win back a mark each week to keep it going.</span>
      </p>
    </>
  );
}

const PANELS: Record<Step, () => React.ReactNode> = {
  mark: MarkPanel,
  find: FindPanel,
  fix: FixPanel,
  track: TrackPanel,
};

export function HeroPreview() {
  const [step, setStep] = useState<Step>("mark");
  const [playing, setPlaying] = useState(true);
  const root = useRef<HTMLDivElement>(null);
  const inView = useInView(root, { rootMargin: "0px 0px -30% 0px" });
  const reduced = useReducedMotion();
  const running = playing && inView && !reduced;

  useEffect(() => {
    if (!running) return;
    const timer = window.setTimeout(() => {
      const next = STEPS[STEPS.indexOf(step) + 1];
      if (!next) setPlaying(false);
      setStep(next ?? STEPS[0]);
    }, STEP_MS);
    return () => window.clearTimeout(timer);
  }, [running, step]);

  function choose(id: Step) {
    setPlaying(false);
    setStep(id);
    track(EVENTS.LANDING_FEATURE_USED, { section: "hero", feature: id });
  }

  const Panel = PANELS[step];

  return (
    <div ref={root} className="lp-frame overflow-hidden">
      <TabList
        base="hero"
        label="What BoardEdge does"
        items={TAB_ITEMS}
        value={step}
        onSelect={choose}
        className="grid grid-cols-4 border-b border-rule bg-bg"
        tabClassName={(selected) =>
          `min-h-12 border-b-2 text-sm font-semibold transition-colors -outline-offset-4! ${
            selected ? "border-accent bg-surface text-ink" : "border-transparent text-ink-muted hover:text-ink"
          }`
        }
      />

      {/* A fixed floor, so changing tabs never moves the page. The panel is
          keyed to replay its entrance each time it is shown. */}
      <TabPanel base="hero" active={step} className="min-h-[25.5rem] p-5 sm:min-h-[22.5rem] sm:p-7">
        <div key={step}>
          <Panel />
        </div>
      </TabPanel>

      <div className="flex min-h-11 items-center justify-between border-t border-rule px-5 sm:px-7">
        <p className="text-[12.5px] text-ink-muted">Sample answer and figures</p>
        {reduced ? null : (
          <button
            type="button"
            onClick={() => setPlaying((p) => !p)}
            aria-label={playing ? "Pause the preview" : "Play the preview"}
            className="-mr-3 grid h-11 w-11 cursor-pointer place-items-center rounded-full text-ink-muted transition-colors hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-accent"
          >
            {playing ? <Pause size={15} aria-hidden /> : <Play size={15} aria-hidden />}
          </button>
        )}
      </div>
    </div>
  );
}
