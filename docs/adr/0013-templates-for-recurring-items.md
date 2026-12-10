# ADR-0013: Templates for recurring receivables and liabilities

- **Status:** Accepted
- **Date:** 2026-12-07
- **Amends:** [ADR-0006](0006-overdue-receivable-alerts.md) and [ADR-0010](0010-tenant-emails-in-alert-definitions.md): a receivable that is entered on time can no longer cause a false overdue alert, and the template is to become the one place that describes a recurring item
- **Amended by:** [ADR-0014](0014-overdue-alert-as-a-template-flag.md): carries out section 6, the alert columns of the template. [ADR-0015](0015-properties-in-the-item-identity.md): the properties an item concerns are part of its identity. [ADR-0020](0020-sorted-lists-and-template-select-boxes.md): the template form chooses the item, due day and tax category from select boxes. [ADR-0023](0023-template-values-and-payment-form.md): templates carry the document values (number pattern, issuer, symbols, account), and the payment form is derived from the item

## Context

Rent, service charges, energy and building management come back every month, quarter or year. Until now the owner entered each one by hand, or with "Zopakovat" (SCN-REPEAT-ROW), which copies whatever row the owner picks. Two problems remained:

- **The income or expense side is not 1:1.** The receivable "Nájemné" of a tenant becomes the income "Příjem / PD / Nájemné" when the money arrives. Which document type, tax category and transaction type belong to which receivable or liability is knowledge the owner had to apply every time.
- **A receivable nobody entered looks overdue.** The daily check ([ADR-0006](0006-overdue-receivable-alerts.md)) counts a missing receivable as unpaid, because it cannot confirm the payment. A rent that was paid but never entered as a receivable caused an alert.

The owner's spec is TODO item 3. The owner also wants the templates listed by how likely each one is to be entered next, most likely first.

## Decision

### 1. A sheet "Opakované položky", one template per recurring item

The app creates the sheet with its header row when the first template is saved. One row per template, columns found by header text:

| Column | Meaning |
|---|---|
| Aktivní | "ano" / "ne"; switched-off templates are listed last and never written |
| Pohledávka / Závazek, Typ pohledávky / závazku, Odběratel / Dodavatel, Druh pohledávky / závazku | The values of the item in "Pohledávky a závazky" |
| Částka | Empty when it varies (energy): then it is typed at "Zapsat" |
| Pevná částka | "ano": the amount is the same every period, so the daily job may write the item by itself |
| Opakování, Den splatnosti, Měsíc splatnosti | As in the alert definitions: "měsíčně", "čtvrtletně", "ročně"; due day 1–31; due month for quarterly and yearly items |
| Druh dokladu, Daňový / Nedaňový, Popis transakce | The values of the payment's row in "Příjmy a výdaje", e.g. "Příjem / PD / Nájemné" |
| Poznámka | Free text |

An item is identified by type, counterparty and subtype. A second template for the same item is refused, and a row of "Pohledávky a závazky" belongs to the template with the same three values.

### 2. Making a template: "Uložit jako šablonu"

Each row of "Pohledávky a závazky" has "Uložit jako šablonu". It opens the template form prefilled from the row and the item's earlier rows:

- **Repetition, due day and due month** come from the item's earlier rows when they repeat regularly, like the alert proposals. Otherwise the template is monthly, on the row's due day.
- **"Pevná částka"** is ticked when the last three or more occurrences all had the same amount.
- **The payment side** is guessed from the spreadsheet's lists. The document type follows the item: "Příjem" for a receivable, "Výdaj" for a liability. The tax category is the first one whose list of transaction types holds the item's subtype ("Nájemné" is in the list of PD). The owner checks it and saves.

"Přidat šablonu" on the templates page opens the same form empty. "Upravit" and "Smazat" act on a saved template, and only if its row still holds the same item.

### 3. Two actions, because the income is written when the money arrives

