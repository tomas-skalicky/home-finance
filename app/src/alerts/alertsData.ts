// Loads what the alerts view needs from the spreadsheet: the receivables, the saved definitions
// (with the tenants' e-mail addresses, ADR-0010), the rejected proposals (ADR-0012) and the tenants'
// names. All parsing and decisions are in @home-finance/rules.
import {
  ALERTS,
  ALERT_HEADER_ROW,
  type AlertDefinition,
  type ExtraColumns,
  RECEIVABLES_PAYABLES,
  type RejectedProposal,
  definitionToRow,
  definitionToSheetRow,
  readDefinitions,
  readReceivables,
  rejectionToSheetRow,
} from "@home-finance/rules";
import { ALERT_COLUMN_ORDER, columnNumberToLetter, findColumns, normalizeHeader } from "@home-finance/rules";
import {
  SheetsApiError,
  a1Range,
  appendRow,
  batchUpdate,
  deleteRow,
  getRangeLists,
  getRawValues,
  getSheetInfo,
  getSheetTitles,
  setValues,
  updateCells,
} from "../google/sheets";

const RECEIVABLE_TYPES_RANGE = "bereich__typy_pohladavok";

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
  // The approved definitions, which the daily check watches.
  definitions: (AlertDefinition & { rowNumber: number })[];
  // The proposals the owner rejected ("Stav" = "zamítnuto", ADR-0012).
  rejected: RejectedProposal[];
  missingHeaders: string[];
  header: string[];
};

export async function loadDefinitions(withToken: Call, spreadsheetId: string): Promise<SavedDefinitions> {
  const titles = await withToken((t) => getSheetTitles(t, spreadsheetId));
  if (!titles.includes(ALERTS.sheetName)) return { exists: false, definitions: [], rejected: [], missingHeaders: [], header: [] };
  const { values } = await withToken((t) => getRawValues(t, spreadsheetId, a1Range(ALERTS.sheetName, "A1:ZZ")));
  const [header = [], ...rows] = values;
  const result = readDefinitions(header, rows);
  const headerText = header.map((h) => String(h));
  return result.ok
    ? { exists: true, definitions: result.definitions, rejected: result.rejected, missingHeaders: [], header: headerText }
    : { exists: true, definitions: [], rejected: [], missingHeaders: result.missingHeaders, header: headerText };
}

const TENANTS_RANGE = "bereich__odberatelia";

// The tenants' names (the named range of odběratelé), offered in the alert form.
export async function loadTenants(withToken: Call, spreadsheetId: string): Promise<string[]> {
  try {
    const [names = []] = await withToken((t) => getRangeLists(t, spreadsheetId, [TENANTS_RANGE]));
    return names;
  } catch (e) {
    if (e instanceof SheetsApiError && e.status === 400) return [];
    throw e;
  }
}

// Adds missing headers at the end of the header row of "Upozornění", e.g. "E-mail nájemce" in a
// sheet made before ADR-0010. Existing columns stay where they are; columns are found by header.
// Returns the new header row.
export async function addMissingHeaders(withToken: Call, spreadsheetId: string, header: string[], missing: string[]): Promise<string[]> {
  let width = header.length;
  while (width > 0 && normalizeHeader(header[width - 1]) === "") width--;
  const start = columnNumberToLetter(width + 1);
  await withToken((t) => setValues(t, spreadsheetId, a1Range(ALERTS.sheetName, `${start}${ALERTS.headerRowNumber}`), [missing]));
  return [...header.slice(0, width), ...missing];
}

// The receivable types the owner can choose from (named range bereich__typy_pohladavok).
export async function loadReceivableTypes(withToken: Call, spreadsheetId: string): Promise<string[]> {
  try {
    const [types = []] = await withToken((t) => getRangeLists(t, spreadsheetId, [RECEIVABLE_TYPES_RANGE]));
    return types;
  } catch (e) {
    if (e instanceof SheetsApiError && e.status === 400) return [];
    throw e;
  }
}

// Creates the "Upozornění" sheet with its header row. Returns the header row.
async function createAlertsSheet(withToken: Call, spreadsheetId: string): Promise<string[]> {
  await withToken((t) => batchUpdate(t, spreadsheetId, [{ addSheet: { properties: { title: ALERTS.sheetName, gridProperties: { frozenRowCount: 1 } } } }]));
  await withToken((t) => setValues(t, spreadsheetId, a1Range(ALERTS.sheetName, "A1"), [ALERT_HEADER_ROW]));
  return ALERT_HEADER_ROW;
}

