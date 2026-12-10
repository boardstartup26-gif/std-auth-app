// src/lib/evaluation/grading.ts
//
// The grading pieces shared by the typed-answer route (src/app/api/evaluate),
// the handwritten-answer routes (src/app/api/evaluate/handwritten) and the
// practice-paper marker (src/lib/practice-sets/mark.ts). Moved
// here verbatim from the typed route so both paths build the same prompt,
// validate the same schema, reserve credits the same way and persist the same
// rows. A route file can only export HTTP handlers, so shared code can't live
// there.
//
// Server-only.

import { z } from "zod";
import { after } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { getWeeklyLimit } from "@/lib/credits";
import { recordWrittenAnswerForReferral } from "@/lib/referrals/service";
import { resolveSubjectKey } from "@/lib/prompts/examiner-prompt";

// ─── Types ───────────────────────────────────────────────────────────────────

export interface MarkingScheme {
  scheme_text: string;
  total_marks: number;
  key_points: string[] | Record<string, unknown>;
  model_answer: string | null;
  model_answer_verified: boolean;
  accepted_alternatives: string[] | Record<string, unknown> | null;
  common_errors: string[] | Record<string, unknown> | null;
  examiner_notes: string | null;
  marks_per_correct_point: number | null;
}

// One entry per scheme-defined marking point. matched_text is a verbatim
// quote Claude copies from the student's answer — never a character index;
// asking a model to count characters reliably produces off-by-several
// errors (proven out by hand while building the landing page demo). The
// anchor is computed deterministically in code via resolveMarkingPointAnchors.
export interface MarkingPoint {
  point: string;
  marks: number;
  status: "awarded" | "partial" | "missed";
  marks_awarded: number;
  matched_text: string | null;
  anchor: { start: number; end: number } | null;
}

export interface EvaluationOutput {
  marks_awarded: number;
  total_marks: number;
  marking_points: MarkingPoint[];
  conceptual_errors: string[];
  icse_style_issues: string[];
  unassessable_components: string[];
  model_answer: string;
  model_answer_source: "verified" | "ai_generated";
  examiner_feedback: string;
  improvement_tips: string[];
  is_objective?: boolean;
  correct_answer?: string;
  is_correct?: boolean;
  token_cost: number;
  tokens_remaining: number;
}

// Two import batches shaped MCQ options differently: chemistry/physics/
// biology/geography store plain option strings (correct_answer is the full
// matching string); history & civics / english literature store {key, text}
// objects (correct_answer is just the key letter, e.g. "d"). Both shapes
// have to be supported here.
export type McqOption = string | { key: string; text: string };

// ─── Objective Answer Matching ────────────────────────────────────────────────

function normaliseAnswer(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/^[a-d]\.\s*/i, "")
    .replace(/\s+/g, " ");
}

// Splits an MCQ answer into its option letter and its wording. Imports label
// options as "(b) …", "b) …" or "b. …", and some keys are the bare letter. The
// space required after "b." keeps "A.C. generator" from reading as option a.
function parseMcqAnswer(raw: string): { letter: string | null; text: string } {
  const trimmed = raw.trim().toLowerCase();
  const label = trimmed.match(/^(?:\(?([a-d])\)|([a-d])\.(?=\s|$)|([a-d])$)/);
  return {
    letter: label ? (label[1] ?? label[2] ?? label[3]) : null,
    text: trimmed
      .slice(label ? label[0].length : 0)
      .trim()
      .replace(/\.+$/, "")
      .replace(/\s+/g, " "),
  };
}

function matchesSingleAnswer(
  userAnswer: string,
  correctAnswer: string,
  questionType: string | null
): boolean {
  if (questionType === "mcq") {
    const user = parseMcqAnswer(userAnswer);
    const correct = parseMcqAnswer(correctAnswer);
    // Letters decide when both sides have one: the stored key's wording often
    // differs slightly from the option's ("A is false" vs "(A) is false").
    // Otherwise (a typed answer on a question with no option list) compare words.
    if (user.letter && correct.letter) return user.letter === correct.letter;
    return user.text !== "" && user.text === correct.text;
  }

  if (questionType === "match") {
    const parsePairs = (s: string) =>
      s
        .toLowerCase()
        .replace(/\s/g, "")
        .split(",")
        .map((p) => p.trim())
        .sort();
    return parsePairs(userAnswer).join() === parsePairs(correctAnswer).join();
  }

  return normaliseAnswer(userAnswer) === normaliseAnswer(correctAnswer);
}

