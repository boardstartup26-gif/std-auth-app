"use client";

// Features 4–6, shown as the chain they are in the product: the Leakage Map
// finds the weak chapters, the Fix List builds practice from them, and the
// Weekly Board Plan schedules it. Changing subject changes all three.
//
// Units match the app: marks for where, counts of slips for why. Plan tasks
// tick off only when answers are submitted, never by hand, so the preview's
// one control is "Submit a practice answer".

import { useId, useState } from "react";
import { Check } from "lucide-react";
import { LEAK_PROFILES, priorityOf, reasonLabel, type LeakProfile } from "@/app/_data/illustrative";
import { EVENTS } from "@/lib/analytics/events";
import { track } from "@/lib/analytics/track";
import { LENGTH_PRESETS } from "@/lib/practice-sets/constants";
import { RollingNumber } from "./motion";
import { IllustrativeNote } from "./parts";
import { TabList, TabPanel, pillList, pillTab } from "./Tabs";

const RING_R = 52;
const RING_C = 2 * Math.PI * RING_R;
/** Tints of the accent, strongest for the most frequent cause, as in the app. */
const TINTS = [1, 0.62, 0.38, 0.2];

const PRIORITY_CLASS = {
  High: "bg-accent-subtle text-accent",
  Medium: "bg-withheld-subtle text-ink",
  Low: "bg-awarded-subtle text-awarded",
} as const;

const cell = "bg-surface p-5 sm:p-7";

// ─── Leakage Map ─────────────────────────────────────────────────────────────

