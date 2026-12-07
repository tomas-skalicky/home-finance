// Templates for recurring receivables and liabilities (ADR-0013): one row of the sheet
// "Opakované položky" per recurring item. A template holds the values of the item in "Pohledávky a
// závazky" and of its payment in "Příjmy a výdaje", so two actions need nothing typed:
// - "Zapsat" writes the receivable or liability of a period, unless that period is recorded;
// - "Uhrazeno" on a receivable or liability adds the income or expense row when the money arrives.
// Everything here is pure, shared by the app and the daily Apps Script job.
import { DEFAULT_DUE_DAY, PERIODS, type Period, detectExtraColumns, dueDateInPeriod, parsePaid, periodFromText, periodKey } from "./alerts";
import { findColumns, normalizeHeader } from "./columns";
import { type IsoDate, addDays, daysBetween, monthIndex, parseAmount, parseDate, parts, toIso } from "./dates";
import { INCOME_EXPENSES, RECEIVABLES_PAYABLES } from "./sheets";

export const TEMPLATES = {
  sheetName: "Opakované položky",
  headerRowNumber: 1,
  headers: {
    active: "Aktivní",
    itemType: "Pohledávka / Závazek",
    itemSubtype: "Typ pohledávky / závazku",
    counterparty: "Odběratel / Dodavatel",
    itemKind: "Druh pohledávky / závazku",
    amount: "Částka",
    // "ano": the amount is the same every period, so the daily job may write the item by itself.
    fixedAmount: "Pevná částka",
    period: "Opakování",
    dueDay: "Den splatnosti",
    dueMonth: "Měsíc splatnosti",
    documentType: "Druh dokladu",
    taxCategoryCode: "Daňový / Nedaňový",
    transactionType: "Popis transakce",
    note: "Poznámka",
  },
} as const;
export type TemplateKey = keyof typeof TEMPLATES.headers;
export const TEMPLATE_COLUMN_ORDER = Object.keys(TEMPLATES.headers) as TemplateKey[];
export const TEMPLATE_HEADER_ROW = TEMPLATE_COLUMN_ORDER.map((k) => TEMPLATES.headers[k]);

export const ITEM_TYPES = { receivable: "Pohledávka", liability: "Závazek" } as const;
// The document type of the payment: money in for a receivable, money out for a liability.
export const DOCUMENT_TYPE_BY_ITEM_TYPE: Record<string, string> = { Pohledávka: "Příjem", Závazek: "Výdaj" };

const MONTHS: Record<Period, number> = { monthly: 1, quarterly: 3, yearly: 12 };

export type Template = {
  active: boolean;
  itemType: string;
  itemSubtype: string;
  counterparty: string;
  itemKind: string;
  // Null when it varies (energy): then it is typed each time.
  amount: number | null;
  fixedAmount: boolean;
  period: Period;
  // 1–31; in shorter months the last day of the month.
  dueDay: number;
  // 1–12 for quarterly and yearly items (as in the alert definitions); null for monthly ones.
  dueMonth: number | null;
  documentType: string;
  taxCategoryCode: string;
  transactionType: string;
  note: string;
};
export type SavedTemplate = Template & { rowNumber: number };

