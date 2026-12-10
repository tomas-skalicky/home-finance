// Reads and writes the templates of recurring items (sheet "Opakované položky", SCN-TEMPLATE-SAVE), with the
// overdue alert as a flag on a receivable's template (SCN-ALERT-TEMPLATE), and the rows "Zapsat" adds to
// "Pohledávky a závazky". All parsing and decisions are in @home-finance/rules.
import {
  INCOME_EXPENSES,
  PAYMENT_MAPPING_RANGES,
  RECEIVABLES_PAYABLES,
  type DependentChange,
  type Occurrence,
  type RecordedItem,
  type SavedTemplate,
  TEMPLATES,
  TEMPLATE_HEADER_ROW,
  type Template,
  columnNumberToLetter,
  extraColumnIndexes,
  finalDependentRanges,
  findAlertColumns,
  findColumns,
  findOptionalColumn,
  itemRowValues,
  missingExtraHeaders,
  normalizeHeader,
  readItems,
  readTemplates,
  receivablesPayablesChanges,
  sheetDate,
  templateToSheetRow,
} from "@home-finance/rules";
import {
  SheetsApiError,
  a1Range,
  appendRow,
  batchUpdate,
  deleteRow,
  deleteRows,
  getRangeLists,
  getRawValues,
  getSheetInfo,
  getSheetTitles,
  getValues,
  setValues,
  updateCells,
} from "../google/sheets";

type Call = <T>(call: (accessToken: string) => Promise<T>) => Promise<T>;

export type SavedTemplates = {
  exists: boolean;
  templates: SavedTemplate[];
  // Required columns the sheet lacks: then nothing can be read or written.
  missingHeaders: string[];
  // Alert columns the sheet lacks (SCN-ALERT-TEMPLATE): added at the end of the header row when needed.
  missingAlertHeaders: string[];
  header: string[];
};

export async function loadTemplates(withToken: Call, spreadsheetId: string): Promise<SavedTemplates> {
  const titles = await withToken((t) => getSheetTitles(t, spreadsheetId));
  if (!titles.includes(TEMPLATES.sheetName)) return { exists: false, templates: [], missingHeaders: [], missingAlertHeaders: [], header: [] };
  const { values } = await withToken((t) => getRawValues(t, spreadsheetId, a1Range(TEMPLATES.sheetName, `A${TEMPLATES.headerRowNumber}:ZZ`)));
  const [header = [], ...rows] = values;
  const headerText = header.map((h) => String(h));
  const result = readTemplates(header, rows);
  return result.ok
    ? { exists: true, templates: result.templates, missingHeaders: [], missingAlertHeaders: result.missingAlertHeaders, header: headerText }
    : { exists: true, templates: [], missingHeaders: result.missingHeaders, missingAlertHeaders: [], header: headerText };
}

export type Items = { header: string[]; items: RecordedItem[] } | { missingHeaders: string[] };

// The rows of "Pohledávky a závazky", read as stored (dates as serial numbers).
export async function loadItems(withToken: Call, spreadsheetId: string): Promise<Items> {
  const { sheetName, headerRowNumber } = RECEIVABLES_PAYABLES;
  const { values } = await withToken((t) => getRawValues(t, spreadsheetId, a1Range(sheetName, `A${headerRowNumber}:ZZ`)));
  const [header = [], ...rows] = values;
  const result = readItems(header, rows, headerRowNumber + 1);
  return result.ok ? { header: header.map((h) => String(h)), items: result.items } : { missingHeaders: result.missingHeaders };
}

// The named ranges the template form offers (counterparties, types, kinds, tax categories and
// transaction types). Empty when the spreadsheet lacks one of them: the form then takes free text.
export const TEMPLATE_FORM_RANGES = [
  ...new Set([...RECEIVABLES_PAYABLES.dependentColumns.flatMap((c) => Object.values(c.rangeNameByItemType) as string[]), ...PAYMENT_MAPPING_RANGES]),
];

export async function loadTemplateLists(withToken: Call, spreadsheetId: string): Promise<Map<string, string[]>> {
  try {
    const lists = await withToken((t) => getRangeLists(t, spreadsheetId, TEMPLATE_FORM_RANGES));
    return new Map(TEMPLATE_FORM_RANGES.map((name, i) => [name, lists[i] ?? []]));
  } catch (e) {
    if (e instanceof SheetsApiError && e.status === 400) return new Map();
    throw e;
  }
}

// Whether a template has alert values to store, so the sheet needs the alert columns.
const hasAlertValues = (t: Template) => t.alert !== "undecided" || t.tenantEmail !== "" || t.lastAlertedPeriod !== "";

