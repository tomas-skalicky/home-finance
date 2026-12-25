// Sheets API calls. Only the access token is sent; it already identifies the client and the project.
// Nothing is cached: every call reads the current data (see ADR-0001).
import { AppError, SheetsApiError } from "../errors";

const BASE_URL = "https://sheets.googleapis.com/v4/spreadsheets";

export { SheetsApiError };

// Pauses before a read is tried again (SCN-ERRORS): an exhausted quota or a short outage often passes
// within seconds.
const RETRY_PAUSES_MS = [500, 1000, 2000];
const passes = (e: unknown) => (e instanceof SheetsApiError ? e.status === 429 || e.status >= 500 : e instanceof AppError && e.code === "offline");

// A read, tried again when the error may pass. Writes never are: one whose answer got lost would be
// done twice.
async function getJson<T>(accessToken: string, url: string): Promise<T> {
  for (const pause of RETRY_PAUSES_MS) {
    try {
      return await requestJson<T>(accessToken, url);
    } catch (e) {
      if (!passes(e)) throw e;
      await new Promise((resolve) => setTimeout(resolve, pause));
    }
  }
  return requestJson<T>(accessToken, url);
}

// Sends the request; without an answer it is not known whether a write reached Google.
async function send(url: string, init: RequestInit): Promise<Response> {
  try {
    return await fetch(url, init);
  } catch (e) {
    const unsure = init.method !== "GET" && navigator.onLine !== false;
    throw new AppError(unsure ? "unsureWrite" : "offline", e instanceof Error ? e.message : String(e));
  }
}

async function requestJson<T>(accessToken: string, url: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const method = init.method ?? "GET";
  const response = await send(url, {
    method,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(init.body === undefined ? {} : { "Content-Type": "application/json" }),
    },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { error?: { message?: string } } | null;
    throw new SheetsApiError(response.status, `Sheets API ${response.status}: ${body?.error?.message ?? response.statusText}`, method !== "GET");
  }
  return (await response.json()) as T;
}

export type SpreadsheetSummary = {
  title: string;
  sheetTitles: string[];
};

export async function getSpreadsheetSummary(accessToken: string, spreadsheetId: string): Promise<SpreadsheetSummary> {
  const data = await getJson<{
    properties: { title: string };
    sheets?: { properties: { title: string } }[];
  }>(accessToken, `${BASE_URL}/${encodeURIComponent(spreadsheetId)}?fields=properties.title,sheets.properties.title`);
  return {
    title: data.properties.title,
    sheetTitles: (data.sheets ?? []).map((sheet) => sheet.properties.title),
  };
}

// A1 notation with the sheet name quoted, so names with spaces or apostrophes work.
export function a1Range(sheetTitle: string, cells: string): string {
  return `'${sheetTitle.replaceAll("'", "''")}'!${cells}`;
}

export async function getValues(accessToken: string, spreadsheetId: string, range: string): Promise<string[][]> {
  const data = await getJson<{ values?: string[][] }>(accessToken, `${BASE_URL}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(range)}`);
  return data.values ?? [];
}

// Values as stored: numbers as numbers and dates as Sheets serial numbers, not as formatted text.
// Also returns the range's address, e.g. "Seznamy!J2:J9".
export async function getRawValues(
  accessToken: string,
  spreadsheetId: string,
  range: string,
): Promise<{ range: string; values: (string | number | boolean)[][] }> {
  const query = new URLSearchParams({ valueRenderOption: "UNFORMATTED_VALUE", dateTimeRenderOption: "SERIAL_NUMBER" });
  const data = await getJson<{ range?: string; values?: (string | number | boolean)[][] }>(
    accessToken,
    `${BASE_URL}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(range)}?${query}`,
  );
  return { range: data.range ?? "", values: data.values ?? [] };
}

// Writes values to a range as stored values (no parsing), e.g. a header row.
export async function setValues(accessToken: string, spreadsheetId: string, range: string, values: unknown[][]): Promise<void> {
  const query = new URLSearchParams({ valueInputOption: "RAW" });
  await requestJson(accessToken, `${BASE_URL}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(range)}?${query}`, {
    method: "PUT",
    body: { values },
  });
}