// Reads the templates below the header row. Rows without a type, counterparty or repetition are
// skipped (e.g. notes the owner typed into the sheet).
export function readTemplates(
  headerRow: readonly unknown[],
  dataRows: readonly (readonly unknown[])[],
): { ok: true; templates: SavedTemplate[] } | { ok: false; missingHeaders: string[] } {
  const lookup = findColumns(headerRow, TEMPLATES.headers);
  if (!lookup.ok) return lookup;
  const c = lookup.columns;
  const templates: SavedTemplate[] = [];
  dataRows.forEach((row, i) => {
    const text = (key: TemplateKey) => normalizeHeader(row[c[key].index]);
    const period = periodFromText(row[c.period.index]);
    const dueDay = parseAmount(row[c.dueDay.index]);
    if (!text("itemType") || !text("counterparty") || !period || dueDay === null) return;
    templates.push({
      rowNumber: TEMPLATES.headerRowNumber + 1 + i,
      active: parsePaid(row[c.active.index]),
      itemType: text("itemType"),
      itemSubtype: text("itemSubtype"),
      counterparty: text("counterparty"),
      itemKind: text("itemKind"),
      amount: parseAmount(row[c.amount.index]),
      fixedAmount: parsePaid(row[c.fixedAmount.index]),
      period,
      dueDay,
      dueMonth: period === "monthly" ? null : parseAmount(row[c.dueMonth.index]),
      documentType: text("documentType"),
      taxCategoryCode: text("taxCategoryCode"),
      transactionType: text("transactionType"),
      note: text("note"),
    });
  });
  return { ok: true, templates };
}

// One template as a row for a sheet with the given header row: each value under its own header,
// wherever the owner moved the column. Null when the sheet lacks a column.
export function templateToSheetRow(headerRow: readonly unknown[], t: Template): (string | number)[] | null {
  const lookup = findColumns(headerRow, TEMPLATES.headers);
  if (!lookup.ok) return null;
  const values: Record<TemplateKey, string | number> = {
    active: t.active ? "ano" : "ne",
    itemType: t.itemType,
    itemSubtype: t.itemSubtype,
    counterparty: t.counterparty,
    itemKind: t.itemKind,
    amount: t.amount ?? "",
    fixedAmount: t.fixedAmount ? "ano" : "ne",
    period: PERIODS[t.period],
    dueDay: t.dueDay,
    dueMonth: t.dueMonth ?? "",
    documentType: t.documentType,
    taxCategoryCode: t.taxCategoryCode,
    transactionType: t.transactionType,
    note: t.note,
  };
  const row: (string | number)[] = Array.from({ length: Math.max(...TEMPLATE_COLUMN_ORDER.map((k) => lookup.columns[k].number)) }, () => "");
  for (const key of TEMPLATE_COLUMN_ORDER) row[lookup.columns[key].index] = values[key];
  return row;
}

// The form fields of a template as the owner typed them (numbers as text).
export type TemplateInput = {
  active: boolean;
  itemType: string;
  itemSubtype: string;
  counterparty: string;
  itemKind: string;
  amount: string;
  fixedAmount: boolean;
  period: Period;
  dueDay: string;
  dueMonth: string;
  documentType: string;
  taxCategoryCode: string;
  transactionType: string;
  note: string;
};

export type TemplateError =
  | { code: "required" }
  | { code: "number"; min: number; max: number }
  | { code: "amount" }
  | { code: "fixed-needs-amount" }
  | { code: "tax-category"; documentType: string }
  | { code: "duplicate"; counterparty: string; type: string };

const wholeNumber = (text: string, min: number, max: number) => {
  const value = parseAmount(text);
  return value !== null && Number.isInteger(value) && value >= min && value <= max ? value : null;
};

// Tax category codes per document type: "PD"/"PN" for an income, "VD"/"VN" for an expense. The
// named ranges hold the codes a spreadsheet allows; this only refuses a code of the other side.
const CODE_PREFIX: Record<string, string> = { Příjem: "P", Výdaj: "V", Závěrkový: "VDZ" };

