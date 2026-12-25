// Templates for recurring receivables and liabilities (docs/business-logic.md, "Recurring items"): one row of the sheet
// "Opakované položky" per recurring item. A template holds the values of the item in "Pohledávky a
// závazky" and of its payment in "Příjmy a výdaje", so two actions need nothing typed:
// - "Zapsat" writes the receivable or liability of a period, unless that period is recorded;
// - "Uhrazeno" on a receivable or liability adds the income or expense row when the money arrives.
// Everything here is pure, shared by the app and the daily Apps Script job.
import {
  type AlertDefinition,
  DEFAULT_DUE_DAY,
  type ItemIdentity,
  DEFAULT_GRACE_DAYS,
  GRACE_DAYS_RANGE,
  PERIODS,
  type PaidState,
  type Period,
  type Proposal,
  type ReceivableRow,
  detectExtraColumns,
  detectPaymentColumns,
  dueDateInPeriod,
  compareItems,
  isEmailAddress,
  isPeriodKey,
  isSameItem,
  itemKey,
  itemLabel,
  parsePaid,
  periodFromText,
  periodKey,
  proposeAlerts,
  readPaidState,
  readPeriodKey,
} from "./alerts";
import { findColumns, findOptionalColumn, headerKey, normalizeHeader } from "./columns";
import { type IsoDate, addDays, daysBetween, monthIndex, parseAmount, parseDate, parts, roundAmount, sheetDate, toIso } from "./dates";
import { INCOME_EXPENSES, PROPERTY_HEADER, RECEIVABLES_PAYABLES } from "./sheets";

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
  // Optional: the properties the item concerns (SCN-ITEM-IDENTITY), part of the item's identity. A sheet
  // made before it gets the column at the end of its header row when a template needs it.
  optionalHeaders: {
    property: PROPERTY_HEADER,
  },
  // Optional too (SCN-TEMPLATE-VALUES), added when a template needs them: the template's own name, how the due
  // day relates to the month paid for, and the values its rows get.
  extraHeaders: {
    name: "Název",
    dueIn: "Den splatnosti je dnem",
    documentNumber: "Interní číslo dokladu",
    issuer: "Vystavil",
    externalNumber: "Externí číslo dokladu",
    variableSymbol: "Variabilní symbol",
    account: "Banka / Interní doklad / Pokladna",
  },
  // The overdue alert of a receivable (SCN-ALERT-TEMPLATE). Optional: a sheet without them has templates but
  // no alerts. The app adds them at the end of the header row when they are first needed.
  alertHeaders: {
    // "ano": alert on; "ne": switched off; empty: not decided yet (the item may be proposed).
    alert: "Upozornit",
    // The tenant's address for the reminder draft (SCN-OVERDUE-NOTIFY). Empty: no draft.
    tenantEmail: "E-mail dlužníka",
    graceDays: "Tolerance (dny)",
    // The period alerted last, e.g. "2026-04", "2026-Q2", "2026"; written as text.
    lastAlertedPeriod: "Upozorněno za období",
  },
} as const;
export type TemplateKey = keyof typeof TEMPLATES.headers;
export type TemplateAlertKey = keyof typeof TEMPLATES.alertHeaders;
export const TEMPLATE_COLUMN_ORDER = Object.keys(TEMPLATES.headers) as TemplateKey[];
export const TEMPLATE_ALERT_COLUMN_ORDER = Object.keys(TEMPLATES.alertHeaders) as TemplateAlertKey[];
export const TEMPLATE_ALERT_HEADERS = TEMPLATE_ALERT_COLUMN_ORDER.map((k) => TEMPLATES.alertHeaders[k]);
export type TemplateExtraKey = keyof typeof TEMPLATES.extraHeaders;
const EXTRA_KEYS = Object.keys(TEMPLATES.extraHeaders) as TemplateExtraKey[];
const TEXT_EXTRA_KEYS = ["name", "documentNumber", "issuer", "externalNumber", "variableSymbol", "account"] as const;

// Whether the due day is a day of the month paid for, or of the month before it (paid in advance).
export type DueIn = "same" | "previous";
export const DUE_IN_TEXT: Record<DueIn, string> = {
  same: "měsíce, za nějž se platí",
  previous: "měsíce předcházejícího měsíci, za nějž se platí",
};
type TemplateExtras = Partial<Record<(typeof TEXT_EXTRA_KEYS)[number], string>> & { dueIn?: DueIn };

// Only the values that say something, so a template without them has no such properties.
function extrasOf(values: Partial<Record<TemplateExtraKey, unknown>>): TemplateExtras {
  const extras: TemplateExtras = {};
  for (const key of TEXT_EXTRA_KEYS) if (normalizeHeader(values[key])) extras[key] = normalizeHeader(values[key]);
  if (/předch|previous/i.test(String(values.dueIn ?? ""))) extras.dueIn = "previous";
  return extras;
}

// The extra columns a header row lacks and the template has a value for.
export function missingExtraHeaders(headerRow: readonly unknown[], t: Template): string[] {
  return EXTRA_KEYS.filter((k) => t[k] && !(k === "dueIn" && t.dueIn === "same"))
    .map((k) => TEMPLATES.extraHeaders[k])
    .filter((h) => findOptionalColumn(headerRow, h) === null);
}

// Where the extra columns of a header row are.
export function extraColumnIndexes(headerRow: readonly unknown[]): number[] {
  return EXTRA_KEYS.map((k) => findOptionalColumn(headerRow, TEMPLATES.extraHeaders[k])).filter((i): i is number => i !== null);
}

