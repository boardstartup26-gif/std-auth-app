// src/lib/reporting/daily-metrics.ts
//
// The figures behind one row of the BoardEdge Daily Metrics Sheet. Read-only,
// and only counts leave this module. Every definition, and what each one can't
// tell you, is written up in docs/daily-metrics.md; change them together.
//
// Signups and evaluations are counted from `profiles` and `evaluations`, not
// from analytics_events: an event insert can fail silently, and a browser can
// post any allowlisted event name to /api/track. Events are used only for
// "was this student active", which nothing else records.
//
// SECURITY: reads go through the service-role client, which bypasses RLS. The
// only caller is handler.ts, which checks the reporting secret first. This is
// separate from the /admin dashboard and its requireAdmin() guards.

import { EVENTS, type AnalyticsEventName } from "@/lib/analytics/events";
import type { createAdminClient } from "@/lib/supabase/server";

type AdminClient = ReturnType<typeof createAdminClient>;

// ─── What counts as activity ─────────────────────────────────────────────────

/**
 * Whether an event carrying a user_id shows that the student used BoardEdge.
 * A Record, not a list, so adding an event to events.ts fails the build until
 * someone decides.
 */
const IS_STUDENT_ACTIVITY: Record<AnalyticsEventName, boolean> = {
  [EVENTS.PAGE_VIEW]: true,
  [EVENTS.VISITOR_FIRST_TOUCH]: true,
  [EVENTS.LANDING_CTA_CLICKED]: true,
  [EVENTS.LANDING_DEMO_USED]: true,
  [EVENTS.LANDING_FEATURE_USED]: true,
  [EVENTS.SIGNUP_STARTED]: true,
  [EVENTS.SIGNUP_COMPLETED]: true,
  [EVENTS.LOGIN_COMPLETED]: true,
  [EVENTS.ONBOARDING_STEP_COMPLETED]: true,
  [EVENTS.ONBOARDING_COMPLETED]: true,
  [EVENTS.QUESTION_SELECTED]: true,
  [EVENTS.ANSWER_TYPING_STARTED]: true,
  [EVENTS.ANSWER_SUBMITTED]: true,
  [EVENTS.EXPECTED_MARKS_CHOSEN]: true,
  [EVENTS.EVALUATION_COMPLETED]: true,
  [EVENTS.EVALUATION_FAILED]: true,
  [EVENTS.TRANSCRIPT_READY]: true,
  [EVENTS.PRACTICE_SET_CREATED]: true,
  [EVENTS.PRACTICE_SET_STARTED]: true,
  [EVENTS.PRACTICE_SET_SUBMITTED]: true,
  [EVENTS.PRACTICE_SET_MARKED]: true,
  [EVENTS.NOTIFICATION_OPENED]: true,
  [EVENTS.PARENT_REPORT_INVITED]: true,
  [EVENTS.REFERRAL_SHARE_CLICKED]: true,
  [EVENTS.FEEDBACK_SUBMITTED]: true,

  // Fires when a page closes, so shutting yesterday's tab would look like a
  // return visit.
  [EVENTS.EVALUATION_ABANDONED]: false,
  // Written by a cron for students who may not have opened the app. (The
  // dashboard also writes BOARD_PLAN_CREATED, always beside a page_view.)
  [EVENTS.REATTEMPT_PROMPTS_CREATED]: false,
  [EVENTS.BOARD_PLAN_CREATED]: false,
  [EVENTS.PARENT_REPORT_SENT]: false,
  // Done from an email link, by a parent or a mail app as often as the student.
  [EVENTS.PARENT_REPORTS_CHANGED]: false,
  [EVENTS.EMAIL_REMINDERS_CHANGED]: false,
  // Side effects of a signup or an answer that is already counted.
  [EVENTS.REFERRAL_ATTACHED]: false,
  [EVENTS.REFERRAL_QUALIFIED]: false,
  // Recorded without a user_id.
  [EVENTS.AUTH_FAILED]: false,
  [EVENTS.GUEST_MARK_COMPLETED]: false,
  [EVENTS.GUEST_MARK_REFUSED]: false,
  [EVENTS.AI_GRADING_CALL]: false,
  [EVENTS.REFERRAL_LINK_OPENED]: false,
};

export const STUDENT_ACTIVITY_EVENTS: string[] = Object.entries(IS_STUDENT_ACTIVITY)
  .filter(([, isActivity]) => isActivity)
  .map(([name]) => name);

// ─── IST days ────────────────────────────────────────────────────────────────
//
// India has no daylight saving, so a fixed offset is exact.

const DAY_MS = 24 * 60 * 60 * 1000;
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const WAU_DAYS = 7;

/** YYYY-MM-DD in IST for an instant. */
export function istDate(ms: number): string {
  return new Date(ms + IST_OFFSET_MS).toISOString().slice(0, 10);
}

/** The instant an IST calendar day begins. NaN for a date that isn't one. */
export function istDayStart(date: string): number {
  return Date.parse(`${date}T00:00:00.000Z`) - IST_OFFSET_MS;
}

