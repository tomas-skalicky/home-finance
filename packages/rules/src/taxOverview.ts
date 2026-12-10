// The annual tax overview per property (SCN-TAX-OVERVIEW, ADR-0016): totals of the rows of "Příjmy a
// výdaje" for one year, by property and by tax category, and the comparison of the actual tax
// expenses with the flat-rate deduction for rental income (SCN-TAX-FLAT-RATE). Read only: nothing is
// written to the spreadsheet. Depreciation kept on "Zásoby a majetek" counts too (SCN-TAX-DEPRECIATION).
import { AMOUNT_HEADER_PATTERN, detectExtraColumns } from "./alerts";
import { type Column, findColumns, normalizeHeader } from "./columns";
import { parseAmount, parseDate, parts } from "./dates";
import { ASSETS, INCOME_EXPENSES } from "./sheets";
import { detectPaymentDateColumn } from "./templates";

// Czech income tax act, § 9 (4): rental income may be reduced by 30 % instead of the actual
// expenses, at most by 600 000 Kč. The choice applies to all rental income of the year, so it is
// compared for the total of all properties, not per property.
export const FLAT_RATE_RENTAL = { rate: 0.3, cap: 600_000 } as const;

// What each tax category code ("Daňový / Nedaňový") counts as.
export type TaxBucket = "taxableIncome" | "nonTaxableIncome" | "taxableExpenses" | "closingExpenses" | "nonTaxableExpenses";

export const TAX_BUCKET_BY_CODE: Readonly<Record<string, TaxBucket>> = {
  PD: "taxableIncome",
  PN: "nonTaxableIncome",
  VD: "taxableExpenses",
  // Closing entries ("Závěrkový": depreciation, accruals) are tax expenses too, but only when the
  // actual expenses are claimed; the flat rate covers them.
  VDZ: "closingExpenses",
  VN: "nonTaxableExpenses",
};

export const TAX_BUCKETS: readonly TaxBucket[] = ["taxableIncome", "nonTaxableIncome", "taxableExpenses", "closingExpenses", "nonTaxableExpenses"];

export type TaxTotals = Record<TaxBucket, number> & {
  // Taxable income less taxable and closing expenses: the tax base with the actual expenses.
  taxResult: number;
};

// Where the amount of a row is. Either one amount column for every row ("Částka"), or the amounts
// split into an income and an expense group (SCN-TAX-OVERVIEW): group labels "Příjem" and "Výdaj" in
// a row above the header row (not necessarily the one directly above: the owner's sheet has a row of
// sums between), each over its own "Zdanitelná částka", "Nezdanitelná částka" and "Dohromady".
export type AmountColumns = { kind: "single"; index: number } | { kind: "split"; income: AmountGroup; expense: AmountGroup };
// The amount columns of one group, in the order they are tried: "Dohromady" first, then the taxable
// and the non-taxable amount.
export type AmountGroup = { total: number[]; taxable: number[]; nonTaxable: number[] };

// The columns the overview needs besides the tax category: found by header text, as the alerts and
// "Uhrazeno" find them, because the owner's layout may differ (columns.ts).
export type TaxColumns = { taxCategoryCode: Column; date: number; amount: AmountColumns; property: number | null };

// "Nemovitost", "Týkající se těchto nemovitostí", Slovak "Nehnuteľnosť".
const PROPERTY_PATTERN = /nemovit|nehnute/i;

export function detectPropertyColumn(headerRow: readonly unknown[]): number | null {
  const index = headerRow.map(normalizeHeader).findIndex((h) => PROPERTY_PATTERN.test(h));
  return index === -1 ? null : index;
}

// Group labels: "Příjem", "Příjmy", Slovak "Príjem"; "Výdaj", "Výdaje", Slovak "Výdavok".
const INCOME_GROUP_PATTERN = /příj|prij|príj/i;
const EXPENSE_GROUP_PATTERN = /výda|vyda/i;
// The sum of a group's amounts: "Dohromady", "Celkem", Slovak "Spolu".
const TOTAL_AMOUNT_PATTERN = /dohromady|celkem|spolu/i;
const NON_TAXABLE_PATTERN = /nezdaniteln|nedaňov|nedanov/i;

// Header texts named when a column or a group label is not found.
export const TAX_DATE_HEADER = "Datum";
export const TAX_AMOUNT_HEADER = "Částka";
export const TAX_INCOME_GROUP = "Příjem";
export const TAX_EXPENSE_GROUP = "Výdaj";

