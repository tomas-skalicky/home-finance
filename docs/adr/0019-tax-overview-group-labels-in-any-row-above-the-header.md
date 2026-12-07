# ADR-0019: The tax overview finds the group labels in any row above the header row

- **Status:** Accepted
- **Date:** 2026-12-07
- **Amends:** [ADR-0017](0017-tax-overview-split-amount-columns.md), decision 1 (the labels are in the row directly above the header row)

## Context

ADR-0017 assumed the group labels "Příjem" and "Výdaj" are in the row directly above the header row of "Příjmy a výdaje". On the owner's sheet they are not: the header is row 3, the labels are in row 1, and row 2 between them holds the sums of each group (numbers), with other texts around them:

| Row 1 | Základ daně | (number) | … | Příjem (merged) | | | Výdaj (merged) | | | | Kontrola |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Row 2 | | | … | (sum) | (sum) | (sum) | (sum) | (sum) | (sum) | | (status text) |
| Row 3 (header) | Datum | Interní číslo dokladu | … | Zdanitelná částka | Nezdanitelná částka | Dohromady | Zdanitelná částka | Nezdanitelná částka | Dohromady | | |

The page read only row 2. Its numbers ended every label, so no amount column got a group, and the repeated amount headers made the page fail with "List „Příjmy a výdaje“ nemá tyto sloupce: Příjem, Výdaj."

## Decision

1. **The page reads "Příjmy a výdaje" from row 1** and looks for the group labels in every row above the header row, not only the one directly above.
2. **A column takes its group from the nearest row upwards that labels it.** In each row a label containing "příjem" or "výdaj" holds for the columns to its right up to the next non-empty cell, as in ADR-0017. Any other cell, a number (the sums of the groups), an empty cell or another text ("Základ daně", "Kontrola", a status), labels nothing there, so the rows further up decide. A label naming both ("Příjmy a výdaje", a title) is no group either.
3. An amount header naming its own group ("Částka příjmu") still needs no label, and the rest of ADR-0017 is unchanged.

## Consequences

- The owner's sheet works as it is; labels directly above the header, as ADR-0017 described, keep working.
- Rows of sums, titles and checks may be added above the header without breaking the overview.
- A text above the header that happens to contain "příjem" or "výdaj" over an amount column with no nearer label would be taken for a group label; the totals would show it.