function LeakageMap({ profile }: { profile: LeakProfile }) {
  const [picked, setPicked] = useState(0);
  const lost = profile.chapters.reduce((s, c) => s + c.lost, 0);
  const possible = profile.chapters.reduce((s, c) => s + c.possible, 0);
  const slips = profile.reasons.reduce((s, r) => s + r.count, 0);
  const starts = profile.reasons.map(
    (_, i) => (profile.reasons.slice(0, i).reduce((s, r) => s + r.count, 0) / slips) * RING_C,
  );
  const reason = profile.reasons[picked];

  return (
    <div className="grid gap-8 md:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] md:gap-12">
      <div>
        <p className="text-[14px] font-semibold text-ink">Why you’re losing marks</p>
        <div className="mt-5 flex flex-col items-center gap-6 sm:flex-row">
          <div className="relative h-44 w-44 shrink-0">
            <svg viewBox="0 0 140 140" className="h-full w-full -rotate-90" aria-hidden>
              <circle cx="70" cy="70" r={RING_R} fill="none" stroke="var(--rule)" strokeWidth="18" />
              {profile.reasons.map((r, i) => (
                <circle
                  key={r.reason}
                  cx="70"
                  cy="70"
                  r={RING_R}
                  fill="none"
                  stroke="var(--accent)"
                  strokeOpacity={TINTS[i]}
                  strokeWidth={picked === i ? 25 : 18}
                  strokeDasharray={`${(r.count / slips) * RING_C - 2} ${RING_C}`}
                  strokeDashoffset={-starts[i]}
                  className="transition-[stroke-width] duration-300 ease-editorial"
                />
              ))}
            </svg>
            <div className="absolute inset-0 grid place-content-center text-center">
              <p className="font-display text-4xl font-semibold tabular-nums leading-none text-ink">
                <RollingNumber value={Math.round((lost / possible) * 100)} />%
              </p>
              <p className="mt-1 text-[12.5px] text-ink-muted">of marks lost</p>
            </div>
          </div>
          <div className="flex w-full min-w-0 flex-col" role="group" aria-label="Types of mistake">
            {profile.reasons.map((r, i) => (
              <button
                key={r.reason}
                type="button"
                aria-pressed={picked === i}
                onClick={() => {
                  setPicked(i);
                  track(EVENTS.LANDING_FEATURE_USED, { section: "diagnose", feature: `reason_${r.reason}` });
                }}
                className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-3 text-left text-[14px] transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent ${
                  picked === i ? "bg-accent-subtle font-medium text-ink" : "text-ink-muted hover:text-ink"
                }`}
              >
                <span
                  aria-hidden
                  className="h-3 w-3 shrink-0 rounded-sm"
                  style={{ background: `color-mix(in srgb, var(--accent) ${TINTS[i] * 100}%, transparent)` }}
                />
                <span className="min-w-0 flex-1">{reasonLabel(r.reason)}</span>
                <span className="tabular-nums">{r.count}</span>
              </button>
            ))}
          </div>
        </div>
        <p className="mt-5 text-[13.5px] leading-relaxed text-ink-muted" aria-live="polite">
          <span className="font-medium text-ink">{reasonLabel(reason.reason)}</span>: {reason.count} of the {slips} mistakes
          found.
        </p>
      </div>

      <div>
        <p className="text-[14px] font-semibold text-ink">Where you’re losing marks</p>
        <ul className="mt-5 space-y-6">
          {profile.chapters.map((c, i) => {
            const pct = Math.round((c.lost / c.possible) * 100);
            return (
              <li key={c.name}>
                <div className="flex items-baseline justify-between gap-4 text-[14.5px]">
                  <span className="font-medium text-ink">{c.name}</span>
                  <span className="shrink-0 tabular-nums text-ink-muted">
                    −{c.lost} of {c.possible}
                  </span>
                </div>
                <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-rule" aria-hidden>
                  <div className="h-full" style={{ width: `${pct}%` }}>
                    <div
                      className="lp-fill lp-grow-x h-full rounded-full bg-accent"
                      style={{ "--i": i } as React.CSSProperties}
                    />
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

// ─── Fix List ────────────────────────────────────────────────────────────────

// A Fix List is a Quick-length paper (buildFixList in practice-paper/actions.ts).
const FIX_LIST_SIZE = Object.values(LENGTH_PRESETS.quick).reduce((a, b) => a + b, 0);

function FixList({ weak }: { weak: LeakProfile["chapters"] }) {
  return (
    <>
      <ol className="mt-6 space-y-3">
        {weak.map((c, i) => {
          const priority = priorityOf(c.lost / c.possible);
          return (
            <li
              key={c.name}
              className="lp-enter flex items-center gap-3 rounded-xl border border-rule px-4 py-3.5"
              style={{ "--i": i } as React.CSSProperties}
            >
              <span className="min-w-0 flex-1">
                <span className="block text-[14.5px] font-medium text-ink">{c.name}</span>
                <span className="mt-0.5 block text-[13px] tabular-nums text-ink-muted">{c.lost} marks lost</span>
              </span>
              <span className={`rounded-full px-2.5 py-1 text-[12.5px] font-semibold ${PRIORITY_CLASS[priority]}`}>
                {priority}
              </span>
            </li>
          );
        })}
      </ol>
      <p className="mt-5 text-[13.5px] leading-relaxed text-ink-muted">
        You get up to {FIX_LIST_SIZE} questions from these chapters. Any you’ve already got full marks on are left out.
      </p>
    </>
  );
}

// ─── Weekly Board Plan ───────────────────────────────────────────────────────

function BoardPlan({ profile, weak }: { profile: LeakProfile; weak: LeakProfile["chapters"] }) {
  const [submitted, setSubmitted] = useState(0);
  const planId = useId();

  const tasks = [
    { title: `Rewrite ${profile.rewrite.label}`, detail: `You scored ${profile.rewrite.score}`, target: 1 },
    { title: `Practise ${weak.map((c) => c.name).join(" and ")}`, detail: "Your weakest chapters", target: 3 },
    { title: profile.habit.title, detail: "Aimed at your most common mistake", target: profile.habit.target },
  ];
  // Sample answers fill the tasks in order, to keep the preview readable.
  const needed = tasks.reduce((s, t) => s + t.target, 0);
  const progress = tasks.map((t, i) => {
    const before = tasks.slice(0, i).reduce((s, x) => s + x.target, 0);
    return Math.max(0, Math.min(t.target, submitted - before));
  });
  const finished = submitted >= needed;
  const doneCount = tasks.filter((t, i) => progress[i] === t.target).length;

  return (
    <>
      <ol className="mt-6 divide-y divide-rule" id={planId}>
        {tasks.map((t, i) => {
          const done = progress[i] === t.target;
          return (
            <li key={t.title} className="flex gap-3 py-3.5 first:pt-0">
              <span
                aria-hidden
                className={`mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full border text-[12.5px] tabular-nums transition-colors duration-300 ${
                  done ? "border-awarded bg-awarded-subtle text-awarded" : "border-rule text-ink-muted"
                }`}
              >
                {done ? <Check size={14} strokeWidth={3} /> : i + 1}
              </span>
              <span className="min-w-0 flex-1">
                <span className={`block text-[14.5px] font-medium ${done ? "text-ink-muted" : "text-ink"}`}>
                  {t.title}
                </span>
                <span className="mt-0.5 block text-[13px] text-ink-muted">{t.detail}</span>
              </span>
              <span className="text-[13.5px] font-semibold tabular-nums text-ink">
                {progress[i]}/{t.target}
              </span>
            </li>
          );
        })}
      </ol>
      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
        <button
          type="button"
          aria-controls={planId}
          onClick={() => {
            if (submitted === 0) track(EVENTS.LANDING_FEATURE_USED, { section: "diagnose", feature: "plan_submit" });
            setSubmitted(finished ? 0 : submitted + 1);
          }}
          className="h-11 cursor-pointer rounded-xl border border-accent px-4 text-[14px] font-semibold text-accent transition-colors hover:bg-accent-subtle focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          {finished ? "Start the week again" : "Submit a practice answer"}
        </button>
        <p className="text-[13.5px] tabular-nums text-ink-muted" role="status">
          {doneCount} of {tasks.length} tasks done
        </p>
      </div>
    </>
  );
}

// ─── Section ─────────────────────────────────────────────────────────────────

export function LeakLab() {
  const [id, setId] = useState(LEAK_PROFILES[0].id);
  const profile = LEAK_PROFILES.find((p) => p.id === id) ?? LEAK_PROFILES[0];
  // Same rule as the app's Fix List: the weakest chapters, worst first.
  const weak = profile.chapters
    .filter((c) => priorityOf(c.lost / c.possible) !== "Low")
    .sort((a, b) => b.lost / b.possible - a.lost / a.possible);

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <TabList
          base="leak"
          label="Choose a subject"
          items={LEAK_PROFILES.map((p) => ({ id: p.id, content: p.subject }))}
          value={id}
          onSelect={(next) => {
            setId(next);
            track(EVENTS.LANDING_FEATURE_USED, { section: "diagnose", feature: `subject_${next}` });
          }}
          className={pillList}
          tabClassName={pillTab}
        />
        <IllustrativeNote>Illustrative data. Yours comes from your own marked answers.</IllustrativeNote>
      </div>

      {/* One sheet with hairline divisions rather than three cards: each part
          feeds the next. */}
      <TabPanel base="leak" active={id} className="mt-5">
        <div data-rise="" className="lp-frame grid gap-px overflow-hidden bg-rule! lg:grid-cols-2">
          <div className={`${cell} lg:col-span-2 lg:p-10`}>
            <h4 className="lp-h3">Marks Leakage Map</h4>
            <p className="mb-8 mt-2 max-w-[60ch] text-[15px] leading-relaxed text-ink-muted">
              Find out where you’re losing marks and why, so you know what to revise first.
            </p>
            <LeakageMap key={id} profile={profile} />
          </div>
          <div className={`${cell} lg:p-10`}>
            <h4 className="lp-h3">Personalised Fix List</h4>
            <p className="mt-2 text-[15px] leading-relaxed text-ink-muted">
              Start with the chapters costing you most. One tap builds a short set of real past-paper questions.
            </p>
            <FixList key={id} weak={weak} />
          </div>
          <div className={`${cell} lg:p-10`}>
            <h4 className="lp-h3">Weekly Board Plan</h4>
            <p className="mt-2 text-[15px] leading-relaxed text-ink-muted">
              Get three clear tasks every Monday. They tick themselves off as you submit answers.
            </p>
            <BoardPlan key={id} profile={profile} weak={weak} />
          </div>
        </div>
      </TabPanel>
    </div>
  );
}