// Titles of the spreadsheet's sheets.
export async function getSheetTitles(accessToken: string, spreadsheetId: string): Promise<string[]> {
  return (await getSpreadsheetSummary(accessToken, spreadsheetId)).sheetTitles;
}

// Creates a spreadsheet. With the drive.file scope the app keeps access to files it created.
export async function createSpreadsheet(accessToken: string, body: unknown): Promise<{ spreadsheetId: string; properties: { title: string } }> {
  return requestJson(accessToken, BASE_URL, { method: "POST", body });
}

export async function batchUpdate(accessToken: string, spreadsheetId: string, requests: unknown[]): Promise<void> {
  await requestJson(accessToken, `${BASE_URL}/${encodeURIComponent(spreadsheetId)}:batchUpdate`, {
    method: "POST",
    body: { requests },
  });
}

type DataValidation = {
  condition?: { type?: string; values?: { userEnteredValue?: string }[] };
};

export type SheetInfo = {
  sheetId: number;
  // Validation rule of each column in the given row, by 0-based column index.
  validations: (DataValidation | null)[];
};

// The sheet's ID and the data validation of each cell in one row.
export async function getSheetInfo(accessToken: string, spreadsheetId: string, sheetTitle: string, rowNumber: number): Promise<SheetInfo> {
  const query = new URLSearchParams({
    ranges: a1Range(sheetTitle, `A${rowNumber}:ZZ${rowNumber}`),
    fields: "sheets(properties(sheetId,title),data(rowData(values(dataValidation))))",
  });
  const data = await getJson<{
    sheets?: { properties: { sheetId: number; title: string }; data?: { rowData?: { values?: { dataValidation?: DataValidation }[] }[] }[] }[];
  }>(accessToken, `${BASE_URL}/${encodeURIComponent(spreadsheetId)}?${query}`);
  const sheet = data.sheets?.find((s) => s.properties.title === sheetTitle) ?? data.sheets?.[0];
  if (!sheet) throw new Error(`Sheet "${sheetTitle}" not found`);
  const cells = sheet.data?.[0]?.rowData?.[0]?.values ?? [];
  return { sheetId: sheet.properties.sheetId, validations: cells.map((c) => c.dataValidation ?? null) };
}

// Values of several ranges (A1 notation or named ranges), each flattened to a list of non-empty strings.
export async function getRangeLists(accessToken: string, spreadsheetId: string, ranges: string[]): Promise<string[][]> {
  if (ranges.length === 0) return [];
  const query = new URLSearchParams();
  for (const range of ranges) query.append("ranges", range);
  const data = await getJson<{ valueRanges?: { values?: string[][] }[] }>(
    accessToken,
    `${BASE_URL}/${encodeURIComponent(spreadsheetId)}/values:batchGet?${query}`,
  );
  return ranges.map((_, i) =>
    (data.valueRanges?.[i]?.values ?? [])
      .flat()
      .map((v) => String(v).trim())
      .filter((v) => v !== ""),
  );
}

// Writes one row below the last row of the table that starts at the header row. Values are
// interpreted as if typed into the sheet (dates, numbers). Returns the 1-based row number written.
export async function appendRow(
  accessToken: string,
  spreadsheetId: string,
  sheetTitle: string,
  headerRowNumber: number,
  values: (string | number)[],
  // "RAW" stores values as given, e.g. text that Sheets would otherwise read as a date.
  valueInputOption: "USER_ENTERED" | "RAW" = "USER_ENTERED",
): Promise<number> {
  const range = a1Range(sheetTitle, `A${headerRowNumber}`);
  const query = new URLSearchParams({ valueInputOption, insertDataOption: "OVERWRITE" });
  const data = await requestJson<{ updates?: { updatedRange?: string } }>(
    accessToken,
    `${BASE_URL}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(range)}:append?${query}`,
    { method: "POST", body: { values: [values] } },
  );
  const match = /![A-Z]+(\d+)/.exec(data.updates?.updatedRange ?? "");
  if (!match) throw new Error("Sheets did not report which row was written");
  return Number(match[1]);
}