// Checks a template the owner entered: required fields, numbers in range, a fixed amount that is
// given, a tax category that fits the document type, and no second template for the same item
// (type, counterparty and subtype) among `existing` except the row being edited.
export function parseTemplateInput(
  input: TemplateInput,
  existing: readonly (Pick<Template, "itemType" | "counterparty" | "itemSubtype"> & { rowNumber: number })[] = [],
  ownRowNumber: number | null = null,
): { ok: true; template: Template } | { ok: false; errors: Partial<Record<keyof TemplateInput, TemplateError>> } {
  const errors: Partial<Record<keyof TemplateInput, TemplateError>> = {};
  const text = (key: "itemType" | "itemSubtype" | "counterparty" | "itemKind" | "documentType" | "taxCategoryCode" | "transactionType" | "note") =>
    normalizeHeader(input[key]);
  const amount = input.amount.trim() === "" ? null : parseAmount(input.amount);
  const dueDay = wholeNumber(input.dueDay, 1, 31);
  const dueMonth = input.period === "monthly" ? null : wholeNumber(input.dueMonth, 1, 12);
  for (const key of ["itemType", "itemSubtype", "counterparty", "documentType"] as const) if (!text(key)) errors[key] = { code: "required" };
  if (input.amount.trim() !== "" && amount === null) errors.amount = { code: "amount" };
  else if (input.fixedAmount && amount === null) errors.amount = { code: "fixed-needs-amount" };
  if (dueDay === null) errors.dueDay = { code: "number", min: 1, max: 31 };
  if (input.period !== "monthly" && dueMonth === null) errors.dueMonth = { code: "number", min: 1, max: 12 };
  const prefix = CODE_PREFIX[text("documentType")];
  if (prefix && text("taxCategoryCode") && !text("taxCategoryCode").startsWith(prefix)) {
    errors.taxCategoryCode = { code: "tax-category", documentType: text("documentType") };
  }
  const duplicate = existing.some(
    (t) => t.itemType === text("itemType") && t.counterparty === text("counterparty") && t.itemSubtype === text("itemSubtype") && t.rowNumber !== ownRowNumber,
  );
  if (text("counterparty") && duplicate) errors.counterparty = { code: "duplicate", counterparty: text("counterparty"), type: text("itemSubtype") };
  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return {
    ok: true,
    template: {
      active: input.active,
      itemType: text("itemType"),
      itemSubtype: text("itemSubtype"),
      counterparty: text("counterparty"),
      itemKind: text("itemKind"),
      amount,
      fixedAmount: input.fixedAmount,
      period: input.period,
      dueDay: dueDay!,
      dueMonth,
      documentType: text("documentType"),
      taxCategoryCode: text("taxCategoryCode"),
      transactionType: text("transactionType"),
      note: input.note.trim(),
    },
  };
}

// The template as form fields, for editing it.
export function templateToInput(t: Partial<Template>): TemplateInput {
  return {
    active: t.active ?? true,
    itemType: t.itemType ?? "",
    itemSubtype: t.itemSubtype ?? "",
    counterparty: t.counterparty ?? "",
    itemKind: t.itemKind ?? "",
    amount: t.amount === null || t.amount === undefined ? "" : String(t.amount),
    fixedAmount: t.fixedAmount ?? false,
    period: t.period ?? "monthly",
    dueDay: String(t.dueDay ?? DEFAULT_DUE_DAY),
    dueMonth: t.dueMonth === null || t.dueMonth === undefined ? "" : String(t.dueMonth),
    documentType: t.documentType ?? "",
    taxCategoryCode: t.taxCategoryCode ?? "",
    transactionType: t.transactionType ?? "",
    note: t.note ?? "",
  };
}

// ---------------------------------------------------------------------------------------------
// The rows of "Pohledávky a závazky"

// The column with the date an item arose ("Datum vzniku"): a header with "vznik", otherwise the
// first header starting with "Datum" that is not the due date or the paid column.
export function detectEntryDateColumn(headerRow: readonly unknown[]): number | null {
  const headers = headerRow.map(normalizeHeader);
  const { dueDate, paid } = detectExtraColumns(headerRow);
  const arose = headers.findIndex((h) => /vznik/i.test(h));
  if (arose !== -1) return arose;
  const dated = headers.findIndex((h, i) => /^datum/i.test(h) && i !== dueDate && i !== paid);
  return dated === -1 ? null : dated;
}

