// An in-memory stand-in for the parts of the Google Sheets API the app uses, so end-to-end tests
// run without a Google account. It keeps cells, named ranges and dropdowns per spreadsheet, and
// answers like Sheets: formatted or raw values, A1 ranges, appends below the table, inserting and
// deleting cells (named ranges grow, shrink and move with them), 401 without the test token and 400
// for a sheet that does not exist.
import type { Route } from "@playwright/test";

export const TEST_TOKEN = "e2e-token";

type CellValue = string | number | boolean;
// `shown`: how a date typed into a cell without a format is shown afterwards. Sheets gives the cell
// the format of what was typed: "2026-05-10" stays ISO, "10.05.2026" stays DD.MM.YYYY.
type Cell = { value: CellValue; format?: "date" | "number"; shown?: "iso" | "padded"; formula?: string };
type Rule = { condition: { type: string; values?: { userEnteredValue?: string }[] }; strict?: boolean };
type Grid = { r1: number; c1: number; r2: number; c2: number };

type CreateBody = {
  properties: { title: string };
  sheets: {
    properties: { sheetId?: number; title: string };
    data?: {
      rowData: {
        values: {
          userEnteredValue?: { numberValue?: number; stringValue?: string; boolValue?: boolean };
          userEnteredFormat?: { numberFormat?: { type: string } };
        }[];
      }[];
    }[];
  }[];
};

// A request as the app sends it; `path` after ".../v4/spreadsheets/", decoded.
export type SheetsRequest = { method: string; path: string; body: any };
// The request that gives cells their dropdowns, the second one of saving a row.
export const setsDropdowns = ({ body }: SheetsRequest): boolean => (body?.requests ?? []).some((r: Record<string, unknown>) => r.setDataValidation);

export type FakeSheet = { sheetId: number; title: string; cells: Map<string, Cell>; validations: Map<string, Rule> };
export type FakeSpreadsheet = { id: string; title: string; sheets: FakeSheet[]; namedRanges: Map<string, { sheet: string } & Grid> };

const key = (row: number, column: number) => `${row},${column}`;

function letterToColumn(letters: string): number {
  return [...letters.toUpperCase()].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0);
}