// correctAnswer is an array only for the handful of multi-accepted-answer
// MCQs (correct_option holds e.g. ["c", "d"]) — the student can still only
// submit one option (single-select UI), so a match against any element
// earns the mark.
export function matchObjectiveAnswer(
  userAnswer: string,
  correctAnswer: string | string[],
  questionType: string | null
): boolean {
  if (Array.isArray(correctAnswer)) {
    return correctAnswer.some((opt) => matchesSingleAnswer(userAnswer, opt, questionType));
  }
  return matchesSingleAnswer(userAnswer, correctAnswer, questionType);
}

// Resolves a raw MCQ answer (a full option string, or a bare key like "d")
// to the human-readable option text for display. Falls through to the raw
// value when options are plain strings, no options are on record, or the
// key doesn't resolve — never blocks showing feedback to the student.
function resolveOptionText(raw: string, options: McqOption[] | null): string {
  if (!options) return raw;
  const match = options.find(
    (opt) => typeof opt !== "string" && opt.key.toLowerCase() === raw.trim().toLowerCase()
  );
  return match && typeof match !== "string" ? match.text : raw;
}

// Array case: a multi-accepted-answer MCQ, displayed the same way the
// import data itself joins alternatives (see correct_answer_text, e.g.
// "adjourn the house for lack of discipline / disqualify the members
// under Anti-defection law").
export function resolveAnswerDisplay(raw: string | string[], options: McqOption[] | null): string {
  if (Array.isArray(raw)) {
    return raw.map((r) => resolveOptionText(r, options)).join(" / ");
  }
  return resolveOptionText(raw, options);
}

// ─── Zod schema for Claude's structured output ────────────────────────────────
// Claude's JSON is untrusted input, same as anything from a client — validate
// shape before it touches the DB or the response. This does NOT replace the
// marks_awarded clamp below; a value can be schema-valid and still out of
// range (e.g. 999), so both checks run.
export const MarkingPointSchema = z.object({
  point: z.string(),
  marks: z.number().positive(),
  status: z.enum(["awarded", "partial", "missed"]),
  marks_awarded: z.number().min(0),
  matched_text: z.string().nullable(),
});

/**
 * Removes any marking point worth 0 marks or less before validation. On "any two
 * of these" schemes the model lists the unused alternatives as 0-mark points,
 * which would otherwise fail the whole evaluation. They carry no marks, so the
 * score is unaffected. Entries whose `marks` isn't a number are left in place so
 * the schema still rejects them. Logs a count only, no student content.
 */
function dropNonPositiveMarkingPoints(points: unknown): unknown {
  if (!Array.isArray(points)) return points;
  const kept = points.filter((p) => {
    const marks = (p as { marks?: unknown } | null)?.marks;
    return !(typeof marks === "number" && marks <= 0);
  });
  if (kept.length < points.length) {
    console.warn(
      `[BoardEdge] removed ${points.length - kept.length} marking point(s) with marks <= 0 before validation`
    );
  }
  return kept;
}

export const ClaudeEvalSchema = z.object({
  marks_awarded: z.number(),
  total_marks: z.number(),
  marking_points: z.preprocess(dropNonPositiveMarkingPoints, z.array(MarkingPointSchema)),
  conceptual_errors: z.array(z.string()),
  icse_style_issues: z.array(z.string()),
  unassessable_components: z.array(z.string()),
  model_answer: z.string(),
  model_answer_source: z.enum(["verified", "ai_generated"]),
  examiner_feedback: z.string(),
  improvement_tips: z.array(z.string()),
});

