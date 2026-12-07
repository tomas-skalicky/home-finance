// Runs the Apps Script files in a sandbox with fake SpreadsheetApp objects, so the onEdit behaviour
// can be tested without a real spreadsheet. Records what the scripts do to cells.
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { createContext, runInContext } from "node:vm";

const APPS_SCRIPT_DIR = join(import.meta.dirname, "..", "..", "apps-script");
// Same order as Apps Script's global scope needs: the rules bundle first, the router last.
const FILES = [
  "generated-rules.js",
  "on-edit-utils.js",
  "prijmy-a-vydavky.js",
  "pohladavky-a-zavazky.js",
  "on-edit-router.js",
  "overdue-alerts.js",
  "recurring-items.js",
];

// Loads all Apps Script files into a new sandbox with the given globals (fake Apps Script services).
// The host's Date is shared, so dates from fake sheets are real Dates inside the scripts too.
export function loadAppsScript(globals: Record<string, unknown>) {
  const context = createContext({ Logger: { log: () => {} }, Date, ...globals });
  for (const file of FILES) {
    const path = join(APPS_SCRIPT_DIR, file);
    if (existsSync(path)) runInContext(readFileSync(path, "utf8"), context, { filename: file });
  }
  return context;
}

export type SheetSpec = { name: string; rows: Record<number, unknown[]> };

function letter(column: number): string {
  let result = "";
  for (let n = column; n > 0; n = Math.floor((n - 1) / 26)) result = String.fromCharCode(65 + ((n - 1) % 26)) + result;
  return result;
}

export function runEdit(options: {
  sheets: SheetSpec[];
  namedRanges: string[];
  edit: { sheet: string; row: number; column: number; value: unknown; numRows?: number; numColumns?: number };
}): string[] {
  const operations: string[] = [];
  const grids = new Map(options.sheets.map((s) => [s.name, structuredClone(s.rows)]));

  const makeSheet = (name: string) => {
    const grid = grids.get(name)!;
    const cell = (row: number, column: number) => (grid[row] ?? [])[column - 1] ?? "";
    const range = (row: number, column: number, numRows = 1, numColumns = 1) => ({
      a1: `${letter(column)}${row}`,
      getNumRows: () => numRows,
      getNumColumns: () => numColumns,
      getRow: () => row,
      getColumn: () => column,
      getSheet: () => sheet,
      getValue: () => cell(row, column),
      getValues: () => Array.from({ length: numRows }, (_, r) => Array.from({ length: numColumns }, (_, c) => cell(row + r, column + c))),
      setDataValidation: (rule: { target: string }) => operations.push(`${letter(column)}${row} list ${rule.target}`),
      clearContent: () => operations.push(`${letter(column)}${row} clear`),
    });
    const sheet = {
      getName: () => name,
      getLastColumn: () => Math.max(0, ...Object.values(grid).map((r) => r.length)),
      getRange: (a: number | string, b?: number, c?: number, d?: number) => (typeof a === "string" ? { ...range(1, 1), a1: a } : range(a, b!, c, d)),
    };
    return sheet;
  };

  const source = {
    getRangeByName: (rangeName: string) => (options.namedRanges.includes(rangeName) ? { rangeName } : null),
  };

  const validationBuilder = () => {
    let target = "";
    const builder = {
      requireValueInRange: (r: { rangeName?: string; a1?: string }) => ((target = r.rangeName ?? r.a1 ?? "?"), builder),
      setAllowInvalid: () => builder,
      build: () => ({ target }),
    };
    return builder;
  };

  const context = loadAppsScript({ SpreadsheetApp: { newDataValidation: validationBuilder } });

  const { sheet: sheetName, row, column, value, numRows = 1, numColumns = 1 } = options.edit;
  const sheet = makeSheet(sheetName);
  (grids.get(sheetName)![row] ??= [])[column - 1] = value;
  context.__event = { source, range: sheet.getRange(row, column, numRows, numColumns) };
  runInContext("onEdit(__event)", context);
  return operations;
}