// The optional columns a sheet made earlier lacks and the template needs: the alert columns
// (SCN-ALERT-TEMPLATE) when it has alert values, the property column (SCN-ITEM-IDENTITY) when it has properties.
function missingColumnsFor(header: string[], template: Template): string[] {
  const missing: string[] = [];
  if (template.property !== "" && findOptionalColumn(header, TEMPLATES.optionalHeaders.property) === null) missing.push(TEMPLATES.optionalHeaders.property);
  missing.push(...missingExtraHeaders(header, template));
  if (hasAlertValues(template)) missing.push(...findAlertColumns(header).missingHeaders);
  return missing;
}

// Adds the optional columns the template needs and the sheet lacks at the end of its header row.
// Returns the header row to write with.
async function withNeededColumns(withToken: Call, spreadsheetId: string, header: string[], template: Template): Promise<string[]> {
  const missingHeaders = missingColumnsFor(header, template);
  if (header.length === 0 || missingHeaders.length === 0) return header;
  let width = header.length;
  while (width > 0 && normalizeHeader(header[width - 1]) === "") width--;
  const start = `${columnNumberToLetter(width + 1)}${TEMPLATES.headerRowNumber}`;
  await withToken((t) => setValues(t, spreadsheetId, a1Range(TEMPLATES.sheetName, start), [missingHeaders]));
  return [...header.slice(0, width), ...missingHeaders];
}

// Adds a template, creating the sheet with its header row first if needed (`header` empty). Returns
// the header row the sheet has afterwards.
export async function saveTemplate(withToken: Call, spreadsheetId: string, header: string[], template: Template): Promise<string[]> {
  header = await withNeededColumns(withToken, spreadsheetId, header, template);
  if (header.length === 0) {
    await withToken((t) =>
      batchUpdate(t, spreadsheetId, [
        { addSheet: { properties: { title: TEMPLATES.sheetName, gridProperties: { frozenRowCount: TEMPLATES.headerRowNumber } } } },
      ]),
    );
    await withToken((t) => setValues(t, spreadsheetId, a1Range(TEMPLATES.sheetName, `A${TEMPLATES.headerRowNumber}`), [TEMPLATE_HEADER_ROW]));
  }
  const columns = header.length === 0 ? TEMPLATE_HEADER_ROW : header;
  const row = templateToSheetRow(columns, template);
  if (!row) throw new Error(`Missing columns in "${TEMPLATES.sheetName}"`);
  // RAW: values stay as typed ("ano", a counterparty that looks like a number, a period such as
  // "2026-04" that Sheets would otherwise turn into a date).
  await withToken((t) => appendRow(t, spreadsheetId, TEMPLATES.sheetName, TEMPLATES.headerRowNumber, row, "RAW"));
  return columns;
}

export class TemplateMovedError extends Error {}

// Throws unless the row still holds the template the owner saw (rows may have moved meanwhile).
async function assertSameTemplate(withToken: Call, spreadsheetId: string, header: string[], template: SavedTemplate) {
  const lookup = findColumns(header, TEMPLATES.headers);
  if (!lookup.ok) throw new Error(`Missing columns: ${lookup.missingHeaders.join(", ")}`);
  const range = a1Range(TEMPLATES.sheetName, `A${template.rowNumber}:ZZ${template.rowNumber}`);
  const { values } = await withToken((t) => getRawValues(t, spreadsheetId, range));
  const row = values[0] ?? [];
  const c = lookup.columns;
  const property = findOptionalColumn(header, TEMPLATES.optionalHeaders.property);
  const same =
    normalizeHeader(row[c.itemType.index]) === template.itemType &&
    normalizeHeader(row[c.counterparty.index]) === template.counterparty &&
    normalizeHeader(row[c.itemSubtype.index]) === template.itemSubtype &&
    (property === null ? "" : normalizeHeader(row[property])) === template.property;
  if (!same) throw new TemplateMovedError();
  return lookup.columns;
}

// Rewrites every field of a saved template, column by column (the owner may have reordered them),
// the alert's and the property columns included. Returns the header row the sheet has afterwards.
export async function updateTemplate(withToken: Call, spreadsheetId: string, header: string[], original: SavedTemplate, updated: Template): Promise<string[]> {
  const columns = await assertSameTemplate(withToken, spreadsheetId, header, original);
  header = await withNeededColumns(withToken, spreadsheetId, header, updated);
  const row = templateToSheetRow(header, updated)!;
  const property = findOptionalColumn(header, TEMPLATES.optionalHeaders.property);
  const indexes = [
    ...Object.values(columns).map((c) => c.index),
    ...Object.values(findAlertColumns(header).columns),
    ...(property === null ? [] : [property]),
    ...extraColumnIndexes(header),
  ];
  const cells = indexes.map((index) => ({
    range: a1Range(TEMPLATES.sheetName, `${columnNumberToLetter(index + 1)}${original.rowNumber}`),
    value: row[index]!,
  }));
  await withToken((t) => updateCells(t, spreadsheetId, cells, "RAW"));
  return header;
}

