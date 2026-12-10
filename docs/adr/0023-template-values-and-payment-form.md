# ADR-0023: Templates carry the document values; the payment form is derived from the item

- **Status:** Accepted
- **Date:** 2026-12-08
- **Amends:** [ADR-0013](0013-templates-for-recurring-items.md)
- **Amended by:** [ADR-0025](0025-template-placeholders-and-no-default-grace.md): the placeholders of a template's values (YYYY for the year, the note's month)

## Context

Rows recorded from a template still needed their document number, issuer, external number, variable symbol and note typed in. The payment form showed all six amount columns and asked for values the app already had.

## Decision

1. A template has optional columns for its name, document number pattern, issuer, external number, variable symbol, account, and whether the due day falls in the month paid for or the month before.
2. Document numbers are the highest used plus one, so a gap is never filled.
3. The payment copies the item's number, note and properties, shows one amount field chosen by the tax category and fills that side's "Dohromady".

## Consequences

- "Uhrazeno" writes to the template (the account used).
- Two devices recording at the same moment could give the same number; the sheet's own checks show it.