export type RecordedItem = {
  rowNumber: number;
  itemType: string;
  itemSubtype: string;
  counterparty: string;
  itemKind: string;
  amount: number | null;
  dueDate: IsoDate | null;
  entryDate: IsoDate | null;
  paid: boolean;
};

// Reads every receivable and liability below the header row of "Pohledávky a závazky".
export function readItems(
  headerRow: readonly unknown[],
  dataRows: readonly (readonly unknown[])[],
  firstDataRowNumber: number,
): { ok: true; items: RecordedItem[] } | { ok: false; missingHeaders: string[] } {
  const lookup = findColumns(headerRow, RECEIVABLES_PAYABLES.headers);
  if (!lookup.ok) return lookup;
  const c = lookup.columns;
  const extra = detectExtraColumns(headerRow);
  const entry = detectEntryDateColumn(headerRow);
  const at = (row: readonly unknown[], index: number | null) => (index === null ? null : row[index]);
  const items: RecordedItem[] = [];
  dataRows.forEach((row, i) => {
    const itemType = normalizeHeader(row[c.itemType.index]);
    if (!itemType) return;
    items.push({
      rowNumber: firstDataRowNumber + i,
      itemType,
      itemSubtype: normalizeHeader(row[c.itemSubtype.index]),
      counterparty: normalizeHeader(row[c.counterparty.index]),
      itemKind: normalizeHeader(row[c.itemKind.index]),
      amount: parseAmount(at(row, extra.amount)),
      dueDate: parseDate(at(row, extra.dueDate)),
      entryDate: parseDate(at(row, entry)),
      paid: parsePaid(at(row, extra.paid)),
    });
  });
  return { ok: true, items };
}

// A row is an occurrence of a template when the type, counterparty and subtype are the same.
export function isOccurrence(
  item: Pick<RecordedItem, "itemType" | "counterparty" | "itemSubtype">,
  t: Pick<Template, "itemType" | "counterparty" | "itemSubtype">,
) {
  return item.itemType === t.itemType && item.counterparty === t.counterparty && item.itemSubtype === t.itemSubtype;
}

// The template a row belongs to, if any.
export function templateOf<T extends Template>(item: RecordedItem, templates: readonly T[]): T | null {
  return templates.find((t) => isOccurrence(item, t)) ?? null;
}

// The date that decides an occurrence's period: its due date, or else the date it arose.
const occurrenceDate = (item: RecordedItem) => item.dueDate ?? item.entryDate;

// ---------------------------------------------------------------------------------------------
// When an item is expected next

// A date in the period `offset` periods after the one containing `date`.
function shiftPeriod(period: Period, date: IsoDate, offset: number): IsoDate {
  const index = monthIndex(date) + offset * MONTHS[period];
  return toIso(Math.floor(index / 12), (index % 12) + 1, 1);
}

// How many days before its due date the item is usually entered: the most frequent difference
// between "Datum vzniku" and "Splatnost" among the last six occurrences (a later value wins ties).
// 0 without such occurrences, so the due date itself is expected. Differences longer than one
// period are ignored.
export function usualLeadDays(t: Template, items: readonly RecordedItem[]): number {
  const leads = items
    .filter((i) => isOccurrence(i, t) && i.dueDate && i.entryDate)
    .sort((a, b) => a.dueDate!.localeCompare(b.dueDate!))
    .slice(-6)
    .map((i) => daysBetween(i.entryDate!, i.dueDate!))
    // A typo in a date (a wrong year) must not move the item by months.
    .filter((lead) => Math.abs(lead) <= 31 * MONTHS[t.period]);
  return mode(leads) ?? 0;
}

// The most frequent value; a later value wins ties, so a recent change is preferred.
function mode(values: readonly number[]): number | null {
  const counts = new Map<number, number>();
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
  let best: number | null = null;
  let bestCount = 0;
  for (const v of values) if (counts.get(v)! >= bestCount) [best, bestCount] = [v, counts.get(v)!];
  return best;
}

