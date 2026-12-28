// tests/daily-metrics.test.mjs
//
// Mock-only tests for GET /api/reporting/daily-metrics. No network, database
// or .env file is used. Run from the repo root (Node 24):
//
//   node --import ./tests/support/resolve-src.mjs --test tests/daily-metrics.test.mjs
//
// .mjs rather than .ts so `next build` doesn't type-check this file.

import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, mock, test } from "node:test";
import { EVENTS } from "@/lib/analytics/events";
import { STUDENT_ACTIVITY_EVENTS, isCalendarDate, istDate } from "@/lib/reporting/daily-metrics";
import {
  REPORTING_SECRET_ENV,
  TEST_USERS_ENV,
  handleDailyMetricsRequest,
} from "@/lib/reporting/handler";

// ─── Fixtures ────────────────────────────────────────────────────────────────

const FAKE_SECRET = "x".repeat(40);
const DAY = "2026-12-27";
/** 00:30 IST on 28 December, so "yesterday" is DAY. */
const NOW = Date.parse("2026-12-27T19:00:00Z");
const URL_BASE = "https://boardedge.test/api/reporting/daily-metrics";

const uid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
/** An instant written as IST wall-clock time. */
const ist = (day, time = "12:00:00") => new Date(`${day}T${time}+05:30`).toISOString();

const profile = (n, day, extra = {}) => ({
  id: uid(n),
  role: "student",
  created_at: ist(day),
  ...extra,
});

let nextId = 0;
beforeEach(() => {
  nextId = 0;
});
const evaluation = (user, at) => ({
  id: uid(900_000 + ++nextId),
  created_at: at,
  student_answers: { user_id: uid(user) },
});
const event = (user, at, name = EVENTS.PAGE_VIEW) => ({
  id: ++nextId,
  user_id: user === null ? null : uid(user),
  event_name: name,
  created_at: at,
});

// ─── Mock database ───────────────────────────────────────────────────────────

/**
 * Applies the filters the code sends to in-memory rows. It has only read
 * methods, so any attempt to write throws.
 */
function mockClient(tables, { maxRows = 1000, failOn = null } = {}) {
  const selects = [];
  let requests = 0;
  const comparable = (column, value) => (column === "created_at" ? Date.parse(value) : value);

  const client = {
    from(table) {
      let rows = [...(tables[table] ?? [])];
      let limit = Infinity;
      const keep = (test) => {
        rows = rows.filter(test);
        return query;
      };
      const query = {
        select(columns) {
          selects.push({ table, columns });
          return query;
        },
        in: (c, values) => keep((r) => values.includes(r[c])),
        not: (c, operator, value) => {
          assert.deepEqual([operator, value], ["is", null]);
          return keep((r) => r[c] !== null);
        },
        gt: (c, v) => keep((r) => comparable(c, r[c]) > comparable(c, v)),
        gte: (c, v) => keep((r) => comparable(c, r[c]) >= comparable(c, v)),
        lt: (c, v) => keep((r) => comparable(c, r[c]) < comparable(c, v)),
        order(c) {
          rows.sort((a, b) => (a[c] < b[c] ? -1 : a[c] > b[c] ? 1 : 0));
          return query;
        },
        limit(n) {
          limit = n;
          return query;
        },
        then(resolve, reject) {
          requests += 1;
          const result =
            failOn === table
              ? { data: null, error: { code: "57014", message: `private detail ${uid(1)}` } }
              : { data: rows.slice(0, Math.min(limit, maxRows)), error: null };
          return Promise.resolve(result).then(resolve, reject);
        },
      };
      return query;
    },
  };
  return { client, selects, requestCount: () => requests };
}

async function call({
  tables = {},
  env = {},
  query = "",
  headers = { authorization: `Bearer ${FAKE_SECRET}` },
  ...options
} = {}) {
  const db = mockClient(tables, options);
  const createClient = mock.fn(() => db.client);
  const response = await handleDailyMetricsRequest(new Request(`${URL_BASE}${query}`, { headers }), {
    env: { [REPORTING_SECRET_ENV]: FAKE_SECRET, [TEST_USERS_ENV]: "none", ...env },
    now: () => NOW,
    createClient,
  });
  const text = await response.text();
  return { response, text, body: JSON.parse(text), db, createClient };
}

let errorLog;
beforeEach(() => {
  errorLog = mock.method(console, "error", () => {});
});
afterEach(() => {
  mock.restoreAll();
});
const logged = () => JSON.stringify(errorLog.mock.calls.map((c) => c.arguments));

