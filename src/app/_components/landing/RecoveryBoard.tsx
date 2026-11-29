"use client";

// Features 7–9: Reattempt Gain, the Marks Recovered Streak and progress
// analytics, all driven by one slider over six example weeks. The total is
// the sum of the gains listed, and the streak counts weeks with a gain, as in
// the app (src/lib/progress/gain.ts, streak.ts).
//
// It opens on the final week, which is also what the server renders. The
// first time it scrolls into view it plays from week one, and touching the
// slider stops that.

import { useEffect, useRef, useState } from "react";
import { RECOVERY_WEEKS, SUBJECT_TREND } from "@/app/_data/illustrative";
import { EVENTS } from "@/lib/analytics/events";
import { track } from "@/lib/analytics/track";
import { RollingNumber, useInView, useReducedMotion } from "./motion";
import { IllustrativeNote } from "./parts";

const WEEKS = RECOVERY_WEEKS.length;
const GAINS = RECOVERY_WEEKS.map((w) => w.best - w.first);
const MAX_GAIN = Math.max(...GAINS);
const STEP_MS = 750;

export function RecoveryBoard() {
  // null = not touched and not played yet, shown as the final week.
  const [week, setWeek] = useState<number | null>(null);
  const [touched, setTouched] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const inView = useInView(root, { once: true, rootMargin: "0px 0px -35% 0px" });
  const reduced = useReducedMotion();
  const shown = week ?? WEEKS;
  const playing = inView && !touched && !reduced && week !== WEEKS;

  useEffect(() => {
    if (!playing) return;
    const timer = window.setTimeout(() => setWeek(week === null ? 1 : week + 1), week === null ? 0 : STEP_MS);
    return () => window.clearTimeout(timer);
  }, [playing, week]);

  function onSlide(next: number) {
    if (!touched) track(EVENTS.LANDING_FEATURE_USED, { section: "recover", feature: "week_slider" });
    setTouched(true);
    setWeek(next);
  }

  const recovered = GAINS.slice(0, shown).reduce((a, b) => a + b, 0);

  return (
    <div ref={root}>
      <div className="grid gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)] lg:gap-20">
        {/* ─── The climb ─────────────────────────────────────────────── */}
        <div>
          <p className="font-display text-[clamp(6rem,3rem+14vw,12rem)] font-medium leading-[0.85] tracking-[-0.05em] tabular-nums text-awarded">
            <RollingNumber value={recovered} prefix="+" />
          </p>
          <p className="mt-5 text-[17px] font-medium text-ink">marks won back on rewritten answers</p>

          <div className="mt-10">
            <label htmlFor="recovery-week" className="flex items-baseline justify-between text-[14.5px] text-ink-muted">
              Drag to change the week
              <span className="font-semibold tabular-nums text-ink">
                Week {shown} of {WEEKS}
              </span>
            </label>
            <input
              id="recovery-week"
              type="range"
              min={1}
              max={WEEKS}
              step={1}
              value={shown}
              aria-valuetext={`Week ${shown}: ${recovered} marks won back, ${shown}-week streak`}
              onChange={(e) => onSlide(Number(e.target.value))}
              className="lp-range mt-1"
            />
            <div className="mt-2 grid h-24 grid-cols-6 items-end gap-2 border-b border-rule" aria-hidden>
              {GAINS.map((g, i) => (
                <div key={i} className="flex h-full items-end">
                  <div
                    className={`w-full origin-bottom rounded-t-md transition-[transform,background-color] duration-500 ease-editorial ${
                      i < shown ? "scale-y-100 bg-awarded" : "scale-y-[0.08] bg-rule"
                    }`}
                    style={{ height: `${(g / MAX_GAIN) * 100}%` }}
                  />
                </div>
              ))}
            </div>
          </div>
          <div className="mt-5">
            <IllustrativeNote>
              Example student with illustrative figures. This isn’t an average, and we don’t promise results.
            </IllustrativeNote>
          </div>
        </div>

        {/* ─── What makes it up ──────────────────────────────────────── */}
        <div className="divide-y divide-rule border-y border-rule">
          <div className="py-8 first:pt-7">
            <h4 className="lp-h3">Reattempt Gain</h4>
            <p className="mt-2 text-[15px] leading-relaxed text-ink-muted">
              Compare your first mark with your best mark since, and see how far each answer has come.
            </p>
            <ul className="mt-5">
              {RECOVERY_WEEKS.map((w, i) => (
                <li
                  key={w.label}
                  className={`grid grid-cols-[minmax(0,1fr)_auto_2.5rem] items-center gap-x-4 py-1.5 text-[14.5px] transition-opacity duration-500 ${
                    i < shown ? "" : "opacity-30"
                  }`}
                >
                  <span className="text-ink">{w.label}</span>
                  <span className="tabular-nums text-ink-muted">
                    {i < shown ? `${w.first} → ${w.best} of ${w.total}` : `${w.first} of ${w.total}`}
                  </span>
                  <span className="text-right font-semibold tabular-nums text-awarded">
                    {i < shown ? `+${w.best - w.first}` : ""}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <div className="grid gap-x-8 gap-y-5 py-8 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
            <div>
              <h4 className="lp-h3">Marks Recovered Streak</h4>
              <p className="mt-2 text-[15px] leading-relaxed text-ink-muted">
                Win back at least one mark a week to keep your streak. Just logging in doesn’t count.
              </p>
            </div>
            <div>
              <p className="text-[15px] font-semibold tabular-nums text-ink sm:text-right">
                {shown} {shown === 1 ? "week" : "weeks"} in a row
              </p>
              <div className="mt-2.5 flex gap-1.5" aria-hidden>
                {GAINS.map((_, i) => (
                  <span
                    key={i}
                    className={`h-7 w-7 rounded-full border-2 transition-colors duration-500 ${
                      i < shown ? "border-awarded bg-awarded" : "border-rule"
                    }`}
                  />
                ))}
              </div>
            </div>
          </div>

          <div className="py-8 last:pb-7">
            <h4 className="lp-h3">Progress Analytics</h4>
            <p className="mt-2 text-[15px] leading-relaxed text-ink-muted">
              See how each subject is going, based on your latest attempt at every question.
            </p>
            <ul className="mt-5 space-y-4">
              {SUBJECT_TREND.map((s) => {
                const pct = s.byWeek[shown - 1];
                return (
                  <li
                    key={s.subject}
                    className="grid grid-cols-[6rem_minmax(0,1fr)_3rem] items-center gap-x-4 text-[14.5px]"
                  >
                    <span className="font-medium text-ink">{s.subject}</span>
                    <span className="h-2.5 overflow-hidden rounded-full bg-rule" aria-hidden>
                      <span
                        className="block h-full origin-left rounded-full bg-accent transition-transform duration-500 ease-editorial"
                        style={{ transform: `scaleX(${pct / 100})` }}
                      />
                    </span>
                    <span className="text-right font-semibold tabular-nums text-ink">{pct}%</span>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