// The list of allowed values a validation rule offers: inline values, or the range it points to.
export function validationSource(rule: DataValidation | null): { kind: "list"; values: string[] } | { kind: "range"; range: string } | null {
  const condition = rule?.condition;
  if (!condition) return null;
  const values = (condition.values ?? []).map((v) => v.userEnteredValue ?? "");
  if (condition.type === "ONE_OF_LIST") return { kind: "list", values: values.filter((v) => v !== "") };
  if (condition.type === "ONE_OF_RANGE" && values[0]) return { kind: "range", range: values[0].replace(/^=/, "") };
  return null;
}

// A row's cells as entered: formulas as "=…" text, other cells as their values. Used to keep
// formula cells out of edits.
export async function getRowFormulas(accessToken: string, spreadsheetId: string, sheetTitle: string, rowNumber: number): Promise<string[]> {
  const query = new URLSearchParams({ valueRenderOption: "FORMULA" });
  const range = a1Range(sheetTitle, `A${rowNumber}:ZZ${rowNumber}`);
  const data = await getJson<{ values?: unknown[][] }>(
    accessToken,
    `${BASE_URL}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(range)}?${query}`,
  );
  return (data.values?.[0] ?? []).map((v) => String(v ?? ""));
}

// A range's cells as written: a formula as its text ("=CONCAT(…)"), other cells as stored.
export async function getFormulas(accessToken: string, spreadsheetId: string, range: string): Promise<string[][]> {
  const query = new URLSearchParams({ valueRenderOption: "FORMULA" });
  const data = await getJson<{ values?: unknown[][] }>(
    accessToken,
    `${BASE_URL}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(range)}?${query}`,
  );
  return (data.values ?? []).map((row) => row.map((v) => String(v ?? "")));
}

// Writes single cells: as if typed into the sheet (USER_ENTERED), or stored as given (RAW).
export async function updateCells(
  accessToken: string,
  spreadsheetId: string,
  cells: { range: string; value: string | number }[],
  valueInputOption: "USER_ENTERED" | "RAW" = "USER_ENTERED",
): Promise<void> {
  if (cells.length === 0) return;
  await requestJson(accessToken, `${BASE_URL}/${encodeURIComponent(spreadsheetId)}/values:batchUpdate`, {
    method: "POST",
    body: { valueInputOption, data: cells.map((c) => ({ range: c.range, values: [[c.value]] })) },
  });
}

// Deletes one row of a sheet; the rows below move up.
export async function deleteRow(accessToken: string, spreadsheetId: string, sheetId: number, rowNumber: number): Promise<void> {
  await batchUpdate(accessToken, spreadsheetId, [
    { deleteDimension: { range: { sheetId, dimension: "ROWS", startIndex: rowNumber - 1, endIndex: rowNumber } } },
  ]);
}

// Deletes several rows of a sheet in one request, from the bottom up, so each row number still
// names the row it named before the others were deleted.
export async function deleteRows(accessToken: string, spreadsheetId: string, sheetId: number, rowNumbers: readonly number[]): Promise<void> {
  const bottomUp = [...new Set(rowNumbers)].sort((a, b) => b - a);
  if (bottomUp.length === 0) return;
  await batchUpdate(
    accessToken,
    spreadsheetId,
    bottomUp.map((rowNumber) => ({ deleteDimension: { range: { sheetId, dimension: "ROWS", startIndex: rowNumber - 1, endIndex: rowNumber } } })),
  );
}

export type GridRange = { sheetId: number; startRowIndex?: number; endRowIndex?: number; startColumnIndex?: number; endColumnIndex?: number };
export type NamedRange = { namedRangeId: string; name: string; range: GridRange };

// The spreadsheet's sheets (ID and title) and its named ranges, e.g. the lists in "Seznamy".
export async function getNamedRanges(
  accessToken: string,
  spreadsheetId: string,
): Promise<{ sheets: { sheetId: number; title: string }[]; namedRanges: NamedRange[] }> {
  const query = new URLSearchParams({ fields: "sheets.properties(sheetId,title),namedRanges" });
  const data = await getJson<{ sheets?: { properties: { sheetId: number; title: string } }[]; namedRanges?: NamedRange[] }>(
    accessToken,
    `${BASE_URL}/${encodeURIComponent(spreadsheetId)}?${query}`,
  );
  return { sheets: (data.sheets ?? []).map((s) => s.properties), namedRanges: data.namedRanges ?? [] };
}