const INCOME_BUCKETS: ReadonlySet<TaxBucket> = new Set(["taxableIncome", "nonTaxableIncome"]);
const NON_TAXABLE_BUCKETS: ReadonlySet<TaxBucket> = new Set(["nonTaxableIncome", "nonTaxableExpenses"]);

type Group = "income" | "expense" | null;

function groupOf(label: string): Group {
  const income = INCOME_GROUP_PATTERN.test(label);
  const expense = EXPENSE_GROUP_PATTERN.test(label);
  return income === expense ? null : income ? "income" : "expense";
}

// The groups a row of labels gives its columns. A merged label is only in its first cell, so it
// holds for the cells to its right up to the next non-empty cell. Any other cell (a number, a title,
// "Kontrola") and a label naming both, as a title "Příjmy a výdaje", give no group.
function labelGroups(row: readonly unknown[], width: number): Group[] {
  const groups: Group[] = [];
  let current: Group = null;
  for (let i = 0; i < width; i++) {
    const label = normalizeHeader(row[i]);
    if (label !== "") current = groupOf(label);
    groups.push(current);
  }
  return groups;
}

// Finds the amount columns. rowsAbove are the rows above the header row, top first: the
// group labels may be in any of them, e.g. in row 1 with totals of the groups in row 2 between them
// and the header. A column takes its group from the nearest row upwards that labels it; a header
// with "příjem" or "výdaj" in it is its own label. Returns the missing headers when the amounts
// cannot be told apart: amount headers that repeat without a group label.
export function detectAmountColumns(
  headerRow: readonly unknown[],
  rowsAbove: readonly (readonly unknown[])[] = [],
): { ok: true; amount: AmountColumns } | { ok: false; missingHeaders: string[] } {
  const headers = headerRow.map(normalizeHeader);
  const amountIndexes = headers.flatMap((h, i) => (AMOUNT_HEADER_PATTERN.test(h) || TOTAL_AMOUNT_PATTERN.test(h) ? [i] : []));
  const labelRows = [...rowsAbove].reverse().map((row) => labelGroups(row, headers.length));
  const groups: Group[] = headers.map((h, i) => groupOf(h) ?? labelRows.map((row) => row[i] ?? null).find((g) => g !== null) ?? null);
  const grouped = amountIndexes.filter((i) => groups[i] !== null);
  if (grouped.length > 0) {
    const group = (name: "income" | "expense"): AmountGroup => {
      const indexes = grouped.filter((i) => groups[i] === name);
      const total = indexes.filter((i) => TOTAL_AMOUNT_PATTERN.test(headers[i] ?? ""));
      const rest = indexes.filter((i) => !total.includes(i));
      return {
        total,
        taxable: rest.filter((i) => !NON_TAXABLE_PATTERN.test(headers[i] ?? "")),
        nonTaxable: rest.filter((i) => NON_TAXABLE_PATTERN.test(headers[i] ?? "")),
      };
    };
    const income = group("income");
    const expense = group("expense");
    const empty = (g: AmountGroup) => g.total.length + g.taxable.length + g.nonTaxable.length === 0;
    const missingHeaders = [...(empty(income) ? [TAX_INCOME_GROUP] : []), ...(empty(expense) ? [TAX_EXPENSE_GROUP] : [])];
    return missingHeaders.length > 0 ? { ok: false, missingHeaders } : { ok: true, amount: { kind: "split", income, expense } };
  }
  const amountHeaders = amountIndexes.map((i) => (headers[i] ?? "").toLowerCase());
  if (new Set(amountHeaders).size < amountHeaders.length) return { ok: false, missingHeaders: [TAX_INCOME_GROUP, TAX_EXPENSE_GROUP] };
  const { amount } = detectExtraColumns(headerRow);
  return amount === null ? { ok: false, missingHeaders: [TAX_AMOUNT_HEADER] } : { ok: true, amount: { kind: "single", index: amount } };
}

// The amount of a row. In the split layout the row's group by its tax category, and in it the first
// non-zero amount: "Dohromady", then the amount matching the category (taxable or not), then the
// other one. Zero there means the amount is missing, e.g. typed in the other group.
function rowAmount(row: readonly unknown[], amount: AmountColumns, bucket: TaxBucket): number | null {
  if (amount.kind === "single") return parseAmount(row[amount.index]);
  const group = INCOME_BUCKETS.has(bucket) ? amount.income : amount.expense;
  const nonTaxable = NON_TAXABLE_BUCKETS.has(bucket);
  const order = [...group.total, ...(nonTaxable ? group.nonTaxable : group.taxable), ...(nonTaxable ? group.taxable : group.nonTaxable)];
  for (const index of order) {
    const value = parseAmount(row[index]);
    if (value !== null && value !== 0) return value;
  }
  return null;
}

