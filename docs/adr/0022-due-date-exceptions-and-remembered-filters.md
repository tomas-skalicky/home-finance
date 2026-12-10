# ADR-0022: Due date exceptions in a sheet; list filters remembered on the device

- **Status:** Accepted
- **Date:** 2026-12-08
- **Amends:** [ADR-0001](0001-public-repository-data-only-in-google-sheets.md)
- **Amended by:** [ADR-0024](0024-a-colour-per-property.md): a date filter may remember a period (such as this month) instead of dates

## Context

Some receivables and liabilities legitimately have a text where the due date belongs, and the data check reported them for good. The column filters were lost with every restart.

## Decision

1. Approved exceptions are pairs of "Interní číslo dokladu" and "Datum splatnosti" in the sheet "Výjimky splatnosti". They are data of the records, so they live in the spreadsheet: shared by all devices, editable by hand, and never in this repository.
2. The column filters are kept in the device's local storage, per spreadsheet and list. This is an exception to "no browser storage of records": a filter may hold a value of a record (e.g. a counterparty), typed or chosen by the owner, but no row.

## Consequences

- Removing a filter's chip removes it from the device.
- Filters are not shared between devices.