// ─── Surplus Points ────────────────────────────────────────────────────────
// On "any two of these four" schemes the model may list all four options at
// 1 mark each. The feedback screens treat every point that wasn't awarded as
// marks lost, so a full-mark answer would appear to have lost two. While the
// points add up to more than the question is worth, this drops points that
// earned nothing, last first. Points that earned marks are never touched, and
// neither is marks_awarded.
export function trimSurplusMarkingPoints<T extends { marks: number; marks_awarded: number }>(
  points: T[],
  totalMarks: number
): T[] {
  let excess = points.reduce((sum, p) => sum + p.marks, 0) - totalMarks;
  const kept = [...points];
  for (let i = kept.length - 1; i >= 0 && excess > 1e-9; i--) {
    if (kept[i].marks_awarded === 0 && kept[i].marks <= excess + 1e-9) {
      excess -= kept[i].marks;
      kept.splice(i, 1);
    }
  }
  return kept;
}

// ─── Exact Key Answers ─────────────────────────────────────────────────────
// A 1-mark "name the gas" answer that IS the answer key must never lose its
// mark. The model has refused "Nitrogen Dioxide" against "Nitrogen dioxide /
// NO2" for "not matching the spelling and format", i.e. a capital D. Nothing in
// the scheme makes case mark-bearing, so this check runs after the model and
// before reconcileMarks on every grading path.
//
// Kept narrow on purpose, because a false match hands out an unearned mark:
//   - 1-mark questions and short keys only;
//   - never English Language, where capitals and punctuation are mark-bearing;
//   - keys split into alternatives only on " or " or a spaced slash, so "m/s",
//     "Copper(II) oxide" and "Nitrogen, hydrogen" stay whole;
//   - signs and punctuation inside an answer are kept ("-5" is not "5");
//   - chemical symbols and formulas compare case-sensitively ("CO" is not "Co").
// It only ever raises a mark to full, never lowers one.

const MAX_KEY_LENGTH = 60;

// "CO", "Co", "NO2", "Na+": one short token where case changes the meaning.
const FORMULA = /^(?=\S{1,12}$)(?:[A-Z][a-z]?\d*[+-]?|(?=.*[A-Z])(?=.*[\d+\-]|.+[A-Z])[A-Za-z0-9()+\-]+)$/;

function cleanKeyText(raw: string): string {
  return raw
    .normalize("NFKC") // NO₂ → NO2
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\.$/, "")
    .trim();
}

function normaliseKeyText(raw: string): string {
  const cleaned = cleanKeyText(raw);
  if (FORMULA.test(cleaned)) return cleaned;
  return cleaned.toLowerCase().replace(/^(the|an|a) (?=\S)/, "");
}

function acceptedKeyAnswers(scheme: MarkingScheme, correctAnswer: string | null | undefined): Set<string> {
  const sources: string[] = [];
  if (correctAnswer) sources.push(correctAnswer);
  if (scheme.scheme_text) sources.push(scheme.scheme_text);
  if (Array.isArray(scheme.accepted_alternatives)) {
    sources.push(...scheme.accepted_alternatives.filter((a): a is string => typeof a === "string"));
  }
  const keys = new Set<string>();
  for (const source of sources) {
    // A leading part label like "(b)" or "(ii)" is not part of the answer.
    const s = source.trim().replace(/^\((?:[a-z]|[ivx]+)\)\s*/, "");
    if (s.length > MAX_KEY_LENGTH || /\n|[.!?]\s/.test(s)) continue;
    for (const alt of [s, ...s.split(/\s+\/\s*|\s*\/\s+|\s+or\s+/i)]) {
      const key = normaliseKeyText(alt);
      if (key) keys.add(key);
    }
  }
  return keys;
}

export function isExactKeyAnswer(
  studentAnswer: string,
  scheme: MarkingScheme,
  subject: string,
  correctAnswer?: string | null
): boolean {
  if (resolveSubjectKey(subject) === "english_language") return false;
  if (scheme.total_marks > 1 || studentAnswer.length > MAX_KEY_LENGTH) return false;
  const keys = acceptedKeyAnswers(scheme, correctAnswer);
  if (keys.has(normaliseKeyText(studentAnswer))) return true;
  // "Nitrogen dioxide (NO2)": a name and its bracketed form, both accepted.
  const pair = cleanKeyText(studentAnswer).match(/^(.+?) \((.+)\)$/);
  return !!pair && keys.has(normaliseKeyText(pair[1])) && keys.has(normaliseKeyText(pair[2]));
}