// ─── Access ──────────────────────────────────────────────────────────────────

describe("access", () => {
  const refused = [
    ["secret unset", { env: { [REPORTING_SECRET_ENV]: undefined } }],
    ["secret empty, empty bearer", { env: { [REPORTING_SECRET_ENV]: "" }, headers: { authorization: "Bearer " } }],
    ["secret too short", { env: { [REPORTING_SECRET_ENV]: "short" }, headers: { authorization: "Bearer short" } }],
    ["no header", { headers: {} }],
    ["wrong secret, same length", { headers: { authorization: `Bearer ${"y".repeat(40)}` } }],
    ["secret without Bearer", { headers: { authorization: FAKE_SECRET } }],
    ["secret in the URL", { headers: {}, query: `?secret=${FAKE_SECRET}` }],
    ["cron secret", { env: { CRON_SECRET: "c".repeat(40) }, headers: { authorization: `Bearer ${"c".repeat(40)}` } }],
  ];
  for (const [name, options] of refused) {
    test(`refuses: ${name}`, async () => {
      const { response, body, createClient } = await call(options);
      assert.equal(response.status, 401);
      assert.deepEqual(body, { error: "Unauthorized" });
      assert.equal(createClient.mock.callCount(), 0);
    });
  }

  test("an unauthorised caller can't tell that exclusions are missing", async () => {
    const { response } = await call({ headers: {}, env: { [TEST_USERS_ENV]: undefined } });
    assert.equal(response.status, 401);
  });

  for (const value of [undefined, "", "not-a-uuid", `${uid(1)},`]) {
    test(`stops when test accounts are ${JSON.stringify(value)}`, async () => {
      const { response, createClient } = await call({ env: { [TEST_USERS_ENV]: value } });
      assert.equal(response.status, 503);
      assert.equal(createClient.mock.callCount(), 0);
    });
  }

  test("responses are never cached", async () => {
    const { response } = await call();
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("cache-control"), "private, no-store");
  });
});

// ─── Dates ───────────────────────────────────────────────────────────────────

describe("dates", () => {
  test("defaults to yesterday in IST", async () => {
    const { body } = await call();
    assert.equal(body.row.date, DAY);
    assert.equal(body.timezone, "Asia/Kolkata");
  });

  test("the IST day changes at 18:30 UTC", () => {
    assert.equal(istDate(Date.parse("2026-12-27T18:29:59.999Z")), "2026-12-27");
    assert.equal(istDate(Date.parse("2026-12-27T18:30:00.000Z")), "2026-12-28");
  });

  test("impossible dates are rejected", () => {
    assert.equal(isCalendarDate("2026-02-30"), false);
    assert.equal(isCalendarDate("2026-13-01"), false);
    assert.equal(isCalendarDate("2028-02-29"), true);
  });

  for (const query of [
    "?date=2026-12-28", // today, unfinished
    "?date=2027-01-05",
    "?date=2026-09-11", // before a full week of tracking
    "?date=2026-02-30",
    "?date=27-12-2026",
    "?date=",
    "?day=2026-12-20",
    "?date=2026-12-20&date=2026-12-21",
  ]) {
    test(`400 for ${query}`, async () => {
      const { response, createClient } = await call({ query });
      assert.equal(response.status, 400);
      assert.equal(createClient.mock.callCount(), 0);
    });
  }
});

// ─── Definitions ─────────────────────────────────────────────────────────────

