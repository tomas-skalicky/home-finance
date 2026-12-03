// Loads what the alerts view needs from the spreadsheet: the receivables, the saved definitions and
// the tenants' e-mail addresses. All parsing and decisions are in @home-finance/rules.
import {
  ALERTS,
  ALERT_HEADER_ROW,
  type AlertDefinition,
  type ExtraColumns,
  RECEIVABLES_PAYABLES,
  TENANT_EMAILS,
  definitionToRow,
  readDefinitions,
  readReceivables,
} from "@home-finance/rules";
import { SheetsApiError, a1Range, appendRow, batchUpdate, getRawValues, getSheetTitles, setValues } from "../google/sheets";

type Call = <T>(call: (accessToken: string) => Promise<T>) => Promise<T>;

export type ReceivablesSheet = { header: string[]; rows: (string | number | boolean)[][] };

export async function loadReceivablesSheet(withToken: Call, spreadsheetId: string): Promise<ReceivablesSheet> {
  const { sheetName, headerRowNumber } = RECEIVABLES_PAYABLES;
  const { values } = await withToken((t) => getRawValues(t, spreadsheetId, a1Range(sheetName, `A${headerRowNumber}:ZZ`)));
  const [header = [], ...rows] = values;
  return { header: header.map((h) => String(h)), rows };
}

export function receivablesFrom(sheet: ReceivablesSheet, extra: ExtraColumns) {
  return readReceivables(sheet.header, sheet.rows, extra, RECEIVABLES_PAYABLES.headerRowNumber + 1);
}

export type SavedDefinitions = { exists: boolean; definitions: (AlertDefinition & { rowNumber: number })[]; missingHeaders: string[] };

export async function loadDefinitions(withToken: Call, spreadsheetId: string): Promise<SavedDefinitions> {
  const titles = await withToken((t) => getSheetTitles(t, spreadsheetId));
  if (!titles.includes(ALERTS.sheetName)) return { exists: false, definitions: [], missingHeaders: [] };
  const { values } = await withToken((t) => getRawValues(t, spreadsheetId, a1Range(ALERTS.sheetName, "A1:ZZ")));
  const [header = [], ...rows] = values;
  const result = readDefinitions(header, rows);
  return result.ok
    ? { exists: true, definitions: result.definitions, missingHeaders: [] }
    : { exists: true, definitions: [], missingHeaders: result.missingHeaders };
}

// Tenant name → e-mail, from "Seznamy" column K next to the named range of tenants.
export async function loadTenantEmails(withToken: Call, spreadsheetId: string): Promise<Map<string, string>> {
  const emails = new Map<string, string>();
  let names: { range: string; values: (string | number | boolean)[][] };
  try {
    names = await withToken((t) => getRawValues(t, spreadsheetId, TENANT_EMAILS.namesRangeName));
  } catch (e) {
    if (e instanceof SheetsApiError && e.status === 400) return emails;
    throw e;
  }
  const firstRow = Number(/![A-Z]+(\d+)/.exec(names.range)?.[1] ?? NaN);
  if (!Number.isFinite(firstRow) || names.values.length === 0) return emails;
  const lastRow = firstRow + names.values.length - 1;
  const column = TENANT_EMAILS.column;
  const { values } = await withToken((t) =>
    getRawValues(t, spreadsheetId, a1Range(TENANT_EMAILS.sheetName, `${column}${firstRow}:${column}${lastRow}`)),
  );
  names.values.forEach((row, i) => {
    const name = String(row[0] ?? "").trim();
    const email = String(values[i]?.[0] ?? "").trim();
    if (name && email) emails.set(name, email);
  });
  return emails;
}

// Appends definitions to the "Upozornění" sheet, creating the sheet with its header row if needed.
export async function saveDefinitions(withToken: Call, spreadsheetId: string, sheetExists: boolean, definitions: AlertDefinition[]) {
  if (!sheetExists) {
    await withToken((t) => batchUpdate(t, spreadsheetId, [{ addSheet: { properties: { title: ALERTS.sheetName, gridProperties: { frozenRowCount: 1 } } } }]));
    await withToken((t) => setValues(t, spreadsheetId, a1Range(ALERTS.sheetName, "A1"), [ALERT_HEADER_ROW]));
  }
  for (const definition of definitions) {
    await withToken((t) => appendRow(t, spreadsheetId, ALERTS.sheetName, ALERTS.headerRowNumber, definitionToRow(definition)));
  }
}
