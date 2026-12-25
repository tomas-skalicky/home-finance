// Reads what the start page shows (SCN-OVERVIEW). It only reads, fresh each time, and stores nothing
// (ADR-0001). What is worth showing is decided in @home-finance/rules.
import {
  DEPENDENT_SHEETS,
  type DependentSheet,
  type IsoDate,
  type OpenReceivable,
  RECEIVABLES_PAYABLES,
  type SavedTemplate,
  TEMPLATES,
  type TemplateSchedule,
  detectExtraColumns,
  findColumns,
  openReceivables,
  readItems,
  templatesToRecord,
} from "@home-finance/rules";
import { type ReceivablesSheet, loadReceivablesSheet, receivablesFrom } from "./alerts/alertsData";
import { SheetsApiError, a1Range, getSheetInfo, getValues } from "./google/sheets";
import { checkRows } from "./rowValidation";
import { loadTemplates } from "./templates/templatesData";

type Call = <T>(call: (accessToken: string) => Promise<T>) => Promise<T>;

// A part that cannot be shown: its sheet is missing (`headers` null) or lacks columns.
export type Lacking = { sheet: string; headers: string[] | null };
export type Part<T> = { ok: true; value: T } | { ok: false; lacking: Lacking };

export type Overview = {
  receivables: Part<OpenReceivable[]>;
  toRecord: Part<TemplateSchedule<SavedTemplate>[]>;
  faulty: { sheet: DependentSheet; rows: Part<number> }[];
};

// Sheets answers 400 for a range on a sheet that does not exist.
async function orMissing<T>(sheet: string, read: Promise<T>): Promise<Part<T>> {
  try {
    return { ok: true, value: await read };
  } catch (e) {
    if (e instanceof SheetsApiError && e.status === 400) return { ok: false, lacking: { sheet, headers: null } };
    throw e;
  }
}

async function faultyRows(withToken: Call, id: string, sheet: DependentSheet): Promise<Part<number>> {
  const { sheetName, headerRowNumber, headers } = DEPENDENT_SHEETS[sheet].definition;
  const values = await orMissing(
    sheetName,
    withToken((t) => getValues(t, id, a1Range(sheetName, `A${headerRowNumber}:ZZ`))),
  );
  if (!values.ok) return values;
  const [headerRow = [], ...dataRows] = values.value;
  const lookup = findColumns(headerRow, headers as Readonly<Record<string, string>>);
  if (!lookup.ok) return { ok: false, lacking: { sheet: sheetName, headers: lookup.missingHeaders } };
  const info = await withToken((t) => getSheetInfo(t, id, sheetName, headerRowNumber + 1));
  const checked = await checkRows(withToken, id, sheet, headerRow, dataRows, info);
  return { ok: true, value: checked.filter((row) => row.issues.length > 0).length };
}

function openPart(sheet: ReceivablesSheet, templates: SavedTemplate[], today: IsoDate): Part<OpenReceivable[]> {
  const lacking = (headers: string[]): Part<never> => ({ ok: false, lacking: { sheet: RECEIVABLES_PAYABLES.sheetName, headers } });
  const extra = detectExtraColumns(sheet.header);
  // Without them every receivable would look unpaid, or none due.
  const missing = [...(extra.dueDate === null ? ["Splatnost"] : []), ...(extra.paid === null ? ["Uhrazeno"] : [])];
  if (missing.length > 0) return lacking(missing);
  const receivables = receivablesFrom(sheet, extra);
  return receivables.ok ? { ok: true, value: openReceivables(receivables.rows, templates, today) } : lacking(receivables.missingHeaders);
}

export async function loadOverview(withToken: Call, id: string, today: IsoDate): Promise<Overview> {
  const [sheet, templates, incomeFaults, itemFaults] = await Promise.all([
    orMissing(RECEIVABLES_PAYABLES.sheetName, loadReceivablesSheet(withToken, id)),
    loadTemplates(withToken, id),
    faultyRows(withToken, id, "incomeExpenses"),
    faultyRows(withToken, id, "receivablesPayables"),
  ]);
  const faulty: Overview["faulty"] = [
    { sheet: "incomeExpenses", rows: incomeFaults },
    { sheet: "receivablesPayables", rows: itemFaults },
  ];
  if (!sheet.ok) return { receivables: sheet, toRecord: sheet, faulty };
  const receivables = openPart(sheet.value, templates.templates, today);
  if (templates.missingHeaders.length > 0) {
    return { receivables, toRecord: { ok: false, lacking: { sheet: TEMPLATES.sheetName, headers: templates.missingHeaders } }, faulty };
  }
  const items = readItems(sheet.value.header, sheet.value.rows, RECEIVABLES_PAYABLES.headerRowNumber + 1);
  return {
    receivables,
    toRecord: items.ok
      ? { ok: true, value: templatesToRecord(templates.templates, items.items, today) }
      : { ok: false, lacking: { sheet: RECEIVABLES_PAYABLES.sheetName, headers: items.missingHeaders } },
    faulty,
  };
}
