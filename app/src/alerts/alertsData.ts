// Loads and writes what the alerts view needs. The alert is a flag on the template of a recurring
// receivable (SCN-ALERT-TEMPLATE), written through templatesData. The old sheet "Upozornění" holds the
// rejected proposals (SCN-ALERT-REJECT) and, until "Převést do šablon", the definitions from before. All
// parsing and decisions are in @home-finance/rules.
import {
  ALERTS,
  ALERT_HEADER_ROW,
  type AlertDefinition,
  type ExtraColumns,
  ITEM_TYPES,
  type ItemIdentity,
  type MigrationDifference,
  RECEIVABLES_PAYABLES,
  type RecordedItem,
  type RejectedProposal,
  type SavedTemplate,
  type Template,
  guessPaymentMapping,
  latestItemKind,
  migrateDefinition,
  readDefinitions,
  readReceivables,
  rejectionToSheetRow,
  templateForAlert,
  templateFromAlert,
  withAlert,
} from "@home-finance/rules";
import { columnNumberToLetter, findColumns, findOptionalColumn, normalizeHeader } from "@home-finance/rules";
import { type SavedTemplates, saveTemplate, updateTemplate } from "../templates/templatesData";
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
} from "../google/sheets";
import { type WithToken } from "../google/rows";

const RECEIVABLE_TYPES_RANGE = "bereich__typy_pohladavok";

export type ReceivablesSheet = { header: string[]; rows: (string | number | boolean)[][] };

export async function loadReceivablesSheet(withToken: WithToken, spreadsheetId: string): Promise<ReceivablesSheet> {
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
  // The definitions from before alerts moved onto templates (SCN-ALERT-MIGRATE), waiting for "Převést do šablon"; the daily check reports
  // them instead of checking them.
  definitions: (AlertDefinition & { rowNumber: number })[];
  // The proposals the owner rejected ("Stav" = "zamítnuto", SCN-ALERT-REJECT).
  rejected: RejectedProposal[];
  missingHeaders: string[];
  header: string[];
};

