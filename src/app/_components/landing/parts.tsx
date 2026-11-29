// Small presentational pieces shared by the landing sections. No state, so
// they render in both server and client components.

import type { AnswerRun } from "@/app/_data/demo";

export const eyebrow = "text-[12.5px] font-semibold text-accent";
export const lead = "text-[17px] leading-relaxed text-ink-muted sm:text-lg";
export const container = "mx-auto w-full max-w-7xl px-5 sm:px-8 lg:px-12";

/** "ICSE Biology · 2025 · Q6(iii) · 2 marks" */
export function QuestionTag({
  subject,
  year,
  questionNumber,
  total,
}: {
  subject: string;
  year: number;
  questionNumber: string;
  total: number;
}) {
  return (
    <p className="text-[12.5px] font-medium tabular-nums text-ink-muted">
      ICSE {subject} · {year} · Q{questionNumber} · {total} marks
    </p>
  );
}

/** The circled mark an examiner writes at the top of a script. */
export function ScoreRing({
  awarded,
  total,
  delay = 0,
  size = "md",
}: {
  awarded: number;
  total: number;
  delay?: number;
  size?: "md" | "lg";
}) {
  const full = awarded === total;
  return (
    <span
      className={`lp-stamp relative grid shrink-0 -rotate-6 place-items-center ${
        size === "lg" ? "h-24 w-24 text-[2rem]" : "h-16 w-16 text-xl"
      } ${full ? "text-awarded" : "text-accent"}`}
      style={{ "--d": `${delay}ms` } as React.CSSProperties}
    >
      <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full" fill="none" aria-hidden>
        <path
          className="lp-pen"
          style={{ "--d": `${delay + 150}ms` } as React.CSSProperties}
          pathLength={1}
          d="M71 12 C48 2 16 12 8 42 C1 72 26 95 54 93 C82 91 98 66 92 41 C87 20 66 6 44 9"
          stroke="currentColor"
          strokeWidth={size === "lg" ? 3 : 4}
          strokeLinecap="round"
        />
      </svg>
      <span className="font-display font-semibold tabular-nums">
        {awarded}/{total}
        <span className="sr-only"> marks</span>
      </span>
    </span>
  );
}

/** An answer with its quoted phrases highlighted, in the order given. */
export function MarkedAnswer({
  runs,
  toneOf,
  stagger = 450,
}: {
  runs: AnswerRun[];
  toneOf: (mark: number) => "awarded" | "missed";
  stagger?: number;
}) {
  return (
    <>
      {runs.map((run, i) =>
        run.mark === null ? (
          <span key={i}>{run.text}</span>
        ) : (
          <mark
            key={i}
            className="lp-mark"
            data-tone={toneOf(run.mark)}
            style={{ "--d": `${200 + run.mark * stagger}ms` } as React.CSSProperties}
          >
            {run.text}
          </mark>
        ),
      )}
    </>
  );
}

/** Labels a preview whose figures are made up. */
export function IllustrativeNote({ children = "Illustrative data" }: { children?: React.ReactNode }) {
  return (
    <p className="text-[12.5px] leading-relaxed text-ink-muted">
      {children}
    </p>
  );
}

/** Shown beside a feature that is built but switched off (see LIVE in _data/landing.ts). */
export function StatusPill({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-flex shrink-0 items-center rounded-full border border-rule bg-bg px-2.5 py-0.5 text-[12px] font-medium text-ink-muted">
      {children}
    </span>
  );
}
