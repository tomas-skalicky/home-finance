// Overdue receivables (SCN-ALERT-PROPOSE, SCN-OVERDUE-CHECK): find recurring receivables in "Pohledávky a závazky", let the
// user confirm them as alert definitions, and decide each day which are overdue.
import { type Column, findColumns, findOptionalColumn, normalizeHeader } from "./columns";
import { type IsoDate, addDays, daysBetween, daysInMonth, monthIndex, parseAmount, parseDate, parts, roundAmount, toIso } from "./dates";
import { PROPERTY_HEADER, RECEIVABLES_PAYABLES } from "./sheets";

export const RECEIVABLE = "Pohledávka";

// The sheet that holds the confirmed alert definitions. The app creates it.
export const ALERTS = {
  sheetName: "Upozornění",
  headerRowNumber: 1,
  headers: {
    active: "Aktivní",
    counterparty: "Odběratel",
    // The tenant's address for the reminder draft (SCN-OVERDUE-NOTIFY). May be empty: then no draft is made.
    tenantEmail: "E-mail dlužníka",
    itemSubtype: "Typ pohledávky",
    amount: "Částka",
    period: "Opakování",
    dueDay: "Den splatnosti",
    dueMonth: "Měsíc splatnosti",
    graceDays: "Tolerance (dny)",
    lastAlertedPeriod: "Upozorněno za období",
    note: "Poznámka",
  },
  // Optional columns (SCN-ALERT-REJECT): a sheet without them still works. "Stav" marks a dismissed
  // proposal ("zamítnuto"); empty means a definition the owner approved.
  optionalHeaders: {
    state: "Stav",
    // The properties the item concerns (SCN-ITEM-IDENTITY); part of the item's identity.
    property: PROPERTY_HEADER,
  },
} as const;
export const REJECTED = "zamítnuto";
export type AlertKey = keyof typeof ALERTS.headers;
export const ALERT_COLUMN_ORDER: AlertKey[] = [
  "active",
  "counterparty",
  "tenantEmail",
  "itemSubtype",
  "amount",
  "period",
  "dueDay",
  "dueMonth",
  "graceDays",
  "lastAlertedPeriod",
  "note",
];

// A plausible e-mail address: something@domain.tld, without spaces. Gmail checks the rest.
export function isEmailAddress(text: unknown): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizeHeader(text));
}

export const PERIODS = { monthly: "měsíčně", quarterly: "čtvrtletně", yearly: "ročně" } as const;
export type Period = keyof typeof PERIODS;
const MONTHS_PER_PERIOD: Record<Period, number> = { monthly: 1, quarterly: 3, yearly: 12 };

export function periodFromText(text: unknown): Period | null {
  const value = normalizeHeader(text).toLowerCase();
  const found = (Object.keys(PERIODS) as Period[]).find((p) => PERIODS[p] === value || p === value);
  return found ?? null;
}

// Columns of "Pohledávky a závazky" the alerts need besides the required ones. They are found by
// header text because the sheet's layout may differ; the user can pick them if not found.
export type ExtraColumns = { dueDate: number | null; amount: number | null; paid: number | null };

// An amount header: "Částka", "Zdanitelná částka", "Peněžní suma", "Částka (Kč)".
export const AMOUNT_HEADER_PATTERN = /částk|castk|suma|kč/i;

const EXTRA_PATTERNS: Record<keyof ExtraColumns, RegExp> = {
  dueDate: /splatn/i,
  amount: AMOUNT_HEADER_PATTERN,
  paid: /uhrazen|zaplacen|úhrad|uhrad|platba|inkas/i,
};

// The columns of "Pohledávky a závazky" that "Uhrazeno" fills besides the paid column: the amount
// paid ("Částka inkasa / úhrady") and what is left ("Nedoplatek pohledávky / závazku"). Both are
// optional. They are not the item's amount or paid column, though their headers look alike. The
// amount paid is an amount header about the payment; "Datum inkasa / úhrady" is the paid column.
export type PaymentColumns = { paidAmount: number | null; shortfall: number | null };
const PAYMENT_PATTERN = /inkas|úhrad|uhrad/i;
const isPaidAmount = (header: string) => PAYMENT_PATTERN.test(header) && AMOUNT_HEADER_PATTERN.test(header);
const SHORTFALL_PATTERN = /nedoplat/i;