// The template's name; without one, the counterparty and the kind.
export function templateTitle(t: Pick<Template, "counterparty" | "itemKind" | "name">): string {
  return t.name || [t.counterparty, t.itemKind].filter(Boolean).join(" || ");
}
// The header row of a new sheet: the template's columns (the properties after the counterparty),
// then the alert's.
export const TEMPLATE_HEADER_ROW: string[] = TEMPLATE_COLUMN_ORDER.flatMap((k): string[] => {
  const header = TEMPLATES.headers[k];
  if (k === "counterparty") return [header, TEMPLATES.optionalHeaders.property];
  if (k === "dueDay") return [header, TEMPLATES.extraHeaders.dueIn];
  return [header];
}).concat(
  EXTRA_KEYS.filter((k) => k !== "dueIn").map((k) => TEMPLATES.extraHeaders[k]),
  TEMPLATE_ALERT_HEADERS,
);

export const ITEM_TYPES = { receivable: "Pohledávka", liability: "Závazek" } as const;
// The document type of the payment: money in for a receivable, money out for a liability.
export const DOCUMENT_TYPE_BY_ITEM_TYPE: Record<string, string> = { Pohledávka: "Příjem", Závazek: "Výdaj" };

const MONTHS: Record<Period, number> = { monthly: 1, quarterly: 3, yearly: 12 };

// "Upozornit" of a template: "on" ("ano"), "off" ("ne"), or "undecided" (empty).
export type AlertFlag = "on" | "off" | "undecided";
const ALERT_FLAG_TEXT: Record<AlertFlag, string> = { on: "ano", off: "ne", undecided: "" };

export function alertFlagFrom(value: unknown): AlertFlag {
  if (value === true) return "on";
  if (value === false) return "off";
  const text = normalizeHeader(value).toLowerCase();
  if (text === "") return "undecided";
  return ["ano", "yes", "true", "áno"].includes(text) ? "on" : "off";
}

// Only a receivable can be alerted; a liability is money the owner owes (SCN-ALERT-TEMPLATE).
export const isAlertable = (t: Pick<Template, "itemType">) => t.itemType === ITEM_TYPES.receivable;

export type Template = {
  active: boolean;
  itemType: string;
  itemSubtype: string;
  counterparty: string;
  // "Týkající se těchto nemovitostí" (SCN-ITEM-IDENTITY); empty when the item concerns none, or the sheet
  // lacks the column.
  property: string;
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
  // The overdue alert (SCN-ALERT-TEMPLATE), only ever for a receivable: a liability is always "undecided",
  // without an address or alerted period.
  alert: AlertFlag;
  tenantEmail: string;
  graceDays: number;
  lastAlertedPeriod: string;
} & TemplateExtras;
export type SavedTemplate = Template & { rowNumber: number };

// A liability carries no alert, whatever its cells say.
function withoutLiabilityAlert<T extends Template>(t: T): T {
  return isAlertable(t) ? t : { ...t, alert: "undecided", tenantEmail: "", graceDays: DEFAULT_GRACE_DAYS, lastAlertedPeriod: "" };
}

// The alert columns a header row has, by key, and the ones it lacks.
export function findAlertColumns(headerRow: readonly unknown[]): { columns: Partial<Record<TemplateAlertKey, number>>; missingHeaders: string[] } {
  const headers = headerRow.map(headerKey);
  const columns: Partial<Record<TemplateAlertKey, number>> = {};
  const missingHeaders: string[] = [];
  for (const key of TEMPLATE_ALERT_COLUMN_ORDER) {
    const index = headers.indexOf(TEMPLATES.alertHeaders[key]);
    if (index === -1) missingHeaders.push(TEMPLATES.alertHeaders[key]);
    else columns[key] = index;
  }
  return { columns, missingHeaders };
}

// Reads the templates below the header row. Rows without a type, counterparty or repetition are
// skipped (e.g. notes the owner typed into the sheet). The alert columns are optional
// (`missingAlertHeaders` names the ones the sheet lacks); without them a template has no alert.
// The property column is optional too: without it no template has a property.
export function readTemplates(
  headerRow: readonly unknown[],
  dataRows: readonly (readonly unknown[])[],
): { ok: true; templates: SavedTemplate[]; missingAlertHeaders: string[] } | { ok: false; missingHeaders: string[] } {
  const lookup = findColumns(headerRow, TEMPLATES.headers);
  if (!lookup.ok) return lookup;
  const c = lookup.columns;
  const alertColumns = findAlertColumns(headerRow);
  const a = alertColumns.columns;
  const property = findOptionalColumn(headerRow, TEMPLATES.optionalHeaders.property) ?? undefined;
  const cell = (row: readonly unknown[], index: number | undefined) => (index === undefined ? "" : row[index]);
  const templates: SavedTemplate[] = [];
  dataRows.forEach((row, i) => {
    const text = (key: TemplateKey) => normalizeHeader(row[c[key].index]);
    const period = periodFromText(row[c.period.index]);
    const dueDay = parseAmount(row[c.dueDay.index]);
    if (!text("itemType") || !text("counterparty") || !period || dueDay === null) return;
    templates.push(
      withoutLiabilityAlert({
        rowNumber: TEMPLATES.headerRowNumber + 1 + i,
        active: parsePaid(row[c.active.index]),
        itemType: text("itemType"),
        itemSubtype: text("itemSubtype"),
        counterparty: text("counterparty"),
        property: normalizeHeader(cell(row, property)),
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
        alert: alertFlagFrom(cell(row, a.alert)),
        tenantEmail: normalizeHeader(cell(row, a.tenantEmail)),
        graceDays: parseAmount(cell(row, a.graceDays)) ?? DEFAULT_GRACE_DAYS,
        lastAlertedPeriod: readPeriodKey(period, cell(row, a.lastAlertedPeriod)),
        ...extrasOf(Object.fromEntries(EXTRA_KEYS.map((k) => [k, cell(row, findOptionalColumn(headerRow, TEMPLATES.extraHeaders[k]) ?? undefined)]))),
      }),
    );
  });
  return { ok: true, templates, missingAlertHeaders: alertColumns.missingHeaders };
}

