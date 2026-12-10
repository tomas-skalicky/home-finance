# ADR-0025: YYYY as the year placeholder, the note's month as a placeholder, no default grace days

- **Status:** Accepted
- **Date:** 2026-12-10
- **Amends:** [ADR-0014](0014-overdue-alert-as-a-template-flag.md) (empty "Tolerance (dny)") and [ADR-0023](0023-template-values-and-payment-form.md) (the placeholders of a template's values)
- **Amended by:** [ADR-0026](0026-document-number-year-of-entry.md): YYYY in "Interní číslo dokladu" is the year the row arose

## Context

"Uložit jako šablonu" saved the year of a number like `ABC-SPR-2026-004` as `ABC-SPR-RRRR-NNN`, and the form's hint used RRRR too, while the note's placeholders were YYYY and MM. The owner writes YYYY everywhere. The note was copied from the row as it was, so a template saved from "Za 2026-12" wrote "Za 2026-12" into every later row. And a new alert waited 5 days after the due date, while the owner wants to know the day after.

## Decision

1. The year placeholder is **YYYY**: "Uložit jako šablonu" writes `ABC-SPR-YYYY-NNN`, and the hint under "Interní číslo dokladu" says so. **RRRR keeps working** wherever YYYY does, in "Interní číslo dokladu" and "Poznámka", so templates saved before this change record their rows as before and need no edit.
2. "Uložit jako šablonu" turns each month the row's note names into a placeholder: "Za 2026-12" becomes "Za YYYY-MM", "12/2026" becomes "MM/YYYY". A whole date such as "2026-12-15" stays. An empty note becomes "Za YYYY-MM". A note that names no month is kept, so no text the owner wrote is lost. When that month is the one after the row's due date, the rent is paid in advance and "Den splatnosti je dnem" becomes "měsíce předcházejícího měsíci, za nějž se platí", so the placeholder gives the month the row named.
3. The default grace days are **0**: a new alert, whether turned on in the template form or proposed on the "Upozornění" page, starts with "Tolerance (dny)" 0, and an empty cell means 0.

## Alternatives considered

- **Replace RRRR by YYYY only, dropping RRRR:** simpler, but templates saved since ADR-0023 would write "RRRR" literally into their rows until the owner edits them.
- **Rewrite RRRR to YYYY in the sheet when a template is read:** the app would change the owner's cells without being asked.
- **Always "Za YYYY-MM" as the note:** what the owner usually writes, but it would drop any other text of the row's note.
- **0 grace days only for templates created from now on, empty still meaning 5:** keeps old empty cells as they were, but two defaults for one column are hard to explain. The owner's alerts all have an explicit tolerance, and every alert the app saves writes its number.

## Consequences

- An alert whose "Tolerance (dny)" cell is empty, typed by hand, is now checked the day after the due date instead of 5 days later.
- Notes are only recognised by months written as `2026-12`, `2026/12` or `12/2026`; others, such as "prosinec 2026", stay as the owner wrote them.
