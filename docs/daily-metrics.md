# Daily metrics endpoint

`GET /api/reporting/daily-metrics` returns one finished IST day of counts for the BoardEdge Daily Metrics Sheet. It only reads, and returns no answers, events or user ids.

Status: draft. On 2026-12-28 all 41 endpoint tests and 88 Apps Script tests passed on mocks, along with the type check, lint of these files and a production build with placeholder settings. The live database, deployed endpoint and real Sheet are untested, and no settings have been created.

## Calling it

- Send `Authorization: Bearer <secret>`. Never put the secret in the URL.
- `?date=YYYY-MM-DD` is optional and defaults to yesterday in IST. Today, future dates and dates before 2026-09-12 are refused.
- Run it at 00:15 IST or later, so the last writes of the day have landed.

| Setting (server only) | Meaning | If missing |
|---|---|---|
| `DAILY_METRICS_REPORTING_SECRET` | At least 32 characters, used for nothing else | Every request gets 401 |
| `REPORTING_TEST_USER_IDS` | Comma-separated user ids of test accounts, or `none` | 503, no figures |

| Status | Meaning |
|---|---|
| 200 | Every row was read |
| 400 | Bad date or unknown parameter |
| 401 | Secret missing or wrong, or not set up |
| 500 | A read failed or was incomplete. No partial figures are returned |
| 503 | Test accounts are not configured |

## Who is counted

Accounts in `public.profiles`, except those with `role = 'admin'` and those listed in `REPORTING_TEST_USER_IDS`. The exclusion applies to every figure, numerators and denominators alike.

**Nothing in the database marks a test account.** The founder's test accounts have to be listed by id. An unlisted one counts as a student.

## Definitions

"The day" is the report date, 00:00 to 24:00 IST.

| Sheet column | Field in `row` | Definition | Source |
|---|---|---|---|
| Date (IST) | `date` | The report date | |
| Total users | `total_users` | Accounts created before the end of the day | `profiles.created_at` |
| New signups | `new_signups` | Accounts created on the day | `profiles.created_at` |
| DAU | `dau` | Distinct students active on the day | Activity events, plus evaluations |
| WAU | `wau` | Distinct students active in the 7 IST days ending on the day | Same |
| First evaluators | `first_evaluators` | Students whose first saved evaluation ever was on the day, whenever they signed up | `evaluations.created_at` |
| Evaluations | `evaluations` | Evaluations saved on the day | `evaluations.created_at` |
| Signup-to-first-evaluation % | `signup_to_first_evaluation_pct` | Of the day's new signups, the share with a saved evaluation the same day | Both tables |
| D1 retention % | `d1_retention_pct` | Of students who signed up 1 IST day earlier, the share active on the day | `profiles` and activity |
| D7 retention % | `d7_retention_pct` | Of students who signed up 7 IST days earlier, the share active on the day | Same |
| Repeat evaluators | `repeat_evaluators` | Students who evaluated on the day and have at least 2 evaluations ever by its end | `evaluations.created_at` |

- Percentages run from 0 to 100 with one decimal place. They are `null` when the denominator is 0. Leave the cell blank, not 0.
- `supporting` holds the counts behind each percentage. With small cohorts, read those first: 1 of 2 is 50%.
- D1 and D7 on a row describe the signups of 1 and 7 days before, not that row's signups. The cohort dates are in `supporting`.

### First and repeat evaluators overlap

Decided on 2026-12-28: for now, "repeat" keeps the meaning `/admin` uses, a second or later evaluation at any time, even minutes after the first.

| Student on the day | First | Repeat |
|---|---|---|
| Saves their first evaluation ever, and no more | Yes | No |
| Saves their first and second on the same day | **Yes** | **Yes** |
| Saves one, having evaluated on an earlier day | No | Yes |

- Don't add the two columns together: a student in the middle row is counted twice.
- Repeat evaluators is not a count of students who came back on another day. That is `supporting.evaluators_from_an_earlier_day`, which the Sheet does not store.
- First evaluators plus `evaluators_from_an_earlier_day` equals everyone who evaluated on the day.
- The meaning matches `/admin`, but the numbers may not: `/admin` counts from events, over a longer window, with admin and test accounts included.

### What "active" means

At least one saved evaluation, or one event the student caused: a page view while signed in, a login, choosing a question and so on. The full list is `IS_STUDENT_ACTIVITY` in `src/lib/reporting/daily-metrics.ts`.

These carry a student's id but do not count:

- Events the crons write: reattempt prompts, weekly plans, parent reports sent.
- Email and parent-report switches, which may be used by a parent or a mail app.
- `evaluation_abandoned`, which can fire when an old tab is closed.
- Referral events, which are side effects of a signup or an answer.

### What "evaluation" means

A row in `evaluations`: typed, handwritten or practice-paper answers, both objective and written. Guest marking and `/api/evaluate-derived` save nothing, so they are not counted.

## Decisions to confirm

1. **Signup-to-first-evaluation** covers the signup day only, so a row is final straight away. A student who first evaluates a day later is never in this percentage, only in first evaluators.
2. **Class 11 testers and other non-target students are included.** `profiles.study_stage` could separate them.

## Known limits