export async function deleteTemplate(withToken: Call, spreadsheetId: string, header: string[], template: SavedTemplate) {
  await assertSameTemplate(withToken, spreadsheetId, header, template);
  const { sheetId } = await withToken((t) => getSheetInfo(t, spreadsheetId, TEMPLATES.sheetName, TEMPLATES.headerRowNumber + 1));
  await withToken((t) => deleteRow(t, spreadsheetId, sheetId, template.rowNumber));
}

// Deletes several templates in one request (SCN-BULK-DELETE), only if every row still holds the
// template the owner saw; otherwise TemplateMovedError and nothing is deleted.
export async function deleteTemplates(withToken: Call, spreadsheetId: string, header: string[], templates: readonly SavedTemplate[]) {
  for (const template of templates) await assertSameTemplate(withToken, spreadsheetId, header, template);
  const { sheetId } = await withToken((t) => getSheetInfo(t, spreadsheetId, TEMPLATES.sheetName, TEMPLATES.headerRowNumber + 1));
  await withToken((t) =>
    deleteRows(
      t,
      spreadsheetId,
      sheetId,
      templates.map((template) => template.rowNumber),
    ),
  );
}

// The header row and data of "Příjmy a výdaje", for the account of earlier payments.
export async function loadPayments(withToken: Call, spreadsheetId: string): Promise<{ header: string[]; rows: string[][] }> {
  const { sheetName, headerRowNumber } = INCOME_EXPENSES;
  const [header = [], ...rows] = await withToken((t) => getValues(t, spreadsheetId, a1Range(sheetName, `A${headerRowNumber}:ZZ`)));
  return { header: header.map((h) => normalizeHeader(h)), rows };
}

export type Recording = { template: Template; occurrence: Occurrence; amount: number | null };

// "Zapsat": appends one row per occurrence to "Pohledávky a závazky", as if typed (dates as
// "05.01.2027", which the sheet reads as dates in the owner's format, see sheetDate), and gives each
// new row the dependent dropdowns, as the add form does. Returns the row numbers written.
export async function recordOccurrences(
  withToken: Call,
  spreadsheetId: string,
  header: string[],
  recordings: Recording[],
  items: readonly RecordedItem[],
): Promise<number[]> {
  const used = items.flatMap((i) => i.documentNumber ?? []);
  const { sheetName, headerRowNumber } = RECEIVABLES_PAYABLES;
  const lookup = findColumns(header, RECEIVABLES_PAYABLES.headers);
  if (!lookup.ok) throw new Error(`Missing columns: ${lookup.missingHeaders.join(", ")}`);
  const { sheetId } = await withToken((t) => getSheetInfo(t, spreadsheetId, sheetName, headerRowNumber + 1));
  const written: number[] = [];
  for (const { template, occurrence, amount } of recordings) {
    const row = itemRowValues(header, template, occurrence, amount, used);
    if ("missingHeaders" in row) throw new Error(`Missing columns: ${row.missingHeaders.join(", ")}`);
    used.push(row.documentNumber);
    const values = row.values.map((value, index) => (row.dateIndexes.includes(index) ? sheetDate(String(value)) : value));
    const rowNumber = await withToken((t) => appendRow(t, spreadsheetId, sheetName, headerRowNumber, values));
    const changesFor = receivablesPayablesChanges as (key: string, value: unknown) => DependentChange<string>[];
    const ranges = finalDependentRanges(changesFor, "itemType", {
      itemType: template.itemType,
      itemSubtype: template.itemSubtype,
      counterparty: template.counterparty,
      itemKind: template.itemKind,
    });
    const requests = Object.entries(ranges).map(([key, rangeName]) => {
      const index = lookup.columns[key as keyof typeof lookup.columns].index;
      return {
        setDataValidation: {
          range: { sheetId, startRowIndex: rowNumber - 1, endRowIndex: rowNumber, startColumnIndex: index, endColumnIndex: index + 1 },
          rule: { condition: { type: "ONE_OF_RANGE", values: [{ userEnteredValue: `=${rangeName}` }] }, strict: true, showCustomUi: true },
        },
      };
    });
    if (requests.length > 0) await withToken((t) => batchUpdate(t, spreadsheetId, requests));
    written.push(rowNumber);
  }
  return written;
}