export function detectPaymentColumns(headerRow: readonly unknown[]): PaymentColumns {
  const headers = headerRow.map(normalizeHeader);
  const paidAmount = headers.findIndex(isPaidAmount);
  const shortfall = headers.findIndex((h) => SHORTFALL_PATTERN.test(h));
  return { paidAmount: paidAmount === -1 ? null : paidAmount, shortfall: shortfall === -1 ? null : shortfall };
}

export function detectExtraColumns(headerRow: readonly unknown[]): ExtraColumns {
  const headers = headerRow.map(normalizeHeader);
  const find = (pattern: RegExp) => {
    const index = headers.findIndex((h) => pattern.test(h) && !isPaidAmount(h) && !SHORTFALL_PATTERN.test(h));
    return index === -1 ? null : index;
  };
  return { dueDate: find(EXTRA_PATTERNS.dueDate), amount: find(EXTRA_PATTERNS.amount), paid: find(EXTRA_PATTERNS.paid) };
}

// A "paid" cell: a payment date or a yes counts as paid; empty, "ne", "no", "false" as unpaid.
export function parsePaid(value: unknown): boolean {
  if (value === true) return true;
  if (value === false || value === null || value === undefined) return false;
  if (value instanceof Date || typeof value === "number") return true;
  const text = String(value).trim().toLowerCase();
  if (text === "" || ["ne", "no", "false", "nie", "0", "-"].includes(text)) return false;
  return true;
}

// Whether a row of "Pohledávky a závazky" is settled. `remaining` is there only for a partly paid
// one: its paid column says paid ("Uhrazeno" writes the date of every payment there), but a part of
// the amount is still missing. Such a row is not paid.
export type PaidState = { paid: boolean; remaining?: number };

// Reads the paid state of a row (SCN-PAY-FORM). What remains is the shortfall, or else the item's
// amount less the amount paid. An empty amount-paid cell means the owner marked the row by hand:
// it stays paid, and its shortfall is ignored, as it may be a formula showing the full amount.
export function readPaidState(row: readonly unknown[], extra: Pick<ExtraColumns, "amount" | "paid">, payment: PaymentColumns): PaidState {
  const at = (index: number | null) => (index === null ? null : row[index]);
  if (!parsePaid(at(extra.paid))) return { paid: false };
  if (payment.paidAmount !== null && normalizeHeader(at(payment.paidAmount)) === "") return { paid: true };
  const amount = parseAmount(at(extra.amount));
  const paidAmount = parseAmount(at(payment.paidAmount));
  const difference = amount === null || paidAmount === null ? 0 : amount - paidAmount;
  const remaining = roundAmount(parseAmount(at(payment.shortfall)) ?? difference);
  return remaining > 0 ? { paid: false, remaining } : { paid: true };
}

export type ReceivableRow = {
  rowNumber: number;
  counterparty: string;
  itemSubtype: string;
  // "Týkající se těchto nemovitostí"; empty without the column (SCN-ITEM-IDENTITY).
  property: string;
  amount: number | null;
  dueDate: IsoDate | null;
} & PaidState;

