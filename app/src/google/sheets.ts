// Sheets API calls. Only the access token is sent; it already identifies the client and the project.
// Nothing is cached: every call reads the current data (see ADR-0001).
const BASE_URL = "https://sheets.googleapis.com/v4/spreadsheets";

export class SheetsApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

async function getJson<T>(accessToken: string, url: string): Promise<T> {
  const response = await fetch(url, { headers: { Authorization: `Bearer ${accessToken}` } });
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { error?: { message?: string } } | null;
    throw new SheetsApiError(response.status, `Sheets API ${response.status}: ${body?.error?.message ?? response.statusText}`);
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
  const data = await getJson<{ values?: string[][] }>(
    accessToken,
    `${BASE_URL}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(range)}`,
  );
  return data.values ?? [];
}
