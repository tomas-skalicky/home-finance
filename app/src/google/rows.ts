// What every place that writes rows shares.

// Runs a call of the Sheets API with the current access token (session.ts, withToken).
export type WithToken = <T>(call: (accessToken: string) => Promise<T>) => Promise<T>;

// Whether a row read again still holds what was shown (trailing empty cells aside). Nothing is changed
// or deleted without this check: the row may be another one by now.
export function sameRow(a: readonly unknown[], b: readonly unknown[]): boolean {
  const trimmed = (row: readonly unknown[]) => {
    const cells = row.map((v) => String(v ?? "").trim());
    while (cells.length > 0 && cells.at(-1) === "") cells.pop();
    return JSON.stringify(cells);
  };
  return trimmed(a) === trimmed(b);
}

// The batchUpdate request that gives one cell the dropdown of a named range, as Apps Script does when
// someone edits the sheet. `index` is the 0-based column, `rowNumber` 1-based.
export function dropdownRequest(sheetId: number, rowNumber: number, index: number, rangeName: string) {
  return {
    setDataValidation: {
      range: { sheetId, startRowIndex: rowNumber - 1, endRowIndex: rowNumber, startColumnIndex: index, endColumnIndex: index + 1 },
      rule: { condition: { type: "ONE_OF_RANGE", values: [{ userEnteredValue: `=${rangeName}` }] }, strict: true, showCustomUi: true },
    },
  };
}