// One template as a row for a sheet with the given header row: each value under its own header,
// wherever the owner moved the column. The alert's values go into the alert columns the sheet has,
// the properties into their column if the sheet has it. Null when the sheet lacks a required column.
export function templateToSheetRow(headerRow: readonly unknown[], template: Template): (string | number)[] | null {
  const lookup = findColumns(headerRow, TEMPLATES.headers);
  if (!lookup.ok) return null;
  const t = withoutLiabilityAlert(template);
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
  const alertValues: Record<TemplateAlertKey, string | number> = {
    alert: ALERT_FLAG_TEXT[t.alert],
    tenantEmail: t.tenantEmail,
    // Only when it says something: an undecided alert with the default grace leaves the cell empty.
    graceDays: isAlertable(t) && (t.alert !== "undecided" || t.graceDays !== DEFAULT_GRACE_DAYS) ? t.graceDays : "",
    lastAlertedPeriod: t.lastAlertedPeriod,
  };
  const alertColumns = findAlertColumns(headerRow).columns;
  const property = findOptionalColumn(headerRow, TEMPLATES.optionalHeaders.property);
  const indexes = [
    ...TEMPLATE_COLUMN_ORDER.map((k) => lookup.columns[k].index),
    ...Object.values(alertColumns),
    ...extraColumnIndexes(headerRow),
    property ?? 0,
  ];
  const row: (string | number)[] = Array.from({ length: Math.max(...indexes) + 1 }, () => "");
  for (const key of TEMPLATE_COLUMN_ORDER) row[lookup.columns[key].index] = values[key];
  for (const key of TEMPLATE_ALERT_COLUMN_ORDER) if (alertColumns[key] !== undefined) row[alertColumns[key]] = alertValues[key];
  if (property !== null) row[property] = t.property;
  for (const key of EXTRA_KEYS) {
    const index = findOptionalColumn(headerRow, TEMPLATES.extraHeaders[key]);
    if (index !== null) row[index] = key === "dueIn" ? DUE_IN_TEXT[t.dueIn ?? "same"] : (t[key] ?? "");
  }
  return row;
}

// The form fields of a template as the owner typed them (numbers as text).
export type TemplateInput = {
  active: boolean;
  itemType: string;
  itemSubtype: string;
  counterparty: string;
  property: string;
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
  alert: AlertFlag;
  tenantEmail: string;
  graceDays: string;
  lastAlertedPeriod: string;
} & Required<TemplateExtras>;

export type TemplateError =
  | { code: "required" }
  | { code: "number"; min: number; max: number }
  | { code: "amount" }
  | { code: "fixed-needs-amount" }
  | { code: "email" }
  | { code: "period-format"; period: Period }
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
// (type, counterparty, subtype and properties) among `existing` except the row being edited. For a receivable
// also the alert's values (SCN-ALERT-TEMPLATE): the address, the grace days and the alerted period; a
// liability gets no alert, whatever was typed.
export function parseTemplateInput(
  input: TemplateInput,
  existing: readonly (Pick<Template, "itemType" | "counterparty" | "itemSubtype" | "property"> & { rowNumber: number })[] = [],
  ownRowNumber: number | null = null,
): { ok: true; template: Template } | { ok: false; errors: Partial<Record<keyof TemplateInput, TemplateError>> } {
  const errors: Partial<Record<keyof TemplateInput, TemplateError>> = {};
  const text = (key: "itemType" | "itemSubtype" | "counterparty" | "property" | "itemKind" | "documentType" | "taxCategoryCode" | "transactionType" | "note") =>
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
  const item = { itemType: text("itemType"), counterparty: text("counterparty"), itemSubtype: text("itemSubtype"), property: text("property") };
  const duplicate = existing.some((t) => isOccurrence(item, t) && t.rowNumber !== ownRowNumber);
  if (text("counterparty") && duplicate) errors.counterparty = { code: "duplicate", counterparty: item.counterparty, type: itemLabel(item) };
  const alertable = isAlertable({ itemType: text("itemType") });
  const tenantEmail = normalizeHeader(input.tenantEmail);
  const graceDays = input.graceDays.trim() === "" ? DEFAULT_GRACE_DAYS : wholeNumber(input.graceDays, GRACE_DAYS_RANGE.min, GRACE_DAYS_RANGE.max);
  const lastAlertedPeriod = input.lastAlertedPeriod.trim();
  if (alertable) {
    if (tenantEmail && !isEmailAddress(tenantEmail)) errors.tenantEmail = { code: "email" };
    if (graceDays === null) errors.graceDays = { code: "number", ...GRACE_DAYS_RANGE };
    if (lastAlertedPeriod && !isPeriodKey(input.period, lastAlertedPeriod)) errors.lastAlertedPeriod = { code: "period-format", period: input.period };
  }
  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return {
    ok: true,
    template: withoutLiabilityAlert({
      active: input.active,
      itemType: text("itemType"),
      itemSubtype: text("itemSubtype"),
      counterparty: text("counterparty"),
      property: text("property"),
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
      alert: input.alert,
      tenantEmail,
      graceDays: graceDays ?? DEFAULT_GRACE_DAYS,
      lastAlertedPeriod,
      ...extrasOf(input),
    }),
  };
}

