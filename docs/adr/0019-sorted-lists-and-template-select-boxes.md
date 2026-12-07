# ADR-0019: Lists in "Seznamy" are kept sorted; the template form chooses from them

- **Status:** Accepted
- **Date:** 2026-12-07
- **Amends:** [ADR-0013](0013-templates-for-recurring-items.md) and [ADR-0015](0015-properties-in-the-item-identity.md): the template form no longer takes free text for the item's type, counterparty, properties and kind, the due day and the tax category

## Context

The lists in "Seznamy" (named ranges `bereich__…`) grew in the order the owner typed them, and the app's "Seznamy" page put a new item after the last one. With dozens of tenants and suppliers, finding one in a dropdown of "Pohledávky a závazky" or "Příjmy a výdaje" meant reading the whole list.

The template form of "Opakované položky" offered the lists as suggestions but took any text. A typo in the counterparty or type made a template that matched no row of "Pohledávky a závazky" ([SCN-ITEM-IDENTITY](../business-logic.md#scn-item-identity-which-rows-are-one-item)), so its periods showed as not recorded and the daily job wrote the item again. The due day was typed as a number and refused afterwards when out of range.

## Decision

1. **Every list in "Seznamy" is in ascending alphabetical order**, Czech collation ("ch" after "h", "č" after "c"), ignoring case, numbers in the text by value ("Byt 2" before "Byt 10"). The rule is `sortListItems` in `packages/rules`.
2. **Adding or renaming an item on the "Seznamy" page writes the whole list back sorted** into its named range: the items from the first cell, empty cells after them. The range still grows by one cell only when it has no empty cell left, and only its cells change. Deleting keeps the order. A list typed unsorted into the sheet directly is sorted with the next change from the app; the app does not sort on edits in the sheet (no `onEdit` rule), so a value the owner types does not jump away under the cursor. A list computed by formulas (a cell such as `=CONCAT(B2; " – "; C2)`) is only shown on the page and never written: writing it would replace the formulas with text.
3. **The owner's existing lists were sorted once** when this was introduced (the plain lists only; the formula lists were in order already); the demo spreadsheet's lists are sorted in its source.
4. **The template form uses select boxes** for "Typ pohledávky / závazku", "Odběratel / Dodavatel", "Týkající se těchto nemovitostí", "Druh pohledávky / závazku", "Den splatnosti" (1–31) and "Daňový / Nedaňový". The choices are the lists for the chosen item and document type, the properties used in "Pohledávky a závazky", and the days 1–31. A saved value that is not in the list (typed into the sheet, or the list changed since) is offered as "… (není v seznamu)", so opening and saving a template never changes it. "Popis transakce" still takes free text with suggestions.

## Consequences

- ✅ Dropdowns everywhere the lists are used (records, templates, alerts) show the items in a predictable order.
- ✅ A template can no longer get a misspelt counterparty or type from the form, so it matches its rows.
- ⚠️ A new counterparty, type or property has to be added to its list first ("Seznamy", or a row of "Pohledávky a závazky" for a property) before a template can use it.
- ⚠️ Rows of a list move when an item is added or renamed. Nothing may rely on an item's row in "Seznamy" (as the tenants' addresses in column K once did, [ADR-0010](0010-tenant-emails-in-alert-definitions.md)).
