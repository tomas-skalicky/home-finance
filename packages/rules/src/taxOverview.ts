// The annual tax overview per property (SCN-TAX-OVERVIEW, ADR-0016): totals of the rows of "Příjmy a
// výdaje" for one year, by property and by tax category, and the comparison of the actual tax
// expenses with the flat-rate deduction for rental income (SCN-TAX-FLAT-RATE). Read only: nothing is
// written to the spreadsheet.
import { detectExtraColumns } from "./alerts";
import { type Column, findColumns, normalizeHeader } from "./columns";
import { parseAmount, parseDate, parts } from "./dates";
import { INCOME_EXPENSES } from "./sheets";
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

// The columns the overview needs besides the tax category: found by header text, as the alerts and
// "Uhrazeno" find them, because the owner's layout may differ (columns.ts).
export type TaxColumns = { taxCategoryCode: Column; date: number | null; amount: number | null; property: number | null };

// "Nemovitost", "Týkající se těchto nemovitostí", Slovak "Nehnuteľnosť".
const PROPERTY_PATTERN = /nemovit|nehnute/i;

export function detectPropertyColumn(headerRow: readonly unknown[]): number | null {
  const index = headerRow.map(normalizeHeader).findIndex((h) => PROPERTY_PATTERN.test(h));
  return index === -1 ? null : index;
}

export type TaxEntry = { rowNumber: number; year: number; property: string; bucket: TaxBucket; amount: number };

export type SkipReason = "no-date" | "no-amount" | "no-category";
// A row left out of the totals; `year` is null when the row has no date.
export type SkippedRow = { rowNumber: number; year: number | null; reason: SkipReason };

export type TaxRows = { ok: true; entries: TaxEntry[]; skipped: SkippedRow[]; hasPropertyColumn: boolean } | { ok: false; missingHeaders: string[] };

// Header texts named when the date or amount column is not found.
export const TAX_DATE_HEADER = "Datum";
export const TAX_AMOUNT_HEADER = "Částka";

// Reads the rows of "Příjmy a výdaje" (raw values: dates as serial numbers or text). Empty rows are
// ignored; a row that cannot be counted is reported instead of guessed.
export function readTaxRows(headerRow: readonly unknown[], rows: readonly (readonly unknown[])[], firstRowNumber: number): TaxRows {
  const lookup = findColumns(headerRow, { taxCategoryCode: INCOME_EXPENSES.headers.taxCategoryCode });
  const date = detectPaymentDateColumn(headerRow);
  const { amount } = detectExtraColumns(headerRow);
  const missingHeaders = [
    ...(lookup.ok ? [] : lookup.missingHeaders),
    ...(date === null ? [TAX_DATE_HEADER] : []),
    ...(amount === null ? [TAX_AMOUNT_HEADER] : []),
  ];
  if (!lookup.ok || date === null || amount === null) return { ok: false, missingHeaders };
  const property = detectPropertyColumn(headerRow);
  const columns: TaxColumns = { taxCategoryCode: lookup.columns.taxCategoryCode, date, amount, property };

  const entries: TaxEntry[] = [];
  const skipped: SkippedRow[] = [];
  rows.forEach((row, i) => {
    const rowNumber = firstRowNumber + i;
    if (row.every((cell) => normalizeHeader(cell) === "")) return;
    const iso = parseDate(row[date]);
    const year = iso === null ? null : parts(iso).year;
    const bucket = TAX_BUCKET_BY_CODE[normalizeHeader(row[columns.taxCategoryCode.index]).toUpperCase()];
    const value = parseAmount(row[amount]);
    if (year === null) skipped.push({ rowNumber, year, reason: "no-date" });
    else if (bucket === undefined) skipped.push({ rowNumber, year, reason: "no-category" });
    else if (value === null) skipped.push({ rowNumber, year, reason: "no-amount" });
    else entries.push({ rowNumber, year, property: property === null ? "" : normalizeHeader(row[property]), bucket, amount: value });
  });
  return { ok: true, entries, skipped, hasPropertyColumn: property !== null };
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

export type TaxOverview = {
  year: number;
  // Sorted by name; the rows without a property ("") last.
  properties: PropertyTotals[];
  total: TaxTotals;
  comparison: FlatRateComparison;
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

export function taxOverview(entries: readonly TaxEntry[], year: number): TaxOverview {
  const byProperty = new Map<string, TaxTotals>();
  const total = emptyTotals();
  for (const e of entries) {
    if (e.year !== year) continue;
    const totals = byProperty.get(e.property) ?? emptyTotals();
    totals[e.bucket] = round(totals[e.bucket] + e.amount);
    total[e.bucket] = round(total[e.bucket] + e.amount);
    byProperty.set(e.property, totals);
  }
  const properties = [...byProperty.entries()]
    .map(([property, totals]) => ({ property, totals: withResult(totals) }))
    .sort((a, b) => ((a.property === "") !== (b.property === "") ? (a.property === "" ? 1 : -1) : a.property.localeCompare(b.property, "cs")));
  const sum = withResult(total);
  return { year, properties, total: sum, comparison: compareWithFlatRate(sum.taxableIncome, round(sum.taxableExpenses + sum.closingExpenses)) };
}