// Reads the receivables (not payables) from the values below the header row.
export function readReceivables(
  headerRow: readonly unknown[],
  dataRows: readonly (readonly unknown[])[],
  extra: ExtraColumns,
  firstDataRowNumber: number,
): { ok: true; rows: ReceivableRow[] } | { ok: false; missingHeaders: string[] } {
  const lookup = findColumns(headerRow, RECEIVABLES_PAYABLES.headers);
  if (!lookup.ok) return lookup;
  const c: Record<string, Column> = lookup.columns;
  const at = (row: readonly unknown[], index: number | null) => (index === null ? null : row[index]);
  const property = findOptionalColumn(headerRow, PROPERTY_HEADER);
  const payment = detectPaymentColumns(headerRow);
  const rows: ReceivableRow[] = [];
  dataRows.forEach((row, i) => {
    if (normalizeHeader(row[c.itemType!.index]) !== RECEIVABLE) return;
    rows.push({
      rowNumber: firstDataRowNumber + i,
      counterparty: normalizeHeader(row[c.counterparty!.index]),
      itemSubtype: normalizeHeader(row[c.itemSubtype!.index]),
      property: normalizeHeader(at(row, property)),
      amount: parseAmount(at(row, extra.amount)),
      dueDate: parseDate(at(row, extra.dueDate)),
      ...readPaidState(row, extra, payment),
    });
  });
  return { ok: true, rows };
}

export type AlertDefinition = {
  active: boolean;
  counterparty: string;
  // Empty when unknown; then the daily check makes no draft to the tenant.
  tenantEmail: string;
  itemSubtype: string;
  // The properties the item concerns ("Týkající se těchto nemovitostí", SCN-ITEM-IDENTITY); may be empty.
  property: string;
  amount: number | null;
  period: Period;
  // 1–31; in shorter months the last day of the month.
  dueDay: number;
  // 1–12, the month of the due date for quarterly (any month of the quarter's position) and yearly
  // receivables; null for monthly ones.
  dueMonth: number | null;
  graceDays: number;
  // Period key of the last alert, e.g. "2026-04", "2026-Q2", "2026".
  lastAlertedPeriod: string;
  note: string;
};

export type Proposal = AlertDefinition & {
  occurrences: number;
  // Null when the tenant has no receivable with a due date.
  firstDueDate: IsoDate | null;
  lastDueDate: IsoDate | null;
  unpaidCount: number;
  // "high": at least 6 regular occurrences with one amount; "medium": a regular series otherwise;
  // "low": no regular series, a starting point for the owner to fill in.
  confidence: "high" | "medium" | "low";
};

// The grace days of a new alert, and of one whose "Tolerance (dny)" cell is empty: none, the owner
// is alerted the day after the due date (5 until December 2026). Every alert the app saves writes its number.
export const DEFAULT_GRACE_DAYS = 0;
const MIN_OCCURRENCES = 3;

function mode<T>(values: T[]): T | undefined {
  const counts = new Map<T, number>();
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
  let best: T | undefined;
  let bestCount = 0;
  // Later values win ties, so a recent change (e.g. a new rent) is preferred.
  for (const [value, count] of counts) if (count >= bestCount) [best, bestCount] = [value, count];
  return best;
}

// The item an alert, proposal or template is about: one tenant (counterparty), one type and the
// properties it concerns (SCN-ITEM-IDENTITY). Values are compared exactly.
export type ItemIdentity = Pick<AlertDefinition, "counterparty" | "itemSubtype" | "property">;

export function itemKey(d: ItemIdentity): string {
  return `${d.counterparty}\u0000${d.itemSubtype}\u0000${d.property}`;
}

export function isSameItem(a: ItemIdentity, b: ItemIdentity): boolean {
  return a.counterparty === b.counterparty && a.itemSubtype === b.itemSubtype && a.property === b.property;
}

// The type and properties of an item, as messages name it: "Nájemné" or "Nájemné, Byt A".
export function itemLabel(d: Pick<AlertDefinition, "itemSubtype" | "property">): string {
  return d.property ? `${d.itemSubtype}, ${d.property}` : d.itemSubtype;
}

// Orders items by tenant, then type, then properties.
export function compareItems(a: ItemIdentity, b: ItemIdentity): number {
  return a.counterparty.localeCompare(b.counterparty, "cs") || a.itemSubtype.localeCompare(b.itemSubtype, "cs") || a.property.localeCompare(b.property, "cs");
}