// A cell that does not make a row worth counting: empty, or what a formula or checkbox shows on an
// empty row.
const isBlank = (cell: unknown) => cell === 0 || cell === false || normalizeHeader(cell) === "";

export type TaxEntry = {
  rowNumber: number;
  year: number;
  property: string;
  bucket: TaxBucket;
  amount: number;
  // "assets" for depreciation read from "Zásoby a majetek" (SCN-TAX-DEPRECIATION); none for "Příjmy a výdaje".
  source?: "assets";
};

export type SkipReason = "no-date" | "no-amount" | "no-category";
// A row left out of the totals; `year` is null when the row has no date.
export type SkippedRow = { rowNumber: number; year: number | null; reason: SkipReason };

export type TaxRows = { ok: true; entries: TaxEntry[]; skipped: SkippedRow[]; hasPropertyColumn: boolean } | { ok: false; missingHeaders: string[] };

// Reads the rows of "Příjmy a výdaje" (raw values: dates as serial numbers or text). rowsAbove are the
// rows above the header row, top first, for the group labels of the split amount layout. Empty rows are ignored; a row that cannot be
// counted is reported instead of guessed.
//
// Expenses may be written as positive or as negative amounts. When most of them are negative, the
// sheet writes expenses negative, and every expense amount is turned around: an expense (depreciation
// too) always adds to the expenses, and a refund of one, written the other way, takes from them.
export function readTaxRows(
  headerRow: readonly unknown[],
  rows: readonly (readonly unknown[])[],
  firstRowNumber: number,
  rowsAbove: readonly (readonly unknown[])[] = [],
): TaxRows {
  const lookup = findColumns(headerRow, { taxCategoryCode: INCOME_EXPENSES.headers.taxCategoryCode });
  const date = detectPaymentDateColumn(headerRow);
  const amount = detectAmountColumns(headerRow, rowsAbove);
  const missingHeaders = [
    ...(lookup.ok ? [] : lookup.missingHeaders),
    ...(date === null ? [TAX_DATE_HEADER] : []),
    ...(amount.ok ? [] : amount.missingHeaders),
  ];
  if (!lookup.ok || date === null || !amount.ok) return { ok: false, missingHeaders };
  const property = detectPropertyColumn(headerRow);
  const columns: TaxColumns = { taxCategoryCode: lookup.columns.taxCategoryCode, date, amount: amount.amount, property };

  const entries: TaxEntry[] = [];
  const skipped: SkippedRow[] = [];
  rows.forEach((row, i) => {
    const rowNumber = firstRowNumber + i;
    if (row.every(isBlank)) return;
    const iso = parseDate(row[columns.date]);
    const year = iso === null ? null : parts(iso).year;
    const bucket = TAX_BUCKET_BY_CODE[normalizeHeader(row[columns.taxCategoryCode.index]).toUpperCase()];
    const value = bucket === undefined ? null : rowAmount(row, columns.amount, bucket);
    if (year === null) skipped.push({ rowNumber, year, reason: "no-date" });
    else if (bucket === undefined) skipped.push({ rowNumber, year, reason: "no-category" });
    else if (value === null) skipped.push({ rowNumber, year, reason: "no-amount" });
    else entries.push({ rowNumber, year, property: property === null ? "" : normalizeHeader(row[property]), bucket, amount: value });
  });
  const expenses = entries.filter((e) => !INCOME_BUCKETS.has(e.bucket));
  const negative = expenses.filter((e) => e.amount < 0).length;
  const expensesNegative = negative > expenses.length - negative;
  return {
    ok: true,
    entries: expensesNegative ? entries.map((e) => (INCOME_BUCKETS.has(e.bucket) ? e : { ...e, amount: -e.amount })) : entries,
    skipped,
    hasPropertyColumn: property !== null,
  };
}

// Values of "Druh" on "Zásoby a majetek". Only depreciation is read; any other kind (stock, the
// purchase of an asset) is no expense of the year and is left out without a note.
const DEPRECIATION_KIND = /^odpisy$/i;
// "Odpisy, které není možné uplatnit", also "…nelze uplatnit", Slovak "…ktoré nie je možné uplatniť".
const NON_DEDUCTIBLE_KIND = /^odpis.*(nen[ií] možn|nelze|nie je možn|neuplatn)/i;
// "Peněžní suma", Slovak "Peňažná suma"; otherwise any amount header, as on "Příjmy a výdaje".
const ASSETS_AMOUNT_PATTERN = /pen[ěe]žn[ií] suma|peňažná suma/i;
const KIND_PATTERN = /^druh$/i;
// How many rows from the top may hold the header row of "Zásoby a majetek".
export const ASSETS_HEADER_SCAN_ROWS = 10;

