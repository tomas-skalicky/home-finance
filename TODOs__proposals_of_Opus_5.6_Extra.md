# Improvement proposals by Claude Opus 5.6

A review of the whole repository on 2026-12-25, at commit `c40f8a8`: code, docs, tests, CI and TODOs. The findings and line numbers are those of that commit. The solutions and the tables of options were added later the same day; for proposals 1, 2, 3 and 6 they describe what was built.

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

**Pull requests** implement 1 ([pull request 63](https://github.com/tomas-skalicky/home-finance/pull/63)), 2 ([pull request 65](https://github.com/tomas-skalicky/home-finance/pull/65)), 3 and 6 ([pull request 64](https://github.com/tomas-skalicky/home-finance/pull/64)).

**In the tables** of options, "chosen" is what was built and "recommended" what is proposed.

**What was checked:** bugs 1–6 were reproduced with throwaway tests, against the fake Google of `e2e/fakes` and the Apps Script harness of `test/apps-script`. The Android build and a real spreadsheet were not tested. The other proposals come from reading the code and the configuration.

## Bugs

### 1. A partly paid item counts as fully paid

- **Reasons:** after paying 5,000 of a 15,000 rent, "Nedoplatek" showed 10,000, but "Uhrazeno" disappeared from the row's menu and the daily check reported "paid". `SCN-PAY-FORM` promises payment in parts. The cause: any date in the paid column means paid, and the first payment writes one.
- **Surface (S–M):** one "is it settled" rule in `packages/rules`, [`SheetListView.vue`](app/src/views/SheetListView.vue#L122), the scenario and tests, the rebuilt bundle and a `clasp push`.
- **Benefits:** unpaid remainders are no longer missed.
- **Costs:** old rows with a leftover "Nedoplatek" may start alerting.

**Solution:** Implemented in [pull request 63](https://github.com/tomas-skalicky/home-finance/pull/63). One rule, `readPaidState` in `packages/rules`, decides whether a row is settled and what remains; the app and the daily check share it. A row whose paid column says paid stays open when "Nedoplatek" (or else the amount less the amount paid) is above 0. "Uhrazeno" stays in its menu and offers the rest, and the alert and the tenant's draft name what remains. A row marked by hand, with an empty "Částka inkasa / úhrady", stays paid. "Zopakovat" no longer copies the amount paid and the shortfall, which could settle the new row too early.

| Option | How it works | For | Against | Verdict |
|---|---|---|---|---|
| One shared rule for "settled" | Reads the paid column together with the amount paid and the shortfall | Works for the app and the daily check; no new column; the first payment's date stays in the row | Old rows with a leftover shortfall reopen | **Chosen** |
| Paid date only when fully paid | "Uhrazeno" leaves the paid column empty until nothing remains | Simplest; the meaning of the paid column does not change | The row does not show when a part was paid; rows already paid in part stay wrong | Rejected |
| Only warn when a smaller amount is saved | A message; the row still counts as paid | Smallest change | The daily check stays silent about the rest | Rejected |

### 2. Retrying a failed save writes the row twice

- **Reasons:** the app adds the row, then sets its dropdowns in a second request ([`RowForm.vue`](app/src/components/RowForm.vue#L272)). If the second fails, the form stays open and "Uložit" adds the row again. For "Uhrazeno" that means duplicate income in the tax overview.
- **Surface (S):** `RowForm.vue` and one test.
- **Benefits:** no duplicates from this failure.
- **Costs:** a saved row may lack its dropdowns, so the app must say so.

**Solution:** Implemented in [pull request 65](https://github.com/tomas-skalicky/home-finance/pull/65). The row counts as saved as soon as Google has written it, so the form closes even when the second request, which sets the dropdowns, fails. The app then says that the row is saved, not to add it again, and that "Upravit" and "Uložit" set the dropdowns. "Uhrazeno" goes on to mark the item as paid. Not covered by any option: Google writes the row, but its answer gets lost; the app cannot tell, and saving again adds the row twice.

| Option | How it works | For | Against | Verdict |
|---|---|---|---|---|
| Two requests, the row counts as saved | The form closes after the first request; a warning if the second fails | Google reads the values as typed and reports the row number; small change | A row can lack its dropdowns until it is edited | **Chosen** |
| One request with ready-made values | `batchUpdate` writes cells and dropdowns together | All or nothing | The app must parse dates and amounts itself, and a mistake stores text; it must find the row number first and could overwrite a row added meanwhile | Rejected |
| One request with pasted text | `batchUpdate` with `pasteData` and the dropdowns | All or nothing; values are probably read as typed | That reading is not documented and needs a test on a real spreadsheet; the same risk with the row number | Rejected |

### 3. An expired sign-in throws away a filled-in form

- **Reasons:** after about an hour, saving removes the form, and that page has no sign-in button. The app knows the expiry time but only displays it.
- **Surface (M):** `session.ts`, a shared "not signed in" block (now copied in 6 views), and tests.
- **Benefits:** no retyping.
- **Costs:** the sign-in window must open from a click, and Android needs its own check.

**Solution:** Implemented in [pull request 64](https://github.com/tomas-skalicky/home-finance/pull/64). A rejected token no longer closes the page: the form stays with its values, and "Přihlásit se znovu" appears on the same page. After signing in, the app reads again only what was left unfinished, such as a list that did not load or the choices of a dropdown. Nothing is stored in the browser, so reloading the page or opening another page of the app still drops the form.

| Option | How it works | For | Against | Verdict |
|---|---|---|---|---|
| Keep the form in memory | The page stays open while signed out, with a sign-in button | Covers the expiry; no record data in the browser; fits ADR-0001 | Lost on a page reload | **Chosen** |
| `sessionStorage` | Saves the draft for this browser tab | Survives a reload too | Tenant names and amounts stay in the browser until cleared; other pages of the same `github.io` address opened in the tab can read them; needs an exception to ADR-0001 and code to restore and clear drafts | Later, if reloads turn out to lose forms |
| `localStorage` | Saves the draft on the device | Survives closing the browser | As above, and the data stays for good; conflicts with ADR-0001 | Rejected |
| Warn before the expiry | A message a few minutes ahead | Small | The form is still lost when the warning is missed | Rejected |
| Refresh token | The app renews the sign-in itself | No interruption | Needs a server with the client secret; conflicts with ADR-0003 | Rejected |

### 4. One failed Gmail draft stops the whole overdue check

- **Reasons:** the alerted period is saved only after the draft is made ([`overdue-alerts.js`](apps-script/overdue-alerts.js#L146)). With Gmail failing for three simulated days, the owner got the same e-mail three times and the second tenant was never checked.
- **Surface (S):** one script, a test and a `clasp push`. Also report problems found by the daily recording (`recurring-items.js`), which only logs them now.
- **Benefits:** each tenant is checked independently.
- **Costs:** a failed draft is not retried, so the e-mail must say so.

**Solution:** In `overdue-alerts.js`, handle each tenant in its own `try`/`catch`, and write "Upozorněno za období" right after the owner has been notified, before the draft is made. If the draft fails, the owner gets an e-mail that names the tenant and says that no draft was made. Errors of one tenant are logged and collected into one message at the end. `recurring-items.js` reports missing sheets and columns through the same `Notifier` instead of only logging them. Tests: a failing draft, and a tenant after it that is still checked.

| Option | How it works | For | Against | Verdict |
|---|---|---|---|---|
| Handle each tenant separately, save the period first | `try`/`catch` per tenant; period, then draft | No repeated e-mails; the other tenants are checked; the owner learns what failed | A failed draft is not made again | **Recommended** |
| Also retry failed drafts the next day | Remember "alerted, draft missing" per template | The draft comes in the end | Needs another column or stored state; more cases to test | Only if drafts fail often |
| Make the draft before notifying | Draft, notice, then period | One notice could cover both | A Gmail failure would hide the overdue payment itself | Rejected |
| Rely on Google's failure e-mails | No change; Apps Script reports failed triggers | No work | Generic text; the other tenants stay unchecked | Rejected |

### 5. Edit forms and delete confirmations open off screen

- **Reasons:** choosing "Upravit" or "Smazat" on the last row opens them entirely above the visible area, on desktop and phone, even with 10 rows per page. Only the alert form scrolls into view.
- **Surface (S–M):** two forms (`RowForm.vue`, `TemplateForm.vue`) and the confirmations in 4 views.
- **Benefits:** the menu no longer seems to do nothing.
- **Costs:** some test changes.

**Solution:** Confirmations move into one shared component built on the native `<dialog>`, opened with `showModal()`: it is always in view, keeps the focus inside, closes with Escape and returns the focus. `RowForm.vue` and `TemplateForm.vue` scroll into view and focus their first field when they open, as `AlertForm.vue` already does; the few lines for it become one shared function.

| Option | How it works | For | Against | Verdict |
|---|---|---|---|---|
| `<dialog>` for confirmations, scrolling for forms | Shared confirmation component, shared scroll function | Right for both: a short question on top, a long form in the page; accessible without a library | Two mechanisms; some test changes | **Recommended** |
| Scroll to everything | `scrollIntoView` for forms and confirmations | Smallest change | The page jumps for a yes/no question, and the row in question leaves the view | Second choice |
| `<dialog>` for everything | Forms open as dialogs too | One mechanism | Long forms in a dialog are awkward on a phone, and the list behind cannot be looked at while typing | Rejected |
| Open the form in the table, under its row | An extra table row holds the form | Closest to the record | Wide forms in a table that scrolls sideways; the largest rewrite | Rejected |

### 6. "Pracuji…" disappears while a page is still loading

- **Reasons:** all pages share one busy flag ([`session.ts`](app/src/session.ts#L46)), and whichever request finishes first clears it. After a quick page switch, with slowed-down responses, the buttons were enabled for 3.5 s before the list arrived.
- **Surface (S):** `session.ts` and one test.
- **Benefits:** no actions on half-loaded data.
- **Costs:** low.

**Solution:** Implemented in [pull request 64](https://github.com/tomas-skalicky/home-finance/pull/64), because signing in and the load it starts overlap. `session.ts` counts the running actions, and "busy" lasts until the last one has ended.

| Option | How it works | For | Against | Verdict |
|---|---|---|---|---|
| Count the running actions | A number instead of a yes/no flag | A few lines in one file; no view changes | A slow request of a page already left keeps the new page busy a little longer | **Chosen** |
| A busy flag per view | Each view tracks its own requests | Exact for each page | Changes in every view, and nested views need care | Rejected |
| Cancel requests when leaving a page | `AbortController` per view | Saves requests, too | A write must never be cancelled half-way, so reads and writes need separate handling | Later, if loading gets slow |

## UX

### 7. A start page showing what needs attention

- **Reasons:** overdue rents, items to record and faulty rows are spread over 8 tabs.
- **Surface (M–L):** one view, the navigation, both languages, a scenario and tests. Most of the rules already exist.
- **Benefits:** one glance replaces three pages, especially on a phone.
- **Costs:** a ninth tab and more Google requests at start.

**Solution:** A page "Přehled" that becomes the default once a spreadsheet is open. It has three short lists, each linking to its page: overdue and partly paid receivables (`checkOverdue`), items to record now (`orderTemplates`), and the number of faulty rows (`validateRows`). It only reads, fresh each time, and stores nothing (ADR-0001). It starts with links and gets actions such as "Zapsat" later, if the owner misses them.

| Option | How it works | For | Against | Verdict |
|---|---|---|---|---|
| A start page | A new view with three lists | Everything at a glance, also on a phone; the rules exist | A ninth tab; more requests at start | **Recommended** |
| Badges on the tabs | A number next to "Upozornění", "Opakované položky" and the records | No new page; cheap | The same requests at start; a number says little, and tabs outside the view on a phone hide theirs | Second choice |
| A summary above each list | A line at the top of the existing pages | Smallest change | The owner still has to visit every page | Rejected |
| A daily summary by e-mail | Apps Script sends the same lists | Works without opening the app | One more e-mail a day; nothing to click in the app | Possible addition |

### 8. Understandable errors and automatic retry

- **Reasons:** Czech pages show "Chyba: Sheets API 429: Quota exceeded" or "Chyba: The Google sign-in window was closed". The Slovak UI still shows some Czech texts.
- **Surface (M):** `app/src/google/`, `session.ts` and both language files.
- **Benefits:** errors say what to do, and brief outages fix themselves.
- **Costs:** the retry must cover reads only, or it creates duplicates.

**Solution:** Google's errors get a code instead of an English text (sign-in window closed or blocked, access denied, spreadsheet not found, quota, network, other), and one function turns the code into a Czech or Slovak message that says what to do. The technical text stays available behind "Podrobnosti". Reads are repeated up to three times with growing pauses after 429, 5xx and network errors; writes never are. The Slovak UI shows the repetition and the due-day choice in Slovak, while the sheet keeps the Czech values.

| Option | How it works | For | Against | Verdict |
|---|---|---|---|---|
| Error codes, and retry of reads | A mapping in one place; retry in `requestJson` for `GET` only | Clear messages in both languages; short outages go unnoticed | Every existing error text is touched | **Recommended** |
| Translate only the five most common errors | A small mapping, no retry | Little work | The quota error still interrupts | Good first step |
| Retry writes, too | The same retry for every request | Fewer failed saves | A write whose answer got lost would be done twice | Rejected |
| Show Google's text as it is | No change | No work | English, and it does not say what to do | Rejected |

## AI guardrails

### 9. Enforce the key rules instead of only writing them down

- **Reasons:** the rules for AI sessions are only prose in `CLAUDE.md`. A session may have connectors to Google Sheets, Drive or Gmail, and a local `.clasp.json` points to a real script. `--no-verify` skips the local denylist, the only check that knows real names.
- **Surface (S):**
  - a committed `.claude/settings.json` that blocks `clasp push`, `--no-verify`, force pushes, `gh pr merge`, reading `.denylist` and editing generated files,
  - a `CLAUDE.md` rule against using the real spreadsheet,
  - a narrower local git exclude, where it hides all of `.claude/`.
- **Benefits:** protects private data and `main`.
- **Costs:** occasional extra prompts. Command patterns can be bypassed, so GitHub's branch rules remain the backstop.

**Solution:** A committed `.claude/settings.json` denies `clasp push`, `--no-verify`, force pushes and reading `.denylist`, `.clasp.json` and `app/.env`, and denies editing `apps-script/generated-rules.js` and `docs/test-matrix.md`. `gh pr merge` asks first instead of being denied, because the owner sometimes asks for a merge. `CLAUDE.md` gets one rule: never read or change the real spreadsheet, and never copy values from it into the repository. Permissions for connectors belong into the local settings, since their names differ per account. The local git exclude is narrowed to `.claude/worktrees/`, so the settings file can be committed.

| Option | How it works | For | Against | Verdict |
|---|---|---|---|---|
| Permission rules in the repository | `.claude/settings.json` with deny and ask rules | Applies to every session and worktree; no code | Matches command text, so it can be bypassed; it stops mistakes, not intent | **Recommended** |
| Hooks | A script checks each command before it runs | Can check more than the text, such as the branch | Code to write, test and keep working | If a rule turns out too coarse |
| Only prose in `CLAUDE.md` | No change | No work | Nothing enforces it | Rejected |
| Sandbox without network and credentials | Sessions run in isolation | The strongest protection | Pull requests, CI results and package installs need exceptions | Rejected for now |

### 10. Start sessions with the right Node.js

- **Reasons:** the shell of the reviewing session had Node.js 22.23.3, but the repository requires 26.15.1, so `npm install` refused to run.
- **Surface (S):** a session-start script that sets Node.js and checks the git hooks and `.denylist`.
- **Benefits:** no failed first steps, including in new worktrees.
- **Costs:** one more script.

**Solution:** A session-start hook in `.claude/settings.json` runs a short script: it puts the Node.js version of `.nvmrc` on the `PATH`, and prints one line when that version is not installed, `core.hooksPath` is not set or `.denylist` is missing. It installs and changes nothing by itself.

| Option | How it works | For | Against | Verdict |
|---|---|---|---|---|
| Session-start hook | A script in `scripts/`, called at the start | Follows `.nvmrc`; works in every worktree; finds missing hooks, too | One more script; only for Claude Code | **Recommended** |
| Change the default version | `nvm alias default 26.15.1` | One command, helps at once | One computer only; again wrong after the next upgrade; affects other projects | Do it now as a stopgap |
| Accept any Node.js 26 | A range in `engines` | Fewer refusals | Does not help with 22; gives up the exact pin of the dependency policy | Rejected |
| Dev container | The whole environment as an image | The same everywhere | Heavy for one contributor; Chrome, Android SDK and phone need extra setup | Rejected |

### 11. Make the docs cheaper for AI to read

- **Reasons:** [`docs/business-logic.md`](docs/business-logic.md) has 10,600 words, with lines up to 1,220 characters.
- **Surface (S):** two lines in `CLAUDE.md`: find the `SCN-…` heading and read only that section.
- **Benefits:** fewer tokens per session.
- **Costs:** almost none.

**Solution:** `CLAUDE.md` gets two lines: `docs/business-logic.md` is long, so find the scenario with `grep -n "SCN-…"` and read only that section; the test matrix is generated and is never read as a whole.

| Option | How it works | For | Against | Verdict |
|---|---|---|---|---|
| A reading rule in `CLAUDE.md` | Two lines | No restructuring; works at once | Relies on the session following it | **Recommended** |
| Split the file by area | `docs/business-logic/records.md`, `alerts.md`, … | Shorter files for people, too | Many links and the test-matrix script change; open branches conflict | If the file keeps growing |
| Instructions per folder | A `CLAUDE.md` in `app/`, `apps-script/` and `packages/rules/` | Loaded only where needed | Several files to keep up to date; the scenarios stay in one file | Possible addition |
| Shorten the scenarios | Remove reasons and examples | Fewer words | Loses why things are as they are, which prevents wrong changes | Rejected |

## Code quality and DX

### 12. Tests that can simulate failures

- **Reasons:** the fake Google cannot make a single request fail, which is why bug 2 went unnoticed. There are no component or accessibility tests.
- **Surface (M):** `e2e/fakes/fakeSheets.ts` first (S), then items 8 and 9 of [TODOs.md](TODOs.md).
- **Benefits:** catches the kind of bug found here.
- **Costs:** two new dev dependencies and slightly longer CI.

**Solution:** First, `FakeSheets` learns to fail one chosen request with a given status, so any save can be tested when its second or third request fails. [Pull request 65](https://github.com/tomas-skalicky/home-finance/pull/65) brings a small start: `dropdownsFail` refuses the requests that set dropdowns. Then axe checks each page once in the existing end-to-end tests, and component tests with `@vue/test-utils` cover `RowForm.vue`, whose logic is the most complex.

| Option | How it works | For | Against | Verdict |
|---|---|---|---|---|
| Failures in the fake, then axe, then component tests | Three small steps | The first step alone finds the kind of bug found here; each step is useful by itself | Two new dev dependencies in the end | **Recommended** |
| Only failures in the fake | The first step | Most of the value, no dependency | Accessibility stays unchecked; form logic is tested only through the browser | Good first step |
| Component tests first | Tests of the forms without a browser | Fast; no wait for CI | Google has to be faked a second time; does not test the real sequence of requests | Second choice |
| A nightly test against real Google | A dedicated test account | Finds differences between the fake and Google | Credentials in GitHub; flaky; failures come late | Rejected |

### 13. Split the largest views and share helpers

- **Reasons:** `SheetListView.vue` has 716 lines and `AlertsView.vue` 637. The "row unchanged?" check and the dropdown request exist twice, and one type four times.
- **Surface (L, in slices):** shared helpers first (about 6 files), then the payment and deletion logic.
- **Benefits:** safer changes and less for AI to read.
- **Costs:** no visible gain, and conflicts with open branches.

**Solution:** In slices, each its own pull request without a change in behaviour. (1) Shared helpers: the "row unchanged?" check, the dropdown request, the type of `withToken`, `mode` and `wholeNumber`, and header texts taken from `packages/rules`. (2) Payment (`startPay`, `onPaid`) and deletion move from `SheetListView.vue` into composables. (3) The proposals section of `AlertsView.vue` becomes a component. Slices 2 and 3 only after the pull requests that touch these files are merged.

| Option | How it works | For | Against | Verdict |
|---|---|---|---|---|
| Helpers first, then slices | Three or more small pull requests | Each is easy to review; the duplicates go first | The large files shrink slowly | **Recommended** |
| Only when a feature touches the code | No separate work | No conflicts, no extra review | The duplicates stay until then, and fixes have to be made twice | After slice 1 |
| One large refactoring | Everything at once | Done in one go | Hard to review; conflicts with every open branch; the highest risk | Rejected |
| A lint limit on file length | ESLint `max-lines` as a warning | Stops further growth | Fixes nothing; splitting only to satisfy a number | Possible addition |

### 14. Tighten CI

- **Reasons:** CI never compiles the Android app. GitHub Actions use movable tags such as `@v4`, although two workflows can write to the repository and npm packages wait 14 days. CI also runs twice per pull-request commit (`push` and `pull_request`).
- **Surface (S):** the workflow files.
- **Benefits:** catches broken Android upgrades, reduces supply-chain risk and halves the CI runs of pull requests.
- **Costs:** a slower Android job, and pinned actions need updating.

**Solution:** Three changes in `.github/workflows/`. (1) A job runs `gradlew assembleDebug` when `app/` or the package files change. (2) Every action is pinned to a commit hash with its version as a comment, and Dependabot proposes updates for `github-actions` only. (3) `ci.yml` runs on pushes to `main` and on pull requests, no longer on every pushed branch. The secret scan keeps running on every push, since a pushed branch is public. With (3), the end-to-end tests run only once a pull request is open.

| Option | How it works | For | Against | Verdict |
|---|---|---|---|---|
| Android build when relevant files change | A path filter on the job | Broken upgrades are found before the merge | Some minutes for these pull requests; not a required check, as it does not always run | **Recommended** |
| Android build once a week | A scheduled workflow | Cheap | Found up to a week after the merge | Second choice |
| Pin actions, updates by Dependabot | Commit hashes and one configuration file | A moved tag cannot change what runs with write access | One more bot with pull requests | **Recommended** |
| Extend the own dependency script to actions | `dependency-policy.mjs` updates the hashes | One policy, 14 days included | More own code to maintain | If Dependabot gets in the way |
| Push runs only on `main` | A branch filter in `ci.yml` | Half the runs for pull requests | No CI result before the pull request is open | **Recommended** |
| Cancel the older of two runs | `concurrency` in `ci.yml` | Branches without a pull request are still tested | `push` and `pull_request` still both run, unless grouped with care | Second choice |

## TODOs and small fixes

### 15. Refresh TODOs.md

- **Reasons:** [TODOs.md](TODOs.md) was last checked on 2026-12-07 and cites deleted ADRs. Document numbering is partly built through templates.
- **Surface (S):** `TODOs.md` and the status in the README.
  - Keep the bank import (1) first, starting with CSV, but after proposal 1.
  - Move 7, 8 and 9 up, and combine 5 with 11.
  - Drop 15 (credentials in GitHub), 16 and 17.
- **Benefits:** a list that can be trusted.
- **Costs:** it goes stale again without upkeep.

**Solution:** One pull request updates `TODOs.md` against `main`: new check date, no references to deleted ADRs, the order and removals listed above, and the document numbering narrowed to what is missing. Each remaining item says what "done" means in one sentence. The README status names document numbers from templates as built.

| Option | How it works | For | Against | Verdict |
|---|---|---|---|---|
| Refresh the file | Edit `TODOs.md` and the README | Simple; the list stays next to the code and is readable for AI sessions | Goes stale again without upkeep | **Recommended** |
| GitHub issues | One issue per item, the file only links to them | Closed by pull requests; discussion and labels | Public; a session needs `gh` to read them | If the list grows or others contribute |
| An external board | For example Trello | Comfortable on a phone | Away from the code; pull requests do not close anything | Rejected |
| Keep it as it is | No change | No work | Wrong references and finished items mislead | Rejected |

### 16. Small fixes

- **Reasons and surface (S):**
  - **Document number example:** the UI hint, a test and two code comments use another prefix than the made-up `ABC-SPR-…` of the docs. Use the made-up one everywhere.
  - **Android backup:** `allowBackup="true"` may copy saved filters, including names, to Google's backup. Turn it off.
  - **Old worktrees** (local only): five take 1.5 GB and their commits are all in `main`. Two have an uncommitted generated file, so check those before deleting.
  - **Local `main`** was two dependency pull requests behind GitHub.
- **Benefits:** better privacy and less clutter.
- **Costs:** little effort.

**Solution:** One small pull request replaces the example prefix with `ABC-SPR-…` in both language files, the test and the two comments, and sets `android:allowBackup="false"`. The two local points need no pull request: look at the uncommitted generated file in the two worktrees, then remove all five with `git worktree remove`.

| Option | How it works | For | Against | Verdict |
|---|---|---|---|---|
| One pull request for both changes in the repository | Text, test, comments and the Android manifest | Done at once, quick to review | Two unrelated topics in one pull request | **Recommended** |
| Fix each one when that area is next touched | No separate work | No extra review | Easily forgotten; the backup setting affects privacy | Rejected |
| Backup rules instead of no backup | An XML file excludes only the web view's data | Other app data would still be backed up | The app has no other data worth a backup | Rejected |
| Keep the old worktrees | No change | Nothing can be lost | 1.5 GB, and searches find old copies of the code | Rejected |

