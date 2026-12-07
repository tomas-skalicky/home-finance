// Reading and approving the exceptions of "Výjimky splatnosti" (SCN-DUE-EXCEPTION).
import { DUE_DATE_EXCEPTIONS, type DueDateException, findColumns, readDueDateExceptions } from "@home-finance/rules";
import { a1Range, appendRow, batchUpdate, getSheetTitles, getValues, setValues } from "./google/sheets";

type Call = <T>(action: (accessToken: string) => Promise<T>) => Promise<T>;
const { sheetName, headerRowNumber, headers } = DUE_DATE_EXCEPTIONS;

async function readSheet(withToken: Call, spreadsheetId: string): Promise<string[][] | null> {
  const titles = await withToken((t) => getSheetTitles(t, spreadsheetId));
  return titles.includes(sheetName) ? withToken((t) => getValues(t, spreadsheetId, a1Range(sheetName, `A${headerRowNumber}:ZZ`))) : null;
}

export async function loadDueExceptions(withToken: Call, spreadsheetId: string): Promise<DueDateException[]> {
  return readDueDateExceptions((await readSheet(withToken, spreadsheetId)) ?? []);
}

// Adds the pair, creating the sheet first. False when the sheet lacks one of its two columns.
export async function approveDueException(withToken: Call, spreadsheetId: string, exception: DueDateException): Promise<boolean> {
  let values = await readSheet(withToken, spreadsheetId);
  if (values === null) {
    await withToken((t) => batchUpdate(t, spreadsheetId, [{ addSheet: { properties: { title: sheetName } } }]));
    values = [];
  }
  let header = values[0] ?? [];
  if (header.length === 0) {
    header = Object.values(headers);
    await withToken((t) => setValues(t, spreadsheetId, a1Range(sheetName, `A${headerRowNumber}`), [header]));
  }
  const lookup = findColumns(header, headers);
  if (!lookup.ok) return false;
  const row = header.map(() => "");
  row[lookup.columns.documentNumber.index] = exception.documentNumber;
  row[lookup.columns.dueDate.index] = exception.dueDate;
  // RAW: the texts must stay exactly as the record holds them.
  await withToken((t) => appendRow(t, spreadsheetId, sheetName, headerRowNumber, row, "RAW"));
  return true;
}
