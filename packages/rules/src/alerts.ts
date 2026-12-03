// Overdue receivables (ADR-0006): find recurring receivables in "Pohledávky a závazky", let the
// user confirm them as alert definitions, and decide each day which are overdue.
import { type Column, findColumns, normalizeHeader } from "./columns";
import { type IsoDate, addDays, daysBetween, daysInMonth, monthIndex, parseAmount, parseDate, parts, toIso } from "./dates";
import { RECEIVABLES_PAYABLES } from "./sheets";

export const RECEIVABLE = "Pohledávka";

// The sheet that holds the confirmed alert definitions. The app creates it.
export const ALERTS = {
  sheetName: "Upozornění",
  headerRowNumber: 1,
  headers: {
    active: "Aktivní",
    counterparty: "Odběratel",
    itemSubtype: "Typ pohledávky",
    amount: "Částka",
    period: "Opakování",
    dueDay: "Den splatnosti",
    dueMonth: "Měsíc splatnosti",
    graceDays: "Tolerance (dny)",
    lastAlertedPeriod: "Upozorněno za období",
    note: "Poznámka",
  },
} as const;
export type AlertKey = keyof typeof ALERTS.headers;
export const ALERT_COLUMN_ORDER: AlertKey[] = [
  "active",
  "counterparty",
  "itemSubtype",
  "amount",
  "period",
  "dueDay",
  "dueMonth",
  "graceDays",
  "lastAlertedPeriod",
  "note",
];

// Tenant e-mail addresses: column K of "Seznamy", on the same row as the tenant's name in the named
// range of tenants (odběratelé).
export const TENANT_EMAILS = { sheetName: "Seznamy", column: "K", namesRangeName: "bereich__odberatelia" } as const;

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

const EXTRA_PATTERNS: Record<keyof ExtraColumns, RegExp> = {
  dueDate: /splatn/i,
  amount: /částk|castk|suma|kč/i,
  paid: /uhrazen|zaplacen|úhrad|uhrad|platba/i,
};

