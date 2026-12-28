// tests/daily-metrics-apps-script.test.mjs
//
// Mock-only tests for integrations/google-sheets/DailyMetrics.gs. The script's
// own text runs in a node:vm context that holds fake Google services, so there
// is no network, Sheet, credential or .env file. All data is synthetic.
//
//   node --test tests/daily-metrics-apps-script.test.mjs
//
// The fakes copy only the Apps Script behaviour this script relies on. Passing
// here does not show that Google's services behave the same way.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import vm from "node:vm";

const SOURCE = readFileSync(
  new URL("../integrations/google-sheets/DailyMetrics.gs", import.meta.url),
  "utf8",
);
const BLANK_HOST = "const EXPECTED_HOST = '';";

// ─── Synthetic data ──────────────────────────────────────────────────────────

const HOST = "metrics.example.test";
const GOOD_URL = `https://${HOST}/api/reporting/daily-metrics`;
const FAKE_TOKEN = "synthetic-token-".padEnd(40, "x");
/** 00:30 IST on 28 December: still the 27th in UTC, so "yesterday" is DAY. */
const NOW = Date.parse("2026-12-27T19:00:00Z");
const DAY = "2026-12-27";

const HEADERS = [
  "Date (IST)",
  "Total users",
  "New signups",
  "DAU",
  "WAU",
  "First evaluators",
  "Evaluations",
  "Signup to first evaluation (%)",
  "D1 retention (%)",
  "D7 retention (%)",
  "Repeat evaluators",
];
/** B:K for goodBody(), with the null percentage as a blank cell. */
const METRICS = [120, 4, 15, 40, 3, 22, 50, 33.3, "", 6];
const OLD_METRICS = [1, 1, 1, 1, 1, 1, 1, 1, 1, 1];

const goodBody = () => ({
  timezone: "Asia/Kolkata",
  generated_at: "2026-12-27T19:00:00.000Z",
  row: {
    date: DAY,
    total_users: 120,
    new_signups: 4,
    dau: 15,
    wau: 40,
    first_evaluators: 3,
    evaluations: 22,
    signup_to_first_evaluation_pct: 50,
    d1_retention_pct: 33.3,
    d7_retention_pct: null,
    repeat_evaluators: 6,
  },
  supporting: {},
  data_quality: {
    admin_accounts_excluded: 1,
    test_accounts_configured: 3,
    test_accounts_matched: 3,
    users_without_profile: 0,
  },
});

// ─── Fake Google services ────────────────────────────────────────────────────

// Fixed offsets, correct for the December dates used here.
const OFFSET_HOURS = { "Asia/Kolkata": 5.5, "Etc/UTC": 0, "America/New_York": -5 };
const HOUR_MS = 60 * 60 * 1000;

function offsetMs(timezone) {
  assert.ok(timezone in OFFSET_HOURS, `unexpected timezone ${timezone}`);
  return OFFSET_HOURS[timezone] * HOUR_MS;
}
/** The Date a Sheet returns for a date cell: midnight in the Sheet's timezone. */
const dateCell = (day, timezone = "Asia/Kolkata") =>
  new Date(Date.parse(`${day}T00:00:00Z`) - offsetMs(timezone));

class FakeDate extends Date {
  constructor(...args) {
    if (args.length === 0) super(NOW);
    else super(...args);
  }
  static now() {
    return NOW;
  }
}

