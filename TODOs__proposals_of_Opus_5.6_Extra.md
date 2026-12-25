# Improvement proposals by Claude Opus 5.6

A review of the whole repository on 2026-12-25, at commit `c40f8a8`: code, docs, tests, CI and TODOs. It is a snapshot; line numbers and findings are those of that commit.

## The prompt

> Check the whole repo and propose improvements including UX, DX, AI-Experience (guardrails), code quality, TODOs. Be concise, but detailed enough. For each proposal write a reasons, size of the surface of the change, benefits, costs, alternative solutions.

## Summary

| # | Proposal | Area | Size |
|---|---|---|---|
| 1 | [A partly paid item counts as fully paid](#1-a-partly-paid-item-counts-as-fully-paid) | Bug | S–M |
| 2 | [Retrying a failed save writes the row twice](#2-retrying-a-failed-save-writes-the-row-twice) | Bug | S |
| 3 | [An expired sign-in throws away a filled-in form](#3-an-expired-sign-in-throws-away-a-filled-in-form) | Bug, UX | M |
| 4 | [One failed Gmail draft stops the whole overdue check](#4-one-failed-gmail-draft-stops-the-whole-overdue-check) | Bug | S |
| 5 | [Edit forms and delete confirmations open off screen](#5-edit-forms-and-delete-confirmations-open-off-screen) | Bug, UX | S–M |
| 6 | ["Pracuji…" disappears while a page is still loading](#6-pracuji-disappears-while-a-page-is-still-loading) | Bug, UX | S |
| 7 | [A start page showing what needs attention](#7-a-start-page-showing-what-needs-attention) | UX | M–L |
| 8 | [Understandable errors and automatic retry](#8-understandable-errors-and-automatic-retry) | UX | M |
| 9 | [Enforce the key rules instead of only writing them down](#9-enforce-the-key-rules-instead-of-only-writing-them-down) | AI guardrails | S |
| 10 | [Start sessions with the right Node.js](#10-start-sessions-with-the-right-nodejs) | AI, DX | S |
| 11 | [Make the docs cheaper for AI to read](#11-make-the-docs-cheaper-for-ai-to-read) | AI | S |
| 12 | [Tests that can simulate failures](#12-tests-that-can-simulate-failures) | Code quality | M |
| 13 | [Split the largest views and share helpers](#13-split-the-largest-views-and-share-helpers) | Code quality | L |
| 14 | [Tighten CI](#14-tighten-ci) | DX, security | S |
| 15 | [Refresh TODOs.md](#15-refresh-todosmd) | TODOs | S |
| 16 | [Small fixes](#16-small-fixes) | Housekeeping | S |

**Sizes** are estimates: **S** is up to about 5 files, **M** about 5–15, **L** more.

**Recommended order:** 1–5 first, as small separate pull requests, then 9 and 10.

**What was checked:** bugs 1–6 were reproduced with throwaway tests, against the fake Google of `e2e/fakes` and the Apps Script harness of `test/apps-script`. The Android build and a real spreadsheet were not tested. The other proposals come from reading the code and the configuration.

## Bugs

### 1. A partly paid item counts as fully paid

- **Reasons:** after paying 5,000 of a 15,000 rent, "Nedoplatek" showed 10,000, but "Uhrazeno" disappeared from the row's menu and the daily check reported "paid". `SCN-PAY-FORM` promises payment in parts. The cause: any date in the paid column means paid, and the first payment writes one.
- **Surface (S–M):** one "is it settled" rule in `packages/rules`, [`SheetListView.vue`](app/src/views/SheetListView.vue#L122), the scenario and tests, the rebuilt bundle and a `clasp push`.
- **Benefits:** unpaid remainders are no longer missed.
- **Costs:** old rows with a leftover "Nedoplatek" may start alerting.
- **Alternatives:** write the paid date only once the item is fully paid. It is simpler, but the row then does not show the first payment's date.

### 2. Retrying a failed save writes the row twice

- **Reasons:** the app adds the row, then sets its dropdowns in a second request ([`RowForm.vue`](app/src/components/RowForm.vue#L272)). If the second fails, the form stays open and "Uložit" adds the row again. For "Uhrazeno" that means duplicate income in the tax overview.
- **Surface (S):** `RowForm.vue` and one test.
- **Benefits:** no duplicates from this failure.
- **Costs:** a saved row may lack its dropdowns, so the app must say so.
- **Alternatives:** send both in one request. That is cleaner, but dates and amounts would no longer be read as if typed.

### 3. An expired sign-in throws away a filled-in form

- **Reasons:** after about an hour, saving removes the form, and that page has no sign-in button. The app knows the expiry time but only displays it.
- **Surface (M):** `session.ts`, a shared "not signed in" block (now copied in 6 views), and tests.
- **Benefits:** no retyping.
- **Costs:** the sign-in window must open from a click, and Android needs its own check.
- **Alternatives:** warn a few minutes before expiry, or store drafts on the device (conflicts with [ADR-0001](docs/adr/0001-public-repository-data-only-in-google-sheets.md)).

### 4. One failed Gmail draft stops the whole overdue check

- **Reasons:** the alerted period is saved only after the draft is made ([`overdue-alerts.js`](apps-script/overdue-alerts.js#L146)). With Gmail failing for three simulated days, the owner got the same e-mail three times and the second tenant was never checked.
- **Surface (S):** one script, a test and a `clasp push`. Also report problems found by the daily recording (`recurring-items.js`), which only logs them now.
- **Benefits:** each tenant is checked independently.
- **Costs:** a failed draft is not retried, so the e-mail must say so.
- **Alternatives:** rely on Google's trigger-failure e-mails, which does not unblock the other tenants.

### 5. Edit forms and delete confirmations open off screen

- **Reasons:** choosing "Upravit" or "Smazat" on the last row opens them entirely above the visible area, on desktop and phone, even with 10 rows per page. Only the alert form scrolls into view.
- **Surface (S–M):** two forms (`RowForm.vue`, `TemplateForm.vue`) and the confirmations in 4 views.
- **Benefits:** the menu no longer seems to do nothing.
- **Costs:** some test changes.
- **Alternatives:** a native `<dialog>`. Recommended for the confirmations, because it also handles focus and Escape.

### 6. "Pracuji…" disappears while a page is still loading

- **Reasons:** all pages share one busy flag ([`session.ts`](app/src/session.ts#L46)), and whichever request finishes first clears it. After a quick page switch, with slowed-down responses, the buttons were enabled for 3.5 s before the list arrived.
- **Surface (S):** `session.ts` and one test.
- **Benefits:** no actions on half-loaded data.
- **Costs:** low.
- **Alternatives:** a busy flag per view, which is more code.

## UX

### 7. A start page showing what needs attention

- **Reasons:** overdue rents, items to record and faulty rows are spread over 8 tabs.
- **Surface (M–L):** one view, the navigation, both languages, a scenario and tests. Most of the rules already exist.
- **Benefits:** one glance replaces three pages, especially on a phone.
- **Costs:** a ninth tab and more Google requests at start.
- **Alternatives:** number badges on the existing tabs, which is cheaper but less clear.

### 8. Understandable errors and automatic retry

- **Reasons:** Czech pages show "Chyba: Sheets API 429: Quota exceeded" or "Chyba: The Google sign-in window was closed". The Slovak UI still shows some Czech texts.
- **Surface (M):** `app/src/google/`, `session.ts` and both language files.
- **Benefits:** errors say what to do, and brief outages fix themselves.
- **Costs:** the retry must cover reads only, or it creates duplicates.
- **Alternatives:** translate only the five most common errors.

## AI guardrails

### 9. Enforce the key rules instead of only writing them down

- **Reasons:** the rules for AI sessions are only prose in `CLAUDE.md`. A session may have connectors to Google Sheets, Drive or Gmail, and a local `.clasp.json` points to a real script. `--no-verify` skips the local denylist, the only check that knows real names.
- **Surface (S):**
  - a committed `.claude/settings.json` that blocks `clasp push`, `--no-verify`, force pushes, `gh pr merge`, reading `.denylist` and editing generated files,
  - a `CLAUDE.md` rule against using the real spreadsheet,
  - a narrower local git exclude, where it hides all of `.claude/`.
- **Benefits:** protects private data and `main`.
- **Costs:** occasional extra prompts. Command patterns can be bypassed, so GitHub's branch rules remain the backstop.
- **Alternatives:** hooks, which are stricter but are code to maintain.

### 10. Start sessions with the right Node.js

- **Reasons:** the shell of the reviewing session had Node.js 22.23.3, but the repository requires 26.15.1, so `npm install` refused to run.
- **Surface (S):** a session-start script that sets Node.js and checks the git hooks and `.denylist`.
- **Benefits:** no failed first steps, including in new worktrees.
- **Costs:** one more script.
- **Alternatives:** a dev container ([TODOs.md](TODOs.md), item 17), or a quick fix for one computer only:

  ```bash
  nvm alias default 26.15.1
  ```

### 11. Make the docs cheaper for AI to read

- **Reasons:** [`docs/business-logic.md`](docs/business-logic.md) has 10,600 words, with lines up to 1,220 characters.
- **Surface (S):** two lines in `CLAUDE.md`: find the `SCN-…` heading and read only that section.
- **Benefits:** fewer tokens per session.
- **Costs:** almost none.
- **Alternatives:** split the file by area. It is tidier, but links and the test-matrix script must change.

## Code quality and DX

### 12. Tests that can simulate failures

- **Reasons:** the fake Google cannot make a single request fail, which is why bug 2 went unnoticed. There are no component or accessibility tests.
- **Surface (M):** `e2e/fakes/fakeSheets.ts` first (S), then items 8 and 9 of [TODOs.md](TODOs.md).
- **Benefits:** catches the kind of bug found here.
- **Costs:** two new dev dependencies and slightly longer CI.
- **Alternatives:** only the failure option in the fake, which gives most of the value.

### 13. Split the largest views and share helpers

- **Reasons:** `SheetListView.vue` has 716 lines and `AlertsView.vue` 637. The "row unchanged?" check and the dropdown request exist twice, and one type four times.
- **Surface (L, in slices):** shared helpers first (about 6 files), then the payment and deletion logic.
- **Benefits:** safer changes and less for AI to read.
- **Costs:** no visible gain, and conflicts with open branches.
- **Alternatives:** extract only when a feature touches the code. Recommended once the helpers are shared.

### 14. Tighten CI

- **Reasons:** CI never compiles the Android app. GitHub Actions use movable tags such as `@v4`, although two workflows can write to the repository and npm packages wait 14 days. CI also runs twice per pull-request commit (`push` and `pull_request`).
- **Surface (S):** the workflow files.
- **Benefits:** catches broken Android upgrades, reduces supply-chain risk and halves the CI runs of pull requests.
- **Costs:** a slower Android job, and pinned actions need updating.
- **Alternatives:** a weekly Android build, or Dependabot for actions only.

## TODOs and small fixes

### 15. Refresh TODOs.md

- **Reasons:** [TODOs.md](TODOs.md) was last checked on 2026-12-07 and cites deleted ADRs. Document numbering is partly built through templates.
- **Surface (S):** `TODOs.md` and the status in the README.
  - Keep the bank import (1) first, starting with CSV, but after proposal 1.
  - Move 7, 8 and 9 up, and combine 5 with 11.
  - Drop 15 (credentials in GitHub), 16 and 17.
- **Benefits:** a list that can be trusted.
- **Costs:** it goes stale again without upkeep.
- **Alternatives:** GitHub issues, which pull requests close automatically.

### 16. Small fixes

- **Reasons and surface (S):**
  - **Document number example:** the UI hint, a test and two code comments use another prefix than the made-up `ABC-SPR-…` of the docs. Use the made-up one everywhere.
  - **Android backup:** `allowBackup="true"` may copy saved filters, including names, to Google's backup. Turn it off.
  - **Old worktrees** (local only): five take 1.5 GB and their commits are all in `main`. Two have an uncommitted generated file, so check those before deleting.
  - **Local `main`** was two dependency pull requests behind GitHub.
- **Benefits:** better privacy and less clutter.
- **Costs:** little effort.
- **Alternatives:** fix each one when that area is next touched.