// Detects receivables that repeat for the same item (tenant, type and properties): at least 3 with due dates, one per
// month, quarter or year (one missing occurrence is tolerated). Proposals are sorted by tenant.
export function proposeRecurring(rows: readonly ReceivableRow[]): Proposal[] {
  const groups = new Map<string, ReceivableRow[]>();
  for (const row of rows) {
    if (!row.dueDate || !row.counterparty) continue;
    const key = itemKey(row);
    groups.set(key, [...(groups.get(key) ?? []), row]);
  }
  const proposals: Proposal[] = [];
  for (const group of groups.values()) {
    const sorted = [...group].sort((a, b) => a.dueDate!.localeCompare(b.dueDate!));
    // One receivable per period: several in the same month count once.
    const months = [...new Set(sorted.map((r) => monthIndex(r.dueDate!)))];
    if (months.length < MIN_OCCURRENCES) continue;
    const gaps = months.slice(1).map((m, i) => m - months[i]!);
    const period = (Object.keys(MONTHS_PER_PERIOD) as Period[]).find((p) => {
      const step = MONTHS_PER_PERIOD[p];
      const irregular = gaps.filter((g) => g !== step);
      return irregular.length <= 1 && irregular.every((g) => g === 2 * step);
    });
    if (!period) continue;
    const recent = sorted.slice(-6);
    const amounts = recent.map((r) => r.amount).filter((a): a is number => a !== null);
    const amount = mode(amounts) ?? null;
    const dueDay = mode(recent.map((r) => parts(r.dueDate!).day))!;
    const first = sorted[0]!;
    const last = sorted[sorted.length - 1]!;
    proposals.push({
      active: true,
      counterparty: first.counterparty,
      tenantEmail: "",
      itemSubtype: first.itemSubtype,
      property: first.property,
      amount,
      period,
      dueDay,
      dueMonth: period === "monthly" ? null : parts(last.dueDate!).month,
      graceDays: DEFAULT_GRACE_DAYS,
      lastAlertedPeriod: "",
      note: "",
      occurrences: months.length,
      firstDueDate: first.dueDate!,
      lastDueDate: last.dueDate!,
      unpaidCount: sorted.filter((r) => !r.paid).length,
      confidence: months.length >= 6 && new Set(amounts).size <= 1 && gaps.every((g) => g === MONTHS_PER_PERIOD[period]) ? "high" : "medium",
    });
  }
  return proposals.sort(compareItems);
}

export const DEFAULT_DUE_DAY = 15;

// Proposals for the alerts view, only ever for the owner's receivables ("moje pohledávky"): `rows`
// are what readReceivables returns, so liabilities (Závazek) never lead to a proposal, not even for
// a counterparty that is also a tenant. Every recurring series not saved yet is proposed, plus one
// starting point for each counterparty with receivables but neither a saved definition nor a
// recurring series. That starting point takes the type, amount and due day from the counterparty's
// latest receivable; it is marked "low" so the owner checks it. A proposal gets the tenant's e-mail
// address from a saved definition of the same tenant, if there is one.
//
// An item (tenant, receivable type and properties) is proposed at most once, and never when it is already
// approved (`saved`) or rejected (`rejected`, SCN-ALERT-REJECT). A tenant with an approved or rejected item
// gets no starting point either; its other recurring series are still proposed.
export function proposeAlerts(options: {
  rows: readonly ReceivableRow[];
  saved: readonly (ItemIdentity & Pick<AlertDefinition, "tenantEmail">)[];
  rejected?: readonly ItemIdentity[];
  defaultSubtype: string;
}): Proposal[] {
  const known = [...options.saved, ...(options.rejected ?? [])];
  const knownKeys = new Set(known.map(itemKey));
  const emailOf = (tenant: string) => options.saved.find((d) => d.counterparty === tenant && d.tenantEmail)?.tenantEmail ?? "";
  const recurring = proposeRecurring(options.rows).filter((p) => !knownKeys.has(itemKey(p)));
  const covered = new Set([...known.map((d) => d.counterparty), ...recurring.map((p) => p.counterparty)]);
  const tenants = [...new Set(options.rows.map((r) => r.counterparty))].filter((t) => t && !covered.has(t));

  const fallbacks = tenants.map((tenant): Proposal => {
    const own = options.rows.filter((r) => r.counterparty === tenant);
    const dated = own.filter((r) => r.dueDate !== null).sort((a, b) => a.dueDate!.localeCompare(b.dueDate!));
    const latest = dated.at(-1) ?? own.at(-1)!;
    const subtype = mode(own.map((r) => r.itemSubtype).filter(Boolean)) ?? options.defaultSubtype;
    return {
      active: true,
      counterparty: tenant,
      tenantEmail: "",
      itemSubtype: subtype,
      property: latest.property,
      amount: latest.amount,
      period: "monthly",
      dueDay: latest.dueDate ? parts(latest.dueDate).day : DEFAULT_DUE_DAY,
      dueMonth: null,
      graceDays: DEFAULT_GRACE_DAYS,
      lastAlertedPeriod: "",
      note: "",
      occurrences: dated.length,
      firstDueDate: dated[0]?.dueDate ?? null,
      lastDueDate: latest.dueDate,
      unpaidCount: own.filter((r) => !r.paid).length,
      confidence: "low",
    };
  });
  // Pending proposals: one per item, none for an approved or rejected item.
  const pending = new Map<string, Proposal>();
  for (const p of [...recurring, ...fallbacks]) if (!knownKeys.has(itemKey(p)) && !pending.has(itemKey(p))) pending.set(itemKey(p), p);
  return [...pending.values()].map((p) => ({ ...p, tenantEmail: emailOf(p.counterparty) })).sort(compareItems);
}

