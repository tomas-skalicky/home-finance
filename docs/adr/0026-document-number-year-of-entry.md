# ADR-0026: The year in a template's document number is the year the row arose

- **Status:** Accepted
- **Date:** 2026-12-10
- **Amends:** [ADR-0025](0025-template-placeholders-and-no-default-grace.md) (which year YYYY gives in "Interní číslo dokladu")

## Context

A template's "Interní číslo dokladu" is a pattern such as `ABC-SPR-YYYY-NNN`. YYYY was the year of the due date. An item recorded in December with its due date in January, such as a January rent recorded on 20 December, got `ABC-SPR-2027-001` while the December rows of the same series still had 2026 numbers. The 2027 series then started in 2026, and the numbers in "Pohledávky a závazky", read in the order the rows arose, went 2027-001 before 2026-012. Document series are numbered by the year a document is made, not the year it is paid.

## Decision

YYYY (and the older RRRR) in "Interní číslo dokladu" is the year of the date the row arose, the "Datum vzniku" "Zapsat" and the daily recording write: the due date minus the usual lead. Without a lead, or when the sheet has no "Datum vzniku" column, that date is the due date, so the year is the due date's as before. NNN is still the highest number used with the same rest, plus one.

YYYY and MM in "Poznámka" stay the year and month paid for.

## Alternatives considered

- **Keep the year of the due date:** one date for everything, but a series would start before its year and the numbers would not follow the order the rows arose.
- **The year of the day "Zapsat" is pressed:** matches when the row was really written, but a late "Zapsat" in January for a December row would put a 2027 number on a row whose "Datum vzniku" says 2026.

## Consequences

- Rows recorded before the turn of the year for a due date after it get numbers of the old year. Numbers already written in the sheet are not changed.
- The hint under "Interní číslo dokladu" says "YYYY je rok vzniku".
