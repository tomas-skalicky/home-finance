# ADR-0021: Lists show the columns of the records only; "E-mail dlužníka"

- **Status:** Accepted
- **Date:** 2026-12-07
- **Amends:** [ADR-0010](0010-tenant-emails-in-alert-definitions.md), [ADR-0014](0014-overdue-alert-as-a-template-flag.md)

## Context

The owner's sheets carry more than records: right of the table, after an empty spacer column, stand checks of the whole sheet (ordering, document numbers) and a legend. The lists showed them, and empty columns, next to the records. The column of the reminder address was called "E-mail nájemce", although a receivable's debtor need not be a tenant.

## Decision

1. The table of a sheet ends at the first column with neither a header nor a value. Nothing right of it is shown, searched or edited by the app. Columns of the table that are empty in every row are not listed. No header texts or letters are fixed, so the owner can still move and add columns inside the table.
2. The column is "E-mail dlužníka". A sheet still headed "E-mail nájemce" is read and written the same, so nothing has to be migrated and the daily check keeps working.

## Consequences

- A column added right of a spacer is not part of the records; move it next to the table.
- The owner may rename the old header in the sheet at any time.