// Checks a period key against the definition's repetition: "2026-04", "2026-Q2" or "2026".
export function isPeriodKey(period: Period, key: string): boolean {
  if (period === "monthly") return /^\d{4}-(0[1-9]|1[0-2])$/.test(key);
  if (period === "quarterly") return /^\d{4}-Q[1-4]$/.test(key);
  return /^\d{4}$/.test(key);
}

// The period a date falls in, as a key: "2026-04" (monthly), "2026-Q2" (quarterly), "2026" (yearly).
export function periodKey(period: Period, date: IsoDate): string {
  const { year, month } = parts(date);
  if (period === "monthly") return `${year}-${String(month).padStart(2, "0")}`;
  if (period === "quarterly") return `${year}-Q${Math.floor((month - 1) / 3) + 1}`;
  return String(year);
}

// The due date within the period that contains `date`. Quarterly receivables are due in the month
// of the quarter at the same position as dueMonth (e.g. dueMonth 2 → Feb, May, Aug, Nov); yearly
// ones in dueMonth. Without dueMonth: the period's first month.
export function dueDateInPeriod(definition: Pick<AlertDefinition, "period" | "dueDay" | "dueMonth">, date: IsoDate): IsoDate {
  const { year, month } = parts(date);
  let dueMonth = month;
  if (definition.period === "quarterly") {
    const quarterStart = Math.floor((month - 1) / 3) * 3 + 1;
    dueMonth = definition.dueMonth ? quarterStart + ((definition.dueMonth - 1) % 3) : quarterStart;
  }
  if (definition.period === "yearly") dueMonth = definition.dueMonth ?? 1;
  const day = Math.min(Math.max(1, Math.round(definition.dueDay)), daysInMonth(year, dueMonth));
  return toIso(year, dueMonth, day);
}

// A date in the period before the one containing `date`.
function previousPeriodDate(period: Period, date: IsoDate): IsoDate {
  const { year, month } = parts(date);
  const index = year * 12 + (month - 1) - MONTHS_PER_PERIOD[period];
  return toIso(Math.floor(index / 12), (index % 12) + 1, 1);
}

export type OverdueResult =
  | { status: "not-due"; periodKey: string; dueDate: IsoDate }
  | { status: "paid"; periodKey: string; dueDate: IsoDate; row: ReceivableRow }
  | { status: "already-alerted"; periodKey: string; dueDate: IsoDate }
  // Overdue: either recorded and unpaid (or only partly paid), or not recorded at all for the period.
  | { status: "overdue"; periodKey: string; dueDate: IsoDate; row: ReceivableRow | null; daysOverdue: number };

