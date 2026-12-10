// Filtering of the lists column by column (SCN-COLUMN-FILTER), and which columns of a sheet belong
// to its records (SCN-LIST-COLUMNS). Pure functions; the fields are in components/ColumnFilters.vue.
import { type IsoDate, addDays, daysInMonth, parseAmount, parseDate, parts, toIso } from "@home-finance/rules";

// Up to this many distinct values a column is filtered by choosing one of them.
export const MAX_CHOICES = 100;

// Document numbers, symbols and notes are searched as text (applied with Enter), whatever they hold.
const TEXT_COLUMNS = ["Interní číslo dokladu", "Externí číslo dokladu", "Variabilní symbol", "Poznámka", "Poznámky"];

// A column named as a date stays one when some of its cells hold a text instead ("-", "suma").
const DATE_HEADER = /^(datum|splatnost)(\s|$)/i;

export type ColumnKind = "date" | "number" | "choice" | "text";
// `key` is the shown name of the column, so a remembered filter survives moved columns.
export type FilterColumn = { key: string; label: string; kind: ColumnKind; options: string[] };
export type ColumnFilter =
  | { kind: "value"; value: string }
  | { kind: "text"; text: string }
  // Dates as "2026-04-15", numbers as typed. `exact` compares with `from`; a range may have one end.
  // A date column may instead take a period counted back from today (`from` and `to` are then unused).
  | { kind: "date" | "number"; exact: boolean; from: string; to: string; period?: DatePeriod };
export type Filters = Record<string, ColumnFilter>;

// Periods of a date column, counted back from today, so a remembered one moves on with the days.
export const DATE_PERIODS = ["today", "last7Days", "thisMonth", "thisAndLastMonth"] as const;
export type DatePeriod = (typeof DATE_PERIODS)[number];
export const isDatePeriod = (value: unknown): value is DatePeriod => DATE_PERIODS.includes(value as DatePeriod);

// The first and last day of a period, both included: the last 7 days are today and the 6 before it;
// a calendar month is the whole month, its days after today too.
export function periodRange(period: DatePeriod, today: IsoDate): { from: IsoDate; to: IsoDate } {
  const { year, month } = parts(today);
  const previous = month === 1 ? { year: year - 1, month: 12 } : { year, month: month - 1 };
  const monthEnd = toIso(year, month, daysInMonth(year, month));
  switch (period) {
    case "today":
      return { from: today, to: today };
    case "last7Days":
      return { from: addDays(today, -6), to: today };
    case "thisMonth":
      return { from: toIso(year, month, 1), to: monthEnd };
    case "thisAndLastMonth":
      return { from: toIso(previous.year, previous.month, 1), to: monthEnd };
  }
}

const todayIso = () => parseDate(new Date())!;

export const parseNumber = (text: string): number | null => parseAmount(text.replace("−", "-").replace(/%\s*$/, ""));

// The number of columns of the table of records. A column with neither a header nor a value ends
// it: what stands further right (checks of the whole sheet, a legend) belongs to no record.
export function tableWidth(headers: readonly string[], rows: readonly (readonly string[])[]): number {
  const first = headers.findIndex((header) => header !== "");
  const end = headers.findIndex((header, c) => c > first && header === "" && rows.every((row) => (row[c] ?? "").trim() === ""));
  return end === -1 ? headers.length : end;
}

const sortValues = (values: string[]) => [...new Set(values)].sort((a, b) => a.localeCompare(b, "cs", { numeric: true }));

export function describeColumn(label: string, cells: readonly string[], header = label): FilterColumn {
  const key = label;
  if (TEXT_COLUMNS.includes(header)) return { key, label, kind: "text", options: [] };
  const filled = cells.map((cell) => cell.trim()).filter((cell) => cell !== "");
  const all = (test: (cell: string) => unknown) => filled.length > 0 && filled.every((cell) => test(cell) !== null);
  // The options of a date column are its texts that are not dates, for the exact match.
  if (all(parseDate) || (DATE_HEADER.test(header) && filled.some((cell) => parseDate(cell) !== null))) {
    return { key, label, kind: "date", options: sortValues(filled.filter((cell) => parseDate(cell) === null)) };
  }
  if (all(parseNumber)) return { key, label, kind: "number", options: [] };
  const distinct = [...new Set(filled)];
  if (distinct.length > MAX_CHOICES) return { key, label, kind: "text", options: [] };
  return { key, label, kind: "choice", options: sortValues(distinct) };
}

export const containsText = (value: string, needle: string) => value.toLocaleLowerCase().includes(needle.trim().toLocaleLowerCase());

export function matchesFilter(cell: string, filter: ColumnFilter, today: IsoDate = todayIso()): boolean {
  if (filter.kind === "value") return cell.trim() === filter.value;
  if (filter.kind === "text") return containsText(cell, filter.text);
  if (filter.kind === "date" && isDatePeriod(filter.period)) {
    const { from, to } = periodRange(filter.period, today);
    const value = parseDate(cell);
    return value !== null && value >= from && value <= to;
  }
  // An exact match of a date column may ask for one of its texts.
  if (filter.kind === "date" && filter.exact && parseDate(filter.from) === null) return filter.from === "" || cell.trim() === filter.from;
  // ISO dates compare as text, numbers by value.
  const parse: (text: string) => string | number | null = filter.kind === "date" ? parseDate : parseNumber;
  const from = parse(filter.from);
  const to = filter.exact ? from : parse(filter.to);
  if (from === null && to === null) return true;
  const value = parse(cell);
  return value !== null && (from === null || value >= from) && (to === null || value <= to);
}

// The filters of columns the list has now; the others are kept for later but do not apply.
export const activeFilters = (filters: Filters, columns: readonly FilterColumn[]): [string, ColumnFilter][] =>
  Object.entries(filters).filter(([key]) => columns.some((column) => column.key === key));

// Whether a row passes every filter; `cellOf` gives the row's text in a column.
export function matchesFilters(filters: [string, ColumnFilter][], cellOf: (key: string) => string, today: IsoDate = todayIso()) {
  return filters.every(([key, filter]) => matchesFilter(cellOf(key), filter, today));
}