function columnToLetter(column: number): string {
  let s = "";
  for (let n = column; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
}

function serialToParts(serial: number) {
  const date = new Date(Date.UTC(1899, 11, 30) + serial * 86_400_000);
  return { y: date.getUTCFullYear(), m: date.getUTCMonth() + 1, d: date.getUTCDate() };
}

function partsToSerial(y: number, m: number, d: number) {
  return (Date.UTC(y, m - 1, d) - Date.UTC(1899, 11, 30)) / 86_400_000;
}

// How Sheets reads typed text with valueInputOption=USER_ENTERED (Czech locale).
function parseUserEntered(value: unknown): Cell {
  if (typeof value === "number" || typeof value === "boolean") return { value };
  const text = String(value ?? "").trim();
  const local = /^(\d{1,2})\.\s*(\d{1,2})\.\s*(\d{4})$/.exec(text);
  if (local) {
    const padded = /^\d{2}\.\d{2}\.\d{4}$/.test(text);
    return { value: partsToSerial(Number(local[3]), Number(local[2]), Number(local[1])), format: "date", ...(padded ? { shown: "padded" as const } : {}) };
  }
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (iso) return { value: partsToSerial(Number(iso[1]), Number(iso[2]), Number(iso[3])), format: "date", shown: "iso" };
  const number = text.replace(/[\s ]/g, "");
  if (/^-?\d+(,\d+)?$/.test(number) || /^-?\d+(\.\d+)?$/.test(number)) return { value: Number(number.replace(",", ".")) };
  return { value: String(value ?? "") };
}

function formatted(cell: Cell | undefined): CellValue {
  if (!cell) return "";
  if (cell.format === "date" && typeof cell.value === "number") {
    const { y, m, d } = serialToParts(cell.value);
    const pad = (n: number) => String(n).padStart(2, "0");
    if (cell.shown === "iso") return `${y}-${pad(m)}-${pad(d)}`;
    if (cell.shown === "padded") return `${pad(d)}.${pad(m)}.${y}`;
    return `${d}. ${m}. ${y}`;
  }
  if (cell.format === "number" && typeof cell.value === "number") {
    return cell.value.toLocaleString("cs-CZ", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).replace(/ /g, " ");
  }
  if (typeof cell.value === "boolean") return cell.value ? "TRUE" : "FALSE";
  return String(cell.value);
}

class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export class FakeSheets {
  readonly spreadsheets = new Map<string, FakeSpreadsheet>();
  // Set to make every call answer 401, like an expired token.
  expired = false;
  private failures: { matches: (request: SheetsRequest) => boolean; status: number; left: number; failed: number }[] = [];
  private nextId = 1;

  // Creates a spreadsheet from a spreadsheets.create body (as the app sends it).
  create(body: CreateBody): FakeSpreadsheet {
    const id = `e2e-spreadsheet-${this.nextId++}`;
    const spreadsheet: FakeSpreadsheet = { id, title: body.properties.title, sheets: [], namedRanges: new Map() };
    body.sheets.forEach((s, index) => {
      const sheet: FakeSheet = { sheetId: s.properties.sheetId ?? index, title: s.properties.title, cells: new Map(), validations: new Map() };
      (s.data?.[0]?.rowData ?? []).forEach((row, r) =>
        row.values.forEach((v, c) => {
          const entered = v.userEnteredValue ?? {};
          const value = entered.numberValue ?? entered.stringValue ?? entered.boolValue;
          if (value === undefined || value === "") return;
          const type = v.userEnteredFormat?.numberFormat?.type;
          sheet.cells.set(key(r + 1, c + 1), { value, format: type === "DATE" ? "date" : type === "NUMBER" ? "number" : undefined });
        }),
      );
      spreadsheet.sheets.push(sheet);
    });
    this.spreadsheets.set(id, spreadsheet);
    return spreadsheet;
  }

  batchUpdate(spreadsheet: FakeSpreadsheet, requests: Record<string, any>[]) {
    for (const request of requests) {
      if (request.addNamedRange) {
        const { name, range } = request.addNamedRange.namedRange;
        const sheet = this.sheetById(spreadsheet, range.sheetId);
        spreadsheet.namedRanges.set(name, { sheet: sheet.title, ...gridFrom(range) });
      } else if (request.setDataValidation) {
        const { range, rule } = request.setDataValidation;
        const sheet = this.sheetById(spreadsheet, range.sheetId);
        const grid = gridFrom(range);
        for (let r = grid.r1; r <= Math.min(grid.r2, grid.r1 + 600); r++) for (let c = grid.c1; c <= grid.c2; c++) sheet.validations.set(key(r, c), rule);
      } else if (request.deleteDimension) {
        const { sheetId, dimension, startIndex, endIndex } = request.deleteDimension.range;
        if (dimension !== "ROWS") throw new HttpError(400, "Only rows can be deleted in the fake");
        this.deleteRows(this.sheetById(spreadsheet, sheetId), startIndex + 1, endIndex - startIndex);
      } else if (request.insertRange || request.deleteRange) {
        const { range, shiftDimension } = request.insertRange ?? request.deleteRange;
        if (shiftDimension !== "ROWS") throw new HttpError(400, "Only ROWS shifts are supported in the fake");
        const sheet = this.sheetById(spreadsheet, range.sheetId);
        const grid = gridFrom(range);
        const count = grid.r2 - grid.r1 + 1;
        this.shiftCells(spreadsheet, sheet, grid, request.insertRange ? count : -count);
      } else if (request.updateNamedRange) {
        const { namedRange, fields } = request.updateNamedRange;
        if (fields !== "range") throw new HttpError(400, "Only the range of a named range can be updated in the fake");
        const name = [...spreadsheet.namedRanges.keys()].find((n) => n === namedRange.namedRangeId);
        if (!name) throw new HttpError(400, `No named range with id ${namedRange.namedRangeId}`);
        const sheet = this.sheetById(spreadsheet, namedRange.range.sheetId);
        spreadsheet.namedRanges.set(name, { sheet: sheet.title, ...gridFrom(namedRange.range) });
      } else if (request.addSheet) {
        const title = request.addSheet.properties.title;
        spreadsheet.sheets.push({ sheetId: 1000 + spreadsheet.sheets.length, title, cells: new Map(), validations: new Map() });
      } else {
        throw new HttpError(400, `Unsupported batchUpdate request: ${Object.keys(request).join(", ")}`);
      }
    }
  }

  // Deletes rows; cells and dropdowns below move up, like in Sheets.
  private deleteRows(sheet: FakeSheet, firstRow: number, count: number) {
    for (const map of [sheet.cells, sheet.validations] as Map<string, unknown>[]) {
      const moved = new Map<string, unknown>();
      for (const [k, v] of map) {
        const [r, c] = k.split(",").map(Number) as [number, number];
        if (r < firstRow) moved.set(k, v);
        else if (r >= firstRow + count) moved.set(key(r - count, c), v);
      }
      map.clear();
      for (const [k, v] of moved) map.set(k, v);
    }
  }

  // Inserts (`by` > 0) or deletes (`by` < 0) cells in the columns of `grid` from its first row on;
  // cells below move down or up in those columns only. Named ranges in those columns move along,
  // grow when cells are inserted inside them, and shrink when their cells are deleted, like Sheets.
  private shiftCells(spreadsheet: FakeSpreadsheet, sheet: FakeSheet, grid: Grid, by: number) {
    const inColumns = (c: number) => c >= grid.c1 && c <= grid.c2;
    for (const map of [sheet.cells, sheet.validations] as Map<string, unknown>[]) {
      const moved = new Map<string, unknown>();
      for (const [k, v] of map) {
        const [r, c] = k.split(",").map(Number) as [number, number];
        if (!inColumns(c) || r < grid.r1) moved.set(k, v);
        else if (by > 0) moved.set(key(r + by, c), v);
        else if (r >= grid.r1 - by) moved.set(key(r + by, c), v);
      }
      map.clear();
      for (const [k, v] of moved) map.set(k, v);
    }
    for (const [name, range] of spreadsheet.namedRanges) {
      if (range.sheet !== sheet.title || range.c2 < grid.c1 || range.c1 > grid.c2) continue;
      if (range.r1 >= grid.r1) {
        const r1 = by < 0 ? Math.max(grid.r1, range.r1 + by) : range.r1 + by;
        spreadsheet.namedRanges.set(name, { ...range, r1, r2: range.r2 + by });
      } else if (range.r2 >= grid.r1) {
        spreadsheet.namedRanges.set(name, { ...range, r2: by > 0 ? range.r2 + by : Math.max(grid.r1 - 1, range.r2 + by) });
      }
    }
  }

  // Values of a named range's cells, for assertions.
  namedRangeValues(spreadsheetId: string, name: string): CellValue[] {
    const spreadsheet = this.spreadsheets.get(spreadsheetId)!;
    const range = spreadsheet.namedRanges.get(name)!;
    const sheet = this.sheetByTitle(spreadsheet, range.sheet);
    return Array.from({ length: range.r2 - range.r1 + 1 }, (_, i) => sheet.cells.get(key(range.r1 + i, range.c1))?.value ?? "");
  }

  // Adds a sheet with values from row 1, for tests of sheets the app has no page for.
  addSheet(spreadsheetId: string, title: string, rows: CellValue[][]): FakeSheet {
    const spreadsheet = this.spreadsheets.get(spreadsheetId)!;
    const sheet: FakeSheet = { sheetId: 2000 + spreadsheet.sheets.length, title, cells: new Map(), validations: new Map() };
    rows.forEach((row, r) => row.forEach((value, c) => value !== "" && sheet.cells.set(key(r + 1, c + 1), { value })));
    spreadsheet.sheets.push(sheet);
    return sheet;
  }

  // Removes a sheet, for tests of a spreadsheet without one of the demo's sheets.
  removeSheet(spreadsheetId: string, title: string) {
    const spreadsheet = this.spreadsheets.get(spreadsheetId)!;
    spreadsheet.sheets = spreadsheet.sheets.filter((s) => s.title !== title);
  }

  // Sets raw values from a cell on, for tests that need a column the demo lacks.
  setValues(spreadsheetId: string, title: string, a1: string, values: CellValue[][]) {
    this.write(this.spreadsheets.get(spreadsheetId)!, `${quote(title)}!${a1}`, values, false);
  }

  // Puts a formula into a cell (its value stays as given), for tests of formula cells.
  setFormula(spreadsheetId: string, title: string, a1: string, formula: string, value: CellValue) {
    const spreadsheet = this.spreadsheets.get(spreadsheetId)!;
    const { sheet, grid } = this.resolve(spreadsheet, `${quote(title)}!${a1}`);
    sheet.cells.set(key(grid.r1, grid.c1), { value, formula });
  }

  private sheetById(spreadsheet: FakeSpreadsheet, sheetId: number): FakeSheet {
    const sheet = spreadsheet.sheets.find((s) => s.sheetId === sheetId);
    if (!sheet) throw new HttpError(400, `No sheet with id ${sheetId}`);
    return sheet;
  }

  // Resolves "'Sheet'!A3:ZZ", "Sheet!A1", "A1:B2" or a named range.
  resolve(spreadsheet: FakeSpreadsheet, range: string): { sheet: FakeSheet; grid: Grid } {
    const named = spreadsheet.namedRanges.get(range);
    if (named) return { sheet: this.sheetByTitle(spreadsheet, named.sheet), grid: named };
    const match = /^(?:'((?:[^']|'')+)'|([^!]+))?!?([A-Z]+)(\d+)?(?::([A-Z]+)(\d+)?)?$/.exec(range);
    if (!match) throw new HttpError(400, `Unable to parse range: ${range}`);
    const title = match[1]?.replace(/''/g, "'") ?? match[2] ?? spreadsheet.sheets[0].title;
    const sheet = this.sheetByTitle(spreadsheet, title);
    const c1 = letterToColumn(match[3]);
    const r1 = match[4] ? Number(match[4]) : 1;
    const c2 = match[5] ? letterToColumn(match[5]) : c1;
    const r2 = match[6] ? Number(match[6]) : match[5] ? Number.POSITIVE_INFINITY : r1;
    return { sheet, grid: { r1, c1, r2, c2 } };
  }

  private sheetByTitle(spreadsheet: FakeSpreadsheet, title: string): FakeSheet {
    const sheet = spreadsheet.sheets.find((s) => s.title === title);
    if (!sheet) throw new HttpError(400, `Unable to parse range: ${title}`);
    return sheet;
  }

  // Values of a range, with trailing empty rows and cells removed, like Sheets.
  read(spreadsheet: FakeSpreadsheet, range: string, raw: boolean, formulas = false): { range: string; values: CellValue[][] } {
    const { sheet, grid } = this.resolve(spreadsheet, range);
    const used = [...sheet.cells.keys()].map((k) => k.split(",").map(Number) as [number, number]);
    const lastRow = Math.min(grid.r2, Math.max(grid.r1, ...used.map(([r]) => r)));
    const lastColumn = Math.min(grid.c2, Math.max(grid.c1, ...used.map(([, c]) => c)));
    const values: CellValue[][] = [];
    for (let r = grid.r1; r <= lastRow; r++) {
      const row: CellValue[] = [];
      for (let c = grid.c1; c <= lastColumn; c++) {
        const cell = sheet.cells.get(key(r, c));
        row.push(formulas && cell?.formula ? cell.formula : raw ? (cell?.value ?? "") : formatted(cell));
      }
      while (row.length > 0 && row[row.length - 1] === "") row.pop();
      values.push(row);
    }
    while (values.length > 0 && values[values.length - 1].length === 0) values.pop();
    const address = `${quote(sheet.title)}!${columnToLetter(grid.c1)}${grid.r1}:${columnToLetter(lastColumn)}${Math.max(grid.r1, grid.r1 + values.length - 1)}`;
    return { range: address, values };
  }

  write(spreadsheet: FakeSpreadsheet, range: string, values: unknown[][], userEntered: boolean) {
    const { sheet, grid } = this.resolve(spreadsheet, range);
    values.forEach((row, r) =>
      row.forEach((v, c) => {
        const cell = userEntered ? parseUserEntered(v) : { value: v as CellValue };
        if (cell.value === "") sheet.cells.delete(key(grid.r1 + r, grid.c1 + c));
        else sheet.cells.set(key(grid.r1 + r, grid.c1 + c), cell);
      }),
    );
  }

  // Appends below the last used row at or after the range's first row.
  append(spreadsheet: FakeSpreadsheet, range: string, values: unknown[][], userEntered: boolean): string {
    const { sheet, grid } = this.resolve(spreadsheet, range);
    const usedRows = [...sheet.cells.keys()].map((k) => Number(k.split(",")[0])).filter((r) => r >= grid.r1);
    const row = Math.max(grid.r1, ...usedRows) + 1;
    this.write(spreadsheet, `${quote(sheet.title)}!A${row}`, values, userEntered);
    return `${quote(sheet.title)}!A${row}:${columnToLetter(values[0].length)}${row}`;
  }

  // Raw values of a sheet's row, for assertions.
  row(spreadsheetId: string, title: string, rowNumber: number): CellValue[] {
    const spreadsheet = this.spreadsheets.get(spreadsheetId)!;
    return this.read(spreadsheet, `${quote(title)}!A${rowNumber}:ZZ${rowNumber}`, true).values[0] ?? [];
  }

  // A row's values as the sheet shows them (formatted).
  shownRow(spreadsheetId: string, title: string, rowNumber: number): CellValue[] {
    const spreadsheet = this.spreadsheets.get(spreadsheetId)!;
    return this.read(spreadsheet, `${quote(title)}!A${rowNumber}:ZZ${rowNumber}`, false).values[0] ?? [];
  }

  // Puts one value into a cell, as the owner typing into the sheet.
  setCell(spreadsheetId: string, title: string, rowNumber: number, columnNumber: number, value: string) {
    const spreadsheet = this.spreadsheets.get(spreadsheetId)!;
    this.write(spreadsheet, `${quote(title)}!${columnToLetter(columnNumber)}${rowNumber}`, [[value]], false);
  }

  validation(spreadsheetId: string, title: string, a1: string): string | null {
    const spreadsheet = this.spreadsheets.get(spreadsheetId)!;
    const { sheet, grid } = this.resolve(spreadsheet, `${quote(title)}!${a1}`);
    const rule = sheet.validations.get(key(grid.r1, grid.c1));
    return rule ? `${rule.condition.type} ${(rule.condition.values ?? []).map((v) => v.userEnteredValue).join(",")}` : null;
  }

  // Refuses the requests that match, before anything is read or written: all of them, or the first
  // `times`. So a save can be tested when its second or third request fails. `failed` counts them.
  fail(matches: (request: SheetsRequest) => boolean, { status = 503, times = Infinity } = {}) {
    const failure = { matches, status, left: times, failed: 0 };
    this.failures.push(failure);
    return { failed: () => failure.failed, stop: () => (failure.left = 0) };
  }

  // Handles one intercepted request to sheets.googleapis.com.
  async handle(route: Route) {
    const request = route.request();
    try {
      if (this.expired || request.headers().authorization !== `Bearer ${TEST_TOKEN}`)
        throw new HttpError(401, "Request had invalid authentication credentials.");
      const url = new URL(request.url());
      const path = decodeURIComponent(url.pathname).replace(/^\/v4\/spreadsheets\/?/, "");
      const method = request.method();
      const body = request.postData() ? JSON.parse(request.postData()!) : undefined;
      const failure = this.failures.find((f) => f.left > 0 && f.matches({ method, path, body }));
      if (failure) {
        failure.left--;
        failure.failed++;
        throw new HttpError(failure.status, "Refused by the test");
      }
      const respond = (json: unknown) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(json) });

      if (method === "POST" && path === "") {
        const created = this.create(body);
        return respond({ spreadsheetId: created.id, properties: { title: created.title } });
      }
      const [id, rest = ""] = splitOnce(path, "/");
      const [spreadsheetId, action] = splitOnce(id, ":");
      const spreadsheet = this.spreadsheets.get(spreadsheetId);
      if (!spreadsheet) throw new HttpError(404, "Requested entity was not found.");

      if (method === "POST" && action === "batchUpdate") {
        this.batchUpdate(spreadsheet, body.requests);
        return respond({ spreadsheetId, replies: [] });
      }
      if (method === "GET" && rest === "" && !action) {
        const ranges = url.searchParams.getAll("ranges");
        if (ranges.length === 0) {
          // Like Sheets, the start indexes that are 0 are left out.
          const namedRanges = [...spreadsheet.namedRanges].map(([name, r]) => ({
            namedRangeId: name,
            name,
            range: {
              sheetId: this.sheetByTitle(spreadsheet, r.sheet).sheetId,
              ...(r.r1 > 1 ? { startRowIndex: r.r1 - 1 } : {}),
              endRowIndex: r.r2,
              ...(r.c1 > 1 ? { startColumnIndex: r.c1 - 1 } : {}),
              endColumnIndex: r.c2,
            },
          }));
          return respond({
            properties: { title: spreadsheet.title },
            sheets: spreadsheet.sheets.map((s) => ({ properties: { sheetId: s.sheetId, title: s.title } })),
            namedRanges,
          });
        }
        const { sheet, grid } = this.resolve(spreadsheet, ranges[0]);
        const values = [];
        for (let c = 1; c <= Math.min(grid.c2, 60); c++) {
          const rule = sheet.validations.get(key(grid.r1, c));
          values.push(rule ? { dataValidation: rule } : {});
        }
        return respond({ sheets: [{ properties: { sheetId: sheet.sheetId, title: sheet.title }, data: [{ rowData: [{ values }] }] }] });
      }
      if (method === "POST" && rest === "values:batchUpdate") {
        const userEntered = body.valueInputOption === "USER_ENTERED";
        for (const item of body.data) this.write(spreadsheet, item.range, item.values, userEntered);
        return respond({ totalUpdatedCells: body.data.length });
      }
      if (method === "GET" && rest === "values:batchGet") {
        const valueRanges = url.searchParams.getAll("ranges").map((r) => this.read(spreadsheet, r, false));
        return respond({ valueRanges });
      }
      if (rest.startsWith("values/")) {
        const target = rest.slice("values/".length);
        const valuesAction = target.endsWith(":append") ? "append" : undefined;
        const range = valuesAction ? target.slice(0, -":append".length) : target;
        const userEntered = url.searchParams.get("valueInputOption") === "USER_ENTERED";
        if (method === "GET") {
          const render = url.searchParams.get("valueRenderOption");
          return respond(this.read(spreadsheet, range, render === "UNFORMATTED_VALUE", render === "FORMULA"));
        }
        if (method === "POST" && valuesAction === "append") {
          return respond({ updates: { updatedRange: this.append(spreadsheet, range, body.values, userEntered) } });
        }
        if (method === "PUT") {
          this.write(spreadsheet, range, body.values, userEntered);
          return respond({ updatedRange: range });
        }
      }
      throw new HttpError(400, `Unsupported request: ${method} ${url.pathname}`);
    } catch (e) {
      const status = e instanceof HttpError ? e.status : 500;
      return route.fulfill({ status, contentType: "application/json", body: JSON.stringify({ error: { code: status, message: (e as Error).message } }) });
    }
  }
}

function gridFrom(range: { startRowIndex: number; endRowIndex: number; startColumnIndex: number; endColumnIndex: number }): Grid {
  return { r1: range.startRowIndex + 1, r2: range.endRowIndex, c1: range.startColumnIndex + 1, c2: range.endColumnIndex };
}

function quote(title: string): string {
  return `'${title.replace(/'/g, "''")}'`;
}

function splitOnce(text: string, separator: string): [string, string | undefined] {
  const index = text.indexOf(separator);
  return index === -1 ? [text, undefined] : [text.slice(0, index), text.slice(index + 1)];
}