// Decides for one definition whether a receivable is overdue on `today`. It looks at the latest
// period whose deadline (due date + grace days) has passed: the current one, or the previous one
// when the current deadline is still ahead. So a deadline that falls into the next month is not
// missed. The receivable of a period is the row of the same item (tenant, type and properties)
// whose due date falls in that period.
export function checkOverdue(definition: AlertDefinition, rows: readonly ReceivableRow[], today: IsoDate): OverdueResult {
  let periodDate = today;
  let dueDate = dueDateInPeriod(definition, periodDate);
  if (today <= addDays(dueDate, definition.graceDays)) {
    periodDate = previousPeriodDate(definition.period, today);
    dueDate = dueDateInPeriod(definition, periodDate);
    if (today <= addDays(dueDate, definition.graceDays)) {
      return { status: "not-due", periodKey: periodKey(definition.period, today), dueDate: dueDateInPeriod(definition, today) };
    }
  }
  const key = periodKey(definition.period, periodDate);
  if (definition.lastAlertedPeriod === key) return { status: "already-alerted", periodKey: key, dueDate };
  const inPeriod = rows.filter((r) => isSameItem(r, definition) && r.dueDate !== null && periodKey(definition.period, r.dueDate) === key);
  const unpaid = inPeriod.find((r) => !r.paid) ?? null;
  if (inPeriod.length > 0 && !unpaid) return { status: "paid", periodKey: key, dueDate, row: inPeriod[0]! };
  return { status: "overdue", periodKey: key, dueDate, row: unpaid, daysOverdue: daysBetween(dueDate, today) };
}

// A proposal the owner dismissed: a row of "Upozornění" with "Stav" = "zamítnuto" (SCN-ALERT-REJECT). It
// keeps the item (tenant, type and properties) from being proposed again; the daily check never sees it.
export type RejectedProposal = { rowNumber: number; counterparty: string; itemSubtype: string; property: string };

// Whether a "Stav" cell marks a dismissed proposal.
export function isRejectedState(value: unknown): boolean {
  return normalizeHeader(value).toLowerCase() === REJECTED;
}

// Reads the "Upozornění" sheet's rows (below its header row): the alert definitions the owner
// approved, and the proposals the owner rejected. Without the optional column "Stav" every row is a
// definition.
export function readDefinitions(
  headerRow: readonly unknown[],
  dataRows: readonly (readonly unknown[])[],
): { ok: true; definitions: (AlertDefinition & { rowNumber: number })[]; rejected: RejectedProposal[] } | { ok: false; missingHeaders: string[] } {
  const lookup = findColumns(headerRow, ALERTS.headers);
  if (!lookup.ok) return lookup;
  const c = lookup.columns;
  const stateIndex = headerRow.map(normalizeHeader).indexOf(ALERTS.optionalHeaders.state);
  const propertyIndex = findOptionalColumn(headerRow, ALERTS.optionalHeaders.property);
  const definitions: (AlertDefinition & { rowNumber: number })[] = [];
  const rejected: RejectedProposal[] = [];
  dataRows.forEach((row, i) => {
    const rowNumber = ALERTS.headerRowNumber + 1 + i;
    const counterparty = normalizeHeader(row[c.counterparty.index]);
    const property = propertyIndex === null ? "" : normalizeHeader(row[propertyIndex]);
    if (stateIndex !== -1 && isRejectedState(row[stateIndex])) {
      if (counterparty) rejected.push({ rowNumber, counterparty, itemSubtype: normalizeHeader(row[c.itemSubtype.index]), property });
      return;
    }
    const period = periodFromText(row[c.period.index]);
    const dueDay = parseAmount(row[c.dueDay.index]);
    if (!counterparty || !period || dueDay === null) return;
    definitions.push({
      rowNumber,
      active: parsePaid(row[c.active.index]),
      counterparty,
      tenantEmail: normalizeHeader(row[c.tenantEmail.index]),
      itemSubtype: normalizeHeader(row[c.itemSubtype.index]),
      property,
      amount: parseAmount(row[c.amount.index]),
      period,
      dueDay,
      dueMonth: parseAmount(row[c.dueMonth.index]),
      graceDays: parseAmount(row[c.graceDays.index]) ?? DEFAULT_GRACE_DAYS,
      lastAlertedPeriod: readPeriodKey(period, row[c.lastAlertedPeriod.index]),
      note: normalizeHeader(row[c.note.index]),
    });
  });
  return { ok: true, definitions, rejected };
}