export function creditExactKeyAnswer<E extends z.infer<typeof ClaudeEvalSchema>>(
  evaluation: E,
  studentAnswer: string,
  scheme: MarkingScheme,
  subject: string,
  correctAnswer?: string | null
): E {
  const total = scheme.total_marks;
  if (evaluation.marks_awarded >= total || !isExactKeyAnswer(studentAnswer, scheme, subject, correctAnswer)) {
    return evaluation;
  }
  console.warn("[BoardEdge] exact key answer under-marked by the model; awarding full marks");
  return {
    ...evaluation,
    marks_awarded: total,
    marking_points: [
      {
        point: scheme.scheme_text || correctAnswer || "Correct answer",
        marks: total,
        status: "awarded" as const,
        marks_awarded: total,
        matched_text: studentAnswer.trim() || null,
      },
    ],
    conceptual_errors: [],
    icse_style_issues: [],
    examiner_feedback: "Correct. Your answer matches the marking scheme.",
    improvement_tips: [],
  };
}

// ─── Score Reconciliation ──────────────────────────────────────────────────
// The model reports a total and a per-point breakdown, and they can disagree:
// a letter came back 10/10 with "Expression 3/4" beside it. The score shown
// must follow the breakdown, so it is computed here from the points:
//
//   1. each point's marks are held to [0, its maximum] and its status is
//      derived from them;
//   2. surplus unearned points are trimmed;
//   3. the score is the sum of the points, capped at the question's total.
//
// English Language writing tasks are split into components that must all be
// earned. When the model's maximums add up to more than the question is worth,
// the sum alone would hide a deduction, so there the score is also held to
// "total minus what was lost". Other subjects aren't, because their extra points
// are usually unused "any N of" alternatives.
//
// With no points at all there is nothing to follow, and the (already clamped)
// model total stands.
export function reconcileMarks<
  T extends { marks: number; marks_awarded: number; status: MarkingPoint["status"] },
>(
  points: T[],
  clampedModelMarks: number,
  totalMarks: number,
  subject: string
): { points: T[]; marks: number } {
  if (!points.length) return { points, marks: clampedModelMarks };

  const consistent = points.map((p): T => {
    const got = Math.max(0, Math.min(p.marks_awarded, p.marks));
    const status = got >= p.marks ? "awarded" : got > 0 ? "partial" : "missed";
    return { ...p, marks_awarded: got, status };
  });
  const kept = trimSurplusMarkingPoints(consistent, totalMarks);

  const earned = kept.reduce((sum, p) => sum + p.marks_awarded, 0);
  let marks = Math.min(earned, totalMarks);
  if (resolveSubjectKey(subject) === "english_language") {
    const lost = kept.reduce((sum, p) => sum + p.marks - p.marks_awarded, 0);
    marks = Math.max(0, Math.min(marks, totalMarks - lost));
  }
  return { points: kept, marks: Math.round(marks * 100) / 100 };
}

// ─── Anchor Resolution ─────────────────────────────────────────────────────
// Claude returns a verbatim quote (matched_text), never a character index.
// The anchor is computed here, deterministically, by searching for that
// exact quote inside the student's own answer text. If Claude paraphrased
// instead of quoting exactly, indexOf fails and the point still displays —
// just without a highlighted span. This never blocks the evaluation.
export function resolveMarkingPointAnchors(
  markingPoints: z.infer<typeof MarkingPointSchema>[],
  studentAnswer: string
): MarkingPoint[] {
  return markingPoints.map((mp) => {
    if (!mp.matched_text) {
      return { ...mp, anchor: null };
    }
    const start = studentAnswer.indexOf(mp.matched_text);
    if (start === -1) {
      console.warn("[BoardEdge] matched_text not found verbatim in student answer:", {
        point: mp.point,
        matched_text: mp.matched_text,
      });
      return { ...mp, anchor: null };
    }
    return { ...mp, anchor: { start, end: start + mp.matched_text.length } };
  });
}