- **Past days can change.** Deleting an account removes its profile and evaluations and unlinks its events. Promoting an account to admin removes it from past days too. Store each day's row rather than recalculating old ones.
- **Unconfirmed email signups count** as accounts.
- **Activity can be understated.** Event writes are best-effort, and blockers can stop page views.
- **Activity can be overstated slightly.** A signed-in browser can post events for its own account, and a parent using the student's browser counts as the student.
- **2026-09-12 is based on a commit date.** Event tracking was committed on 2026-09-05. When it reached production was not checked, so treat September figures with care.
- **`users_without_profile`** above 0 means some users were left out because their profile row is missing.
- **`test_accounts_matched` below `test_accounts_configured`** means a listed id is wrong or that account was deleted.
- The three reads are not one database snapshot, so an account deleted during a run can affect that run.
- Every evaluation ever saved is read on each call. That is fine at today's scale. A read past 500,000 rows fails rather than returning a short count.

## Google Sheet import

[`integrations/google-sheets/DailyMetrics.gs`](../integrations/google-sheets/DailyMetrics.gs) is an Apps Script draft that writes yesterday's row into `Sheet1`, columns A:K. It has never been run.

### Setup

Do this only after the endpoint is deployed and its two server settings exist.

1. In the metrics Sheet, open Extensions > Apps Script and paste in the file. It must be bound to that Sheet.
2. Set `EXPECTED_HOST` in the code to the site's final host name, with no `https://` or slash. It is blank in the draft, so the script refuses to run.
3. In Project Settings, add these script properties:

   | Property | Value |
   |---|---|
   | `DAILY_METRICS_URL` | *(blank here)* `https://`, the same host, then `/api/reporting/daily-metrics` |
   | `DAILY_METRICS_TOKEN` | *(blank here)* the same value as `DAILY_METRICS_REPORTING_SECRET` |

4. Format columns H:J as plain numbers, not percentages. The script stores 33.3 for 33.3% and stops if it finds a percent format.
5. Test on a copy of the Sheet first. Run `importDailyMetrics` by hand and approve the permissions it asks for. A copy may need its script properties entered again.

The draft creates no trigger. If you add one later, choose a time after 00:15 IST and check the script project's timezone.

### What it does

- Sends the token only if the URL is exactly `https://` + `EXPECTED_HOST` + `/api/reporting/daily-metrics`. Redirects are not followed, so a host that redirects (for example to `www`) fails.
- Checks the Sheet before sending the token, then checks the status, date, timezone and every field before writing.
- Updates B:K if the date already has a row. Otherwise it fills A:K of the first row below the existing A:K data.
- Stops without changing any figures if a header differs, a date appears twice, or a cell in column A isn't a date or `YYYY-MM-DD` text.
- Uses a lock so two imports can't overlap.
- Logs the date, row number and fixed messages, never the token or the response.

### Limits

- **Editors of the Sheet can read the token**, because they can open the bound script and its properties. Limit edit access. The token gives access to these counts only.
- An editor can also change `EXPECTED_HOST`. The pin guards against a wrong or altered property, not against an untrusted editor.
- It imports yesterday only. A missed day is not filled in later.
- A rerun replaces manual edits and formulas in B:K for that date.
- The lock doesn't stop a person editing or sorting the Sheet during an import.
- A new row can land beside notes already in column L or beyond. Those cells are not changed.
- If the Sheet is full, one row is added at the bottom. The percent-format check then uses the last existing row, whose format the new row is expected to take. Confirm this on a copy of the Sheet.
- Changing the spreadsheet's timezone can change how existing dates are read.

## Acquisition source gap

Neither the Sheet nor the endpoint says where signups came from, so a rise in signups can't be credited to Reddit, Instagram or anything else.

| Stored today | Limit |
|---|---|
| `profiles.heard_from`, chosen at onboarding | Self-reported, and empty until onboarding is saved |
| UTM tags and referrer on browser events | First touch per browser. Lost if storage is cleared or the student changes device |
| `signup_completed` event | Written by the server without UTM tags or referrer. It has to be joined to browser events by `anon_id`, which can be missing |

`/admin` makes that join and labels anything without a tag or referrer "direct", so "direct" includes unknown.

The simplest fix would be daily signup counts by `heard_from`, with a "not answered" group. That needs a change to the endpoint and new Sheet columns or a second tab, so it is not in this draft.

## Why it differs from `/admin`

- `/admin` counts signups and evaluations from events, includes admin and test accounts, and stops at 60,000 rows.
- `/admin` counts any event with a user id as activity, including the cron's, so its retention can read higher.
- `/admin` measures D1 as 24 to 48 hours after signup. This uses IST calendar days, so a signup at 23:50 that is still active at 00:05 counts as D1 retained.

## Tests

Mocks only: no network, database, `.env` file or new package. From the repo root, on Node 24:

```powershell
node --import ./tests/support/resolve-src.mjs --test tests/daily-metrics.test.mjs
```

The Apps Script tests load `DailyMetrics.gs` with fake Google services and a synthetic host and token:

```powershell
node --test tests/daily-metrics-apps-script.test.mjs
```

The fakes can't show how Google's own services behave: permissions, real redirects, locking between two runs, date cells and number formats still need a trial on a copy of the Sheet.