export function detectExtraColumns(headerRow: readonly unknown[]): ExtraColumns {
  const headers = headerRow.map(normalizeHeader);
  const find = (pattern: RegExp) => {
    const index = headers.findIndex((h) => pattern.test(h));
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

export type ReceivableRow = {
  rowNumber: number;
  counterparty: string;
  itemSubtype: string;
  amount: number | null;
  dueDate: IsoDate | null;
  paid: boolean;
};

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
  const rows: ReceivableRow[] = [];
  dataRows.forEach((row, i) => {
    if (normalizeHeader(row[c.itemType!.index]) !== RECEIVABLE) return;
    rows.push({
      rowNumber: firstDataRowNumber + i,
      counterparty: normalizeHeader(row[c.counterparty!.index]),
      itemSubtype: normalizeHeader(row[c.itemSubtype!.index]),
      amount: parseAmount(at(row, extra.amount)),
      dueDate: parseDate(at(row, extra.dueDate)),
      paid: parsePaid(at(row, extra.paid)),
    });
  });
  return { ok: true, rows };
}

export type AlertDefinition = {
  active: boolean;
  counterparty: string;
  itemSubtype: string;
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

export const DEFAULT_GRACE_DAYS = 5;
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

// Detects receivables that repeat for the same tenant and type: at least 3 with due dates, one per
// month, quarter or year (one missing occurrence is tolerated). Proposals are sorted by tenant.
export function proposeRecurring(rows: readonly ReceivableRow[]): Proposal[] {
  const groups = new Map<string, ReceivableRow[]>();
  for (const row of rows) {
    if (!row.dueDate || !row.counterparty) continue;
    const key = `${row.counterparty}\u0000${row.itemSubtype}`;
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
      itemSubtype: first.itemSubtype,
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
  return proposals.sort((a, b) => a.counterparty.localeCompare(b.counterparty, "cs") || a.itemSubtype.localeCompare(b.itemSubtype, "cs"));
}

export const DEFAULT_DUE_DAY = 15;

// Proposals for the alerts view: every recurring series, plus at least one proposal for each tenant
// that has neither a saved definition nor a recurring series. Such a fallback starts from the
// tenant's latest receivable (its type, amount and due day), or, without any, from the default type
// and due day; it is marked "low" so the owner checks it.
export function proposeAlerts(options: {
  rows: readonly ReceivableRow[];
  tenants: readonly string[];
  saved: readonly Pick<AlertDefinition, "counterparty" | "itemSubtype">[];
  defaultSubtype: string;
}): Proposal[] {
  const savedKeys = new Set(options.saved.map((d) => `${d.counterparty}\u0000${d.itemSubtype}`));
  const savedTenants = new Set(options.saved.map((d) => d.counterparty));
  const recurring = proposeRecurring(options.rows).filter((p) => !savedKeys.has(`${p.counterparty}\u0000${p.itemSubtype}`));
  const covered = new Set([...savedTenants, ...recurring.map((p) => p.counterparty)]);
  const tenants = [...new Set([...options.tenants, ...options.rows.map((r) => r.counterparty)])].filter((t) => t && !covered.has(t));

  const fallbacks = tenants.map((tenant): Proposal => {
    const own = options.rows.filter((r) => r.counterparty === tenant);
    const dated = own.filter((r) => r.dueDate !== null).sort((a, b) => a.dueDate!.localeCompare(b.dueDate!));
    const latest = dated.at(-1) ?? own.at(-1) ?? null;
    const subtype = mode(own.map((r) => r.itemSubtype).filter(Boolean)) ?? options.defaultSubtype;
    return {
      active: true,
      counterparty: tenant,
      itemSubtype: subtype,
      amount: latest?.amount ?? null,
      period: "monthly",
      dueDay: latest?.dueDate ? parts(latest.dueDate).day : DEFAULT_DUE_DAY,
      dueMonth: null,
      graceDays: DEFAULT_GRACE_DAYS,
      lastAlertedPeriod: "",
      note: "",
      occurrences: dated.length,
      firstDueDate: dated[0]?.dueDate ?? null,
      lastDueDate: latest?.dueDate ?? null,
      unpaidCount: own.filter((r) => !r.paid).length,
      confidence: "low",
    };
  });
  return [...recurring, ...fallbacks].sort((a, b) => a.counterparty.localeCompare(b.counterparty, "cs") || a.itemSubtype.localeCompare(b.itemSubtype, "cs"));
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
  // Overdue: either recorded and unpaid, or not recorded at all for the period.
  | { status: "overdue"; periodKey: string; dueDate: IsoDate; row: ReceivableRow | null; daysOverdue: number };

// Decides for one definition whether a receivable is overdue on `today`. It looks at the latest
// period whose deadline (due date + grace days) has passed: the current one, or the previous one
// when the current deadline is still ahead. So a deadline that falls into the next month is not
// missed. The receivable of a period is the tenant's row of the same type whose due date falls in
// that period.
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
  const inPeriod = rows.filter(
    (r) =>
      r.counterparty === definition.counterparty &&
      r.itemSubtype === definition.itemSubtype &&
      r.dueDate !== null &&
      periodKey(definition.period, r.dueDate) === key,
  );
  const unpaid = inPeriod.find((r) => !r.paid) ?? null;
  if (inPeriod.length > 0 && !unpaid) return { status: "paid", periodKey: key, dueDate, row: inPeriod[0]! };
  return { status: "overdue", periodKey: key, dueDate, row: unpaid, daysOverdue: daysBetween(dueDate, today) };
}

// Reads alert definitions from the "Upozornění" sheet's rows (below its header row).
export function readDefinitions(
  headerRow: readonly unknown[],
  dataRows: readonly (readonly unknown[])[],
): { ok: true; definitions: (AlertDefinition & { rowNumber: number })[] } | { ok: false; missingHeaders: string[] } {
  const lookup = findColumns(headerRow, ALERTS.headers);
  if (!lookup.ok) return lookup;
  const c = lookup.columns;
  const definitions: (AlertDefinition & { rowNumber: number })[] = [];
  dataRows.forEach((row, i) => {
    const counterparty = normalizeHeader(row[c.counterparty.index]);
    const period = periodFromText(row[c.period.index]);
    const dueDay = parseAmount(row[c.dueDay.index]);
    if (!counterparty || !period || dueDay === null) return;
    definitions.push({
      rowNumber: ALERTS.headerRowNumber + 1 + i,
      active: parsePaid(row[c.active.index]),
      counterparty,
      itemSubtype: normalizeHeader(row[c.itemSubtype.index]),
      amount: parseAmount(row[c.amount.index]),
      period,
      dueDay,
      dueMonth: parseAmount(row[c.dueMonth.index]),
      graceDays: parseAmount(row[c.graceDays.index]) ?? DEFAULT_GRACE_DAYS,
      lastAlertedPeriod: readPeriodKey(period, row[c.lastAlertedPeriod.index]),
      note: normalizeHeader(row[c.note.index]),
    });
  });
  return { ok: true, definitions };
}

// Sheets turns a typed "2026-04" into a date and "2026" into a number. Such values are read back as
// the period they stand for, so an alerted period is not alerted again.
function readPeriodKey(period: Period, value: unknown): string {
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

export const ALERT_HEADER_ROW = ALERT_COLUMN_ORDER.map((k) => ALERTS.headers[k]);
