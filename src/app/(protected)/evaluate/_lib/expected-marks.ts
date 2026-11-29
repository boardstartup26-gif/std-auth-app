// Expected marks: before a written answer is marked, the student says what
// they think it will get, and the result shows how close they were. Pure.
//
// The expectation never leaves the browser. It isn't part of any evaluate
// request, so it can't influence the grade, and it isn't saved. Analytics
// records only that a mark or "Not sure" was chosen, never which mark
// (EVENTS.EXPECTED_MARKS_CHOSEN). Storing it would need a migration and a
// privacy policy change first.

import { formatMarks } from "./feedback";

/** A mark, or "unsure" when the student would rather not say. */
export type ExpectedMarks = number | "unsure";

/**
 * Whole marks from 0 up to the question's total. A fractional total (1.5) is
 * added as the last option so full marks can always be chosen. Empty when the
 * total isn't known, in which case the question isn't asked.
 */
export function markOptions(total: number | null): number[] {
  if (total === null || !(total > 0)) return [];
  const whole = Array.from({ length: Math.floor(total) + 1 }, (_, n) => n);
  return Number.isInteger(total) ? whole : [...whole, total];
}

export interface ExpectedComparison {
  headline: string;
  note: string;
}

const marks = (n: number) => `${formatMarks(n)} ${n === 1 ? "mark" : "marks"}`;

/** What the result says about the expectation, or null when there's nothing to compare. */
export function compareExpected(
  expected: ExpectedMarks | null,
  awarded: number,
  total: number,
): ExpectedComparison | null {
  if (expected === null || expected === "unsure") return null;

  const gap = Math.round((expected - awarded) * 100) / 100;
  const full = awarded >= total;

  if (gap === 0) {
    return {
      headline: `You expected ${formatMarks(expected)}. You were spot on.`,
      note: full
        ? "You knew this answer covered everything."
        : "You judged this answer well. Now see which points would earn the rest.",
    };
  }
  if (gap > 0) {
    return {
      headline: `You expected ${formatMarks(expected)}. You got ${marks(gap)} less.`,
      note: "Compare your answer with the feedback below to find the marks you thought you had.",
    };
  }
  return {
    headline: `You expected ${formatMarks(expected)}. You got ${marks(-gap)} more.`,
    note: full
      ? "Your answer was stronger than you thought."
      : "Your answer was stronger than you thought. See which points would earn the rest.",
  };
}
