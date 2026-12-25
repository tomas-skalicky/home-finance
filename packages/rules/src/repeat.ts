// "Zopakovat" (SCN-REPEAT-ROW): a new row prefilled from an existing one, for receivables,
// liabilities, income and expenses that come back every month. It copies whatever columns the row
// has, so it needs no knowledge of the owner's layout beyond a few header patterns.
import { detectExtraColumns, detectPaymentColumns } from "./alerts";
import { normalizeHeader } from "./columns";
import { daysInMonth, isIsoDate, parts, toIso } from "./dates";

// "Číslo dokladu" (or "Č. dokladu"): each document has its own number, so a copy gets none.
const DOCUMENT_NUMBER = /^(číslo|č\.) dokladu$/i;

// Moves a date written as a sheet shows it by whole months, keeping its format: "15. 3. 2026",
// "15.03.2026" or "2026-03-15". The day stays, except where the target month is shorter: then it
// is the month's last day (31. 1. → 28. 2.). Returns null for anything that is not such a date.
export function shiftDateText(text: string, months: number): string | null {
  const value = text.trim();
  const move = (year: number, month: number, day: number) => {
    const index = year * 12 + (month - 1) + months;
    const y = Math.floor(index / 12);
    const m = (index % 12) + 1;
    return { y, m, d: Math.min(day, daysInMonth(y, m)) };
  };
  if (isIsoDate(value)) {
    const { year, month, day } = parts(value);
    const { y, m, d } = move(year, month, day);
    return toIso(y, m, d);
  }
  const local = /^(\d{1,2})(\.\s*)(\d{1,2})(\.\s*)(\d{4})$/.exec(value);
  if (!local) return null;
  const [, dayText, sep1, monthText, sep2, yearText] = local as unknown as [string, string, string, string, string, string];
  const day = Number(dayText);
  const month = Number(monthText);
  const year = Number(yearText);
  if (month < 1 || month > 12 || day < 1 || day > daysInMonth(year, month)) return null;
  const { y, m, d } = move(year, month, day);
  // Keep leading zeros if the original had any ("05.12.2026" → "05.01.2027"). Sheets reads the
  // value either way; the cell's own format decides how it is shown.
  const padded = dayText.startsWith("0") || monthText.startsWith("0");
  const pad = (n: number) => (padded ? String(n).padStart(2, "0") : String(n));
  return `${pad(d)}${sep1}${pad(m)}${sep2}${y}`;
}

// The values of a new row repeating `values` one month later:
// - every cell holding a date moves one month ahead ("Datum vzniku", "Splatnost", "Datum", …);
// - the paid column (as the alerts find it, e.g. "Uhrazeno"), the amount paid with the shortfall, and
//   "Číslo dokladu" are cleared: a copied amount paid would count towards the new row's payments;
// - formula cells are left empty, as the app never writes over a formula;
// - everything else is copied as it is.
export function repeatRowValues(headers: readonly unknown[], values: readonly string[], formulas: readonly boolean[] = []): string[] {
  const { paid } = detectExtraColumns(headers);
  const { paidAmount, shortfall } = detectPaymentColumns(headers);
  const cleared = [paid, paidAmount, shortfall];
  return values.map((value, index) => {
    if (formulas[index] === true) return "";
    if (cleared.includes(index) || DOCUMENT_NUMBER.test(normalizeHeader(headers[index]))) return "";
    return shiftDateText(value, 1) ?? value;
  });
}