// The template as form fields, for editing it.
export function templateToInput(t: Partial<Template>): TemplateInput {
  return {
    active: t.active ?? true,
    itemType: t.itemType ?? "",
    itemSubtype: t.itemSubtype ?? "",
    counterparty: t.counterparty ?? "",
    property: t.property ?? "",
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
    alert: t.alert ?? "undecided",
    tenantEmail: t.tenantEmail ?? "",
    graceDays: String(t.graceDays ?? DEFAULT_GRACE_DAYS),
    lastAlertedPeriod: t.lastAlertedPeriod ?? "",
    name: t.name ?? "",
    dueIn: t.dueIn ?? "same",
    documentNumber: t.documentNumber ?? "",
    issuer: t.issuer ?? "",
    externalNumber: t.externalNumber ?? "",
    variableSymbol: t.variableSymbol ?? "",
    account: t.account ?? "",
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
  // "Týkající se těchto nemovitostí"; empty without the column (SCN-ITEM-IDENTITY).
  property: string;
  itemKind: string;
  amount: number | null;
  dueDate: IsoDate | null;
  entryDate: IsoDate | null;
} & PaidState &
  Partial<Record<"documentNumber" | "issuer" | "externalNumber" | "variableSymbol" | "note", string>>;

// The note column of a sheet ("Poznámka").
const noteColumn = (headerRow: readonly unknown[]) => {
  const index = headerRow.map(normalizeHeader).findIndex((h) => /^poznámk/i.test(h));
  return index === -1 ? null : index;
};
const ITEM_TEXT_KEYS = ["documentNumber", "issuer", "externalNumber", "variableSymbol"] as const;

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
  const payment = detectPaymentColumns(headerRow);
  const entry = detectEntryDateColumn(headerRow);
  const property = findOptionalColumn(headerRow, PROPERTY_HEADER);
  const at = (row: readonly unknown[], index: number | null) => (index === null ? null : row[index]);
  const items: RecordedItem[] = [];
  const texts = [
    ...ITEM_TEXT_KEYS.map((key) => [key, findOptionalColumn(headerRow, TEMPLATES.extraHeaders[key])] as const),
    ["note", noteColumn(headerRow)] as const,
  ];
  dataRows.forEach((row, i) => {
    const itemType = normalizeHeader(row[c.itemType.index]);
    if (!itemType) return;
    items.push({
      rowNumber: firstDataRowNumber + i,
      itemType,
      itemSubtype: normalizeHeader(row[c.itemSubtype.index]),
      counterparty: normalizeHeader(row[c.counterparty.index]),
      property: normalizeHeader(at(row, property)),
      itemKind: normalizeHeader(row[c.itemKind.index]),
      amount: parseAmount(at(row, extra.amount)),
      dueDate: parseDate(at(row, extra.dueDate)),
      entryDate: parseDate(at(row, entry)),
      ...readPaidState(row, extra, payment),
      ...Object.fromEntries(texts.map(([key, index]) => [key, String(at(row, index) ?? "").trim()]).filter(([, value]) => value !== "")),
    });
  });
  return { ok: true, items };
}

// The properties the items name ("Týkající se těchto nemovitostí"), each once, in Czech order: the
// forms offer them.
export function propertiesOf(items: readonly { property: string }[]): string[] {
  return [...new Set(items.map((i) => i.property).filter(Boolean))].sort((a, b) => a.localeCompare(b, "cs"));
}