/** True only for a real calendar date written YYYY-MM-DD. */
export function isCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const start = istDayStart(value);
  // Some impossible dates (30 February) parse by rolling over.
  return Number.isFinite(start) && istDate(start) === value;
}

function addDays(date: string, days: number): string {
  return istDate(istDayStart(date) + days * DAY_MS);
}

// ─── Reads ───────────────────────────────────────────────────────────────────

export interface ProfileRow {
  id: string;
  role: string;
  created_at: string;
}

export interface EvaluationRow {
  id: string;
  created_at: string;
  student_answers: { user_id: string };
}

export interface ActivityRow {
  id: number;
  user_id: string;
  created_at: string;
}

const PAGE_SIZE = 1000;
// 500,000 rows. Reaching it fails the report; it never shortens a count.
const MAX_PAGES = 500;

/** Safe to log: names the read and a database error code, never row data. */
export class MetricsReadError extends Error {}

interface Page {
  data: unknown;
  error: { code?: string } | null;
}

/**
 * Every row of a query, or a throw. Pages by id, so a row deleted mid-read
 * can't push another one past the cursor, and stops only at an empty page, so
 * a server row cap below PAGE_SIZE can't be mistaken for the end.
 */
async function readAll<Row extends { id: string | number }>(
  label: string,
  fetchPage: (afterId: string | number | null) => PromiseLike<Page>,
): Promise<Row[]> {
  const rows: Row[] = [];
  let cursor: string | number | null = null;

  for (let page = 0; page < MAX_PAGES; page += 1) {
    const { data, error }: Page = await fetchPage(cursor);
    if (error) throw new MetricsReadError(`${label} read failed (${error.code ?? "no code"})`);
    if (!Array.isArray(data)) throw new MetricsReadError(`${label} read returned no rows array`);
    if (data.length === 0) return rows;

    const batch = data as Row[];
    for (const row of batch) rows.push(row);

    const next: string | number = batch[batch.length - 1].id;
    if (next === cursor) throw new MetricsReadError(`${label} paging did not advance`);
    cursor = next;
  }
  throw new MetricsReadError(`${label} has more rows than this report can read`);
}

export interface MetricsInput {
  profiles: ProfileRow[];
  evaluations: EvaluationRow[];
  activity: ActivityRow[];
}

/** Columns are named one by one: no answer text, marks, emails or event properties. */
export async function loadMetricsInput(client: AdminClient, reportDate: string): Promise<MetricsInput> {
  const dayEnd = new Date(istDayStart(addDays(reportDate, 1))).toISOString();
  const weekStart = new Date(istDayStart(addDays(reportDate, 1 - WAU_DAYS))).toISOString();

  const [profiles, evaluations, activity] = await Promise.all([
    readAll<ProfileRow>("profiles", (afterId) => {
      const query = client
        .from("profiles")
        .select("id, role, created_at")
        .order("id", { ascending: true })
        .limit(PAGE_SIZE);
      return afterId === null ? query : query.gt("id", afterId);
    }),
    // All of history: "first" and "repeat" depend on every earlier evaluation.
    readAll<EvaluationRow>("evaluations", (afterId) => {
      const query = client
        .from("evaluations")
        .select("id, created_at, student_answers!inner(user_id)")
        .lt("created_at", dayEnd)
        .order("id", { ascending: true })
        .limit(PAGE_SIZE);
      return afterId === null ? query : query.gt("id", afterId);
    }),
    readAll<ActivityRow>("analytics_events", (afterId) => {
      const query = client
        .from("analytics_events")
        .select("id, user_id, created_at")
        .in("event_name", STUDENT_ACTIVITY_EVENTS)
        .not("user_id", "is", null)
        .gte("created_at", weekStart)
        .lt("created_at", dayEnd)
        .order("id", { ascending: true })
        .limit(PAGE_SIZE);
      return afterId === null ? query : query.gt("id", afterId);
    }),
  ]);

  return { profiles, evaluations, activity };
}

// ─── Metrics ─────────────────────────────────────────────────────────────────

export interface DailyMetrics {
  /** One Sheet row, in column order. Percentages are 0-100, or null when nobody was in the denominator. */
  row: {
    date: string;
    total_users: number;
    new_signups: number;
    dau: number;
    wau: number;
    first_evaluators: number;
    evaluations: number;
    signup_to_first_evaluation_pct: number | null;
    d1_retention_pct: number | null;
    d7_retention_pct: number | null;
    repeat_evaluators: number;
  };
  /** The counts behind each percentage, and a stricter reading of "repeat". */
  supporting: {
    signups_evaluated_same_day: number;
    d1_cohort_date: string;
    d1_cohort_size: number;
    d1_returned: number;
    d7_cohort_date: string;
    d7_cohort_size: number;
    d7_returned: number;
    /** Evaluated on the report date and on some earlier IST day. */
    evaluators_from_an_earlier_day: number;
  };
  data_quality: {
    admin_accounts_excluded: number;
    test_accounts_configured: number;
    /** Below `configured` means a listed id is wrong or its account was deleted. */
    test_accounts_matched: number;
    /** Users with activity or evaluations but no profile row. Left out of every figure. */
    users_without_profile: number;
  };
}

