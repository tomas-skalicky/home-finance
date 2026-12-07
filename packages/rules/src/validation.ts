// Checks existing rows of a sheet against the same rules the dropdowns enforce: each dependent
// value must be one of the values its column allows for the values before it in the chain. For
// receivables, the due date and amount (when those columns exist) must be a date and a number.
// The app shows the result next to each list.
import { detectExtraColumns } from "./alerts";
import { type Column, findColumns, findOptionalColumn, normalizeHeader } from "./columns";
import { parseAmount, parseDate } from "./dates";
import { DEPENDENT_SHEETS, type DependentChange, type DependentSheet } from "./dependentFields";
import { DUE_DATE_EXCEPTIONS } from "./sheets";

export type RowIssue =
  // A dropdown value the column does not allow (given the values before it).
  | { kind: "not-allowed"; columnKey: string; header: string; value: string; allowed: string[] }
  // A dependent value filled in while the value it depends on is empty.
  | { kind: "missing-parent"; columnKey: string; header: string; value: string; parentHeader: string }
  // A required dropdown left empty while the values before it are filled in.
  | { kind: "missing"; columnKey: string; header: string }
  // `documentNumber` is "" without one; only a row with one can be approved as an exception.
  | { kind: "not-a-date"; header: string; value: string; documentNumber: string }
  | { kind: "not-a-number"; header: string; value: string };

export type DueDateException = { documentNumber: string; dueDate: string };

// The exceptions in the rows of their sheet, header row first.
export function readDueDateExceptions(values: readonly (readonly unknown[])[]): DueDateException[] {
  const lookup = findColumns(values[0] ?? [], DUE_DATE_EXCEPTIONS.headers);
  if (!lookup.ok) return [];
  const { documentNumber, dueDate } = lookup.columns;
  return values
    .slice(1)
    .map((row) => ({ documentNumber: normalizeHeader(row[documentNumber.index]), dueDate: normalizeHeader(row[dueDate.index]) }))
    .filter((e) => e.documentNumber !== "" && e.dueDate !== "");
}

export type RowValidation = { rowNumber: number; issues: RowIssue[] };

// Every named range the dependent dropdowns of a sheet use, plus the root list if it is a range.
export function namedRangesFor(sheet: DependentSheet): string[] {
  const { definition } = DEPENDENT_SHEETS[sheet];
  const names =
    "taxCategoryRangeByDocumentType" in definition
      ? [...Object.values(definition.taxCategoryRangeByDocumentType), ...Object.values(definition.transactionTypeRangeByTaxCategoryCode)]
      : definition.dependentColumns.flatMap((c) => Object.values(c.rangeNameByItemType));
  return [...new Set(names)];
}

const isEmpty = (v: unknown) => normalizeHeader(v) === "";

// Validates data rows (below the header row). `lists` maps named ranges to their values;
// `rootValues` are the values the first dropdown allows (null: not checked).
export function validateRows(
  sheet: DependentSheet,
  headerRow: readonly unknown[],
  dataRows: readonly (readonly unknown[])[],
  lists: ReadonlyMap<string, readonly string[]>,
  rootValues: readonly string[] | null,
  firstDataRowNumber: number,
  exceptions: readonly DueDateException[] = [],
): { ok: true; rows: RowValidation[] } | { ok: false; missingHeaders: string[] } {
  const { definition, rootKey } = DEPENDENT_SHEETS[sheet];
  const changesFor = DEPENDENT_SHEETS[sheet].changes as (key: string, value: unknown) => DependentChange<string>[];
  const headers = definition.headers as Readonly<Record<string, string>>;
  const lookup = findColumns(headerRow, headers);
  if (!lookup.ok) return lookup;
  const columns: Record<string, Column> = lookup.columns;
  const extra = sheet === "receivablesPayables" ? detectExtraColumns(headerRow) : null;

  const numberColumn = findOptionalColumn(headerRow, DUE_DATE_EXCEPTIONS.headers.documentNumber);

  const rows = dataRows.map((row, i): RowValidation => {
    const issues: RowIssue[] = [];
    const value = (key: string) => normalizeHeader(row[columns[key]!.index]);
    const root = value(rootKey);
    if (root !== "" && rootValues && !rootValues.includes(root)) {
      issues.push({ kind: "not-allowed", columnKey: rootKey, header: headers[rootKey]!, value: root, allowed: [...rootValues] });
    }
    // Walk the chain from the root: each change says which list a dependent column must use.
    const queue: string[] = [rootKey];
    const seen = new Set<string>();
    const checked = new Set<string>([rootKey]);
    while (queue.length > 0) {
      const parent = queue.shift()!;
      if (seen.has(parent)) continue;
      seen.add(parent);
      const parentValue = value(parent);
      for (const change of changesFor(parent, parentValue)) {
        const child = change.columnKey;
        checked.add(child);
        const childValue = value(child);
        if (change.kind === "range") {
          const allowed = lists.get(change.rangeName);
          if (childValue === "") issues.push({ kind: "missing", columnKey: child, header: headers[child]! });
          else if (allowed && !allowed.includes(childValue)) {
            issues.push({ kind: "not-allowed", columnKey: child, header: headers[child]!, value: childValue, allowed: [...allowed] });
          }
        }
        queue.push(child);
      }
    }
    // Dependent values whose parent is empty.
    if (root === "") {
      for (const key of Object.keys(headers)) {
        if (key !== rootKey && !isEmpty(row[columns[key]!.index])) {
          issues.push({ kind: "missing-parent", columnKey: key, header: headers[key]!, value: value(key), parentHeader: headers[rootKey]! });
        }
      }
    }
    if (extra) {
      const at = (index: number | null) => (index === null ? null : row[index]);
      const due = at(extra.dueDate);
      if (extra.dueDate !== null && !isEmpty(due) && parseDate(due) === null) {
        const text = normalizeHeader(due);
        const documentNumber = numberColumn === null ? "" : normalizeHeader(row[numberColumn]);
        if (!exceptions.some((e) => e.documentNumber === documentNumber && e.dueDate === text)) {
          issues.push({ kind: "not-a-date", header: normalizeHeader(headerRow[extra.dueDate]), value: text, documentNumber });
        }
      }
      const amount = at(extra.amount);
      if (extra.amount !== null && !isEmpty(amount) && parseAmount(amount) === null) {
        issues.push({ kind: "not-a-number", header: normalizeHeader(headerRow[extra.amount]), value: normalizeHeader(amount) });
      }
    }
    return { rowNumber: firstDataRowNumber + i, issues };
  });
  return { ok: true, rows };
}
