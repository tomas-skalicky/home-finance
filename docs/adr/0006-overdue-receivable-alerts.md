# ADR-0006: Alerts for overdue receivables

- **Status:** Accepted
- **Date:** 2026-12-03
- **Amended by:** [ADR-0013](0013-templates-for-recurring-items.md): templates of recurring items, written daily when their amount is fixed, so a paid rent is not "not recorded". [ADR-0014](0014-overdue-alert-as-a-template-flag.md): the definition is a flag on the template of the receivable in "Opakované položky"; the daily check reads the templates. How the alerts work now, push notifications through a Telegram bot and rejected proposals included: [business logic](../business-logic.md#scn-alert-template-the-alert-as-a-flag-on-a-receivables-template)

## Context

Rent and other receivables recur, mostly monthly. The owner wants to know by e-mail when one is overdue, and wants a reminder to the tenant prepared at the same time, without having to write it. The owner described the behaviour; the details of each receivable (amount, due day, grace period) should be inferred from the existing records and confirmed by the owner, not typed in from scratch.

- Data lives only in Google Sheets ([ADR-0001](0001-public-repository-data-only-in-google-sheets.md)).
- The layout of "Pohledávky a závazky" beyond the columns the rules require is not fixed.
- The app has no server ([ADR-0003](0003-github-pages-and-google-sign-in-without-server.md)), so anything scheduled runs in Apps Script.

## Decision

### 1. The app proposes, the owner confirms

The "Upozornění" view analyzes "Pohledávky a závazky" in the browser:

- **Columns:** due date, amount and paid are found by header text ("splatn…", "částk…", "uhrazen…/zaplacen…/úhrad…"). The owner can pick another column.
- **Recurrence:** for each tenant and receivable type, at least 3 due dates in a row, one per month, quarter or year, with one missing period tolerated.
- **Proposal:** the amount and due day (the most frequent among the last six; a recent change wins ties), the due month for quarterly and yearly ones, and 5 days' grace. It shows the evidence (how many times, from when to when, how many unpaid) and a confidence.
- **Saving:** the owner checks, edits and saves the proposals into a sheet "Upozornění" in the same spreadsheet. One row per definition: active, tenant, tenant's e-mail address (since [ADR-0010](https://github.com/tomas-skalicky/home-finance/blob/38ce36f385119f8ca843e219fc4dcaa4d521685c/docs/adr/0010-tenant-emails-in-alert-definitions.md)), type, amount, repetition, due day, due month, grace days, period last alerted, note. The owner can also edit that sheet directly.

### 2. Apps Script checks daily

A time-driven trigger runs `checkOverdueReceivables` every day at about 7:00. For each active definition:

- **Which period:** the latest period whose deadline (due date + grace days) has passed. A deadline that falls into the next month (due day 28, grace 5) is therefore not missed.
- **Overdue** means the tenant's receivable of that type, with a due date in that period, is not marked as paid, or is not recorded at all. A payment date or "ano" in the paid column counts as paid.
- **Overdue triggers three things:**
  1. An e-mail alert to the owner: the tenant, the period, the due date, how many days overdue, and where the row is.
  2. A **draft** e-mail to the tenant, created in the owner's Gmail and **never sent automatically**.
  3. A separate e-mail to the owner with a link to that draft.
- **Tenant addresses:** ~~"Seznamy", column K, on the same row as the tenant's name in the named range `bereich__odberatelia`.~~ Since [ADR-0010](https://github.com/tomas-skalicky/home-finance/blob/38ce36f385119f8ca843e219fc4dcaa4d521685c/docs/adr/0010-tenant-emails-in-alert-definitions.md): the definition's column "E-mail nájemce". Without an address, no draft is made, and the alert says so.
- **Once per period:** the period is written to "Upozorněno za období", so each period is alerted once.
- **If the check cannot run** (a missing sheet or column), it e-mails the owner the reason instead.

The rules (recurrence, overdue check, e-mail texts) are in `packages/rules`, shared by the app and Apps Script ([ADR-0002](0002-react-typescript-capacitor.md)).

### 3. Least privilege for Apps Script

`appsscript.json` lists the scopes explicitly:

| Scope | For |
|---|---|
| `spreadsheets.currentonly` | The bound spreadsheet only, not all of the owner's spreadsheets |
| `script.send_mail` | Alerts to the owner (MailApp) |
| `gmail.compose` | Creating drafts through the Gmail API (advanced service). `GmailApp` would need access to the whole mailbox. |
| `script.scriptapp` | Creating the daily trigger |
| `userinfo.email` | The owner's address for alerts |

## Setup

1. Deploy the script: `npm run build:apps-script`, then `clasp push`.
2. In the Apps Script editor, run `installDailyOverdueCheck` once and allow the access it asks for.
3. In the app, open "Upozornění", check the proposals and save them.
4. Add the tenants' e-mail addresses to the definitions' column "E-mail nájemce" ([ADR-0010](https://github.com/tomas-skalicky/home-finance/blob/38ce36f385119f8ca843e219fc4dcaa4d521685c/docs/adr/0010-tenant-emails-in-alert-definitions.md); formerly "Seznamy", column K).

## Consequences

- ✅ No server: the check runs in Apps Script under the owner's account.
- ✅ Nothing is sent to a tenant without the owner: only drafts are created.
- ✅ The definitions are ordinary rows in the spreadsheet; the owner can edit them there.
- ❌ Overdue is judged from the spreadsheet only. A payment that arrived but is not marked as paid triggers an alert.
- ❌ A missing receivable row counts as overdue, because the payment cannot be confirmed. Receivables must be recorded before their deadline.
- ❌ Only the latest period whose deadline has passed is checked. If the trigger did not run for longer than a whole period, older periods are not alerted.
- ❌ The e-mail texts are fixed in Czech in `packages/rules/src/messages.ts`.

## Alternatives considered

| Alternative | Why it was rejected |
|---|---|
| Owner types each alert by hand | The data to infer it from already exists; the owner asked for proposals. |
| Send the reminder to the tenant automatically | A wrong alert (payment not yet marked) would reach the tenant. A draft keeps the owner in control. |
| `GmailApp.createDraft` | Needs access to the whole mailbox (`https://mail.google.com/`). |
| Store definitions in Script Properties | Invisible and not editable for the owner; the spreadsheet is the data store. |