// Sheets turns a typed "2026-04" into a date and "2026" into a number. Such values are read back as
// the period they stand for, so an alerted period is not alerted again.
export function readPeriodKey(period: Period, value: unknown): string {
  // A year typed as text comes back as a number.
  if (typeof value === "number" && Number.isInteger(value) && value >= 1900 && value <= 9999) return String(value);
  const text = normalizeHeader(value);
  if (text === "" || isPeriodKey(period, text)) return text;
  const date = parseDate(value);
  return date ? periodKey(period, date) : text;
}

// One definition as a row for the "Upozornění" sheet, in ALERT_COLUMN_ORDER.
export function definitionToRow(d: AlertDefinition): (string | number)[] {
  const values: Record<AlertKey, string | number> = {
    active: d.active ? "ano" : "ne",
    counterparty: d.counterparty,
    tenantEmail: d.tenantEmail,
    itemSubtype: d.itemSubtype,
    amount: d.amount ?? "",
    period: PERIODS[d.period],
    dueDay: d.dueDay,
    dueMonth: d.dueMonth ?? "",
    graceDays: d.graceDays,
    lastAlertedPeriod: d.lastAlertedPeriod,
    note: d.note,
  };
  return ALERT_COLUMN_ORDER.map((k) => values[k]);
}

// The header row of a new "Upozornění" sheet: the required columns, then the optional ones.
export const ALERT_HEADER_ROW: string[] = [...ALERT_COLUMN_ORDER.map((k) => ALERTS.headers[k]), ...Object.values(ALERTS.optionalHeaders)];

// One definition as a row for an "Upozornění" sheet with the given header row: each value under its
// own header, so a sheet whose columns the owner moved or added later (e.g. "E-mail dlužníka" at the
// end) gets every value in the right column. The properties go into their column if the sheet has
// it. Null when the sheet lacks a required column.
export function definitionToSheetRow(headerRow: readonly unknown[], d: AlertDefinition): (string | number)[] | null {
  const lookup = findColumns(headerRow, ALERTS.headers);
  if (!lookup.ok) return null;
  const values = definitionToRow(d);
  const property = findOptionalColumn(headerRow, ALERTS.optionalHeaders.property);
  const width = Math.max(...ALERT_COLUMN_ORDER.map((k) => lookup.columns[k].number), property === null ? 0 : property + 1);
  const row: (string | number)[] = Array.from({ length: width }, () => "");
  ALERT_COLUMN_ORDER.forEach((key, i) => (row[lookup.columns[key].index] = values[i]!));
  if (property !== null) row[property] = d.property;
  return row;
}

// A rejected proposal as a row for an "Upozornění" sheet with the given header row (SCN-ALERT-REJECT): the
// proposal's values, switched off ("Aktivní" = "ne", so even an older daily check skips it), with
// "Stav" = "zamítnuto". Null when the sheet lacks a column, "Stav" included.
export function rejectionToSheetRow(headerRow: readonly unknown[], proposal: AlertDefinition): (string | number)[] | null {
  const stateIndex = headerRow.map(normalizeHeader).indexOf(ALERTS.optionalHeaders.state);
  const row = definitionToSheetRow(headerRow, { ...proposal, active: false, lastAlertedPeriod: "" });
  if (!row || stateIndex === -1) return null;
  while (row.length <= stateIndex) row.push("");
  row[stateIndex] = REJECTED;
  return row;
}