export type DepreciationSkipReason = "no-date" | "no-amount";
export type DepreciationRows =
  | {
      ok: true;
      // Row number of the header row found.
      headerRowNumber: number;
      // "Odpisy" in closingExpenses, "Odpisy, které není možné uplatnit" in nonTaxableExpenses.
      entries: TaxEntry[];
      skipped: { rowNumber: number; year: number | null; reason: DepreciationSkipReason }[];
      hasPropertyColumn: boolean;
    }
  | { ok: false; missingHeaders: string[] };

// Reads the depreciation of "Zásoby a majetek" (raw values from row 1, SCN-TAX-DEPRECIATION). The header row is
// the first of the top rows with "Peněžní suma" or "Druh"; the columns are found by header text.
//
// "Odpisy" is a closing expense (VDZ): it lowers the tax base with the actual expenses. "Odpisy, které
// není možné uplatnit" is an expense that does not, so it counts under the non-taxable expenses (VN)
// and leaves the tax base as it is. Amounts are usually negative: when most depreciation amounts are
// negative, all are turned around, as readTaxRows does for expenses.
export function readDepreciationRows(values: readonly (readonly unknown[])[]): DepreciationRows {
  const isHeaderRow = (row: readonly unknown[]) => row.map(normalizeHeader).some((h) => ASSETS_AMOUNT_PATTERN.test(h) || KIND_PATTERN.test(h));
  const headerIndex = values.slice(0, ASSETS_HEADER_SCAN_ROWS).findIndex(isHeaderRow);
  if (headerIndex === -1) return { ok: false, missingHeaders: [ASSETS.headers.amount, ASSETS.headers.kind] };
  const headerRow = values[headerIndex] ?? [];
  const headers = headerRow.map(normalizeHeader);
  const kind = headers.findIndex((h) => KIND_PATTERN.test(h));
  const named = headers.findIndex((h) => ASSETS_AMOUNT_PATTERN.test(h));
  const amount = named !== -1 ? named : headers.findIndex((h) => AMOUNT_HEADER_PATTERN.test(h));
  const date = detectPaymentDateColumn(headerRow);
  const missingHeaders = [
    ...(date === null ? [TAX_DATE_HEADER] : []),
    ...(amount === -1 ? [ASSETS.headers.amount] : []),
    ...(kind === -1 ? [ASSETS.headers.kind] : []),
  ];
  if (date === null || amount === -1 || kind === -1) return { ok: false, missingHeaders };
  const property = detectPropertyColumn(headerRow);

  const entries: TaxEntry[] = [];
  const skipped: { rowNumber: number; year: number | null; reason: DepreciationSkipReason }[] = [];
  values.slice(headerIndex + 1).forEach((row, i) => {
    const rowNumber = headerIndex + 2 + i;
    const kindText = normalizeHeader(row[kind]);
    const bucket: TaxBucket | null = NON_DEDUCTIBLE_KIND.test(kindText) ? "nonTaxableExpenses" : DEPRECIATION_KIND.test(kindText) ? "closingExpenses" : null;
    if (bucket === null) return;
    const iso = parseDate(row[date]);
    const year = iso === null ? null : parts(iso).year;
    const value = parseAmount(row[amount]);
    if (year === null) skipped.push({ rowNumber, year, reason: "no-date" });
    else if (value === null || value === 0) skipped.push({ rowNumber, year, reason: "no-amount" });
    else entries.push({ rowNumber, year, property: property === null ? "" : normalizeHeader(row[property]), bucket, amount: value, source: "assets" });
  });
  const negative = entries.filter((e) => e.amount < 0).length;
  const turn = negative > entries.length - negative;
  return {
    ok: true,
    headerRowNumber: headerIndex + 1,
    entries: turn ? entries.map((e) => ({ ...e, amount: -e.amount })) : entries,
    skipped,
    hasPropertyColumn: property !== null,
  };
}

// The years that have an entry, newest first.
export function taxYears(entries: readonly TaxEntry[]): number[] {
  return [...new Set(entries.map((e) => e.year))].sort((a, b) => b - a);
}

