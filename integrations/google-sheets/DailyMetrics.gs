/**
 * BoardEdge Daily Metrics: writes yesterday's row (IST) into Sheet1, A:K.
 *
 * DRAFT, never run. Setup and limits: docs/daily-metrics.md.
 * Must be bound to the Sheet (Extensions > Apps Script), not standalone.
 *
 * Errors and logs contain only messages written in this file: never the token,
 * the response body, or a raw fetch error.
 *
 * @OnlyCurrentDoc
 */

// The only host the token may be sent to, for example "www.example.com".
// Kept in code, apart from the URL property, so changing the property alone
// can't redirect the token. Blank on purpose: the script refuses to run.
const EXPECTED_HOST = '';
const EXPECTED_PATH = '/api/reporting/daily-metrics';

// Script property names. Values are entered in Project Settings, never here.
const URL_PROPERTY = 'DAILY_METRICS_URL';
const TOKEN_PROPERTY = 'DAILY_METRICS_TOKEN';

const SHEET_NAME = 'Sheet1';
const REPORT_TIMEZONE = 'Asia/Kolkata';
const LOCK_WAIT_MS = 30000;

// Sheet columns A:K in order, with the endpoint field each one holds.
const COLUMNS = [
  { header: 'Date (IST)', field: 'date', kind: 'date' },
  { header: 'Total users', field: 'total_users', kind: 'count' },
  { header: 'New signups', field: 'new_signups', kind: 'count' },
  { header: 'DAU', field: 'dau', kind: 'count' },
  { header: 'WAU', field: 'wau', kind: 'count' },
  { header: 'First evaluators', field: 'first_evaluators', kind: 'count' },
  { header: 'Evaluations', field: 'evaluations', kind: 'count' },
  { header: 'Signup to first evaluation (%)', field: 'signup_to_first_evaluation_pct', kind: 'percent' },
  { header: 'D1 retention (%)', field: 'd1_retention_pct', kind: 'percent' },
  { header: 'D7 retention (%)', field: 'd7_retention_pct', kind: 'percent' },
  { header: 'Repeat evaluators', field: 'repeat_evaluators', kind: 'count' },
];

/** The function to run. Safe to repeat: the same date updates the same row. */
function importDailyMetrics() {
  const lock = LockService.getDocumentLock();
  if (!lock) throw new Error('This script must be bound to the metrics Sheet.');
  if (!lock.tryLock(LOCK_WAIT_MS)) throw new Error('Another import is running. Nothing was changed.');

  try {
    const config = readConfig_();
    const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = spreadsheet.getSheetByName(SHEET_NAME);
    if (!sheet) throw new Error('Sheet "' + SHEET_NAME + '" was not found.');

    // Yesterday in IST. India has no daylight saving, so 24 hours is exact.
    const date = Utilities.formatDate(
      new Date(Date.now() - 24 * 60 * 60 * 1000),
      REPORT_TIMEZONE,
      'yyyy-MM-dd'
    );

    // The Sheet is checked first, so the token isn't sent if the row can't be saved.
    const target = findTarget_(sheet, spreadsheet.getSpreadsheetTimeZone(), date);
    const row = fetchRow_(config, date);
    writeRow_(sheet, spreadsheet.getSpreadsheetTimeZone(), target, row);
    SpreadsheetApp.flush();
    console.log('Daily metrics for ' + date + ': row ' + target.row + (target.exists ? ' updated.' : ' added.'));
  } finally {
    lock.releaseLock();
  }
}

// ─── Configuration ───────────────────────────────────────────────────────────

function readConfig_() {
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(EXPECTED_HOST)) {
    throw new Error('EXPECTED_HOST is not set to a plain host name.');
  }
  const properties = PropertiesService.getScriptProperties();
  const url = properties.getProperty(URL_PROPERTY) || '';
  const token = properties.getProperty(TOKEN_PROPERTY) || '';

  // The whole URL must match: no other scheme, host, port, login, path or query.
  if (url !== 'https://' + EXPECTED_HOST + EXPECTED_PATH) {
    throw new Error(URL_PROPERTY + ' is missing or does not match the pinned host and path.');
  }
  if (!/^[\x21-\x7e]{32,}$/.test(token)) {
    throw new Error(TOKEN_PROPERTY + ' is missing or malformed.');
  }
  return { url: url, token: token };
}

// ─── Endpoint ────────────────────────────────────────────────────────────────

function fetchRow_(config, date) {
  let response;
  try {
    response = UrlFetchApp.fetch(config.url + '?date=' + date, {
      method: 'get',
      headers: { Authorization: 'Bearer ' + config.token },
      followRedirects: false,
      validateHttpsCertificates: true,
      muteHttpExceptions: true,
    });
  } catch (err) {
    // The original error is dropped because it can quote the request.
    throw new Error('The metrics request failed before a response arrived.');
  }

  const status = response.getResponseCode();
  if (status !== 200) {
    throw new Error('The metrics endpoint returned status ' + status + '. Nothing was changed.');
  }

  let body;
  try {
    body = JSON.parse(response.getContentText());
  } catch (err) {
    // The original error is dropped because it can quote the response.
    throw new Error('The metrics response was not valid JSON.');
  }
  return validateBody_(body, date);
}