- **"Zapsat"** writes the receivable or liability of the template's next period that has no row yet, unless that period was recorded meanwhile (the sheet is read again first). The new row gets the type, subtype, counterparty, kind, amount, due date and "Datum vzniku", and the same dependent dropdowns the add form sets. **"Zapsat vše za tento měsíc"** does this for every active template due this month. Templates without an amount need one typed next to their "Zapsat"; without it they are skipped and named.
- **"Uhrazeno"** on an unpaid receivable or liability opens the add form of "Příjmy a výdaje", prefilled with today's date, the amount, the document type, tax category and transaction type from the item's template (or guessed, without one), and the counterparty in "Poznámka". After "Uložit", the item's paid column gets the payment date, if its row still holds what was shown. Otherwise the income row is kept and the owner is asked to mark the item by hand. A later bank import (TODO item 1) can do the same with the same rules.

### 4. Order: most likely to be entered next first

For each active template, the next period without a row is looked for, from the current period on. Its expected entry date is its due date minus the usual lead: how many days before the due date past rows of the item were entered ("Datum vzniku" to "Splatnost", the most frequent of the last six). Without such rows the due date itself is expected. Leads longer than one period are ignored, so a mistyped year doesn't move the item by months.

Templates are sorted by that date, earliest first. So on the 12th, a liability usually entered on the 15th comes before one usually entered on the 4th, which this month is recorded already and next expected on the 4th of next month. An item expected earlier this month but not entered yet comes first: it is late. Switched-off templates come last. The list is short and ordered by relevance, so it is not paged.

### 5. A daily job writes fixed amounts

Apps Script's `recordRecurringItems` runs daily at about 6:00, before the overdue check at 7:00. It writes the occurrence of every active template marked "Pevná částka" with an amount, once the expected entry date has come and the period has no row. It looks up to two periods ahead, for items entered a period early. It sets the dependent dropdowns itself, because rows written by a script trigger no onEdit. It only logs: a fixed rent appears in the sheet without the owner doing anything, and the overdue check then judges it as before. Items with varying amounts (energy) stay one click in the app.

### 6. The alert is meant to become a flag on the template

A rent template and an alert definition in "Upozornění" describe the same thing: tenant, type, amount, repetition and due day. The template is to be the one source, and the overdue alert a flag on it, with the grace days, the tenant's e-mail address ([ADR-0010](0010-tenant-emails-in-alert-definitions.md)) and the alerted period as template columns. That rework also has to carry over the rejected proposals of [ADR-0012](0012-rejected-alert-proposals.md), which landed while this was built. The owner chose to keep it out of this change, so the templates can be reviewed on their own. It follows in a separate change, which will amend this ADR. Until then the alert definitions stay in "Upozornění" as before.

## Consequences

- ✅ A recurring receivable or liability takes one click ("Zapsat"), a month's worth takes one ("Zapsat vše za tento měsíc"), and fixed rents take none.
- ✅ The income or expense row is written when the money arrives, with the right document type, tax category and transaction type, and the receivable is marked paid with the payment date at the same time.
- ✅ A fixed rent recorded by the daily job cannot cause a false "not recorded" overdue alert.
- ✅ All rules are pure functions in `packages/rules/src/templates.ts`, shared by the app and Apps Script, and ready for a bank import.
- ❌ One more sheet for the owner to keep. It is an ordinary sheet and can be edited directly.
- ❌ A row belongs to a template only by type, counterparty and subtype. Two recurring items with the same three values (two flats of one tenant) need different subtypes.
- ❌ The daily job writes without telling the owner; the rows appear in the sheet.
- ❌ Until point 6 is done, a rent is described twice: in its template and in its alert definition.

## Alternatives considered

| Alternative | Why it was rejected |
|---|---|
| Only "Zopakovat" (SCN-REPEAT-ROW) | Needs the owner to find last month's row and knows nothing about the payment side or what is already recorded. |
| Write the income row together with the receivable | The income is taxable when the money arrives; writing it ahead would put unpaid rent into the records. |
| Infer templates from the records without a sheet | The payment side is not 1:1 and cannot be inferred reliably; the owner needs to confirm and edit it somewhere. |
| Keep templates in Script Properties or the app's storage | Invisible to the owner and not shared between devices ([ADR-0001](0001-public-repository-data-only-in-google-sheets.md)). |
| Let the daily job write varying amounts too | It would write a wrong or empty amount; energy bills differ every month. |
