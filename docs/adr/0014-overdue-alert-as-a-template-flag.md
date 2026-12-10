# ADR-0014: The overdue alert is a flag on the template of a recurring receivable

- **Status:** Accepted
- **Date:** 2026-12-07
- **Amends:** [ADR-0006](0006-overdue-receivable-alerts.md) (where the definitions live, what the daily check reads), ADR-0010 (removed; where the tenant's address lives), ADR-0012 (removed; what "Upozornění" holds, how proposals relate to templates) and [ADR-0013](0013-templates-for-recurring-items.md) (carries out its section 6)

## Context

[ADR-0013](0013-templates-for-recurring-items.md) added templates of recurring receivables and liabilities in the sheet "Opakované položky". A rent template and an alert definition in "Upozornění" describe the same thing: tenant, receivable type, amount, repetition and due day. The owner had to keep both in step, and a change of rent in one was not seen by the other. Section 6 of ADR-0013 decided the template should become the one source and the overdue alert a flag on it; this is that change.

What has to carry over:

- the alert's own values: on or off, the grace days, the tenant's e-mail address ([ADR-0010](https://github.com/tomas-skalicky/home-finance/blob/38ce36f385119f8ca843e219fc4dcaa4d521685c/docs/adr/0010-tenant-emails-in-alert-definitions.md)) and the period alerted last;
- the proposals of the "Upozornění" page ([ADR-0006](0006-overdue-receivable-alerts.md)) and the rejected ones ([ADR-0012](https://github.com/tomas-skalicky/home-finance/blob/38ce36f385119f8ca843e219fc4dcaa4d521685c/docs/adr/0012-rejected-alert-proposals.md)), which never come back;
- existing spreadsheets, whose "Upozornění" already holds approved definitions and rejected proposals. The daily check must not silently stop alerting them.

Liabilities ("Závazek") are money the owner owes. They must never cause an overdue alert ([ADR-0010](https://github.com/tomas-skalicky/home-finance/blob/38ce36f385119f8ca843e219fc4dcaa4d521685c/docs/adr/0010-tenant-emails-in-alert-definitions.md) point 6), although they now share the templates sheet with receivables.

## Decision

### 1. Four alert columns on the template

"Opakované položky" gets four columns, found by header text like the others:

| Column | Meaning |
|---|---|
| Upozornit | "ano": the alert is on. "ne": the owner switched it off. Empty: not decided yet, so the item may be proposed. |
| E-mail nájemce | The tenant's address for the reminder draft. Empty: no draft, the owner's alert says so. |
| Tolerance (dny) | Grace days after the due date, 0–60; empty means 5. |
| Upozorněno za období | The period alerted last ("2026-04", "2026-Q2", "2026"), written as text. |

They are **optional for the templates themselves**: a sheet without them still lists, writes and records templates, and has no alerts. A new sheet gets them in its header row. When the owner first saves a template with alert values, or migrates (point 5), the app adds the missing ones at the end of the header row. A template without an alert decision leaves the four cells empty. The daily check reports missing alert columns only when the sheet has some of them (point 6).

The alert's other values are the template's: tenant ("Odběratel / Dodavatel"), receivable type ("Typ pohledávky / závazku"), amount, repetition, due day, due month and note. An empty amount (it varies) is fine: the alert then names no amount.

### 2. Only a receivable template is ever alerted

An alert is checked when the template is a "Pohledávka", "Aktivní" is "ano" and "Upozornit" is "ano". Everything else is skipped by the rules (`alertDefinitions`), whatever the cells say. A switched-off template is a recurring item that ended, so its alert stops too. The template form shows the alert fields only for a receivable and stores "Upozornit" empty for a liability; the alerts page lists only receivable templates.

### 3. "Upozornění" keeps only the rejected proposals

The sheet "Upozornění" holds only rejected proposals: rows with "Stav" "zamítnuto", in the format of [ADR-0012](https://github.com/tomas-skalicky/home-finance/blob/38ce36f385119f8ca843e219fc4dcaa4d521685c/docs/adr/0012-rejected-alert-proposals.md). A rejection is about an item that may have no template at all (a series the analysis found, or a "starting point" from one receivable), so it cannot live on a template without creating templates the owner never asked for. The sheet is created when the first proposal is rejected. Rows without "Stav" "zamítnuto" are definitions from before this change, waiting for the migration (point 5).

### 4. Proposals and templates

An item is a tenant and a receivable type, as before. Its state:

| State | Where |
|---|---|
| Approved, on or off | The receivable template of the item, "Upozornit" "ano" or "ne" |
| Rejected | A row of "Upozornění" with "Stav" "zamítnuto" |
| Pending | Anything else: proposed on the "Upozornění" page |

Pending proposals come from two sources:

- **A receivable template without a decision** ("Upozornit" empty, template active): its own values, marked "šablona". The owner described the item already, so it is pre-selected.
- **The analysis of "Pohledávky a závazky"** ([ADR-0006](0006-overdue-receivable-alerts.md), [ADR-0010](https://github.com/tomas-skalicky/home-finance/blob/38ce36f385119f8ca843e219fc4dcaa4d521685c/docs/adr/0010-tenant-emails-in-alert-definitions.md)) for items without any template: recurring series, and starting points for tenants without anything else.

Confirming a proposal ("Uložit vybrané", or the form) **flags the item's template**: it writes "Upozornit" "ano", the address, the grace days and the values edited in the proposal. Without a template it **creates one** from the proposal: "Pohledávka", the tenant and type, the kind of the item's latest receivable, the amount, repetition and due day, the payment side guessed as for "Uložit jako šablonu" ("Příjem", the first tax category whose list holds the type), and **"Pevná částka" "ne"**, so confirming an alert never makes the daily job start writing rows. The owner can tick it on the templates page.

On the alerts page, "Vypnout" / "Zapnout" sets "Upozornit" "ne" / "ano". "Smazat" there clears "Upozornit" and leaves the template: the recurring item is still recorded, and the item is proposed again. Deleting the template on the templates page removes its alert too. "Zamítnout" and "Obnovit" work as in [ADR-0012](https://github.com/tomas-skalicky/home-finance/blob/38ce36f385119f8ca843e219fc4dcaa4d521685c/docs/adr/0012-rejected-alert-proposals.md). The form refuses an item that already has an alert decision, or is rejected.

### 5. Migration: "Převést do šablon"

An existing "Upozornění" may hold approved definitions. The alerts page lists them and offers **"Převést do šablon"**, which, for each such definition:

1. finds the receivable template of the same tenant and type, or creates one from the definition as in point 4 ("Pevná částka" "ne");
2. writes the definition's "Aktivní" into "Upozornit" ("ano" / "ne"), and its address, grace days and "Upozorněno za období" into the template, so no period is alerted twice. When a template already exists, its amount, repetition and due days stay: it is the newer description of the item, and the page names the values that differed;
3. deletes the definition's row from "Upozornění", after checking it still holds the same item. Rejected rows stay.

The spreadsheet's version history can undo it. Nothing else changes in "Upozornění"; an emptied sheet may be deleted by hand, and is created again by the first rejection.

### 6. The daily check reads the templates

`checkOverdueReceivables` reads "Opakované položky" and checks every alerted template (point 2), as before ([ADR-0006](0006-overdue-receivable-alerts.md)). It writes the alerted period, as text, into the template's "Upozorněno za období".

While "Upozornění" still holds definitions to migrate, it **tells the owner instead of checking them**: "V listu „Upozornění“ jsou upozornění, která ještě nejsou převedená do šablon …". That is the rule of [ADR-0010](https://github.com/tomas-skalicky/home-finance/blob/38ce36f385119f8ca843e219fc4dcaa4d521685c/docs/adr/0010-tenant-emails-in-alert-definitions.md): a missing piece is reported, not skipped silently. Templates that are migrated already are checked meanwhile. A sheet "Opakované položky" with some alert columns but not all is reported the same way; one with none has nothing to check.

## Migration of an existing spreadsheet

1. Deploy the new Apps Script: `npm run build:apps-script`, then `clasp push`. Until step 2 is done, the daily check sends "Kontrola plateb po splatnosti neproběhla" naming the definitions to migrate, instead of alerting them.
2. In the app, open "Upozornění" and press "Převést do šablon". Check the message: it names each template created or flagged, and the values in which an existing template differed from the definition.
3. On "Opakované položky", check the new templates: their "Druh pohledávky / závazku" and payment side, and tick "Pevná částka" where the daily job should write the rent itself.
4. Optionally delete "Upozornění" if no rejected proposals are left in it.

## Consequences

- ✅ One row describes a recurring rent: a new amount or due day is changed once, and the alert follows.
- ✅ A liability can never be alerted, by rule, even when its cells say "ano".
- ✅ Every template the owner makes for a receivable is offered as an alert, with its values already filled in.
- ✅ Rejected proposals keep working as before; no rejection moves.
- ❌ "Upozornění" now holds only rejections, which its name does not say. The alerts page explains it.
- ❌ An existing spreadsheet needs the one-time migration; until then the daily check reports it instead of alerting the definitions not migrated.
- ❌ Confirming a proposal without a template creates a template, with a guessed payment side for the owner to check.
- ❌ An alert can only exist for an item with a template; an alert for a one-off receivable is a template too (it can be monthly and never recorded, "Pevná částka" "ne").

## Alternatives considered

| Alternative | Why it was rejected |
|---|---|
| Rejections on the template too ("Upozornit" "zamítnuto"), "Upozornění" deleted | Rejecting a proposal without a template would create a switched-off template for it, also for one-off "starting points" such as a deposit; the templates page would fill with items that do not recur. |
| Keep checking the old definitions until they are migrated | Two sources again, and two code paths in the daily check; an unmigrated definition and a template for the same item could both alert. |
| Migrate in Apps Script by itself | The owner could not check the created templates and differences first; the app shows them. |
| Keep the copied rows in "Upozornění", marked "převedeno" | The rent would be described twice again, and editing the stale copy would change nothing. |
| Required alert columns in "Opakované položky" | Templates made before this change would stop working until fixed, for columns only alerts need. |
| Tick "Pevná částka" when a proposal creates a template | Confirming an alert would also make the daily job write rows; that is a separate decision. |