function fakeSheet({ rows, maxRows, percentFormat, failWrites, steps }) {
  const width = 13; // two columns beyond K, for notes
  const pad = (row) => Array.from({ length: width }, (_, i) => row[i] ?? "");
  const cells = rows.map(pad);
  while (cells.length < maxRows) cells.push(pad([]));
  const writes = [];
  let insertedRows = 0;

  const sheet = {
    getMaxColumns: () => width,
    getMaxRows: () => cells.length,
    getLastRow: () => cells.findLastIndex((row) => row.some((cell) => cell !== "")) + 1,
    insertRowAfter(row) {
      insertedRows += 1;
      cells.splice(row, 0, pad([]));
    },
    getRange(row, column, rowCount, columnCount) {
      assert.ok(row >= 1 && column >= 1 && rowCount >= 1 && columnCount >= 1, "invalid range");
      assert.ok(row + rowCount - 1 <= cells.length, "range is below the sheet");
      assert.ok(column + columnCount - 1 <= width, "range is right of the sheet");
      const read = () =>
        cells.slice(row - 1, row - 1 + rowCount).map((r) => r.slice(column - 1, column - 1 + columnCount));
      return {
        getValues: read,
        getDisplayValues: () => read().map((r) => r.map(String)),
        getNumberFormats: () =>
          read().map((r) => r.map((_, i) => (percentFormat && column + i === 9 ? "0.0%" : "General"))),
        setValues(values) {
          // Array.from: these arrays come from the vm context.
          const plain = Array.from(values, (r) => Array.from(r));
          assert.equal(plain.length, rowCount, "row count must match the range");
          for (const r of plain) assert.equal(r.length, columnCount, "width must match the range");
          if (failWrites) throw new Error("synthetic write failure");
          steps.push("write");
          writes.push({ row, column, values: plain });
          plain.forEach((r, i) => r.forEach((v, j) => (cells[row - 1 + i][column - 1 + j] = v)));
        },
      };
    },
  };
  return { sheet, cells, writes, inserted: () => insertedRows };
}

/** Runs importDailyMetrics() once and reports everything it touched. */
function run({
  host = HOST,
  properties = { DAILY_METRICS_URL: GOOD_URL, DAILY_METRICS_TOKEN: FAKE_TOKEN },
  headers = HEADERS,
  rows = [],
  maxRows = 20,
  sheetTimezone = "Asia/Kolkata",
  sheetName = "Sheet1",
  percentFormat = false,
  failWrites = false,
  lock = "free",
  status = 200,
  body = goodBody(),
  text = JSON.stringify(body),
  fetchError = null,
} = {}) {
  const steps = [];
  const fetches = [];
  const logs = [];
  const fake = fakeSheet({ rows: [headers, ...rows], maxRows, percentFormat, failWrites, steps });
  const before = fake.cells.map((row) => [...row]);

  const documentLock = {
    tryLock() {
      if (lock === "busy") return false;
      steps.push("lock");
      return true;
    },
    releaseLock: () => steps.push("release"),
  };
  const context = vm.createContext({
    Date: FakeDate,
    console: {
      log: (...args) => logs.push(["log", ...args]),
      warn: (...args) => logs.push(["warn", ...args]),
    },
    LockService: { getDocumentLock: () => (lock === "unbound" ? null : documentLock) },
    PropertiesService: {
      getScriptProperties: () => ({ getProperty: (name) => properties[name] ?? null }),
    },
    SpreadsheetApp: {
      getActiveSpreadsheet: () => ({
        getSheetByName: (name) => (name === sheetName ? fake.sheet : null),
        getSpreadsheetTimeZone: () => sheetTimezone,
      }),
      flush: () => steps.push("flush"),
    },
    Utilities: {
      formatDate(date, timezone, pattern) {
        assert.equal(pattern, "yyyy-MM-dd");
        return new Date(date.getTime() + offsetMs(timezone)).toISOString().slice(0, 10);
      },
      parseDate(value, timezone, pattern) {
        assert.equal(pattern, "yyyy-MM-dd");
        return dateCell(value, timezone);
      },
    },
    UrlFetchApp: {
      fetch(url, options) {
        steps.push("fetch");
        fetches.push({ url, options });
        if (fetchError) throw new Error(fetchError);
        return { getResponseCode: () => status, getContentText: () => text };
      },
    },
  });

  // The committed draft must keep its host blank; only this copy gets a fake one.
  assert.equal(SOURCE.split(BLANK_HOST).length, 2, "the draft's EXPECTED_HOST must be blank");
  const source = SOURCE.replace(BLANK_HOST, () => `const EXPECTED_HOST = ${JSON.stringify(host)};`);
  vm.runInContext(source, context, { filename: "DailyMetrics.gs" });

  let error = null;
  try {
    context.importDailyMetrics();
  } catch (err) {
    error = err;
  }
  return { error, steps, fetches, logs, before, ...fake };
}

function assertSaved(result) {
  assert.equal(result.error, null, result.error?.message);
  assert.deepEqual(result.steps, ["lock", "fetch", "write", "flush", "release"]);
}

