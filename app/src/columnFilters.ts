// Filtering of the lists column by column (SCN-COLUMN-FILTER), and which columns of a sheet belong
// to its records (SCN-LIST-COLUMNS). Pure functions; the fields are in components/ColumnFilters.vue.
import { parseAmount, parseDate } from "@home-finance/rules";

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
  | { kind: "date" | "number"; exact: boolean; from: string; to: string };
export type Filters = Record<string, ColumnFilter>;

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

export function matchesFilter(cell: string, filter: ColumnFilter): boolean {
  if (filter.kind === "value") return cell.trim() === filter.value;
  if (filter.kind === "text") return containsText(cell, filter.text);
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
export const matchesFilters = (filters: [string, ColumnFilter][], cellOf: (key: string) => string) =>
  filters.every(([key, filter]) => matchesFilter(cellOf(key), filter));
