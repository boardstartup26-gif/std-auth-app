// src/lib/analytics/events.ts
//
// The telemetry vocabulary, shared by the browser tracker, the /api/track
// ingest route and the dashboard aggregator. One list, imported by all three,
// so a renamed event breaks the build instead of quietly zeroing a funnel step.
//
// Nothing here is secret — event names ship in the client bundle by design.
// What must never ship is a way to *read* events back; that lives behind RLS
// and the /admin server guard.

export const EVENTS = {
  // ── Acquisition ────────────────────────────────────────────────────────────
  /** Any route entry, authenticated or not. The top of the funnel. */
  PAGE_VIEW: "page_view",
  /** Fired once per browser, the first time we ever see this visitor. */
  VISITOR_FIRST_TOUCH: "visitor_first_touch",

  // ── Landing page ───────────────────────────────────────────────────────────
  // Browser events. They carry which control was used and nothing about the
  // visitor, and share the anon id with SIGNUP_COMPLETED and
  // EVALUATION_COMPLETED (`is_first_evaluation`), so a CTA click or a demo can
  // be followed through to a signup and a first evaluation.
  /** A landing-page link to signup, login or the demo. Carries `placement` and `target`. */
  LANDING_CTA_CLICKED: "landing_cta_clicked",
  /**
   * The sample-marking demo. Carries `action` ("sample_selected" | "marked" |
   * "detail_opened" | "rewrite_shown") and `sample`; "marked" adds `guess` and
   * `correct`, "detail_opened" adds `detail`.
   */
  LANDING_DEMO_USED: "landing_demo_used",
  /** A product preview was opened or operated. Carries `section` and `feature`. */
  LANDING_FEATURE_USED: "landing_feature_used",

  // ── Auth conversion ────────────────────────────────────────────────────────
  SIGNUP_STARTED: "signup_started",
  SIGNUP_COMPLETED: "signup_completed",
  LOGIN_COMPLETED: "login_completed",
  AUTH_FAILED: "auth_failed",
  /** Recorded server-side once /onboarding saves. Carries study_stage and heard_from. */
  ONBOARDING_COMPLETED: "onboarding_completed",

  // ── Evaluation lifecycle ───────────────────────────────────────────────────
  QUESTION_SELECTED: "question_selected",
  /** First keystroke / option pick on a question. Separates "looked" from "tried". */
  ANSWER_TYPING_STARTED: "answer_typing_started",
  ANSWER_SUBMITTED: "answer_submitted",
  /**
   * Browser: an answer went for marking after the expected-marks question.
   * Carries `choice` ("mark" | "unsure") and `input_mode`. Never the mark
   * itself, which stays in the browser (evaluate/_lib/expected-marks.ts).
   */
  EXPECTED_MARKS_CHOSEN: "expected_marks_chosen",
  EVALUATION_COMPLETED: "evaluation_completed",
  EVALUATION_FAILED: "evaluation_failed",
  /** Selected a question, or started typing, then left without submitting. */
  EVALUATION_ABANDONED: "evaluation_abandoned",
  /**
   * Server: a handwritten answer was transcribed (and graded, sealed) and is
   * waiting for the student to review the transcript. The gap between this
   * and EVALUATION_COMPLETED with input_mode "handwritten" is review drop-off.
   */
  TRANSCRIPT_READY: "transcript_ready",

  // ── Marking without an account ─────────────────────────────────────────────
  /**
   * Server: a visitor's one free answer was marked (/api/evaluate/guest). Shares
   * the anon id with SIGNUP_COMPLETED, so the two join into a conversion rate.
   * Kept apart from EVALUATION_COMPLETED, which counts students with accounts.
   */
  GUEST_MARK_COMPLETED: "guest_mark_completed",
  /** Server: not marked. Carries `reason` ("visitor" | "network" | "daily" | "unavailable" | "marking_failed"). */
  GUEST_MARK_REFUSED: "guest_mark_refused",

  // ── Model providers ────────────────────────────────────────────────────────
  /**
   * Server, free-tier grading only: one row per grading request. Carries
   * `label`, `ok`, the `provider` and `model` that served it, token counts,
   * `duration_ms` and `fallbacks` (each failed attempt and why). No student
   * content and no user id.
   */
  AI_GRADING_CALL: "ai_grading_call",

  // ── Practice papers ────────────────────────────────────────────────────────
  /** Server: a student built a practice paper. Carries the spec and the fit. */
  PRACTICE_SET_CREATED: "practice_set_created",
  /** Server: pressed Start Paper on the paper's cover. */
  PRACTICE_SET_STARTED: "practice_set_started",
  /** Server: handed the paper in. Carries answered/blank counts and credits reserved. */
  PRACTICE_SET_SUBMITTED: "practice_set_submitted",
  /** Server: every answer on the paper has been dealt with. Carries the score. */
  PRACTICE_SET_MARKED: "practice_set_marked",

  // ── Return triggers ────────────────────────────────────────────────────────
  /**
   * Server, from the daily cron: one row per student per run that got new
   * reattempt prompts. Carries count, steps, subjects, and the email outcome
   * ("sent", "unsubscribed", "recently_active", …).
   */
  REATTEMPT_PROMPTS_CREATED: "reattempt_prompts_created",
  /** Server: a student opened a notification from the in-app inbox. */
  NOTIFICATION_OPENED: "notification_opened",
  /** Server: reminder emails turned on or off, and from where. */
  EMAIL_REMINDERS_CHANGED: "email_reminders_changed",
  /**
   * Server: a Weekly Board Plan was created. Carries `source` ("cron" |
   * "dashboard"), `week_start`, the task `kinds`, and from the cron the
   * email outcome.
   */
  BOARD_PLAN_CREATED: "board_plan_created",
  /** Server: a student sent their parent the weekly-report invite from /account. */
  PARENT_REPORT_INVITED: "parent_report_invited",
  /** Server: a parent turned weekly reports on or off. Carries `enabled` and `via`. */
  PARENT_REPORTS_CHANGED: "parent_reports_changed",
  /** Server, from the weekly cron: one report sent. Carries `answers` and `active` (practised this week). */
  PARENT_REPORT_SENT: "parent_report_sent",

  // ── Onboarding & referrals ─────────────────────────────────────────────────
  /** Browser: an onboarding question became valid. Carries `step` (1-4). Per-step drop-off. */
  ONBOARDING_STEP_COMPLETED: "onboarding_step_completed",
  /** Server: someone opened a valid /i/{code} invite link. Carries `has_challenge`. */
  REFERRAL_LINK_OPENED: "referral_link_opened",
  /** Browser: a share button was pressed. Carries `surface` and `channel`. */
  REFERRAL_SHARE_CLICKED: "referral_share_clicked",
  /** Server: a new account was attributed to an inviter. Carries `flagged`. */
  REFERRAL_ATTACHED: "referral_attached",
  /** Server: the invited friend reached the qualifying answer count; bonuses granted. */
  REFERRAL_QUALIFIED: "referral_qualified",

  // ── Feedback ───────────────────────────────────────────────────────────────
  FEEDBACK_SUBMITTED: "feedback_submitted",
} as const;