function percent(part: number, whole: number): number | null {
  return whole > 0 ? Math.round((part / whole) * 1000) / 10 : null;
}

function instant(value: string, label: string): number {
  const ms = Date.parse(value);
  if (!Number.isFinite(ms)) throw new MetricsReadError(`${label} has an unreadable timestamp`);
  return ms;
}

export function computeDailyMetrics(
  reportDate: string,
  { profiles, evaluations, activity }: MetricsInput,
  testUserIds: ReadonlySet<string>,
): DailyMetrics {
  const dayStart = istDayStart(reportDate);
  const dayEnd = dayStart + DAY_MS;
  const weekStart = dayEnd - WAU_DAYS * DAY_MS;

  // ── Who counts ────────────────────────────────────────────────────────────

  const knownUsers = new Set<string>();
  const students = new Set<string>();
  const signupsByDay = new Map<string, string[]>();
  let adminAccounts = 0;
  let testAccountsMatched = 0;

  for (const profile of profiles) {
    knownUsers.add(profile.id);
    const isAdmin = profile.role === "admin";
    const isTest = testUserIds.has(profile.id);
    if (isAdmin) adminAccounts += 1;
    if (isTest) testAccountsMatched += 1;
    if (isAdmin || isTest) continue;

    const createdAt = instant(profile.created_at, "profiles");
    if (createdAt >= dayEnd) continue;
    students.add(profile.id);
    const day = istDate(createdAt);
    const cohort = signupsByDay.get(day);
    if (cohort) cohort.push(profile.id);
    else signupsByDay.set(day, [profile.id]);
  }

  const withoutProfile = new Set<string>();
  const isStudent = (userId: string): boolean => {
    if (!knownUsers.has(userId)) withoutProfile.add(userId);
    return students.has(userId);
  };

  // ── Evaluations and activity ──────────────────────────────────────────────

  const activeToday = new Set<string>();
  const activeThisWeek = new Set<string>();
  const markActive = (userId: string, at: number) => {
    if (at < weekStart || at >= dayEnd) return;
    activeThisWeek.add(userId);
    if (at >= dayStart) activeToday.add(userId);
  };

  const evaluatedBefore = new Set<string>();
  const evaluationsToday = new Map<string, number>();
  let evaluationCount = 0;

  for (const row of evaluations) {
    const userId = row.student_answers.user_id;
    const at = instant(row.created_at, "evaluations");
    if (at >= dayEnd || !isStudent(userId)) continue;
    // Also activity: the matching event may have been lost.
    markActive(userId, at);
    if (at < dayStart) {
      evaluatedBefore.add(userId);
    } else {
      evaluationCount += 1;
      evaluationsToday.set(userId, (evaluationsToday.get(userId) ?? 0) + 1);
    }
  }

  for (const row of activity) {
    if (isStudent(row.user_id)) markActive(row.user_id, instant(row.created_at, "analytics_events"));
  }

  let firstEvaluators = 0;
  let repeatEvaluators = 0;
  let fromAnEarlierDay = 0;
  for (const [userId, count] of evaluationsToday) {
    const earlier = evaluatedBefore.has(userId);
    if (earlier) fromAnEarlierDay += 1;
    else firstEvaluators += 1;
    if (earlier || count >= 2) repeatEvaluators += 1;
  }

  // ── Cohorts ───────────────────────────────────────────────────────────────

  const signups = signupsByDay.get(reportDate) ?? [];
  const evaluatedSameDay = signups.filter((id) => evaluationsToday.has(id)).length;

  const d1Date = addDays(reportDate, -1);
  const d1Cohort = signupsByDay.get(d1Date) ?? [];
  const d1Returned = d1Cohort.filter((id) => activeToday.has(id)).length;

  const d7Date = addDays(reportDate, -7);
  const d7Cohort = signupsByDay.get(d7Date) ?? [];
  const d7Returned = d7Cohort.filter((id) => activeToday.has(id)).length;

  return {
    row: {
      date: reportDate,
      total_users: students.size,
      new_signups: signups.length,
      dau: activeToday.size,
      wau: activeThisWeek.size,
      first_evaluators: firstEvaluators,
      evaluations: evaluationCount,
      signup_to_first_evaluation_pct: percent(evaluatedSameDay, signups.length),
      d1_retention_pct: percent(d1Returned, d1Cohort.length),
      d7_retention_pct: percent(d7Returned, d7Cohort.length),
      repeat_evaluators: repeatEvaluators,
    },
    supporting: {
      signups_evaluated_same_day: evaluatedSameDay,
      d1_cohort_date: d1Date,
      d1_cohort_size: d1Cohort.length,
      d1_returned: d1Returned,
      d7_cohort_date: d7Date,
      d7_cohort_size: d7Cohort.length,
      d7_returned: d7Returned,
      evaluators_from_an_earlier_day: fromAnEarlierDay,
    },
    data_quality: {
      admin_accounts_excluded: adminAccounts,
      test_accounts_configured: testUserIds.size,
      test_accounts_matched: testAccountsMatched,
      users_without_profile: withoutProfile.size,
    },
  };
}