export type Occurrence = {
  periodKey: string;
  dueDate: IsoDate;
  // When the item is expected to be entered: the due date minus the usual lead.
  entryDate: IsoDate;
};

// The occurrence of a template in the period `offset` periods after the one containing `today`.
export function occurrenceAt(t: Template, lead: number, today: IsoDate, offset: number): Occurrence {
  const dueDate = dueDateInPeriod(t, shiftPeriod(t.period, today, offset));
  return { periodKey: periodKey(t.period, dueDate), dueDate, entryDate: addDays(dueDate, -lead) };
}

// Whether a period of the template already has a row in "Pohledávky a závazky".
export function isRecorded(t: Template, items: readonly RecordedItem[], key: string): boolean {
  return items.some((i) => isOccurrence(i, t) && occurrenceDate(i) !== null && periodKey(t.period, occurrenceDate(i)!) === key);
}

export type TemplateSchedule<T extends Template = Template> = {
  template: T;
  // The first period from the current one on that has no row yet.
  next: Occurrence;
  // Whether the current period (the one containing today) has a row already.
  currentRecorded: boolean;
};

// How far ahead the next unrecorded period is looked for.
const LOOKAHEAD_PERIODS = 24;

export function scheduleOf<T extends Template>(t: T, items: readonly RecordedItem[], today: IsoDate): TemplateSchedule<T> {
  const lead = usualLeadDays(t, items);
  const current = occurrenceAt(t, lead, today, 0);
  const currentRecorded = isRecorded(t, items, current.periodKey);
  let next = current;
  for (let offset = 1; offset <= LOOKAHEAD_PERIODS && isRecorded(t, items, next.periodKey); offset++) next = occurrenceAt(t, lead, today, offset);
  return { template: t, next, currentRecorded };
}

// The templates ordered by how likely each is to be entered next, most likely first: by the date
// its next unrecorded period is expected to be entered (from the due day and repetition, moved by
// how early past rows of the item were usually entered), skipping periods already recorded. An
// item expected earlier this period but not entered yet comes first: it is late. Ties go by due
// date, then counterparty. Switched-off templates come last, by counterparty.
export function orderTemplates<T extends Template>(templates: readonly T[], items: readonly RecordedItem[], today: IsoDate): TemplateSchedule<T>[] {
  const schedules = templates.map((t) => scheduleOf(t, items, today));
  const byName = (a: TemplateSchedule<T>, b: TemplateSchedule<T>) =>
    a.template.counterparty.localeCompare(b.template.counterparty, "cs") || a.template.itemSubtype.localeCompare(b.template.itemSubtype, "cs");
  const active = schedules
    .filter((s) => s.template.active)
    .sort((a, b) => a.next.entryDate.localeCompare(b.next.entryDate) || a.next.dueDate.localeCompare(b.next.dueDate) || byName(a, b));
  return [...active, ...schedules.filter((s) => !s.template.active).sort(byName)];
}

// "Zapsat vše za tento měsíc": the active templates due this month whose period has no row yet.
// Templates without an amount are returned too: the app asks for their amount.
export function dueThisMonth<T extends Template>(templates: readonly T[], items: readonly RecordedItem[], today: IsoDate): TemplateSchedule<T>[] {
  return orderTemplates(templates, items, today).filter((s) => s.template.active && !s.currentRecorded && monthIndex(s.next.dueDate) === monthIndex(today));
}

// The daily Apps Script job: occurrences of active fixed-amount templates that have no row yet and
// whose expected entry date has come, from the current period on (a period entered ahead, e.g.
// invoiced a month early, included). Each comes with its template.
export function dueForAutoRecording<T extends Template>(
  templates: readonly T[],
  items: readonly RecordedItem[],
  today: IsoDate,
): { template: T; occurrence: Occurrence }[] {
  const result: { template: T; occurrence: Occurrence }[] = [];
  for (const t of templates) {
    if (!t.active || !t.fixedAmount || t.amount === null) continue;
    const lead = usualLeadDays(t, items);
    for (let offset = 0; offset <= 2; offset++) {
      const occurrence = occurrenceAt(t, lead, today, offset);
      if (occurrence.entryDate > today) break;
      if (!isRecorded(t, items, occurrence.periodKey)) result.push({ template: t, occurrence });
    }
  }
  return result;
}