export async function loadDefinitions(withToken: WithToken, spreadsheetId: string): Promise<SavedDefinitions> {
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
export async function loadTenants(withToken: WithToken, spreadsheetId: string): Promise<string[]> {
  try {
    const [names = []] = await withToken((t) => getRangeLists(t, spreadsheetId, [TENANTS_RANGE]));
    return names;
  } catch (e) {
    if (e instanceof SheetsApiError && e.status === 400) return [];
    throw e;
  }
}

// Adds missing headers at the end of the header row of "Upozornění", e.g. "E-mail dlužníka" in a
// sheet made before the column existed. Existing columns stay where they are; columns are found by header.
// Returns the new header row.
export async function addMissingHeaders(withToken: WithToken, spreadsheetId: string, header: string[], missing: string[]): Promise<string[]> {
  let width = header.length;
  while (width > 0 && normalizeHeader(header[width - 1]) === "") width--;
  const start = columnNumberToLetter(width + 1);
  await withToken((t) => setValues(t, spreadsheetId, a1Range(ALERTS.sheetName, `${start}${ALERTS.headerRowNumber}`), [missing]));
  return [...header.slice(0, width), ...missing];
}

// The receivable types the owner can choose from (named range bereich__typy_pohladavok).
export async function loadReceivableTypes(withToken: WithToken, spreadsheetId: string): Promise<string[]> {
  try {
    const [types = []] = await withToken((t) => getRangeLists(t, spreadsheetId, [RECEIVABLE_TYPES_RANGE]));
    return types;
  } catch (e) {
    if (e instanceof SheetsApiError && e.status === 400) return [];
    throw e;
  }
}

// Creates the "Upozornění" sheet with its header row. Returns the header row.
async function createAlertsSheet(withToken: WithToken, spreadsheetId: string): Promise<string[]> {
  await withToken((t) => batchUpdate(t, spreadsheetId, [{ addSheet: { properties: { title: ALERTS.sheetName, gridProperties: { frozenRowCount: 1 } } } }]));
  await withToken((t) => setValues(t, spreadsheetId, a1Range(ALERTS.sheetName, "A1"), [ALERT_HEADER_ROW]));
  return ALERT_HEADER_ROW;
}

// Records a rejected proposal as a row of "Upozornění" with "Stav" = "zamítnuto" (SCN-ALERT-REJECT), so it
// is not proposed again on any device. Creates the sheet if needed (`header` null), and adds the
// optional columns "Stav" and, for a proposal with properties, "Týkající se těchto nemovitostí"
// (SCN-ITEM-IDENTITY) at the end of an older sheet's header row.
export async function rejectProposal(withToken: WithToken, spreadsheetId: string, header: string[] | null, proposal: AlertDefinition) {
  let columns = header ?? (await createAlertsSheet(withToken, spreadsheetId));
  const missing = [
    ...(findOptionalColumn(columns, ALERTS.optionalHeaders.state) === null ? [ALERTS.optionalHeaders.state] : []),
    ...(proposal.property !== "" && findOptionalColumn(columns, ALERTS.optionalHeaders.property) === null ? [ALERTS.optionalHeaders.property] : []),
  ];
  if (missing.length > 0) columns = await addMissingHeaders(withToken, spreadsheetId, columns, missing);
  const row = rejectionToSheetRow(columns, proposal);
  if (!row) throw new Error(`Missing columns in "${ALERTS.sheetName}"`);
  await withToken((t) => appendRow(t, spreadsheetId, ALERTS.sheetName, ALERTS.headerRowNumber, row, "RAW"));
}

// Throws unless the row still holds the definition the user saw (rows may have moved meanwhile).
async function assertSameDefinition(withToken: WithToken, spreadsheetId: string, header: string[], definition: ItemIdentity & { rowNumber: number }) {
  const lookup = findColumns(header, ALERTS.headers);
  if (!lookup.ok) throw new Error(`Missing columns: ${lookup.missingHeaders.join(", ")}`);
  const { values } = await withToken((t) => getRawValues(t, spreadsheetId, a1Range(ALERTS.sheetName, `A${definition.rowNumber}:ZZ${definition.rowNumber}`)));
  const row = values[0] ?? [];
  const property = findOptionalColumn(header, ALERTS.optionalHeaders.property);
  const same =
    normalizeHeader(row[lookup.columns.counterparty.index]) === definition.counterparty &&
    normalizeHeader(row[lookup.columns.itemSubtype.index]) === definition.itemSubtype &&
    (property === null ? "" : normalizeHeader(row[property])) === definition.property;
  if (!same) throw new DefinitionMovedError();
  return lookup.columns;
}

export class DefinitionMovedError extends Error {}

// Deletes a rejected proposal's row (which brings the proposal back), or a definition's row once
// "Převést do šablon" moved it onto a template.
export async function deleteDefinition(withToken: WithToken, spreadsheetId: string, header: string[], definition: ItemIdentity & { rowNumber: number }) {
  await assertSameDefinition(withToken, spreadsheetId, header, definition);
  const { sheetId } = await withToken((t) => getSheetInfo(t, spreadsheetId, ALERTS.sheetName, ALERTS.headerRowNumber + 1));
  await withToken((t) => deleteRow(t, spreadsheetId, sheetId, definition.rowNumber));
}

// What a new template for an alert needs besides the alert: the kind of the item's latest
// receivable and the payment side guessed from the spreadsheet's lists ("Příjem", the first tax
// category whose list holds the type).
export type NewTemplateContext = { items: readonly RecordedItem[]; lists: ReadonlyMap<string, readonly string[]> };

function newTemplateContext(context: NewTemplateContext, d: AlertDefinition) {
  return { itemKind: latestItemKind(context.items, d), mapping: guessPaymentMapping(ITEM_TYPES.receivable, d.itemSubtype, context.lists) };
}

// Saves a confirmed proposal or the alert form (SCN-ALERT-SAVE): onto `original` when editing a saved
// alert, otherwise onto the item's receivable template, or into a new template ("Pevná částka"
// "ne") when the item has none. Returns the header row of "Opakované položky" afterwards.
export async function saveAlert(
  withToken: WithToken,
  spreadsheetId: string,
  templates: Pick<SavedTemplates, "header" | "templates">,
  definition: AlertDefinition,
  context: NewTemplateContext,
  original: SavedTemplate | null = null,
): Promise<string[]> {
  const target = original ?? templateForAlert(templates.templates, definition);
  if (target) return updateTemplate(withToken, spreadsheetId, templates.header, target, withAlert(target, definition));
  return saveTemplate(withToken, spreadsheetId, templates.header, templateFromAlert(definition, newTemplateContext(context, definition)));
}

// "Zapnout" / "Vypnout" / "Smazat" of a saved alert: "Upozornit" "ano", "ne", or empty (the
// template stays, and the item is proposed again).
export async function setAlertFlag(withToken: WithToken, spreadsheetId: string, header: string[], template: SavedTemplate, alert: Template["alert"]) {
  await updateTemplate(withToken, spreadsheetId, header, template, { ...template, alert });
}

export type MigrationResult = { counterparty: string; itemSubtype: string; property: string; created: boolean; differences: MigrationDifference[] };

// "Převést do šablon" (SCN-ALERT-MIGRATE): moves every definition of the old "Upozornění" onto its item's
// receivable template, or a new one, then deletes the definition's rows (bottom up, each only if it
// still holds the same item). Rejected proposals stay.
export async function migrateDefinitions(
  withToken: WithToken,
  spreadsheetId: string,
  saved: SavedDefinitions,
  templates: Pick<SavedTemplates, "header" | "templates">,
  context: NewTemplateContext,
): Promise<MigrationResult[]> {
  let header = templates.header;
  const known: Template[] = [...templates.templates];
  const results: MigrationResult[] = [];
  for (const definition of saved.definitions) {
    const existing = templateForAlert(known, definition);
    const { template, created, differences } = migrateDefinition(definition, existing, newTemplateContext(context, definition));
    if (existing && "rowNumber" in existing) header = await updateTemplate(withToken, spreadsheetId, header, existing as SavedTemplate, template);
    else if (!existing) header = await saveTemplate(withToken, spreadsheetId, header, template);
    // A second definition of the same item (typed by hand) only fills what the first left empty.
    if (existing) known[known.indexOf(existing)] = template;
    else known.push(template);
    results.push({ counterparty: definition.counterparty, itemSubtype: definition.itemSubtype, property: definition.property, created, differences });
  }
  for (const definition of [...saved.definitions].sort((a, b) => b.rowNumber - a.rowNumber)) {
    await deleteDefinition(withToken, spreadsheetId, saved.header, definition);
  }
  return results;
}