export type FlatRateComparison = {
  income: number;
  actualExpenses: number;
  flatRateExpenses: number;
  // The flat rate reached its cap.
  capped: boolean;
  actualBase: number;
  flatRateBase: number;
  // The option with the lower tax base; "equal" when both give the same.
  better: "actual" | "flat-rate" | "equal";
  // How much lower the better option's tax base is.
  difference: number;
};

export type PropertyTotals = { property: string; totals: TaxTotals };

// Depreciation by where it comes from, so a depreciation recorded on both sheets is easy to see
// (SCN-TAX-DEPRECIATION): the closing expenses (VDZ) of "Příjmy a výdaje", and "Odpisy" and "Odpisy, které není
// možné uplatnit" of "Zásoby a majetek". Nothing is left out or merged: all of it is in the totals.
export type DepreciationSources = { property: string; closingRows: number; assets: number; assetsNonDeductible: number };

export type TaxOverview = {
  year: number;
  // Sorted by name; the rows without a property ("") last.
  properties: PropertyTotals[];
  total: TaxTotals;
  comparison: FlatRateComparison;
  // Only when the year has depreciation from "Zásoby a majetek"; properties sorted as above.
  depreciation: { properties: DepreciationSources[]; total: DepreciationSources } | null;
};

// Sums in whole hellers, so 0.1 + 0.2 stays 0.3.
const round = (value: number) => Math.round(value * 100) / 100;

function emptyTotals(): TaxTotals {
  return { taxableIncome: 0, nonTaxableIncome: 0, taxableExpenses: 0, closingExpenses: 0, nonTaxableExpenses: 0, taxResult: 0 };
}

function withResult(t: TaxTotals): TaxTotals {
  return { ...t, taxResult: round(t.taxableIncome - t.taxableExpenses - t.closingExpenses) };
}

export function compareWithFlatRate(income: number, actualExpenses: number): FlatRateComparison {
  const uncapped = round(Math.max(0, income) * FLAT_RATE_RENTAL.rate);
  const flatRateExpenses = Math.min(uncapped, FLAT_RATE_RENTAL.cap);
  const actualBase = round(income - actualExpenses);
  const flatRateBase = round(income - flatRateExpenses);
  const better = actualBase < flatRateBase ? "actual" : flatRateBase < actualBase ? "flat-rate" : "equal";
  return {
    income,
    actualExpenses,
    flatRateExpenses,
    capped: uncapped > FLAT_RATE_RENTAL.cap,
    actualBase,
    flatRateBase,
    better,
    difference: round(Math.abs(actualBase - flatRateBase)),
  };
}

// Named properties by name, the rows without a property ("") last.
const byPropertyName = (a: { property: string }, b: { property: string }) =>
  (a.property === "") !== (b.property === "") ? (a.property === "" ? 1 : -1) : a.property.localeCompare(b.property, "cs");

function depreciationSources(entries: readonly TaxEntry[]): TaxOverview["depreciation"] {
  if (!entries.some((e) => e.source === "assets")) return null;
  const empty = (property: string): DepreciationSources => ({ property, closingRows: 0, assets: 0, assetsNonDeductible: 0 });
  const byProperty = new Map<string, DepreciationSources>();
  const total = empty("");
  for (const e of entries) {
    const key: keyof DepreciationSources | null =
      e.source === "assets" ? (e.bucket === "closingExpenses" ? "assets" : "assetsNonDeductible") : e.bucket === "closingExpenses" ? "closingRows" : null;
    if (key === null) continue;
    const row = byProperty.get(e.property) ?? empty(e.property);
    row[key] = round(row[key] + e.amount);
    total[key] = round(total[key] + e.amount);
    byProperty.set(e.property, row);
  }
  return { properties: [...byProperty.values()].sort(byPropertyName), total };
}

export function taxOverview(entries: readonly TaxEntry[], year: number): TaxOverview {
  const inYear = entries.filter((e) => e.year === year);
  const byProperty = new Map<string, TaxTotals>();
  const total = emptyTotals();
  for (const e of inYear) {
    const totals = byProperty.get(e.property) ?? emptyTotals();
    totals[e.bucket] = round(totals[e.bucket] + e.amount);
    total[e.bucket] = round(total[e.bucket] + e.amount);
    byProperty.set(e.property, totals);
  }
  const properties = [...byProperty.entries()].map(([property, totals]) => ({ property, totals: withResult(totals) })).sort(byPropertyName);
  const sum = withResult(total);
  return {
    year,
    properties,
    total: sum,
    comparison: compareWithFlatRate(sum.taxableIncome, round(sum.taxableExpenses + sum.closingExpenses)),
    depreciation: depreciationSources(inYear),
  };
}
