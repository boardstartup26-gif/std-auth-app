// src/lib/reporting/handler.ts
//
// Everything GET /api/reporting/daily-metrics does, with its environment,
// clock and database client passed in so tests can run it on mocks.
//
// Order matters: the secret is checked before anything else is looked at, so
// a caller without it learns nothing, not even whether reporting is set up.

import { timingSafeEqual } from "node:crypto";
import type { createAdminClient } from "@/lib/supabase/server";
import {
  MetricsReadError,
  computeDailyMetrics,
  isCalendarDate,
  istDate,
  loadMetricsInput,
} from "./daily-metrics";

/** Dedicated to this endpoint. Never reuse CRON_SECRET, which can send email. */
export const REPORTING_SECRET_ENV = "DAILY_METRICS_REPORTING_SECRET";
/** Comma-separated user ids of test accounts, or "none" to state there are none. */
export const TEST_USERS_ENV = "REPORTING_TEST_USER_IDS";

const MIN_SECRET_LENGTH = 32;
const DAY_MS = 24 * 60 * 60 * 1000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

// Event tracking was committed on 5 September 2026. Any earlier report would
// have an incomplete seven-day window and understate active users.
export const EARLIEST_REPORT_DATE = "2026-09-12";

export interface HandlerDeps {
  env: Record<string, string | undefined>;
  now: () => number;
  createClient: () => ReturnType<typeof createAdminClient>;
}

function authorised(request: Request, secret: string | undefined): boolean {
  if (!secret || secret.length < MIN_SECRET_LENGTH) return false;
  const expected = Buffer.from(`Bearer ${secret}`);
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  return expected.length === given.length && timingSafeEqual(expected, given);
}

/**
 * Null when unset or malformed. No column marks a test account, so an unset
 * list must stop the report instead of quietly counting them as students.
 */
function parseTestUserIds(value: string | undefined): Set<string> | null {
  const text = value?.trim().toLowerCase();
  if (!text) return null;
  if (text === "none") return new Set();
  const ids = text.split(",").map((id) => id.trim());
  return ids.every((id) => UUID.test(id)) ? new Set(ids) : null;
}

function reply(body: unknown, status = 200): Response {
  return Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
}

export async function handleDailyMetricsRequest(request: Request, deps: HandlerDeps): Promise<Response> {
  if (!authorised(request, deps.env[REPORTING_SECRET_ENV])) {
    return reply({ error: "Unauthorized" }, 401);
  }

  const testUserIds = parseTestUserIds(deps.env[TEST_USERS_ENV]);
  if (!testUserIds) {
    console.error(`[BoardEdge] daily metrics: ${TEST_USERS_ENV} is unset or malformed`);
    return reply({ error: "Test account exclusions are not configured" }, 503);
  }

  // Unknown parameters are refused: a mistyped `date` would otherwise return
  // yesterday's figures under the wrong heading.
  const params = new URL(request.url).searchParams;
  if ([...params.keys()].some((key) => key !== "date") || params.getAll("date").length > 1) {
    return reply({ error: "Only one `date` parameter is accepted" }, 400);
  }

  const now = deps.now();
  const yesterday = istDate(now - DAY_MS);
  const reportDate = params.get("date") ?? yesterday;
  if (!isCalendarDate(reportDate)) {
    return reply({ error: "`date` must be a real date written YYYY-MM-DD" }, 400);
  }
  if (reportDate > yesterday || reportDate < EARLIEST_REPORT_DATE) {
    return reply(
      { error: `\`date\` must be a finished IST day, from ${EARLIEST_REPORT_DATE} to yesterday` },
      400,
    );
  }

  try {
    const input = await loadMetricsInput(deps.createClient(), reportDate);
    const metrics = computeDailyMetrics(reportDate, input, testUserIds);
    return reply({ timezone: "Asia/Kolkata", generated_at: new Date(now).toISOString(), ...metrics });
  } catch (err) {
    // Only our own messages are logged. A raw provider error can quote rows.
    console.error(
      "[BoardEdge] daily metrics failed:",
      err instanceof MetricsReadError ? err.message : "unexpected error",
    );
    return reply({ error: "Could not build the report" }, 500);
  }
}