// ---------------------------------------------------------------------------------------------
// Writing rows

// The cells of a new row of "Pohledávky a závazky" for one occurrence of a template: type,
// subtype, counterparty, kind, amount, due date and the date it arose, each under its header.
// Dates are ISO text ("2026-12-15"), which Sheets reads as a date in any locale; `dateIndexes`
// says which cells they are (Apps Script writes them as Date objects). Null when a required column
// or the due date column is missing.
export function itemRowValues(
  headerRow: readonly unknown[],
  t: Template,
  occurrence: Occurrence,
  amount: number | null,
): { values: (string | number)[]; dateIndexes: number[] } | { missingHeaders: string[] } {
  const lookup = findColumns(headerRow, RECEIVABLES_PAYABLES.headers);
  if (!lookup.ok) return { missingHeaders: lookup.missingHeaders };
  const extra = detectExtraColumns(headerRow);
  if (extra.dueDate === null) return { missingHeaders: ["Splatnost"] };
  const entry = detectEntryDateColumn(headerRow);
  const width = headerRow.length;
  const values: (string | number)[] = Array.from({ length: width }, () => "");
  const c = lookup.columns;
  values[c.itemType.index] = t.itemType;
  values[c.itemSubtype.index] = t.itemSubtype;
  values[c.counterparty.index] = t.counterparty;
  values[c.itemKind.index] = t.itemKind;
  if (extra.amount !== null && amount !== null) values[extra.amount] = amount;
  values[extra.dueDate] = occurrence.dueDate;
  const dateIndexes = [extra.dueDate];
  if (entry !== null) {
    values[entry] = occurrence.entryDate;
    dateIndexes.push(entry);
  }
  return { values, dateIndexes };
}

// A date as the Czech sheets show it: "7. 12. 2026".
export function czechDate(date: IsoDate): string {
  const { year, month, day } = parts(date);
  return `${day}. ${month}. ${year}`;
}

// The column of "Příjmy a výdaje" with the payment's date: "Datum", or the first header starting
// with "Datum".
export function detectPaymentDateColumn(headerRow: readonly unknown[]): number | null {
  const headers = headerRow.map(normalizeHeader);
  const exact = headers.findIndex((h) => /^datum$/i.test(h));
  if (exact !== -1) return exact;
  const dated = headers.findIndex((h) => /^datum/i.test(h));
  return dated === -1 ? null : dated;
}

// "Uhrazeno": the prefilled cells of the "Příjmy a výdaje" row for the payment of a receivable or
// liability. The payment date and amount, the document type, tax category and transaction type from
// the item's template (or, without one, the document type that fits the item and `guess`), and the
// counterparty in a note column if the sheet has one ("Poznámka"). As text, as the add form shows it.
export function paymentRowValues(
  incomeHeaderRow: readonly unknown[],
  item: RecordedItem,
  t: Pick<Template, "documentType" | "taxCategoryCode" | "transactionType"> | null,
  paymentDate: IsoDate,
): string[] {
  const values = incomeHeaderRow.map(() => "");
  const lookup = findColumns(incomeHeaderRow, INCOME_EXPENSES.headers);
  if (lookup.ok) {
    values[lookup.columns.documentType.index] = t?.documentType || DOCUMENT_TYPE_BY_ITEM_TYPE[item.itemType] || "";
    values[lookup.columns.taxCategoryCode.index] = t?.taxCategoryCode ?? "";
    values[lookup.columns.transactionType.index] = t?.transactionType ?? "";
  }
  const date = detectPaymentDateColumn(incomeHeaderRow);
  if (date !== null) values[date] = czechDate(paymentDate);
  const { amount } = detectExtraColumns(incomeHeaderRow);
  if (amount !== null && item.amount !== null) values[amount] = String(item.amount).replace(".", ",");
  const note = incomeHeaderRow.map(normalizeHeader).findIndex((h) => /^poznámk/i.test(h));
  if (note !== -1) values[note] = item.counterparty;
  return values;
}

