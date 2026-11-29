// The single real evaluation the landing page shows (handoff §6).
//
// The record lives in `src/lib/data/act2-showcase.json`, the path §6 names, in
// the shipped `EvaluationOutput` shape field-for-field. This module is a typed
// view over it. The sample-marking demo (./demo.ts) is the only reader.
//
// Everything in that file is real: the extracted 2024 ICSE History & Civics
// question, the founder's own submitted answer, and the output a real
// evaluation returned against it (student_answers 31af6db8, evaluations
// fb64a4d0). It was regenerated straight from those rows rather than
// transcribed, so no examiner-facing string is a paraphrase. It is the
// founder's own answer rather than a student's because a real student's
// submission is theirs, not ours to publish.
//
// One reconstruction, stated plainly: that evaluation row predates the
// `marking_points[]` column, so it stored `points_hit`/`points_missed` with no
// `matched_text`. The quotes were therefore derived — each awarded point's
// matched_text is the verbatim sentence of the answer that satisfied it, and
// every anchor comes from `indexOf`, exactly as `resolveMarkingPointAnchors`
// computes it in route.ts. `scripts/validate-showcase.py` re-derives and
// re-checks all of it; run it before committing a change to the JSON.

import showcase from "@/lib/data/act2-showcase.json";
import type { MarkingPoint } from "@/lib/history";

export interface ShowcaseEvaluation {
  subject: string;
  board: string;
  year: number;
  question_number: string;
  question_text: string;
  student_answer_text: string;
  total_marks: number;
  marks_awarded: number;
  is_objective: boolean;
  marking_points: MarkingPoint[];
  conceptual_errors: string[];
  icse_style_issues: string[];
  unassessable_components: string[];
  model_answer: string;
  model_answer_source: "verified" | "ai_generated";
  examiner_feedback: string;
  improvement_tips: string[];
}

// The JSON's `status` and `model_answer_source` widen to `string` on import,
// so the assertion is narrowing a known-good literal set, not papering over an
// unverified shape — the validator is what actually checks those values.
export const SHOWCASE_EVAL = showcase as ShowcaseEvaluation;