// Appends definitions to the "Upozornění" sheet, creating the sheet with its header row if needed
// (`header` null). Each value goes under its own header, wherever the owner put the column.
export async function saveDefinitions(withToken: Call, spreadsheetId: string, header: string[] | null, definitions: AlertDefinition[]) {
  const columns = header ?? (await createAlertsSheet(withToken, spreadsheetId));
  // RAW: a period such as "2026-04" stays text instead of becoming a date.
  for (const definition of definitions) {
    const row = definitionToSheetRow(columns, definition);
    if (!row) throw new Error(`Missing columns in "${ALERTS.sheetName}"`);
    await withToken((t) => appendRow(t, spreadsheetId, ALERTS.sheetName, ALERTS.headerRowNumber, row, "RAW"));
  }
}

// Records a rejected proposal as a row of "Upozornění" with "Stav" = "zamítnuto" (ADR-0012), so it
// is not proposed again on any device. Creates the sheet if needed (`header` null), and adds the
// optional column "Stav" at the end of an older sheet's header row.
export async function rejectProposal(withToken: Call, spreadsheetId: string, header: string[] | null, proposal: AlertDefinition) {
  let columns = header ?? (await createAlertsSheet(withToken, spreadsheetId));
  if (!columns.map(normalizeHeader).includes(ALERTS.optionalHeaders.state)) {
    columns = await addMissingHeaders(withToken, spreadsheetId, columns, [ALERTS.optionalHeaders.state]);
  }
  const row = rejectionToSheetRow(columns, proposal);
  if (!row) throw new Error(`Missing columns in "${ALERTS.sheetName}"`);
  await withToken((t) => appendRow(t, spreadsheetId, ALERTS.sheetName, ALERTS.headerRowNumber, row, "RAW"));
}

// Throws unless the row still holds the definition the user saw (rows may have moved meanwhile).
async function assertSameDefinition(
  withToken: Call,
  spreadsheetId: string,
  header: string[],
  definition: Pick<AlertDefinition, "counterparty" | "itemSubtype"> & { rowNumber: number },
) {
  const lookup = findColumns(header, ALERTS.headers);
  if (!lookup.ok) throw new Error(`Missing columns: ${lookup.missingHeaders.join(", ")}`);
  const { values } = await withToken((t) => getRawValues(t, spreadsheetId, a1Range(ALERTS.sheetName, `A${definition.rowNumber}:ZZ${definition.rowNumber}`)));
  const row = values[0] ?? [];
  const same =
    normalizeHeader(row[lookup.columns.counterparty.index]) === definition.counterparty &&
    normalizeHeader(row[lookup.columns.itemSubtype.index]) === definition.itemSubtype;
  if (!same) throw new DefinitionMovedError();
  return lookup.columns;
}

export class DefinitionMovedError extends Error {}

export async function setDefinitionActive(
  withToken: Call,
  spreadsheetId: string,
  header: string[],
  definition: AlertDefinition & { rowNumber: number },
  active: boolean,
) {
  const columns = await assertSameDefinition(withToken, spreadsheetId, header, definition);
  const cell = a1Range(ALERTS.sheetName, `${columnNumberToLetter(columns.active.number)}${definition.rowNumber}`);
  await withToken((t) => updateCells(t, spreadsheetId, [{ range: cell, value: active ? "ano" : "ne" }], "RAW"));
}

// Rewrites every field of a saved definition, column by column (the owner may have reordered them).
export async function updateDefinition(
  withToken: Call,
  spreadsheetId: string,
  header: string[],
  original: AlertDefinition & { rowNumber: number },
  updated: AlertDefinition,
) {
  const columns = await assertSameDefinition(withToken, spreadsheetId, header, original);
  const values = definitionToRow(updated);
  const cells = ALERT_COLUMN_ORDER.map((key, i) => ({
    range: a1Range(ALERTS.sheetName, `${columnNumberToLetter(columns[key].number)}${original.rowNumber}`),
    value: values[i]!,
  }));
  await withToken((t) => updateCells(t, spreadsheetId, cells, "RAW"));
}

// Deletes a definition's row, or a rejected proposal's row (which brings the proposal back).
export async function deleteDefinition(
  withToken: Call,
  spreadsheetId: string,
  header: string[],
  definition: Pick<AlertDefinition, "counterparty" | "itemSubtype"> & { rowNumber: number },
) {
  await assertSameDefinition(withToken, spreadsheetId, header, definition);
  const { sheetId } = await withToken((t) => getSheetInfo(t, spreadsheetId, ALERTS.sheetName, ALERTS.headerRowNumber + 1));
  await withToken((t) => deleteRow(t, spreadsheetId, sheetId, definition.rowNumber));
}
