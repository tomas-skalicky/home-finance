# ADR-0015: The properties an item concerns are part of its identity

- **Status:** Accepted
- **Date:** 2026-12-07
- **Amended by:** [ADR-0019](0019-sorted-lists-and-template-select-boxes.md): the template form chooses the properties from a select box, no free text
- **Amends:** [ADR-0013](0013-templates-for-recurring-items.md) (how an item is identified) and [ADR-0014](0014-overdue-alert-as-a-template-flag.md) (which rows an alert checks, which items are proposed or rejected)

## Context

[ADR-0013](0013-templates-for-recurring-items.md) identified a recurring item by type, counterparty and subtype. A row of "Pohledávky a závazky" belonged to the template with the same three values, and a second template for them was refused. Its consequences named the gap: a tenant who rents two flats has two monthly rents with the same three values, and the owner had to invent a second subtype to tell them apart. The overdue alerts ([ADR-0014](0014-overdue-alert-as-a-template-flag.md)) had the same gap: the alert of one flat counted the rent of the other as paid.

The owner's "Pohledávky a závazky" has a column "Týkající se těchto nemovitostí", which says which properties an item concerns. That is what tells the two rents apart.

## Decision

1. **An item is identified by type, counterparty, subtype and "Týkající se těchto nemovitostí".** The four values are compared exactly, after collapsing spaces, as the other three always were. An empty property is a value of its own: a template without properties matches only rows without them, and the other way round. There is no wildcard. The owner chose this over "empty matches anything" because it is predictable and never lets one template claim the rows of another.

2. **The column is optional everywhere.** It is found by its header text, like every other column. A sheet without it gives every row and template an empty property, so a spreadsheet without the column works as before.

3. **"Opakované položky" stores the properties** in a column of the same name. A new sheet has it right after "Odběratel / Dodavatel". When a template with properties is saved into an older sheet without the column, the app adds it at the end of the header row, as it adds the alert columns. "Uložit jako šablonu" takes the properties from the row; the template form offers the properties used in "Pohledávky a závazky" and allows free text. "Zapsat" and the daily job write the template's properties into the new row of "Pohledávky a závazky", if that sheet has the column.

4. **The overdue alerts use the same identity.** The daily check counts only the rows of the alert's properties. Proposals are grouped by tenant, type and properties, so two flats give two proposals. A rejected proposal stores its properties in a column "Týkající se těchto nemovitostí" of "Upozornění", added the same way when needed, and blocks only that item. The alert form has the field too. The e-mails name the properties after the type ("Nájemné, Byt B").

5. **Existing templates are not changed.** A template saved before this change has no properties. If the owner's rows of that item have properties, the template no longer matches them: its periods show as not recorded, and the daily job would write the item again. The owner fills in the template's properties in "Opakované položky" (or in the template form) once. The owner accepted this as the cost of exact matching.

## Consequences

- ✅ Two flats of one tenant are two items, with their own templates, recordings and alerts, without made-up subtypes.
- ✅ One rule (`isSameItem`, `isOccurrence`) decides it for the app and Apps Script alike.
- ✅ Spreadsheets without the column behave as before.
- ❌ After the column is filled in "Pohledávky a závazky", each existing template of such an item needs its properties typed once; until then the daily job may write a duplicate row for a fixed amount, and the alert may report a period as not recorded.
- ❌ The properties must be typed the same way in the rows and the template ("Byt A" is not "byt A"). The form's suggestions help.

## Alternatives considered

| Alternative | Why not |
|---|---|
| An empty property on a template matches any row | Keeps old templates working, but one template could claim the rows of several flats, and which template a row belongs to would depend on the order of the templates. The owner preferred exact matching. |
| Fill old templates' properties from their latest row when the column is added | Guesses on the owner's behalf; a tenant with two flats has two different latest rows. |
| Keep the alerts on tenant and type for now | The alert of one flat would count the other flat's rent as paid, which is the error this change removes. |
