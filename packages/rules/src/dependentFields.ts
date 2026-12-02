// What happens to the other columns of a row when one of its dropdowns changes. Apps Script
// applies this to the sheet (onEdit), and the app applies it to its form, so both behave the same.

import { INCOME_EXPENSES, type IncomeExpensesKey, RECEIVABLES_PAYABLES, type ReceivablesPayablesKey } from "./sheets";

// A dependent column is cleared and then either offered the values of a named range, or blocked
// (no value allowed) until the column it depends on is filled in.
export type DependentChange<K extends string> =
  | { columnKey: K; kind: "range"; rangeName: string }
  | { columnKey: K; kind: "blocked" }
  // The new value has no list configured: the column is left as it is (Apps Script logs this).
  | { columnKey: K; kind: "unknown"; value: string };

function isEmpty(value: unknown): boolean {
  return value === null || value === undefined || String(value).trim() === "";
}

function lookup(table: Readonly<Record<string, string>>, value: unknown): string | null {
  return Object.prototype.hasOwnProperty.call(table, String(value)) ? (table[String(value)] ?? null) : null;
}

// Changes for "Příjmy a výdaje" when column `edited` gets `value`. Empty values change nothing.
export function incomeExpensesChanges(edited: IncomeExpensesKey, value: unknown): DependentChange<IncomeExpensesKey>[] {
  if (isEmpty(value)) return [];
  const text = String(value);
  if (edited === "documentType") {
    const rangeName = lookup(INCOME_EXPENSES.taxCategoryRangeByDocumentType, text);
    return [
      rangeName
        ? { columnKey: "taxCategoryCode", kind: "range", rangeName }
        : { columnKey: "taxCategoryCode", kind: "unknown", value: text },
      // Until a tax category code is chosen, no transaction type can be entered.
      { columnKey: "transactionType", kind: "blocked" },
    ];
  }
  if (edited === "taxCategoryCode") {
    const rangeName = lookup(INCOME_EXPENSES.transactionTypeRangeByTaxCategoryCode, text);
    return [
      rangeName
        ? { columnKey: "transactionType", kind: "range", rangeName }
        : { columnKey: "transactionType", kind: "unknown", value: text },
    ];
  }
  return [];
}

// Changes for "Pohledávky a závazky" when column `edited` gets `value`.
export function receivablesPayablesChanges(
  edited: ReceivablesPayablesKey,
  value: unknown,
): DependentChange<ReceivablesPayablesKey>[] {
  if (edited !== "itemType" || isEmpty(value)) return [];
  const text = String(value);
  return RECEIVABLES_PAYABLES.dependentColumns.map(({ columnKey, rangeNameByItemType }) => {
    const rangeName = lookup(rangeNameByItemType, text);
    return rangeName
      ? { columnKey, kind: "range" as const, rangeName }
      : { columnKey, kind: "unknown" as const, value: text };
  });
}

// The sheets with dependent dropdowns, and the column that starts each chain.
export const DEPENDENT_SHEETS = {
  incomeExpenses: { definition: INCOME_EXPENSES, rootKey: "documentType", changes: incomeExpensesChanges },
  receivablesPayables: { definition: RECEIVABLES_PAYABLES, rootKey: "itemType", changes: receivablesPayablesChanges },
} as const;

export type DependentSheet = keyof typeof DEPENDENT_SHEETS;

// The dropdown each dependent column of a finished row should have, given the values chosen in it.
// Applies the chain in order (root first), the same way edits in the sheet would. A column without
// a list in the result keeps no dropdown.
export function finalDependentRanges(
  changesFor: (key: string, value: unknown) => DependentChange<string>[],
  rootKey: string,
  values: Readonly<Record<string, string>>,
): Record<string, string> {
  const ranges: Record<string, string> = {};
  const queue = [rootKey];
  const seen = new Set<string>();
  while (queue.length > 0) {
    const key = queue.shift()!;
    if (seen.has(key)) continue;
    seen.add(key);
    for (const change of changesFor(key, values[key] ?? "")) {
      if (change.kind === "range") ranges[change.columnKey] = change.rangeName;
      else delete ranges[change.columnKey];
      queue.push(change.columnKey);
    }
  }
  return ranges;
}