describe("definitions", () => {
  test("a full day", async () => {
    const tables = {
      profiles: [
        profile(1, DAY), // evaluates twice on signup day
        profile(2, DAY), // never evaluates
        profile(3, "2026-12-26"), // D1 cohort, returns
        profile(4, "2026-12-26"), // D1 cohort, does not
        profile(5, "2026-12-20"), // D7 cohort, returns and evaluates again
        profile(6, "2026-12-20"), // D7 cohort, active only midweek
        profile(7, "2026-12-20"), // D7 cohort, silent
        profile(8, "2026-10-01"), // first evaluation long after signup
      ],
      evaluations: [
        evaluation(1, ist(DAY, "10:00:00")),
        evaluation(1, ist(DAY, "10:05:00")),
        evaluation(5, ist("2026-12-20")),
        evaluation(5, ist(DAY)),
        evaluation(8, ist(DAY)),
      ],
      analytics_events: [
        event(2, ist(DAY), EVENTS.SIGNUP_COMPLETED),
        event(3, ist(DAY)),
        event(6, ist("2026-12-23")),
      ],
    };
    const { body } = await call({ tables });

    assert.deepEqual(body.row, {
      date: DAY,
      total_users: 8,
      new_signups: 2,
      dau: 5, // 1, 2, 3, 5, 8
      wau: 6, // and 6
      first_evaluators: 2, // 1, 8
      evaluations: 4,
      signup_to_first_evaluation_pct: 50,
      d1_retention_pct: 50,
      d7_retention_pct: 33.3,
      repeat_evaluators: 2, // 1 (twice today), 5 (earlier day)
    });
    assert.deepEqual(body.supporting, {
      signups_evaluated_same_day: 1,
      d1_cohort_date: "2026-12-26",
      d1_cohort_size: 2,
      d1_returned: 1,
      d7_cohort_date: "2026-12-20",
      d7_cohort_size: 3,
      d7_returned: 1,
      evaluators_from_an_earlier_day: 1,
    });
  });

  test("a percentage with an empty denominator is null, not 0", async () => {
    const { body } = await call();
    assert.equal(body.row.signup_to_first_evaluation_pct, null);
    assert.equal(body.row.d1_retention_pct, null);
    assert.equal(body.row.d7_retention_pct, null);
    assert.equal(body.row.dau, 0);
  });

  test("the day includes its first instant and excludes the next day's", async () => {
    const { body } = await call({
      tables: {
        profiles: [
          profile(1, DAY, { created_at: "2026-12-26T18:30:00.000Z" }),
          profile(2, DAY, { created_at: "2026-12-27T18:30:00.000Z" }),
          profile(3, "2026-12-01"),
        ],
        evaluations: [
          evaluation(3, "2026-12-26T18:29:59.999Z"),
          evaluation(3, "2026-12-26T18:30:00.000Z"),
          evaluation(3, "2026-12-27T18:30:00.000Z"),
        ],
      },
    });
    assert.equal(body.row.new_signups, 1);
    assert.equal(body.row.total_users, 2);
    assert.equal(body.row.evaluations, 1);
    assert.equal(body.row.first_evaluators, 0);
  });

  test("WAU covers seven IST days ending on the report date", async () => {
    const { body } = await call({
      tables: {
        profiles: [profile(1, "2026-12-01"), profile(2, "2026-12-01")],
        analytics_events: [
          event(1, ist("2026-12-21", "00:00:00")),
          event(2, ist("2026-12-20", "23:59:59")),
        ],
      },
    });
    assert.equal(body.row.wau, 1);
    assert.equal(body.row.dau, 0);
  });

  test("cron, parent and tab-closing events are not student activity", async () => {
    const passive = [
      EVENTS.REATTEMPT_PROMPTS_CREATED,
      EVENTS.BOARD_PLAN_CREATED,
      EVENTS.PARENT_REPORT_SENT,
      EVENTS.PARENT_REPORTS_CHANGED,
      EVENTS.EMAIL_REMINDERS_CHANGED,
      EVENTS.EVALUATION_ABANDONED,
    ];
    const { body } = await call({
      tables: {
        profiles: [profile(1, "2026-12-26")],
        analytics_events: passive.map((name) => event(1, ist(DAY), name)),
      },
    });
    assert.equal(body.row.dau, 0);
    assert.equal(body.row.d1_retention_pct, 0);
    assert.ok(STUDENT_ACTIVITY_EVENTS.includes(EVENTS.PAGE_VIEW));
  });

  test("events never add signups or evaluations", async () => {
    const { body } = await call({
      tables: {
        profiles: [profile(1, "2026-12-01")],
        analytics_events: [
          event(1, ist(DAY), EVENTS.SIGNUP_COMPLETED),
          event(1, ist(DAY), EVENTS.EVALUATION_COMPLETED),
          event(null, ist(DAY)),
        ],
      },
    });
    assert.equal(body.row.new_signups, 0);
    assert.equal(body.row.evaluations, 0);
    assert.equal(body.row.dau, 1);
  });
});

// ─── Exclusions ──────────────────────────────────────────────────────────────

