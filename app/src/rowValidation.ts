// Checks the rows of a sheet with rules against the lists its dropdowns use (SCN-VALIDATE-DATA), for its
// list and for the number of faulty rows on the start page, so both say the same.
import { DEPENDENT_SHEETS, type DependentSheet, type RowValidation, findColumns, namedRangesFor, validateRows } from "@home-finance/rules";
import { loadDueExceptions } from "./dueExceptions";
import { type SheetInfo, getRangeLists, validationSource } from "./google/sheets";

type Call = <T>(call: (accessToken: string) => Promise<T>) => Promise<T>;

// `headerRow` and `dataRows` as shown in the sheet (formatted); `info` of the first data row.
export async function checkRows(
  withToken: Call,
  spreadsheetId: string,
  sheet: DependentSheet,
  headerRow: readonly string[],
  dataRows: readonly string[][],
  info: SheetInfo,
): Promise<RowValidation[]> {
  const { definition, rootKey } = DEPENDENT_SHEETS[sheet];
  const lookup = findColumns(headerRow, definition.headers as Readonly<Record<string, string>>);
  if (!lookup.ok) return [];
  const source = validationSource(info.validations[lookup.columns[rootKey]!.index] ?? null);
  const rangeNames = namedRangesFor(sheet);
  const lists = await withToken((t) => getRangeLists(t, spreadsheetId, [...rangeNames, ...(source?.kind === "range" ? [source.range] : [])]));
  const listMap = new Map(rangeNames.map((name, i) => [name, lists[i] ?? []]));
  const rootValues = source?.kind === "list" ? source.values : source?.kind === "range" ? (lists[rangeNames.length] ?? null) : null;
  const exceptions = sheet === "receivablesPayables" ? await loadDueExceptions(withToken, spreadsheetId) : [];
  const result = validateRows(sheet, headerRow, dataRows, listMap, rootValues, definition.headerRowNumber + 1, exceptions);
  return result.ok ? result.rows : [];
}