/** The run failed as expected, changed no cell and logged no success. */
function assertNothingWritten(result, message, { fetched }) {
  assert.ok(result.error, "expected the import to fail");
  assert.match(result.error.message, message);
  assert.equal(result.writes.length, 0);
  assert.equal(result.inserted(), 0);
  assert.deepEqual(result.cells, result.before);
  assert.equal(result.fetches.length, fetched ? 1 : 0);
  assert.equal(result.logs.filter(([level]) => level === "log").length, 0);
  if (result.steps.includes("lock")) assert.equal(result.steps.at(-1), "release");
}

// ─── Pinned URL and request ──────────────────────────────────────────────────

describe("pinned URL", () => {
  test("the draft as committed has no host and refuses to run", () => {
    assertNothingWritten(run({ host: "" }), /EXPECTED_HOST is not set/, { fetched: false });
  });

  for (const host of [`https://${HOST}`, `${HOST}/`, `${HOST}:8443`, `user@${HOST}`, "localhost"]) {
    test(`refuses the pinned host ${host}`, () => {
      const properties = {
        DAILY_METRICS_URL: `https://${host}/api/reporting/daily-metrics`,
        DAILY_METRICS_TOKEN: FAKE_TOKEN,
      };
      assertNothingWritten(run({ host, properties }), /EXPECTED_HOST is not set/, { fetched: false });
    });
  }

  for (const url of [
    undefined,
    "",
    GOOD_URL.replace("https:", "http:"),
    GOOD_URL.replace(HOST, "other.example.test"),
    GOOD_URL.replace(HOST, `${HOST}.other.example.test`),
    GOOD_URL.replace(HOST, `${HOST}@other.example.test`),
    GOOD_URL.replace(HOST, `${HOST}:8443`),
    GOOD_URL.replace(HOST, HOST.toUpperCase()),
    `https://${HOST}/api/other`,
    `${GOOD_URL}/`,
    `${GOOD_URL}?date=${DAY}`,
    `${GOOD_URL}#x`,
    ` ${GOOD_URL}`,
  ]) {
    test(`sends nothing when the URL is ${JSON.stringify(url)}`, () => {
      const properties = { DAILY_METRICS_URL: url, DAILY_METRICS_TOKEN: FAKE_TOKEN };
      assertNothingWritten(run({ properties }), /does not match the pinned host/, { fetched: false });
    });
  }

  for (const token of [undefined, "", "short", `${FAKE_TOKEN}\n`, `${FAKE_TOKEN} x`]) {
    test(`sends nothing when the token is ${JSON.stringify(token)}`, () => {
      const properties = { DAILY_METRICS_URL: GOOD_URL, DAILY_METRICS_TOKEN: token };
      assertNothingWritten(run({ properties }), /DAILY_METRICS_TOKEN is missing/, { fetched: false });
    });
  }

  test("sends one GET, with the token only in the header and redirects off", () => {
    const result = run();
    assertSaved(result);
    assert.equal(result.fetches.length, 1);
    const [{ url, options }] = result.fetches;
    assert.equal(url, `${GOOD_URL}?date=${DAY}`);
    assert.equal(options.method, "get");
    assert.equal(options.followRedirects, false);
    assert.equal(options.validateHttpsCertificates, true);
    assert.equal(options.muteHttpExceptions, true);
    assert.deepEqual(Object.entries(options.headers), [["Authorization", `Bearer ${FAKE_TOKEN}`]]);
  });
});

// ─── Response validation ─────────────────────────────────────────────────────

