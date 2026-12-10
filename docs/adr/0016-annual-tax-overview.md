# ADR-0016: The annual tax overview is computed in the app, from "Příjmy a výdaje"

- **Status:** Accepted
- **Date:** 2026-12-07
- **Amended by:** [ADR-0017](0017-tax-overview-split-amount-columns.md): section 3, income and expense amounts are read from their own column groups. [ADR-0018](0018-tax-overview-depreciation-from-assets.md): the overview also counts the depreciation kept in "Zásoby a majetek"

## Context

For the tax return the owner needs, per year, the taxable and non-taxable income and expenses of each rented property, and the choice between the actual expenses and the flat-rate deduction for rental income. Until now this meant filtering "Příjmy a výdaje" by hand.

What the spreadsheet offers:

- every row of "Příjmy a výdaje" has a tax category code in "Daňový / Nedaňový": PD, PN, VD, VN or VDZ (closing entries such as depreciation);
- the date, amount and property columns are not fixed by the rules ([`sheets.ts`](../../packages/rules/src/sheets.ts)); the owner's layout may differ from the demo's ("Nemovitost", or "Týkající se těchto nemovitostí" as on "Pohledávky a závazky").

Under § 9 (4) of the Czech income tax act, rental income may be reduced by 30 % instead of the actual expenses, at most by 600 000 Kč. The choice is made for all rental income of the year together, and with the flat rate no actual expense, depreciation included, can be claimed.

## Decision

1. **A read-only page in the app**, "Daňový přehled". It reads "Příjmy a výdaje" fresh each time and writes nothing: no summary sheet, no formulas, no cached totals ([ADR-0001](0001-public-repository-data-only-in-google-sheets.md)). The sums are pure functions in `packages/rules` ([`taxOverview.ts`](../../packages/rules/src/taxOverview.ts)), so Apps Script could use them later.
2. **The tax category decides the column.** PD taxable income, PN non-taxable income, VD taxable expenses, VDZ closing expenses, VN non-taxable expenses. The tax result with the actual expenses is PD − VD − VDZ.
3. **Columns by header text**, like the alerts and "Uhrazeno": the date as "Uhrazeno" writes it ("Datum…"), the amount as the alerts find it ("částka", "suma", "Kč"), the property by "nemovit" or "nehnuteľ". The property column is optional: without it there is one total. A property cell is a group as written; amounts are not split between several properties named in one cell.
4. **Rows are not guessed.** A row without a readable date, amount or tax category is listed with its number and reason, and left out of the totals.
5. **The flat rate is compared for the total of all properties**, never per property, because the law makes the choice for the year's rental income as a whole. The rate (30 %) and cap (600 000 Kč) are constants in the rules (`FLAT_RATE_RENTAL`); a change in the law is a change there.
6. **A guide, not advice.** The page says it does not replace the tax return or a tax adviser. It does not take into account other income, deductions or the other conditions of the flat rate.

## Consequences

- The overview always matches the sheet; correcting a row and pressing "Načíst znovu" is enough.
- An owner whose amounts, dates or properties are in columns with other names sees which ones are missing; renaming the header is the fix, as elsewhere in the app.
- Rows concerning several properties stay together; if the owner needs them split, that is a separate decision (a new column with shares, or one row per property).
- Slovak rental income has no 30 % flat rate. When the Slovak tax records are supported, the comparison needs a rule per country.
