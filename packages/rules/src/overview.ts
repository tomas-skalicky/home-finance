// What needs the owner's attention today (SCN-OVERVIEW), for the app's start page. Pure functions over
// what the other rules read, so the page says the same as the pages it links to.
import { type AlertDefinition, type ReceivableRow, checkOverdue } from "./alerts";
import { type IsoDate, daysBetween } from "./dates";
import { type RecordedItem, type SavedTemplate, type TemplateSchedule, alertDefinitions, orderTemplates } from "./templates";

export type OpenReceivable =
  // A row that is past its due date, or partly paid. `daysOverdue` is null before the due date, or without one.
  | { kind: "recorded"; row: ReceivableRow; dueDate: IsoDate | null; daysOverdue: number | null }
  // An alerted item whose receivable for a period past its deadline is not in the sheet.
  | { kind: "missing"; item: AlertDefinition; periodKey: string; dueDate: IsoDate; daysOverdue: number };

// The unpaid receivables past their due date and the partly paid ones, the oldest first. Every such
// row counts, with or without an alert, and also one the daily check has alerted already: it still
// waits for its payment. Only receivables: `rows` are what readReceivables returns.
export function openReceivables(rows: readonly ReceivableRow[], templates: readonly SavedTemplate[], today: IsoDate): OpenReceivable[] {
  const recorded = rows.flatMap((row): OpenReceivable[] => {
    const overdue = row.dueDate !== null && row.dueDate < today;
    if (row.paid || (!overdue && row.remaining === undefined)) return [];
    return [{ kind: "recorded", row, dueDate: row.dueDate, daysOverdue: overdue ? daysBetween(row.dueDate!, today) : null }];
  });
  const missing = alertDefinitions(templates).flatMap((item): OpenReceivable[] => {
    const check = checkOverdue({ ...item, lastAlertedPeriod: "" }, rows, today);
    if (check.status !== "overdue" || check.row !== null) return [];
    return [{ kind: "missing", item, periodKey: check.periodKey, dueDate: check.dueDate, daysOverdue: check.daysOverdue }];
  });
  // Without a due date last.
  return [...recorded, ...missing].sort((a, b) => (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999"));
}

// The active templates whose next period without a row is due to be entered, in the order of
// "Opakované položky".
export function templatesToRecord<T extends SavedTemplate>(templates: readonly T[], items: readonly RecordedItem[], today: IsoDate): TemplateSchedule<T>[] {
  return orderTemplates(templates, items, today).filter((s) => s.template.active && s.next.entryDate <= today);
}