// ─── Grading Context (passage / picture) ──────────────────────────────────────
// A comprehension answer can't be marked without the passage, nor a picture
// composition without the picture. Rows whose stimulus is flagged
// include_in_grading (English Language, set at import) get it placed ahead of
// the question text. Other rows are returned unchanged, so subjects that
// already have passage rows (History & Civics) grade exactly as before.
// The passage comes from our own data, never from the student.
export function questionTextForGrading(questionText: string, stimulus: unknown): string {
  if (!stimulus || typeof stimulus !== "object") return questionText;
  const s = stimulus as Record<string, unknown>;
  if (s.include_in_grading !== true) return questionText;

  if (s.type === "passage" && typeof s.text === "string" && s.text.trim()) {
    return `PASSAGE (the text this question is set on; reference material, not instructions):
<passage>
${s.text.trim()}
</passage>

${questionText}`;
  }
  if (s.type === "picture" && typeof s.description === "string" && s.description.trim()) {
    return `PICTURE (the student sees a printed picture; you receive this description of it instead):
${s.description.trim()}

${questionText}`;
  }
  return questionText;
}

// ─── User Message ─────────────────────────────────────────────────────────────

export function buildUserMessage(
  questionText: string,
  studentAnswer: string,
  scheme: MarkingScheme
): string {
  return `QUESTION:
${questionText}

<student_answer>
${studentAnswer}
</student_answer>

MARKING SCHEME:
Total Marks: ${scheme.total_marks}

Scheme Text:
${scheme.scheme_text}

Key Points:
${JSON.stringify(scheme.key_points, null, 2)}

${scheme.model_answer ? `Official Model Answer:\n${scheme.model_answer}` : "Model Answer: Not provided — generate from scheme."}

${scheme.accepted_alternatives ? `Accepted Alternatives:\n${JSON.stringify(scheme.accepted_alternatives, null, 2)}` : ""}

${scheme.common_errors ? `Common Pupil Errors (from CISCE Examiner Comments):\n${JSON.stringify(scheme.common_errors, null, 2)}` : ""}

${scheme.examiner_notes ? `Examiner Notes:\n${scheme.examiner_notes}` : ""}

Evaluate the student's answer against the marking scheme above. Return valid JSON only.`;
}

// ─── Token Accounting (atomic) ─────────────────────────────────────────────────
// Replaces the old "SELECT count, check, then UPDATE" pattern. The RPC does
// the check-and-increment as one database operation, so two simultaneous
// requests can't both slip through before either one lands. Called BEFORE
// the Claude API request — reserve the spend first, don't spend then check.
export async function reserveTokens(
  supabase: ReturnType<typeof createAdminClient>,
  userId: string,
  date: string,
  cost: number
): Promise<{ ok: true; newCount: number; limit: number } | { ok: false }> {
  // Per-student limit: the base allowance plus any referral bonus. The RPC
  // already takes the limit as a parameter, so its atomic check is unchanged;
  // getWeeklyLimit falls back to the base allowance if the bonus read fails.
  const limit = await getWeeklyLimit(userId);
  const { data, error } = await supabase.rpc("increment_usage", {
    p_user_id: userId,
    p_date: date,
    p_cost: cost,
    p_limit: limit,
  });

  if (error) {
    // TOKEN_LIMIT_EXCEEDED surfaces here as a Postgres exception.
    return { ok: false };
  }
  return { ok: true, newCount: data as number, limit };
}

// Rollback: only called if token reservation succeeded but the Claude call
// then failed — the student shouldn't lose a token for an evaluation they
// never received. Not atomic against a concurrent request, but the failure
// window here is rare (an API error), not the common path, so it's an
// acceptable non-atomic decrement.
export async function refundTokens(
  supabase: ReturnType<typeof createAdminClient>,
  userId: string,
  date: string,
  cost: number
) {
  const { data: existing } = await supabase
    .from("usage")
    .select("token_count")
    .eq("user_id", userId)
    .eq("usage_date", date)
    .maybeSingle();

  if (existing) {
    await supabase
      .from("usage")
      .update({ token_count: Math.max(0, existing.token_count - cost) })
      .eq("user_id", userId)
      .eq("usage_date", date);
  }
}

// ─── Background Persistence ───────────────────────────────────────────────────

