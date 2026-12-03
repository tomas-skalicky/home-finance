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
import { columnNumberToLetter, findColumns, normalizeHeader } from "@home-finance/rules";
import { SheetsApiError, a1Range, appendRow, batchUpdate, deleteRow, getRawValues, getSheetInfo, getSheetTitles, setValues, updateCells } from "../google/sheets";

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

export type SavedDefinitions = {
  exists: boolean;
  definitions: (AlertDefinition & { rowNumber: number })[];
  missingHeaders: string[];
  header: string[];
};

export async function loadDefinitions(withToken: Call, spreadsheetId: string): Promise<SavedDefinitions> {
  const titles = await withToken((t) => getSheetTitles(t, spreadsheetId));
  if (!titles.includes(ALERTS.sheetName)) return { exists: false, definitions: [], missingHeaders: [], header: [] };
  const { values } = await withToken((t) => getRawValues(t, spreadsheetId, a1Range(ALERTS.sheetName, "A1:ZZ")));
  const [header = [], ...rows] = values;
  const result = readDefinitions(header, rows);
  const headerText = header.map((h) => String(h));
  return result.ok
    ? { exists: true, definitions: result.definitions, missingHeaders: [], header: headerText }
    : { exists: true, definitions: [], missingHeaders: result.missingHeaders, header: headerText };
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

// Throws unless the row still holds the definition the user saw (rows may have moved meanwhile).
async function assertSameDefinition(withToken: Call, spreadsheetId: string, header: string[], definition: AlertDefinition & { rowNumber: number }) {
  const lookup = findColumns(header, ALERTS.headers);
  if (!lookup.ok) throw new Error(`Missing columns: ${lookup.missingHeaders.join(", ")}`);
  const { values } = await withToken((t) =>
    getRawValues(t, spreadsheetId, a1Range(ALERTS.sheetName, `A${definition.rowNumber}:ZZ${definition.rowNumber}`)),
  );
  const row = values[0] ?? [];
  const same =
    normalizeHeader(row[lookup.columns.counterparty.index]) === definition.counterparty &&
    normalizeHeader(row[lookup.columns.itemSubtype.index]) === definition.itemSubtype;
  if (!same) throw new DefinitionMovedError();
  return lookup.columns;
}

export class DefinitionMovedError extends Error {}

export async function setDefinitionActive(withToken: Call, spreadsheetId: string, header: string[], definition: AlertDefinition & { rowNumber: number }, active: boolean) {
  const columns = await assertSameDefinition(withToken, spreadsheetId, header, definition);
  const cell = a1Range(ALERTS.sheetName, `${columnNumberToLetter(columns.active.number)}${definition.rowNumber}`);
  await withToken((t) => updateCells(t, spreadsheetId, [{ range: cell, value: active ? "ano" : "ne" }]));
}

export async function deleteDefinition(withToken: Call, spreadsheetId: string, header: string[], definition: AlertDefinition & { rowNumber: number }) {
  await assertSameDefinition(withToken, spreadsheetId, header, definition);
  const { sheetId } = await withToken((t) => getSheetInfo(t, spreadsheetId, ALERTS.sheetName, ALERTS.headerRowNumber + 1));
  await withToken((t) => deleteRow(t, spreadsheetId, sheetId, definition.rowNumber));
}
