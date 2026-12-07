# ADR-0018: The tax overview also counts the depreciation of "Zásoby a majetek"

- **Status:** Accepted
- **Date:** 2026-12-07
- **Amends:** [ADR-0016](0016-annual-tax-overview.md) (the overview reads only "Příjmy a výdaje"), [ADR-0017](0017-tax-overview-split-amount-columns.md) (consequence on depreciation kept on another sheet)

## Context

ADR-0016 and ADR-0017 count depreciation only when it is a VDZ row of "Příjmy a výdaje". The owner keeps depreciation on another sheet, "Zásoby a majetek", so the overview left it out: the actual expenses looked lower than they are, and the flat rate could look better than it is.

What is known about "Zásoby a majetek":

- the amount is in "Peněžní suma", written as a negative number;
- "Druh" tells the kind of row: "Odpisy" is depreciation that is a tax expense, "Odpisy, které není možné uplatnit" is depreciation that cannot be claimed (for example the private share of an asset); other kinds (stock, the purchase of an asset) are no expense of the year;
- the header row number and the date and property columns are not known.

The owner may also have depreciation as VDZ rows in "Příjmy a výdaje" (the demo has one). The app cannot tell whether a VDZ row and an "Odpisy" row are the same depreciation: amounts, dates and properties may match by chance, and a VDZ row may also be an accrual.

## Decision

1. **The page reads "Zásoby a majetek" too**, fresh each time and read only, like "Příjmy a výdaje" ([ADR-0001](0001-public-repository-data-only-in-google-sheets.md)). The rules are in [`readDepreciationRows`](../../packages/rules/src/taxOverview.ts); the sheet and its known headers are `ASSETS` in [`sheets.ts`](../../packages/rules/src/sheets.ts).
2. **Header row and columns by text.** The header row is the first of the top 10 rows with "Peněžní suma" or "Druh". In it: "Druh"; the amount "Peněžní suma" (Slovak "Peňažná suma"), otherwise the first amount header as on "Příjmy a výdaje"; the date and the optional property as in ADR-0016.
3. **"Odpisy" are closing expenses (VDZ).** They add to "Závěrkové výdaje", lower "Výsledek" and count among the actual expenses in the comparison with the flat rate, exactly as VDZ rows of "Příjmy a výdaje" do.
4. **"Odpisy, které není možné uplatnit" are non-taxable expenses (VN).** They are expenses of the property but do not lower the tax base. Counting them under VN keeps "Nedaňové výdaje" the full list of what the year cost without a tax effect, and the separate table (point 6) still shows them on their own. Also "…nelze uplatnit" and Slovak "…nie je možné uplatniť".
5. **Signs as in ADR-0017.** When most depreciation amounts are negative, all are turned around, so depreciation adds to the expenses and a correction written the other way takes from them.
6. **Both sheets count; nothing is deduplicated.** The owner keeps a depreciation in one place, so the app adds VDZ rows of "Příjmy a výdaje" and "Odpisy" of "Zásoby a majetek" without trying to match them. Matching would be a guess that could silently drop a real expense. Instead the page shows a table "Odpisy podle listů" per property: VDZ from "Příjmy a výdaje", "Odpisy" from "Zásoby a majetek", and the depreciation that cannot be claimed. A depreciation recorded on both sheets is then visible as the same amount in two columns, and the hint says to keep it in one place.
7. **The sheet is optional.** Without "Zásoby a majetek", or without its date, amount or "Druh" column, the overview works from "Příjmy a výdaje" alone and says so. A depreciation row without a date or amount is listed under "Nezapočtené řádky" with the sheet name and row number.

## Consequences

- The owner's depreciation is in the overview without copying it into "Příjmy a výdaje".
- A depreciation written on both sheets is counted twice; the table "Odpisy podle listů" makes it visible, and the owner fixes it in the sheet.
- "Zásoby a majetek" has no page of its own; it stays under "Další listy" for viewing and editing.
- Other kinds of rows on "Zásoby a majetek" are ignored. If another kind should count, it is a new rule in `readDepreciationRows`.