// A row is an occurrence of a template when the type, counterparty, subtype and properties are the
// same, exactly (SCN-ITEM-IDENTITY): a template without properties matches only rows without them.
export function isOccurrence(
  item: Pick<RecordedItem, "itemType" | "counterparty" | "itemSubtype" | "property">,
  t: Pick<Template, "itemType" | "counterparty" | "itemSubtype" | "property">,
) {
  return item.itemType === t.itemType && isSameItem(item, t);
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
  const byName = (a: TemplateSchedule<T>, b: TemplateSchedule<T>) => compareItems(a.template, b.template);
  const active = schedules
    .filter((s) => s.template.active)
    .sort((a, b) => a.next.entryDate.localeCompare(b.next.entryDate) || a.next.dueDate.localeCompare(b.next.dueDate) || byName(a, b));
  return [...active, ...schedules.filter((s) => !s.template.active).sort(byName)];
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

const YEAR = /(?<![A-Za-z])(?:YYYY|RRRR)(?![A-Za-z])/g;
const MONTH = /(?<![A-Za-z])MM(?![A-Za-z])/g;

// The note of a template for one occurrence: YYYY and MM become the year and month paid for. RRRR,
// which older templates may hold, works as YYYY, so they need no edit.
export function fillPlaceholders(text: string, dueDate: IsoDate, dueIn: DueIn = "same"): string {
  const index = monthIndex(dueDate) + (dueIn === "previous" ? 1 : 0);
  return text.replace(YEAR, String(Math.floor(index / 12))).replace(MONTH, String((index % 12) + 1).padStart(2, "0"));
}

// A document number from a pattern such as "CIO-SPR-YYYY-NNN": YYYY (or the older RRRR) is the year
// of `entryDate`, the date the row arose, because a series is numbered by the year a document is made,
// not the year it is paid. The N's are the highest number used with the same rest plus one.
export function nextDocumentNumber(pattern: string, used: readonly string[], entryDate: IsoDate): string {
  const text = pattern.replace(YEAR, String(parts(entryDate).year));
  const run = /N{2,}(?!.*N{2,})/.exec(text);
  if (!run) return text;
  const before = text.slice(0, run.index);
  const after = text.slice(run.index + run[0].length);
  const numbers = used
    .filter((u) => u.startsWith(before) && u.endsWith(after))
    .map((u) => u.slice(before.length, u.length - after.length))
    .filter((n) => /^\d+$/.test(n))
    .map(Number);
  return `${before}${String(Math.max(0, ...numbers) + 1).padStart(run[0].length, "0")}${after}`;
}

// The cells of a new row of "Pohledávky a závazky" for one occurrence of a template: type,
// subtype, counterparty, properties (if the sheet has the column), kind, amount, due date and the
// date it arose, each under its header; also the template's document number (the next free one, given
// the numbers `used`), issuer, external number, variable symbol and note, if the sheet has them.
// Dates are ISO text ("2026-12-15"); `dateIndexes` says which cells they are, for the writer to
// turn them into what the sheet should store: Date objects in Apps Script, "15.12.2026" in the app
// (sheetDate), as ISO text would give the cell the format "2026-12-15". Null when a required column
// or the due date column is missing.
export function itemRowValues(
  headerRow: readonly unknown[],
  t: Template,
  occurrence: Occurrence,
  amount: number | null,
  used: readonly string[] = [],
): { values: (string | number)[]; dateIndexes: number[]; documentNumber: string } | { missingHeaders: string[] } {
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
  const property = findOptionalColumn(headerRow, PROPERTY_HEADER);
  if (property !== null) values[property] = t.property;
  if (extra.amount !== null && amount !== null) values[extra.amount] = amount;
  const documentNumber = t.documentNumber ? nextDocumentNumber(t.documentNumber, used, occurrence.entryDate) : "";
  const texts = { documentNumber, issuer: t.issuer, externalNumber: t.externalNumber, variableSymbol: t.variableSymbol };
  for (const key of ITEM_TEXT_KEYS) {
    const index = findOptionalColumn(headerRow, TEMPLATES.extraHeaders[key]);
    if (index !== null && texts[key]) values[index] = texts[key];
  }
  const note = noteColumn(headerRow);
  if (note !== null && t.note) values[note] = fillPlaceholders(t.note, occurrence.dueDate, t.dueIn);
  values[extra.dueDate] = occurrence.dueDate;
  const dateIndexes = [extra.dueDate];
  if (entry !== null) {
    values[entry] = occurrence.entryDate;
    dateIndexes.push(entry);
  }
  return { values, dateIndexes, documentNumber };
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

// The amount columns of "Příjmy a výdaje": income and expense each have a taxable, a non-taxable and
// a total column, told apart by their order. Null for a sheet without them.
export function splitAmountColumns(headerRow: readonly unknown[]) {
  const headers = headerRow.map(normalizeHeader);
  const indexesOf = (name: string) => headers.flatMap((h, i) => (h === name ? [i] : []));
  const taxable = indexesOf("Zdanitelná částka");
  const other = indexesOf("Nezdanitelná částka");
  const total = indexesOf("Dohromady");
  return taxable.length === 2 && other.length === 2 ? { taxable, other, total, all: [...taxable, ...other, ...total] } : null;
}

// The amount and total column a tax category code books into; null without a known code.
export function paymentAmountColumns(headerRow: readonly unknown[], code: string): { amount: number; total: number | null } | null {
  const columns = splitAmountColumns(headerRow);
  const side = code.startsWith("P") ? 0 : code.startsWith("V") ? 1 : null;
  if (!columns || side === null) return null;
  const list = code === "PN" || code === "VN" ? columns.other : columns.taxable;
  return { amount: list[side]!, total: columns.total[side] ?? null };
}

// An amount as the add form shows it.
export const amountText = (amount: number | null) => (amount === null ? "" : String(amount).replace(".", ","));

// What the next payment of an item should bring: the rest of a partly paid one, otherwise its amount.
export const amountDue = (item: Pick<RecordedItem, "amount" | "remaining">) => item.remaining ?? item.amount;

// "Uhrazeno": the prefilled cells of the "Příjmy a výdaje" row for the payment of a receivable or
// liability. The payment date; the amount due in the column of its tax category, and its total; the
// document type, tax category and transaction type from the item's template (or, without one, the
// document type that fits the item and `guess`); the item's document number, note and properties;
// and `account` ("Banka / Interní doklad / Pokladna"). As text, as the add form shows it.
export function paymentRowValues(
  incomeHeaderRow: readonly unknown[],
  item: RecordedItem,
  t: Pick<Template, "documentType" | "taxCategoryCode" | "transactionType"> | null,
  paymentDate: IsoDate,
  account = "",
): string[] {
  const values = incomeHeaderRow.map(() => "");
  const lookup = findColumns(incomeHeaderRow, INCOME_EXPENSES.headers);
  if (lookup.ok) {
    values[lookup.columns.documentType.index] = t?.documentType || DOCUMENT_TYPE_BY_ITEM_TYPE[item.itemType] || "";
    values[lookup.columns.taxCategoryCode.index] = t?.taxCategoryCode ?? "";
    values[lookup.columns.transactionType.index] = t?.transactionType ?? "";
  }
  const date = detectPaymentDateColumn(incomeHeaderRow);
  if (date !== null) values[date] = sheetDate(paymentDate);
  const due = amountText(amountDue(item));
  if (splitAmountColumns(incomeHeaderRow)) {
    const columns = paymentAmountColumns(incomeHeaderRow, t?.taxCategoryCode ?? "");
    if (columns) {
      values[columns.amount] = due;
      if (columns.total !== null) values[columns.total] = due;
    }
  } else {
    const { amount } = detectExtraColumns(incomeHeaderRow);
    if (amount !== null) values[amount] = due;
  }
  const put = (index: number | null, value: string | undefined) => {
    if (index !== null && value) values[index] = value;
  };
  put(findOptionalColumn(incomeHeaderRow, TEMPLATES.extraHeaders.documentNumber), item.documentNumber);
  put(findOptionalColumn(incomeHeaderRow, TEMPLATES.extraHeaders.account), account);
  put(findOptionalColumn(incomeHeaderRow, PROPERTY_HEADER), item.property);
  put(noteColumn(incomeHeaderRow), item.note);
  return values;
}

// The amount a saved payment row of "Příjmy a výdaje" holds: the sum of its amount fields (the
// taxable and non-taxable columns of both sides, not "Dohromady"), or of its single amount column.
// Null when none holds an amount.
export function paymentAmountOf(incomeHeaderRow: readonly unknown[], values: readonly unknown[]): number | null {
  const split = splitAmountColumns(incomeHeaderRow);
  const { amount } = detectExtraColumns(incomeHeaderRow);
  const indexes = split ? [...split.taxable, ...split.other] : amount === null ? [] : [amount];
  const amounts = indexes.map((i) => parseAmount(values[i])).filter((a): a is number => a !== null);
  return amounts.length === 0 ? null : roundAmount(amounts.reduce((sum, a) => sum + a, 0));
}

// The cells of a row of "Pohledávky a závazky" that "Uhrazeno" writes once its payment is saved
// (SCN-PAY-FORM): the paid column gets the payment date, "Částka inkasa / úhrady" the amount paid
// (added to what it already holds, for an item paid in parts) and "Nedoplatek pohledávky / závazku"
// the item's amount less the amount paid, or what remained of a partly paid item less this payment
// (so parts add up in a sheet without the amount paid, too). Formula cells are left alone, as are
// the amount cells when the payment holds no amount.
export function paidRowCells(
  headerRow: readonly unknown[],
  rowValues: readonly unknown[],
  paidOn: string,
  paymentAmount: number | null,
  formulas: readonly boolean[] = [],
): { index: number; value: string }[] {
  const extra = detectExtraColumns(headerRow);
  const payment = detectPaymentColumns(headerRow);
  const { amount, paid } = extra;
  const { paidAmount, shortfall } = payment;
  const cells: { index: number; value: string }[] = [];
  const put = (index: number | null, value: string) => {
    if (index !== null && formulas[index] !== true) cells.push({ index, value });
  };
  if (paid !== null) put(paid, paidOn);
  if (paymentAmount === null) return cells;
  const earlier = paidAmount === null || formulas[paidAmount] === true ? null : parseAmount(rowValues[paidAmount]);
  put(paidAmount, amountText(roundAmount((earlier ?? 0) + paymentAmount)));
  const itemAmount = amount === null ? null : parseAmount(rowValues[amount]);
  const due = readPaidState(rowValues, extra, payment).remaining ?? (itemAmount === null ? null : itemAmount - (earlier ?? 0));
  if (due !== null) put(shortfall, amountText(roundAmount(due - paymentAmount)));
  return cells;
}

// "Banka / Interní doklad / Pokladna" of the last payment of an item: the lowest row of "Příjmy a
// výdaje" with the document number of one of the item's rows.
export function lastPaymentAccount(
  incomeHeaderRow: readonly unknown[],
  incomeRows: readonly (readonly unknown[])[],
  items: readonly RecordedItem[],
  identity: Pick<Template, "itemType" | "counterparty" | "itemSubtype" | "property">,
): string {
  const number = findOptionalColumn(incomeHeaderRow, TEMPLATES.extraHeaders.documentNumber);
  const account = findOptionalColumn(incomeHeaderRow, TEMPLATES.extraHeaders.account);
  if (number === null || account === null) return "";
  const own = new Set(items.filter((i) => i.documentNumber && isOccurrence(i, identity)).map((i) => i.documentNumber));
  const row = [...incomeRows].reverse().find((r) => own.has(String(r[number] ?? "").trim()) && normalizeHeader(r[account]));
  return row ? normalizeHeader(row[account]) : "";
}

// "Uložit jako šablonu": the payment values of the row's item from the lowest row of "Příjmy a
// výdaje" with the same "Interní číslo dokladu": its "Druh dokladu", "Daňový / Nedaňový", "Popis
// transakce" and "Banka / Interní doklad / Pokladna", only those it fills in. Empty without such a
// row, or without the columns.
export function paymentValuesOf(
  incomeHeaderRow: readonly unknown[],
  incomeRows: readonly (readonly unknown[])[],
  documentNumber: string | undefined,
): Partial<Pick<Template, "documentType" | "taxCategoryCode" | "transactionType" | "account">> {
  const number = findOptionalColumn(incomeHeaderRow, TEMPLATES.extraHeaders.documentNumber);
  const wanted = (documentNumber ?? "").trim();
  if (number === null || !wanted) return {};
  const row = [...incomeRows].reverse().find((r) => String(r[number] ?? "").trim() === wanted);
  if (!row) return {};
  const headers = { ...INCOME_EXPENSES.headers, account: TEMPLATES.extraHeaders.account };
  const values: Partial<Pick<Template, keyof typeof headers>> = {};
  for (const key of Object.keys(headers) as (keyof typeof headers)[]) {
    const index = findOptionalColumn(incomeHeaderRow, headers[key]);
    const value = index === null ? "" : normalizeHeader(row[index]);
    if (value) values[key] = value;
  }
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

// A month a note names: "2026-12" (also "2026/12") or "12/2026", but not part of a whole date.
const NOTE_MONTH = /(?<![\d./-])(?:(\d{4})[-/](0[1-9]|1[0-2])|(0?[1-9]|1[0-2])\/(\d{4}))(?![./-]?\d)/g;
export const DEFAULT_TEMPLATE_NOTE = "Za YYYY-MM";

// A row's note as its template's (SCN-TEMPLATE-SAVE): each month it names becomes YYYY-MM (or MM/YYYY), so
// every recorded row names its own month ("Za 2026-12" becomes "Za YYYY-MM"). An empty note becomes
// "Za YYYY-MM"; a note naming no month is kept. When the month named is the one after the due
// date's, the rent is paid in advance: the due day is in the month before the one paid for.
export function templateNoteFromItem(note: string, dueDate: IsoDate | null): { note: string; dueIn: DueIn } {
  if (!note.trim()) return { note: DEFAULT_TEMPLATE_NOTE, dueIn: "same" };
  const named: number[] = [];
  const text = note.replace(NOTE_MONTH, (match: string, year?: string, month?: string, slashMonth?: string, slashYear?: string) => {
    named.push(Number(year ?? slashYear) * 12 + Number(month ?? slashMonth) - 1);
    return year ? `YYYY${match.charAt(4)}MM` : "MM/YYYY";
  });
  return { note: text, dueIn: dueDate !== null && named[0] === monthIndex(dueDate) + 1 ? "previous" : "same" };
}

// "Uložit jako šablonu" on a row: a template for that row's item. Repetition, due day and month
// come from the item's earlier rows when they repeat regularly (the last occurrences decide, as in
// the alert proposals); otherwise monthly, on the row's due day. The amount is fixed when the last
// three or more occurrences all had it. The name is "Odběratel / Dodavatel || Druh pohledávky /
// závazku", the note the row's with its month as a placeholder (templateNoteFromItem); `mapping`
// gives the payment side and may give the account.
export function templateFromItem(
  item: RecordedItem,
  items: readonly RecordedItem[],
  mapping: Pick<Template, "documentType" | "taxCategoryCode" | "transactionType"> & { account?: string },
): Template {
  const { account, ...payment } = mapping;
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
  // "CIO-SPR-2026-004" repeats as "CIO-SPR-YYYY-NNN"; only a placeholder external number repeats.
  const numbered = /^(.*-)\d{4}-(\d+)$/.exec(item.documentNumber ?? "");
  const note = templateNoteFromItem(item.note ?? "", dueDate);
  return {
    ...extrasOf({
      name: [item.counterparty, item.itemKind].filter(Boolean).join(" || "),
      documentNumber: numbered ? `${numbered[1]}YYYY-${"N".repeat(Math.max(2, numbered[2]!.length))}` : "",
      issuer: item.issuer,
      externalNumber: /^(neznámé|nepřiřazeno)$/.test(item.externalNumber ?? "") ? item.externalNumber : "",
      variableSymbol: item.variableSymbol,
      account,
      dueIn: note.dueIn,
    }),
    active: true,
    itemType: item.itemType,
    itemSubtype: item.itemSubtype,
    counterparty: item.counterparty,
    property: item.property,
    itemKind: item.itemKind,
    amount: item.amount,
    fixedAmount,
    period: chosen,
    dueDay: item.dueDate && !period ? parts(item.dueDate).day : dueDay,
    dueMonth: chosen === "monthly" || !dueDate ? null : parts(dueDate).month,
    ...payment,
    note: note.note,
    alert: "undecided",
    tenantEmail: "",
    graceDays: DEFAULT_GRACE_DAYS,
    lastAlertedPeriod: "",
  };
}

// ---------------------------------------------------------------------------------------------
// The overdue alert as a flag on a receivable's template (SCN-ALERT-TEMPLATE)

// The alert of a template in the shape the overdue check and the e-mail texts use. `active` is the
// alert's own switch ("Upozornit"); whether the template is active is not part of it.
export function alertDefinitionOf(t: Template): AlertDefinition {
  return {
    active: t.alert === "on",
    counterparty: t.counterparty,
    tenantEmail: t.tenantEmail,
    itemSubtype: t.itemSubtype,
    property: t.property,
    amount: t.amount,
    period: t.period,
    dueDay: t.dueDay,
    dueMonth: t.dueMonth,
    graceDays: t.graceDays,
    lastAlertedPeriod: t.lastAlertedPeriod,
    note: t.note,
  };
}

// The alerts the daily check runs: the active receivable templates with "Upozornit" "ano". A
// liability, a switched-off template and an undecided or switched-off alert are never checked.
export function alertDefinitions(templates: readonly SavedTemplate[]): (AlertDefinition & { rowNumber: number })[] {
  return templates.filter((t) => isAlertable(t) && t.active && t.alert === "on").map((t) => ({ ...alertDefinitionOf(t), rowNumber: t.rowNumber }));
}

// The receivable templates with an alert decision ("ano" or "ne"): the saved alerts of the
// "Upozornění" page.
export function alertedTemplates<T extends Template>(templates: readonly T[]): T[] {
  return templates.filter((t) => isAlertable(t) && t.alert !== "undecided");
}

// The receivable template of an alert's item (tenant, receivable type and properties), if any.
export function templateForAlert<T extends Template>(templates: readonly T[], d: ItemIdentity): T | null {
  return templates.find((t) => isAlertable(t) && isSameItem(t, d)) ?? null;
}

// A template with an alert definition's values: the item's (tenant, type, amount, repetition, due
// day and month, note) and the alert's. Confirming a proposal or saving the alert form does this.
export function withAlert(t: Template, d: AlertDefinition): Template {
  return {
    ...t,
    counterparty: d.counterparty,
    itemSubtype: d.itemSubtype,
    property: d.property,
    amount: d.amount,
    fixedAmount: t.fixedAmount && d.amount !== null,
    period: d.period,
    dueDay: d.dueDay,
    dueMonth: d.period === "monthly" ? null : d.dueMonth,
    note: d.note,
    alert: d.active ? "on" : "off",
    tenantEmail: d.tenantEmail,
    graceDays: d.graceDays,
    lastAlertedPeriod: d.lastAlertedPeriod,
  };
}

// A new receivable template for an alert whose item has none: the payment side guessed as for
// "Uložit jako šablonu", the kind of the item's latest receivable, and "Pevná částka" "ne", so
// confirming an alert never makes the daily job write rows.
export function templateFromAlert(
  d: AlertDefinition,
  context: { itemKind: string; mapping: Pick<Template, "documentType" | "taxCategoryCode" | "transactionType"> },
): Template {
  const base: Template = {
    active: true,
    itemType: ITEM_TYPES.receivable,
    itemSubtype: d.itemSubtype,
    counterparty: d.counterparty,
    property: d.property,
    itemKind: context.itemKind,
    amount: d.amount,
    fixedAmount: false,
    period: d.period,
    dueDay: d.dueDay,
    dueMonth: d.dueMonth,
    ...context.mapping,
    documentType: context.mapping.documentType || DOCUMENT_TYPE_BY_ITEM_TYPE[ITEM_TYPES.receivable]!,
    note: d.note,
    alert: "undecided",
    tenantEmail: "",
    graceDays: DEFAULT_GRACE_DAYS,
    lastAlertedPeriod: "",
  };
  return withAlert(base, d);
}

// The kind ("Druh pohledávky / závazku") of the item's latest receivable, for a new template.
export function latestItemKind(items: readonly RecordedItem[], d: ItemIdentity): string {
  const own = items.filter((i) => isAlertable(i) && isSameItem(i, d) && i.itemKind);
  const dated = [...own].sort((a, b) => (a.dueDate ?? "").localeCompare(b.dueDate ?? ""));
  return dated.at(-1)?.itemKind ?? "";
}

export type MigrationDifference = "amount" | "period" | "dueDay" | "dueMonth";

// "Převést do šablon": an approved definition of the old "Upozornění" moved onto its item's
// receivable template (SCN-ALERT-MIGRATE). An existing template keeps its item values (it is the newer
// description) and its alert values; the definition fills what is empty, and an undecided alert
// takes the definition's on or off. `differences` names the item values in which they differed.
// Without a template, a new one is made from the definition ("Pevná částka" "ne").
export function migrateDefinition<T extends Template>(
  d: AlertDefinition,
  existing: T | null,
  context: { itemKind: string; mapping: Pick<Template, "documentType" | "taxCategoryCode" | "transactionType"> },
): { template: Template; created: boolean; differences: MigrationDifference[] } {
  if (!existing) return { template: templateFromAlert(d, context), created: true, differences: [] };
  const differences: MigrationDifference[] = [];
  if (existing.amount !== d.amount) differences.push("amount");
  if (existing.period !== d.period) differences.push("period");
  if (existing.dueDay !== d.dueDay) differences.push("dueDay");
  if (existing.period !== "monthly" && existing.period === d.period && existing.dueMonth !== d.dueMonth) differences.push("dueMonth");
  const undecided = existing.alert === "undecided";
  const sameKind = existing.period === d.period;
  return {
    template: {
      ...existing,
      note: existing.note || d.note,
      alert: undecided ? (d.active ? "on" : "off") : existing.alert,
      tenantEmail: existing.tenantEmail || d.tenantEmail,
      graceDays: undecided ? d.graceDays : existing.graceDays,
      // A period of another repetition would not match the template's periods.
      lastAlertedPeriod: existing.lastAlertedPeriod || (sameKind ? d.lastAlertedPeriod : ""),
    },
    created: false,
    differences,
  };
}

// A proposal of the "Upozornění" page, and the template it would flag (null: one is created).
export type AlertProposal = Proposal & { templateRowNumber: number | null };

// The pending proposals of the "Upozornění" page (SCN-ALERT-PROPOSE):
// - every active receivable template without an alert decision, with its own values, marked
//   "high" (the owner described the item already);
// - the analysis of the receivables (proposeAlerts) for items without any template.
// An item that is rejected, or still a definition of the old "Upozornění" (`legacy`, waiting for
// "Převést do šablon"), is never proposed. A proposal gets the tenant's address from a template
// or definition of the same tenant.
export function proposeTemplateAlerts(options: {
  rows: readonly ReceivableRow[];
  templates: readonly SavedTemplate[];
  legacy?: readonly (ItemIdentity & Pick<AlertDefinition, "tenantEmail">)[];
  rejected?: readonly ItemIdentity[];
  defaultSubtype: string;
}): AlertProposal[] {
  const receivables = options.templates.filter(isAlertable);
  const legacy = options.legacy ?? [];
  const blocked = new Set([...legacy, ...(options.rejected ?? [])].map(itemKey));
  const known = [...receivables, ...legacy];
  const emailOf = (tenant: string) => known.find((d) => d.counterparty === tenant && d.tenantEmail)?.tenantEmail ?? "";
  const fromTemplates = receivables
    .filter((t) => t.active && t.alert === "undecided" && !blocked.has(itemKey(t)))
    .map((t): AlertProposal => {
      const own = options.rows.filter((r) => isSameItem(r, t) && r.dueDate !== null);
      const dates = own.map((r) => r.dueDate!).sort();
      return {
        ...alertDefinitionOf(t),
        active: true,
        tenantEmail: t.tenantEmail || emailOf(t.counterparty),
        occurrences: new Set(dates.map(monthIndex)).size,
        firstDueDate: dates[0] ?? null,
        lastDueDate: dates.at(-1) ?? null,
        unpaidCount: own.filter((r) => !r.paid).length,
        confidence: "high",
        templateRowNumber: t.rowNumber,
      };
    });
  const analysed = proposeAlerts({ rows: options.rows, saved: known, rejected: options.rejected, defaultSubtype: options.defaultSubtype }).map(
    (p): AlertProposal => ({ ...p, tenantEmail: p.tenantEmail || emailOf(p.counterparty), templateRowNumber: null }),
  );
  return [...fromTemplates, ...analysed].sort(compareItems);
}