// The payment mapping for an item without a template: the document type that fits the item type,
// and the first tax category whose list of transaction types holds the item's subtype ("Nájemné"
// is in the list of PD). `lists` are the spreadsheet's named ranges by name.
export function guessPaymentMapping(
  itemType: string,
  itemSubtype: string,
  lists: ReadonlyMap<string, readonly string[]>,
): Pick<Template, "documentType" | "taxCategoryCode" | "transactionType"> {
  const documentType = DOCUMENT_TYPE_BY_ITEM_TYPE[itemType] ?? "";
  const codeRange = (INCOME_EXPENSES.taxCategoryRangeByDocumentType as Record<string, string>)[documentType];
  const codes = codeRange ? (lists.get(codeRange) ?? []) : [];
  const transactionRanges = INCOME_EXPENSES.transactionTypeRangeByTaxCategoryCode as Record<string, string>;
  const code = codes.find((c) => (lists.get(transactionRanges[c] ?? "") ?? []).includes(itemSubtype));
  return { documentType, taxCategoryCode: code ?? "", transactionType: code ? itemSubtype : "" };
}

// The named ranges guessPaymentMapping may read.
export const PAYMENT_MAPPING_RANGES = [
  ...Object.values(INCOME_EXPENSES.taxCategoryRangeByDocumentType),
  ...Object.values(INCOME_EXPENSES.transactionTypeRangeByTaxCategoryCode),
] as string[];

// "Uložit jako šablonu" on a row: a template for that row's item. Repetition, due day and month
// come from the item's earlier rows when they repeat regularly (the last occurrences decide, as in
// the alert proposals); otherwise monthly, on the row's due day. The amount is fixed when the last
// three or more occurrences all had it.
export function templateFromItem(
  item: RecordedItem,
  items: readonly RecordedItem[],
  mapping: Pick<Template, "documentType" | "taxCategoryCode" | "transactionType">,
): Template {
  const series = items.filter((i) => isOccurrence(i, item) && i.dueDate !== null).sort((a, b) => a.dueDate!.localeCompare(b.dueDate!));
  const months = [...new Set(series.map((i) => monthIndex(i.dueDate!)))];
  const gaps = months.slice(1).map((m, i) => m - months[i]!);
  const period = gaps.length >= 2 ? (Object.keys(MONTHS) as Period[]).find((p) => gaps.every((g) => g === MONTHS[p] || g === 2 * MONTHS[p])) : undefined;
  const recent = series.slice(-6);
  const dueDate = item.dueDate ?? series.at(-1)?.dueDate ?? null;
  const dueDay = mode(recent.map((i) => parts(i.dueDate!).day)) ?? DEFAULT_DUE_DAY;
  const amounts = recent.map((i) => i.amount);
  const fixedAmount = item.amount !== null && amounts.length >= 3 && amounts.every((a) => a === item.amount);
  const chosen = period ?? "monthly";
  return {
    active: true,
    itemType: item.itemType,
    itemSubtype: item.itemSubtype,
    counterparty: item.counterparty,
    itemKind: item.itemKind,
    amount: item.amount,
    fixedAmount,
    period: chosen,
    dueDay: item.dueDate && !period ? parts(item.dueDate).day : dueDay,
    dueMonth: chosen === "monthly" || !dueDate ? null : parts(dueDate).month,
    ...mapping,
    note: "",
  };
}