describe("exclusions", () => {
  test("admins and test accounts are left out of every figure", async () => {
    const people = [1, 2, 3];
    const { body } = await call({
      env: { [TEST_USERS_ENV]: ` ${uid(2).toUpperCase()}, ${uid(99)} ` },
      tables: {
        profiles: [profile(1, DAY, { role: "admin" }), profile(2, DAY), profile(3, DAY)],
        evaluations: people.map((n) => evaluation(n, ist(DAY))),
        analytics_events: people.map((n) => event(n, ist(DAY))),
      },
    });
    const { row } = body;
    assert.deepEqual(
      [row.total_users, row.new_signups, row.dau, row.wau, row.evaluations, row.first_evaluators],
      [1, 1, 1, 1, 1, 1],
    );
    assert.deepEqual(body.data_quality, {
      admin_accounts_excluded: 1,
      test_accounts_configured: 2,
      test_accounts_matched: 1,
      users_without_profile: 0,
    });
  });

  test("users with no profile are reported, not silently dropped", async () => {
    const { body } = await call({
      tables: { evaluations: [evaluation(7, ist(DAY))], analytics_events: [event(7, ist(DAY))] },
    });
    assert.equal(body.row.evaluations, 0);
    assert.equal(body.data_quality.users_without_profile, 1);
  });
});

// ─── Completeness ────────────────────────────────────────────────────────────

describe("completeness", () => {
  test("counts everything when the server caps responses below the page size", async () => {
    const people = Array.from({ length: 1203 }, (_, i) => i + 1);
    const { body, db } = await call({
      maxRows: 100,
      tables: {
        profiles: people.map((n) => profile(n, "2026-12-01")),
        evaluations: people.map((n) => evaluation(n, ist(DAY))),
        analytics_events: people.map((n) => event(n, ist(DAY))),
      },
    });
    assert.equal(body.row.total_users, 1203);
    assert.equal(body.row.evaluations, 1203);
    assert.equal(body.row.dau, 1203);
    // 13 pages of rows and one empty page, for each of three tables.
    assert.equal(db.requestCount(), 42);
  });

  for (const table of ["profiles", "evaluations", "analytics_events"]) {
    test(`a failed ${table} read returns no figures`, async () => {
      const { response, body } = await call({ failOn: table });
      assert.equal(response.status, 500);
      assert.deepEqual(body, { error: "Could not build the report" });
      assert.match(logged(), new RegExp(`${table} read failed \\(57014\\)`));
      assert.doesNotMatch(logged(), /private detail/);
    });
  }

  test("paging that never ends fails instead of returning a short count", async () => {
    const stuck = { data: [{ id: uid(1), role: "student", created_at: ist(DAY) }], error: null };
    const query = new Proxy(
      {},
      {
        get: (_, key) =>
          key === "then" ? (resolve, reject) => Promise.resolve(stuck).then(resolve, reject) : () => query,
      },
    );
    const response = await handleDailyMetricsRequest(
      new Request(URL_BASE, { headers: { authorization: `Bearer ${FAKE_SECRET}` } }),
      {
        env: { [REPORTING_SECRET_ENV]: FAKE_SECRET, [TEST_USERS_ENV]: "none" },
        now: () => NOW,
        createClient: () => ({ from: () => query }),
      },
    );
    assert.equal(response.status, 500);
  });
});

// ─── Privacy ─────────────────────────────────────────────────────────────────

describe("privacy", () => {
  test("reads only ids, roles and timestamps", async () => {
    const { db } = await call();
    const columns = Object.fromEntries(db.selects.map((s) => [s.table, s.columns]));
    assert.deepEqual(columns, {
      profiles: "id, role, created_at",
      evaluations: "id, created_at, student_answers!inner(user_id)",
      analytics_events: "id, user_id, created_at",
    });
  });

  test("the response holds no identifiers and no extra fields", async () => {
    const { text, body } = await call({
      env: { [TEST_USERS_ENV]: uid(2) },
      tables: {
        profiles: [profile(1, DAY, { email: "student@example.test" }), profile(2, DAY)],
        evaluations: [{ ...evaluation(1, ist(DAY)), examiner_feedback: "private feedback" }],
        analytics_events: [event(1, ist(DAY))],
      },
    });
    assert.doesNotMatch(text, /[0-9a-f]{8}-[0-9a-f]{4}-/);
    assert.doesNotMatch(text, /example\.test|private feedback|page_view/);
    assert.deepEqual(Object.keys(body).sort(), [
      "data_quality",
      "generated_at",
      "row",
      "supporting",
      "timezone",
    ]);
  });

  test("the secret reaches neither the logs nor the response", async () => {
    const failed = await call({ failOn: "profiles" });
    const unconfigured = await call({ env: { [TEST_USERS_ENV]: "bad-value" } });
    for (const text of [failed.text, unconfigured.text, logged()]) {
      assert.ok(!text.includes(FAKE_SECRET));
      assert.ok(!text.includes("bad-value"));
    }
  });
});
