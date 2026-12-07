// How wide a field of the row form should be, in characters: as wide as the values its column
// holds, so a date gets a short field and a note a long one (SCN-ADD-ROW).
import { parseAmount, parseDate } from "@home-finance/rules";

export const MIN_FIELD_CH = 6;
export const MAX_FIELD_CH = 48;
// Free text (notes, names) may be longer than anything so far.
export const FREE_TEXT_MIN_CH = 20;
// Room for the arrow of a dropdown.
const SELECT_EXTRA_CH = 3;
// The label above the field may wrap, but not into a column of single words.
const HEADER_CH = 14;

export type FieldKind = "text" | "select";

// `texts`: the column's values in the sheet, its current value and, for a dropdown, its choices.
export function fieldWidth(texts: readonly string[], header: string, kind: FieldKind): number {
  const filled = texts.map((text) => text.trim()).filter((text) => text !== "");
  const longest = Math.max(0, ...filled.map((text) => text.length));
  const free = kind === "text" && filled.some((text) => parseDate(text) === null && parseAmount(text) === null);
  const width = Math.max(longest + 1 + (kind === "select" ? SELECT_EXTRA_CH : 0), Math.min(header.length, HEADER_CH), free ? FREE_TEXT_MIN_CH : 0);
  return Math.min(MAX_FIELD_CH, Math.max(MIN_FIELD_CH, width));
}
