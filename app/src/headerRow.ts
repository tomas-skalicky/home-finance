// The header row of a sheet without a page of its own (SCN-OTHER-SHEETS), guessed from its top rows
// when the owner picks the sheet: the first row with at least two filled cells and at least half as
// many as the fullest of those rows. A title above the table (as on "Zásoby a majetek") fills one
// cell and is passed over. Without such a row it is row 1. The owner can still change it.
export const HEADER_SCAN_ROWS = 10;

export function guessHeaderRow(top: readonly (readonly unknown[])[]): number {
  const filled = top.slice(0, HEADER_SCAN_ROWS).map((row) => row.filter((cell) => String(cell ?? "").trim() !== "").length);
  const most = Math.max(0, ...filled);
  const index = filled.findIndex((count) => count >= 2 && count * 2 >= most);
  return index === -1 ? 1 : index + 1;
}