function isObject_(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isCount_(value) {
  return Number.isSafeInteger(value) && value >= 0;
}

function validateBody_(body, date) {
  if (!isObject_(body) || body.timezone !== REPORT_TIMEZONE || !isObject_(body.row)) {
    throw new Error('The metrics response has an unexpected shape.');
  }
  const row = body.row;
  if (Object.keys(row).length !== COLUMNS.length) {
    throw new Error('The metrics row has missing or extra fields.');
  }
  COLUMNS.forEach(function (column) {
    const value = row[column.field];
    const valid =
      column.kind === 'date'
        ? value === date
        : column.kind === 'count'
          ? isCount_(value)
          : value === null || (Number.isFinite(value) && value >= 0 && value <= 100);
    if (!valid) throw new Error('The metrics field "' + column.field + '" is missing or invalid.');
  });

  const quality = body.data_quality;
  if (
    !isObject_(quality) ||
    !isCount_(quality.test_accounts_configured) ||
    !isCount_(quality.test_accounts_matched) ||
    !isCount_(quality.users_without_profile)
  ) {
    throw new Error('The metrics response has no valid data_quality section.');
  }
  // Warnings, not failures: deleting a test account causes the first for good.
  if (quality.test_accounts_matched < quality.test_accounts_configured) {
    console.warn('Some configured test accounts were not found. Check the exclusion list.');
  }
  if (quality.users_without_profile > 0) {
    console.warn('Some users have no profile and were left out of the figures.');
  }
  return row;
}

// ─── Sheet ───────────────────────────────────────────────────────────────────

/** Finds the date's row, or the first free one. Throws if either is unclear. */
function findTarget_(sheet, sheetTimezone, date) {
  if (sheet.getMaxColumns() < COLUMNS.length) {
    throw new Error('Sheet1 has fewer than ' + COLUMNS.length + ' columns.');
  }
  const headers = sheet.getRange(1, 1, 1, COLUMNS.length).getDisplayValues()[0];
  COLUMNS.forEach(function (column, i) {
    if (headers[i].trim() !== column.header) {
      throw new Error('Header ' + (i + 1) + ' should be "' + column.header + '". Nothing was changed.');
    }
  });

  const rowsByDate = {};
  let lastUsedRow = 1;
  const lastRow = sheet.getLastRow();
  if (lastRow > 1) {
    const values = sheet.getRange(2, 1, lastRow - 1, COLUMNS.length).getValues();
    values.forEach(function (cells, i) {
      const rowNumber = i + 2;
      if (cells.some(function (cell) { return cell !== ''; })) lastUsedRow = rowNumber;
      if (cells[0] === '') return;

      const key = dateKey_(cells[0], sheetTimezone);
      if (!key) throw new Error('Column A, row ' + rowNumber + ' is not a recognised date. Nothing was changed.');
      if (rowsByDate[key]) {
        throw new Error(
          'Date ' + key + ' is on rows ' + rowsByDate[key] + ' and ' + rowNumber + '. Remove one, then retry.'
        );
      }
      rowsByDate[key] = rowNumber;
    });
  }
  // Found from A:K, not getLastRow(), which also counts notes further right.
  return rowsByDate[date]
    ? { row: rowsByDate[date], exists: true }
    : { row: lastUsedRow + 1, exists: false };
}

/** YYYY-MM-DD for a date cell or ISO text; null for anything ambiguous. */
function dateKey_(value, sheetTimezone) {
  if (Object.prototype.toString.call(value) === '[object Date]') {
    return Utilities.formatDate(value, sheetTimezone, 'yyyy-MM-dd');
  }
  const text = typeof value === 'string' ? value.trim() : '';
  return /^\d{4}-\d{2}-\d{2}$/.test(text) ? text : null;
}

function writeRow_(sheet, sheetTimezone, target, row) {
  // Checked before anything changes. A row added to a full Sheet takes its
  // formats from the last existing row, so that is the row to check.
  const maxRows = sheet.getMaxRows();
  const formatRow = Math.min(target.row, maxRows);
  const formats = sheet.getRange(formatRow, 1, 1, COLUMNS.length).getNumberFormats()[0];
  COLUMNS.forEach(function (column, i) {
    // The endpoint sends 33.3 for 33.3%; a percent format would show 3330%.
    if (column.kind === 'percent' && formats[i].indexOf('%') !== -1) {
      throw new Error('"' + column.header + '" uses a percent format. Use a plain number format instead.');
    }
  });

  // An empty denominator is null in the response and a blank cell here, not 0.
  const metrics = COLUMNS.slice(1).map(function (column) {
    return row[column.field] === null ? '' : row[column.field];
  });
  if (target.exists) {
    // The existing date cell stays exactly as it is.
    sheet.getRange(target.row, 2, 1, metrics.length).setValues([metrics]);
  } else {
    const dateCell = Utilities.parseDate(row.date, sheetTimezone, 'yyyy-MM-dd');
    if (target.row > maxRows) sheet.insertRowAfter(maxRows);
    sheet.getRange(target.row, 1, 1, COLUMNS.length).setValues([[dateCell].concat(metrics)]);
  }
}