describe("response validation", () => {
  for (const status of [204, 301, 302, 307, 308, 400, 401, 404, 429, 500, 503]) {
    test(`status ${status} writes nothing, even with a valid body`, () => {
      assertNothingWritten(run({ status }), new RegExp(`status ${status}`), { fetched: true });
    });
  }

  test("a failed request writes nothing", () => {
    assertNothingWritten(run({ fetchError: "synthetic network failure" }), /failed before a response/, {
      fetched: true,
    });
  });

  for (const text of ["", "<html>private page</html>", '{"row":']) {
    test(`text that isn't JSON writes nothing: ${JSON.stringify(text)}`, () => {
      assertNothingWritten(run({ text }), /not valid JSON/, { fetched: true });
    });
  }

  for (const text of ["null", "[]", "42", "{}"]) {
    test(`the wrong JSON shape writes nothing: ${text}`, () => {
      assertNothingWritten(run({ text }), /unexpected shape/, { fetched: true });
    });
  }

  const broken = [
    ["wrong timezone", (b) => (b.timezone = "UTC"), /unexpected shape/],
    ["row is an array", (b) => (b.row = Object.values(b.row)), /unexpected shape/],
    ["missing field", (b) => delete b.row.dau, /missing or extra fields/],
    ["extra field", (b) => (b.row.extra = 1), /missing or extra fields/],
    ["another date", (b) => (b.row.date = "2026-12-26"), /"date"/],
    ["renamed field", (b) => { delete b.row.wau; b.row.weekly = 1; }, /"wau"/],
    ["count as text", (b) => (b.row.dau = "15"), /"dau"/],
    ["negative count", (b) => (b.row.evaluations = -1), /"evaluations"/],
    ["fractional count", (b) => (b.row.total_users = 1.5), /"total_users"/],
    ["null count", (b) => (b.row.repeat_evaluators = null), /"repeat_evaluators"/],
    ["percentage over 100", (b) => (b.row.d1_retention_pct = 100.1), /"d1_retention_pct"/],
    ["negative percentage", (b) => (b.row.d7_retention_pct = -0.1), /"d7_retention_pct"/],
    ["percentage as text", (b) => (b.row.d7_retention_pct = "33.3"), /"d7_retention_pct"/],
    ["no data_quality", (b) => delete b.data_quality, /data_quality/],
    ["bad data_quality", (b) => (b.data_quality.users_without_profile = "0"), /data_quality/],
  ];
  for (const [name, change, message] of broken) {
    test(`writes nothing: ${name}`, () => {
      const body = goodBody();
      change(body);
      assertNothingWritten(run({ body }), message, { fetched: true });
    });
  }

  test("0% is saved as 0 and an empty denominator as a blank", () => {
    const body = goodBody();
    body.row.d1_retention_pct = 0;
    const result = run({ body });
    assertSaved(result);
    assert.equal(result.cells[1][8], 0);
    assert.equal(result.cells[1][9], "");
  });

  test("data-quality problems warn but still save", () => {
    const body = goodBody();
    body.data_quality.test_accounts_matched = 2;
    body.data_quality.users_without_profile = 1;
    const result = run({ body });
    assertSaved(result);
    assert.equal(result.logs.filter(([level]) => level === "warn").length, 2);
  });
});

// ─── Dates and duplicates ────────────────────────────────────────────────────

describe("dates and duplicates", () => {
  test("asks for yesterday in IST whatever the Sheet's timezone", () => {
    for (const sheetTimezone of Object.keys(OFFSET_HOURS)) {
      const result = run({ sheetTimezone });
      assertSaved(result);
      assert.equal(result.fetches[0].url, `${GOOD_URL}?date=${DAY}`);
      assert.deepEqual(result.cells[1][0], dateCell(DAY, sheetTimezone));
    }
  });

  test("finds a date cell stored in the Sheet's own timezone", () => {
    const sheetTimezone = "America/New_York";
    const result = run({ sheetTimezone, rows: [[dateCell(DAY, sheetTimezone), ...OLD_METRICS]] });
    assertSaved(result);
    assert.equal(result.writes[0].row, 2);
  });

  const duplicates = [
    ["text twice", [[DAY], [DAY]]],
    ["a date cell and text", [[dateCell(DAY)], [` ${DAY} `]]],
    ["another day than the one imported", [["2026-12-20"], ["2026-12-21"], ["2026-12-20"]]],
  ];
  for (const [name, rows] of duplicates) {
    test(`rejects duplicates before sending the token: ${name}`, () => {
      assertNothingWritten(run({ rows }), /is on rows \d+ and \d+/, { fetched: false });
    });
  }

  for (const value of ["27/12/2026", "Total", 46383, true]) {
    test(`rejects the unclear date ${JSON.stringify(value)}`, () => {
      assertNothingWritten(run({ rows: [[value]] }), /row 2 is not a recognised date/, { fetched: false });
    });
  }
});

// ─── Upsert ──────────────────────────────────────────────────────────────────