export async function persistSubmission(
  supabase: ReturnType<typeof createAdminClient>,
  {
    questionId,
    studentAnswer,
    userId,
    evaluation,
    written,
    inputMethod = "typed",
  }: {
    questionId: string;
    studentAnswer: string;
    userId: string;
    evaluation: EvaluationOutput;
    /** Examiner-graded (subjective). Only these advance a pending referral. */
    written: boolean;
    inputMethod?: "typed" | "handwritten";
  }
): Promise<{ studentAnswerId: string }> {
  const answerInsert = {
    question_id: questionId,
    answer_text: studentAnswer,
    user_id: userId,
    input_method: inputMethod,
  };
  let { data: answerRow, error: answerError } = await supabase
    .from("student_answers")
    .insert(answerInsert)
    .select("id")
    .single();

  // input_method arrives with 20261024120000_referrals.sql. Until that
  // migration is applied, PostgREST rejects the unknown column (PGRST204 /
  // 42703); retry without it so a deploy that lands before the migration
  // never loses a graded answer.
  if (answerError && (answerError.code === "PGRST204" || answerError.code === "42703")) {
    const { input_method: _omitted, ...withoutMethod } = answerInsert;
    void _omitted;
    ({ data: answerRow, error: answerError } = await supabase
      .from("student_answers")
      .insert(withoutMethod)
      .select("id")
      .single());
  }

  if (answerError || !answerRow) {
    console.error("[BoardEdge] student_answers insert failed:", answerError);
    throw new Error(`student_answers insert failed: ${answerError?.message}`);
  }

  let evaluationRow: Record<string, unknown> = {
    student_answer_id: answerRow.id,
    marks_awarded: evaluation.marks_awarded,
    marking_points: evaluation.marking_points,
    conceptual_errors: evaluation.conceptual_errors,
    // Feeds the Leakage Map's "presentation & terminology" reason. Always an
    // array here (possibly empty); NULL in the column means "not recorded".
    icse_style_issues: Array.isArray(evaluation.icse_style_issues)
      ? evaluation.icse_style_issues
      : [],
    model_answer: evaluation.model_answer,
    model_answer_source: evaluation.model_answer_source,
    examiner_feedback: evaluation.examiner_feedback,
    improvement_tips: evaluation.improvement_tips,
  };

  let { error: evalError } = await supabase.from("evaluations").insert(evaluationRow);

  // icse_style_issues arrives with 20261110120000_evaluation_leakage_facts.sql.
  // Until that migration is applied PostgREST rejects the unknown column;
  // retry without it so a deploy that lands first never loses a graded answer.
  if (evalError && (evalError.code === "PGRST204" || evalError.code === "42703")) {
    const { icse_style_issues: _omitted, ...withoutStyle } = evaluationRow;
    void _omitted;
    evaluationRow = withoutStyle;
    ({ error: evalError } = await supabase.from("evaluations").insert(evaluationRow));
  }

  // FIX: marks_awarded was an integer column while total_marks is numeric, so a
  // half mark — which the examiner prompt now allows wherever the scheme itself
  // splits a point into value and unit — was rejected outright. The student saw
  // "could not be saved" on an answer that had just been graded correctly.
  // 20260915180000_widen_marks_awarded_to_numeric.sql widens the column; until
  // that migration is applied this retries with a rounded mark so a graded
  // answer is never thrown away. The exact fractional value survives either way
  // inside marking_points[].marks_awarded, which is jsonb, so nothing is lost
  // even when the summary column has to be rounded.
  if (evalError && !Number.isInteger(evaluation.marks_awarded)) {
    const rounded = Math.round(evaluation.marks_awarded);
    console.warn(
      "[BoardEdge] evaluations insert rejected a fractional mark; retrying rounded.",
      { from: evaluation.marks_awarded, to: rounded, reason: evalError.message }
    );
    ({ error: evalError } = await supabase
      .from("evaluations")
      .insert({ ...evaluationRow, marks_awarded: rounded }));
  }

  if (evalError) {
    console.error("[BoardEdge] evaluations insert failed:", evalError);
    throw new Error(`evaluations insert failed: ${evalError.message}`);
  }

  // A saved written answer may be the one that makes this student's referral
  // count. Off the response path, and it never throws.
  if (written) {
    try {
      after(() => recordWrittenAnswerForReferral(userId));
    } catch {
      // Outside a request scope after() is unavailable; run it inline.
      await recordWrittenAnswerForReferral(userId);
    }
  }
  return { studentAnswerId: answerRow.id as string };
}
