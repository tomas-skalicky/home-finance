// Dates as ISO strings ("2026-03-15") so the rules work the same in the browser and in Apps Script,
// whose spreadsheet values arrive as different types.

const ISO = /^(\d{4})-(\d{2})-(\d{2})$/;

export type IsoDate = string;

export function isIsoDate(value: unknown): value is IsoDate {
  if (typeof value !== "string") return false;
  const match = ISO.exec(value);
  if (!match) return false;
  const [, y, m, d] = match.map(Number) as [number, number, number, number];
  return m >= 1 && m <= 12 && d >= 1 && d <= daysInMonth(y, m);
}

export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function toIso(year: number, month: number, day: number): IsoDate {
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function parts(date: IsoDate): { year: number; month: number; day: number } {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  return { year: y, month: m, day: d };
}

// Sheets stores dates as days since 30 December 1899.
export function fromSheetsSerial(serial: number): IsoDate {
  const date = new Date(Date.UTC(1899, 11, 30) + Math.round(serial) * 86_400_000);
  return toIso(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate());
}

export function addDays(date: IsoDate, days: number): IsoDate {
  const { year, month, day } = parts(date);
  const result = new Date(Date.UTC(year, month - 1, day + days));
  return toIso(result.getUTCFullYear(), result.getUTCMonth() + 1, result.getUTCDate());
}

export function daysBetween(from: IsoDate, to: IsoDate): number {
  const a = parts(from);
  const b = parts(to);
  return Math.round((Date.UTC(b.year, b.month - 1, b.day) - Date.UTC(a.year, a.month - 1, a.day)) / 86_400_000);
}

// A date as the app writes it into a sheet: "05.01.2027" (DD.MM.YYYY), as the owner's sheets show
// dates. Written as if typed, a Czech or Slovak spreadsheet reads it as a date and gives the cell
// that format; ISO text would get the format "2027-01-05" instead (SCN-TEMPLATE-RECORD).
export function sheetDate(date: IsoDate): string {
  const { year, month, day } = parts(date);
  return `${String(day).padStart(2, "0")}.${String(month).padStart(2, "0")}.${year}`;
}

// Months since year 0, for comparing periods.
export function monthIndex(date: IsoDate): number {
  const { year, month } = parts(date);
  return year * 12 + (month - 1);
}

// Parses what a sheet cell may hold: an ISO string, a Sheets serial number, a Czech/Slovak
// "15. 3. 2026" or "15.3.2026", or a Date object (Apps Script). Returns null otherwise.
export function parseDate(value: unknown): IsoDate | null {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return toIso(value.getFullYear(), value.getMonth() + 1, value.getDate());
  }
  if (typeof value === "number" && value > 0 && value < 200_000) return fromSheetsSerial(value);
  if (typeof value !== "string") return null;
  const text = value.trim();
  if (isIsoDate(text)) return text;
  const local = /^(\d{1,2})\.\s*(\d{1,2})\.\s*(\d{4})$/.exec(text);
  if (local) {
    const iso = toIso(Number(local[3]), Number(local[2]), Number(local[1]));
    return isIsoDate(iso) ? iso : null;
  }
  return null;
}

// Parses an amount: a number, or text such as "15 000,00 Kč" or "1200.5".
export function parseAmount(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value !== "string") return null;
  const text = value.replace(/[\s ]/g, "").replace(/(Kč|CZK|EUR|€)$/i, "");
  if (!/^-?\d+([.,]\d+)?$/.test(text)) return null;
  return Number(text.replace(",", "."));
}

// Rounds an amount to cents, so sums and differences of cents compare exactly.
export const roundAmount = (amount: number) => Math.round(amount * 100) / 100;

// A whole number typed into a form, or null when it is none or out of range.
export function parseWholeNumber(text: string, range: { min: number; max: number }): number | null {
  const value = parseAmount(text);
  return value !== null && Number.isInteger(value) && value >= range.min && value <= range.max ? value : null;
}
