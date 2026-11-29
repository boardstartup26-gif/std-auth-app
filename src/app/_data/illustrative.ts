// Example figures for the landing page's product previews. None of this is
// student data or an average, and every preview that uses it says so.
//
// The figures obey the same rules as the product, so a preview can't show
// something the app wouldn't:
//   • lost marks are exact marks; causes are counts of slips, never marks
//     (src/lib/progress/leakage.ts);
//   • Fix List priority is the share of marks lost: High from 50%, Medium from
//     30% (FixListPanel.tsx);
//   • marks won back per week add up to the gains on the questions listed, and
//     the streak counts consecutive weeks with at least one
//     (src/lib/progress/gain.ts, streak.ts).
// Labels are the app's own, and chapter names are real ones from the corpus.

import { LEAK_REASON_LABELS, type LeakReason } from "@/lib/progress/types";

// ─── Leakage Map → Fix List → Weekly Board Plan ──────────────────────────────

export interface LeakProfile {
  id: string;
  subject: string;
  chapters: { name: string; lost: number; possible: number }[];
  /** Most frequent first. */
  reasons: { reason: LeakReason; count: number }[];
  /** The task the plan picks for the most frequent cause (board-plan/tasks.ts). */
  habit: { title: string; target: number };
  rewrite: { label: string; score: string };
}

export const LEAK_PROFILES: readonly LeakProfile[] = [
  {
    id: "physics",
    subject: "Physics",
    chapters: [
      { name: "Light", lost: 9, possible: 16 },
      { name: "Heat", lost: 4, possible: 12 },
      { name: "Sound", lost: 1, possible: 12 },
    ],
    reasons: [
      { reason: "point_missed", count: 6 },
      { reason: "point_partial", count: 3 },
      { reason: "conceptual", count: 2 },
      { reason: "presentation", count: 1 },
    ],
    habit: { title: "Score full marks on 2 written answers", target: 2 },
    rewrite: { label: "Physics 2024 · Q4(i)", score: "1/3" },
  },
  {
    id: "biology",
    subject: "Biology",
    chapters: [
      { name: "Human Anatomy", lost: 8, possible: 16 },
      { name: "Plant Physiology", lost: 5, possible: 14 },
      { name: "Pollution", lost: 1, possible: 10 },
    ],
    reasons: [
      { reason: "presentation", count: 7 },
      { reason: "point_missed", count: 4 },
      { reason: "conceptual", count: 1 },
    ],
    habit: { title: "Write 3 answers with no presentation slips", target: 3 },
    rewrite: { label: "Biology 2025 · Q6(iii)", score: "1/2" },
  },
  {
    id: "civics",
    subject: "Civics",
    chapters: [
      { name: "The Judiciary", lost: 6, possible: 12 },
      { name: "The Union Executive", lost: 5, possible: 15 },
      { name: "The Union Legislature", lost: 2, possible: 13 },
    ],
    reasons: [
      { reason: "conceptual", count: 5 },
      { reason: "point_missed", count: 4 },
      { reason: "presentation", count: 1 },
    ],
    habit: { title: "Redo 2 answers with a conceptual error", target: 2 },
    rewrite: { label: "History & Civics 2024 · Q4(i)", score: "2/3" },
  },
];

export const reasonLabel = (reason: LeakReason): string => LEAK_REASON_LABELS[reason];

export function priorityOf(share: number): "High" | "Medium" | "Low" {
  if (share >= 0.5) return "High";
  return share >= 0.3 ? "Medium" : "Low";
}

// ─── Reattempt Gain, streak and subject performance ──────────────────────────

/** One reattempt a week, so the weekly bars and the question list must agree. */
export const RECOVERY_WEEKS = [
  { label: "Biology 2025 · Q6(iii)", first: 1, best: 2, total: 2 },
  { label: "Geography 2024 · Q4(i)", first: 0, best: 2, total: 2 },
  { label: "History & Civics 2024 · Q4(i)", first: 2, best: 3, total: 3 },
  { label: "Physics 2024 · Q4(i)", first: 1, best: 3, total: 3 },
  { label: "Biology 2024 · Q8(iv)", first: 1, best: 2, total: 2 },
  { label: "Physics 2024 · Q9(i)", first: 1, best: 3, total: 3 },
] as const;

/** Percent of marks scored on the latest attempts, at the end of each week. */
export const SUBJECT_TREND = [
  { subject: "Biology", byWeek: [58, 60, 63, 64, 70, 72] },
  { subject: "Geography", byWeek: [54, 61, 62, 66, 67, 70] },
  { subject: "Physics", byWeek: [49, 50, 53, 59, 61, 67] },
] as const;