// The form fields of a definition as the owner typed them (numbers as text).
export type DefinitionInput = {
  active: boolean;
  counterparty: string;
  tenantEmail: string;
  itemSubtype: string;
  property: string;
  amount: string;
  period: Period;
  dueDay: string;
  dueMonth: string;
  graceDays: string;
  lastAlertedPeriod: string;
  note: string;
};

export type DefinitionError =
  | { code: "required" }
  | { code: "number"; min: number; max: number }
  | { code: "amount" }
  | { code: "email" }
  | { code: "period-format"; period: Period }
  | { code: "duplicate"; tenant: string; type: string }
  | { code: "rejected"; tenant: string; type: string };

export const DUE_DAY_RANGE = { min: 1, max: 31 } as const;
export const DUE_MONTH_RANGE = { min: 1, max: 12 } as const;
export const GRACE_DAYS_RANGE = { min: 0, max: 60 } as const;

function wholeNumber(text: string, range: { min: number; max: number }): number | null {
  const value = parseAmount(text);
  return value !== null && Number.isInteger(value) && value >= range.min && value <= range.max ? value : null;
}

// Checks a definition the owner entered, in the app's form or in a proposal: required fields,
// numbers in range, the e-mail address, the period key matching the repetition, and no second
// definition for the same item (tenant, type and properties) among `existing` (except the row being edited). An
// existing entry marked `rejected` is a dismissed proposal (SCN-ALERT-REJECT): it blocks the item too.
export function parseDefinitionInput(
  input: DefinitionInput,
  existing: readonly (ItemIdentity & { rowNumber: number; rejected?: boolean })[] = [],
  ownRowNumber: number | null = null,
): { ok: true; definition: AlertDefinition } | { ok: false; errors: Partial<Record<keyof DefinitionInput, DefinitionError>> } {
  const errors: Partial<Record<keyof DefinitionInput, DefinitionError>> = {};
  const counterparty = normalizeHeader(input.counterparty);
  const tenantEmail = normalizeHeader(input.tenantEmail);
  const itemSubtype = normalizeHeader(input.itemSubtype);
  const property = normalizeHeader(input.property);
  const amount = input.amount.trim() === "" ? null : parseAmount(input.amount);
  const dueDay = wholeNumber(input.dueDay, DUE_DAY_RANGE);
  const dueMonth = input.period === "monthly" ? null : wholeNumber(input.dueMonth, DUE_MONTH_RANGE);
  const graceDays = wholeNumber(input.graceDays, GRACE_DAYS_RANGE);
  const lastAlertedPeriod = input.lastAlertedPeriod.trim();
  if (!counterparty) errors.counterparty = { code: "required" };
  if (tenantEmail && !isEmailAddress(tenantEmail)) errors.tenantEmail = { code: "email" };
  if (!itemSubtype) errors.itemSubtype = { code: "required" };
  if (input.amount.trim() !== "" && amount === null) errors.amount = { code: "amount" };
  if (dueDay === null) errors.dueDay = { code: "number", ...DUE_DAY_RANGE };
  if (input.period !== "monthly" && dueMonth === null) errors.dueMonth = { code: "number", ...DUE_MONTH_RANGE };
  if (graceDays === null) errors.graceDays = { code: "number", ...GRACE_DAYS_RANGE };
  if (lastAlertedPeriod && !isPeriodKey(input.period, lastAlertedPeriod)) errors.lastAlertedPeriod = { code: "period-format", period: input.period };
  const duplicate = existing.find((d) => isSameItem(d, { counterparty, itemSubtype, property }) && d.rowNumber !== ownRowNumber);
  if (counterparty && itemSubtype && duplicate) {
    errors.counterparty = { code: duplicate.rejected ? "rejected" : "duplicate", tenant: counterparty, type: itemLabel({ itemSubtype, property }) };
  }
  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return {
    ok: true,
    definition: {
      active: input.active,
      counterparty,
      tenantEmail,
      itemSubtype,
      property,
      amount,
      period: input.period,
      dueDay: dueDay!,
      dueMonth,
      graceDays: graceDays!,
      lastAlertedPeriod,
      note: input.note.trim(),
    },
  };
}