export type AnalyticsEventName = (typeof EVENTS)[keyof typeof EVENTS];

/**
 * Allowlist enforced at ingest. An unknown name is dropped rather than stored:
 * /api/track is an unauthenticated write path, and without this any script on
 * the internet could mint arbitrary event names and make the dashboard
 * unreadable.
 */
export const ALLOWED_EVENT_NAMES: ReadonlySet<string> = new Set(
  Object.values(EVENTS),
);

/**
 * Where an evaluation died. Recorded as `failure_stage` on
 * EVALUATION_FAILED so the dashboard can separate "our model call timed out"
 * from "the student ran out of tokens" — very different problems.
 */
export const FAILURE_STAGES = {
  /**
   * No confirmed parent/guardian consent. Refused before any question lookup,
   * credit reservation or Anthropic call — the answer is never processed.
   */
  PARENT_CONSENT_REQUIRED: "parent_consent_required",
  /** Weekly token cap hit. A product signal, not a bug. */
  QUOTA_EXCEEDED: "quota_exceeded",
  BAD_REQUEST: "bad_request",
  QUESTION_NOT_FOUND: "question_not_found",
  SCHEME_NOT_FOUND: "scheme_not_found",
  ANSWER_KEY_MISSING: "answer_key_missing",
  /** Diagram-drawing / missing-figure questions we refuse to grade. */
  UNGRADABLE_QUESTION: "ungradable_question",
  /** Anthropic call threw — timeout, 5xx, overload. */
  ANTHROPIC_ERROR: "anthropic_error",
  /** Model replied, but the body was not JSON. */
  JSON_PARSE_ERROR: "json_parse_error",
  /** Body parsed, but failed the Zod contract. */
  SCHEMA_VALIDATION_ERROR: "schema_validation_error",
  /** Graded fine, but the write to student_answers/evaluations failed. */
  PERSIST_ERROR: "persist_error",
  /** Client-side: request never reached us. */
  NETWORK_ERROR: "network_error",
  /**
   * Handwritten answer: the photo couldn't be read (illegible) or the
   * transcription call failed for a reason that isn't one of the stages above.
   * Recorded by /api/evaluate/handwritten.
   */
  OCR_FAILED: "ocr_failed",
} as const;

export type FailureStage = (typeof FAILURE_STAGES)[keyof typeof FAILURE_STAGES];

/** Where a student was standing when they walked away. */
export type AbandonStage = "question_selected" | "answer_started";

/**
 * Free-form but bounded. `properties` is JSONB, so anything JSON-shaped
 * survives the round trip; the ingest route caps its size.
 */
export type EventProperties = Record<string, unknown>;

/** Acquisition context, captured on first touch and replayed on every event. */
export interface AttributionContext {
  referrer?: string | null;
  utm_source?: string | null;
  utm_medium?: string | null;
  utm_campaign?: string | null;
}

/** The wire format accepted by POST /api/track. */
export interface TrackPayload extends AttributionContext {
  event_name: string;
  anon_id?: string | null;
  session_id?: string | null;
  path?: string | null;
  properties?: EventProperties;
}