describe("upsert", () => {
  test("adds the first row in column order", () => {
    const result = run();
    assertSaved(result);
    assert.deepEqual(result.writes, [{ row: 2, column: 1, values: [[dateCell(DAY), ...METRICS]] }]);
  });

  test("updates only B:K of the matching row", () => {
    const rows = [
      ["2026-12-26", ...OLD_METRICS, "note 26"],
      [DAY, ...OLD_METRICS, "note 27", "more"],
      ["2026-12-28", ...OLD_METRICS],
    ];
    const result = run({ rows });
    assertSaved(result);
    assert.deepEqual(result.writes, [{ row: 3, column: 2, values: [METRICS] }]);
    assert.deepEqual(result.cells[2], [DAY, ...METRICS, "note 27", "more"]);
    for (const i of [0, 1, 3]) assert.deepEqual(result.cells[i], result.before[i]);
  });

  test("running again updates the row it added", () => {
    const first = run();
    assertSaved(first);
    const second = run({ rows: [first.cells[1]] });
    assertSaved(second);
    assert.deepEqual(second.writes, [{ row: 2, column: 2, values: [METRICS] }]);
    assert.deepEqual(second.cells, first.cells);
  });

  test("ignores notes beyond K when choosing the new row, and keeps them", () => {
    const note = [...Array(11).fill(""), "a note"];
    const result = run({ rows: [["2026-12-26", ...OLD_METRICS], note, [], note] });
    assertSaved(result);
    assert.equal(result.writes[0].row, 3);
    assert.equal(result.cells[2][11], "a note");
    assert.equal(result.cells[4][11], "a note");
  });

  test("adds one row when the Sheet is full", () => {
    const result = run({ rows: [["2026-12-26", ...OLD_METRICS]], maxRows: 2 });
    assertSaved(result);
    assert.equal(result.inserted(), 1);
    assert.equal(result.writes[0].row, 3);
  });
});

// ─── Failure without a write ─────────────────────────────────────────────────

describe("failure without a write", () => {
  test("a changed header stops the run before the token is sent", () => {
    const headers = HEADERS.with(3, "WAU").with(4, "DAU");
    assertNothingWritten(run({ headers }), /Header 4 should be "DAU"/, { fetched: false });
  });

  test("a missing Sheet1 stops the run before the token is sent", () => {
    assertNothingWritten(run({ sheetName: "Renamed" }), /was not found/, { fetched: false });
  });

  test("a percent format is refused for new and existing rows", () => {
    for (const rows of [[], [[DAY, ...OLD_METRICS]]]) {
      assertNothingWritten(run({ rows, percentFormat: true }), /uses a percent format/, { fetched: true });
    }
  });

  // Regression: the row used to be added before the format was checked.
  test("a percent format on a full Sheet leaves no empty row", () => {
    const rows = [["2026-12-26", ...OLD_METRICS]];
    assertNothingWritten(run({ rows, maxRows: 2, percentFormat: true }), /uses a percent format/, {
      fetched: true,
    });
  });

  test("another import holding the lock stops this one", () => {
    const result = run({ lock: "busy" });
    assertNothingWritten(result, /Another import is running/, { fetched: false });
    assert.deepEqual(result.steps, []); // it must not release a lock it doesn't hold
  });

  test("a script not bound to a Sheet stops", () => {
    assertNothingWritten(run({ lock: "unbound" }), /must be bound/, { fetched: false });
  });

  test("a rejected write releases the lock and reports no success", () => {
    assertNothingWritten(run({ failWrites: true }), /synthetic write failure/, { fetched: true });
  });
});

// ─── Privacy ─────────────────────────────────────────────────────────────────

describe("privacy", () => {
  const cases = {
    success: {},
    "refused status": { status: 500, text: "private response" },
    "bad JSON": { text: "private response" },
    "bad field": { body: { ...goodBody(), row: { ...goodBody().row, dau: "private response" } } },
    "fetch error quoting the request": { fetchError: `private response Bearer ${FAKE_TOKEN}` },
  };
  for (const [name, options] of Object.entries(cases)) {
    test(`no token or response text in logs or errors: ${name}`, () => {
      const { logs, error } = run(options);
      const visible = JSON.stringify(logs) + String(error?.stack ?? "") + String(error?.cause ?? "");
      assert.ok(!visible.includes(FAKE_TOKEN));
      assert.ok(!visible.includes("private response"));
    });
  }

  test("a successful run logs only the date, row and outcome", () => {
    assert.deepEqual(run().logs, [["log", `Daily metrics for ${DAY}: row 2 added.`]]);
  });
});
