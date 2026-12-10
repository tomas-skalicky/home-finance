# ADR-0010: Tenants' e-mail addresses in the alert definitions

- **Status:** Accepted
- **Date:** 2026-12-03
- **Amends:** [ADR-0006](0006-overdue-receivable-alerts.md), where the tenants' addresses live and which receivables get proposals
- **Amended by:** [ADR-0013](0013-templates-for-recurring-items.md): the template of a recurring item is to become the one source, with the alert a flag on it. [ADR-0014](0014-overdue-alert-as-a-template-flag.md): done; "E-mail nájemce" is a column of the receivable's template. [ADR-0021](0021-record-columns-and-debtor-email.md): the column is "E-mail dlužníka"; a sheet still headed "E-mail nájemce" is read the same

## Context

[ADR-0006](0006-overdue-receivable-alerts.md) took the tenant's address for the reminder draft from "Seznamy", column K, on the same row as the tenant's name in the named range `bereich__odberatelia`. That had drawbacks:

- "Seznamy" holds the dropdown lists. Column K was the only column there that is not a list, and it worked only while it stayed next to the tenants' list, row for row. Sorting the list, or inserting a tenant into it, quietly paired names with the wrong addresses.
- The address is needed only by the alerts, but it was edited in another sheet than the alerts, and the app could not edit it.
- The app now edits the lists in "Seznamy" through their named ranges (adding and deleting cells inside a range). A column that must stay aligned with a range does not survive that.

The proposals also offered a "starting point" for every name in the named range of tenants, even one with no receivable at all. A tenant the owner only owes money to (a deposit to return, a liability) got an alert proposal for the owner's own debt.

## Decision

1. **The address is a column of the alert definition.** The sheet "Upozornění" gets the column "E-mail nájemce", after "Odběratel". Each definition carries the address its reminder draft goes to; a tenant with two definitions has it in both. It may be empty: then no draft is made, and the owner's alert says so.
2. **The column is required**, like the other columns of "Upozornění". A sheet without it is reported by the app, which offers to add the missing columns at the end of the header row, and by the daily check, which tells the owner instead of running. Columns are found by header text, so the new column may stand anywhere.
3. **Values are written under their headers**, both when a definition is added and when it is edited, so a sheet whose columns were moved or added later stays correct.
4. **The address is checked** (something@domain.tld, no spaces) in the app when it is entered, and in Apps Script before a draft is made. An address that is not one makes no draft; the alert names the column to fix.
5. **The app offers the address it knows**: a proposal for a tenant that already has a saved definition is prefilled with that definition's address.
6. **Proposals only for the owner's receivables ("moje pohledávky").** Proposals are built only from rows of the type "Pohledávka". A name from the list of tenants without any receivable gets no proposal, and liabilities ("Závazek") never lead to one. The owner can still add any alert by hand.
7. **"Seznamy" no longer holds addresses.** The app and Apps Script stop reading column K; the demo spreadsheet has no such column.

## Migration of an existing spreadsheet

1. Deploy the new Apps Script: `npm run build:apps-script`, then `clasp push`. Until the column exists, the daily check reports "List „Upozornění“ nemá sloupce: E-mail nájemce." instead of running.
2. Add the column: in the app, "Upozornění" → "Doplnit chybějící sloupce" (adds "E-mail nájemce" at the end of the header row), or type the header "E-mail nájemce" into any empty column of row 1 by hand.
3. Copy each tenant's address from "Seznamy", column K, into "E-mail nájemce" of every definition of that tenant (in the sheet, or with "Upravit" in the app).
4. Optionally delete the addresses from "Seznamy", column K; nothing reads them any more.

## Consequences

- ✅ The address sits next to the definition that uses it; nothing depends on two columns staying aligned.
- ✅ The app edits it with the definition, and checks it.
- ✅ The lists in "Seznamy" can be edited freely, by the owner or the app.
- ✅ No alert is proposed for money the owner owes.
- ❌ A tenant's address is repeated in each of the tenant's definitions; changing it means changing each of them.
- ❌ Existing spreadsheets need the one-time migration above; until then the daily check does not run (and says so).
- ❌ A tenant without any receivable yet gets no proposal; the owner adds the alert by hand.

## Alternatives considered

| Alternative | Why it was rejected |
|---|---|
| Keep column K, also editable in the app | It still depends on staying aligned with a named range, which list editing breaks. |
| A separate sheet "Nájemci" (tenant → address) | One more sheet to keep consistent with the tenants' list, for one value used only by the alerts. |
| An optional column (old sheets keep working without drafts) | Drafts would silently stop after the deploy; a missing column is reported instead. |
| Keep proposing for every tenant in the list | It proposed alerts for liabilities to tenants, which the owner never wants. |
