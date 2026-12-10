# ADR-0017: The tax overview reads income and expense amounts from their own column groups

- **Status:** Accepted
- **Date:** 2026-12-07
- **Amends:** [ADR-0016](0016-annual-tax-overview.md), section 3 (columns by header text)
- **Amended by:** [ADR-0018](0018-tax-overview-depreciation-from-assets.md): depreciation kept in "Zásoby a majetek" is counted after all. [ADR-0019](0019-tax-overview-group-labels-in-any-row-above-the-header.md): decision 1, the group labels may be in any row above the header row

## Context

ADR-0016 took the amount of every row from one column, the first header with "částka", "suma" or "Kč", as the demo has it ("Částka"). The owner's "Příjmy a výdaje" has no such single column. Its amounts are split into two groups, labelled by merged cells in the row above the header row:

| Row 2 (merged) | Příjem | | | Výdaj | | |
|---|---|---|---|---|---|---|
| Row 3 (header) | Zdanitelná částka | Nezdanitelná částka | Dohromady | Zdanitelná částka | Nezdanitelná částka | Dohromady |

So the overview read every row's amount from the income "Zdanitelná částka". Expense rows (VD, VN, VDZ) have nothing there and all ended up in "Nezapočtené řádky": the expenses, depreciation included, were never counted. Expenses in such a sheet may also be written as negative amounts.

## Decision

1. **The page reads the row above the header row too.** A label there containing "příjem" or "výdaj" (Czech or Slovak, singular or plural) names a group; a merged label is only in its first cell, so it holds for the columns to its right up to the next non-empty cell. A label naming both ("Příjmy a výdaje", a title) is no group. An amount header that itself says "příjem" or "výdaj" ("Částka příjmu") is its own group.
2. **The tax category picks the group**: PD and PN read the income group, VD, VN and VDZ the expense group. In the group, the first non-zero amount of: "Dohromady" (or "Celkem", "Spolu"), then the amount matching the category (taxable for PD, VD, VDZ; "Nezdanitelná…" for PN, VN), then the other one. An empty or zero group is a missing amount, so an amount typed in the wrong group is listed, not counted.
3. **Without group labels, the single amount column of ADR-0016 stays.** When amount headers repeat and no group labels tell them apart, the page names the missing labels "Příjem, Výdaj" instead of guessing.
4. **The sign convention of expenses is taken from the sheet.** If most expense amounts are negative, the sheet writes expenses negative and every expense amount is turned around; otherwise they are taken as written. An expense, depreciation too, always adds to the expenses, and a refund written the other way takes from them. This applies to the single amount column too.
5. **Rows with nothing but blanks, zeros or unticked boxes are empty**, as formula columns ("Dohromady") show on rows not yet filled.

## Consequences

- The owner's layout works without changes to the sheet; the demo's single "Částka" column keeps working.
- Columns are still found only by header text and labels, never by letter.
- Depreciation kept only on another sheet ("Zásoby a majetek") is still not counted: the overview reads only "Příjmy a výdaje", where depreciation is a VDZ row. Reading that sheet would be a separate decision.
- A year with as many refunds as expenses could make the sign guess wrong; the totals would then show it clearly.
