// Columns are found by their header text instead of fixed letters, so inserting or moving columns
// in a sheet does not silently break anything.

export type Column = {
  // 0-based index into a row of values.
  index: number;
  // 1-based sheet column number.
  number: number;
  // Column letter, for example "D" or "AB".
  letter: string;
};

export function columnNumberToLetter(columnNumber: number): string {
  if (!Number.isInteger(columnNumber) || columnNumber < 1) {
    throw new RangeError(`Invalid column number: ${columnNumber}`);
  }
  let letter = "";
  let remaining = columnNumber;
  while (remaining > 0) {
    const remainder = (remaining - 1) % 26;
    letter = String.fromCharCode(65 + remainder) + letter;
    remaining = Math.floor((remaining - 1) / 26);
  }
  return letter;
}

// Collapses runs of whitespace, including line breaks inside header cells.
export function normalizeHeader(value: unknown): string {
  return String(value ?? "")
    .replace(/\s+/g, " ")
    .trim();
}

// Headers renamed since a sheet may have been made, old text to new: the old one is still found.
const RENAMED_HEADERS: Readonly<Record<string, string>> = { "E-mail nájemce": "E-mail dlužníka" };

// A header cell as columns are looked up by it.
export function headerKey(value: unknown): string {
  const text = normalizeHeader(value);
  return RENAMED_HEADERS[text] ?? text;
}

export type ColumnLookup<K extends string> = { ok: true; columns: Record<K, Column> } | { ok: false; missingHeaders: string[] };

// Finds every header of headersByKey in a header row. Reports all missing headers at once.
export function findColumns<K extends string>(headerRow: readonly unknown[], headersByKey: Readonly<Record<K, string>>): ColumnLookup<K> {
  const normalized = headerRow.map(headerKey);
  const columns = {} as Record<K, Column>;
  const missingHeaders: string[] = [];
  for (const key of Object.keys(headersByKey) as K[]) {
    const index = normalized.indexOf(normalizeHeader(headersByKey[key]));
    if (index === -1) {
      missingHeaders.push(headersByKey[key]);
      continue;
    }
    columns[key] = { index, number: index + 1, letter: columnNumberToLetter(index + 1) };
  }
  return missingHeaders.length > 0 ? { ok: false, missingHeaders } : { ok: true, columns };
}

// The index of an optional column, or null when the header row lacks it.
export function findOptionalColumn(headerRow: readonly unknown[], header: string): number | null {
  const index = headerRow.map(headerKey).indexOf(normalizeHeader(header));
  return index === -1 ? null : index;
}

// Headers of columns that show the result of a check rather than part of the entry, such as
// "Stav dokladu", "Kontrola" or "Chyba". The row form leaves them out (SCN-ADD-ROW), unless the
// sheet gives the column a dropdown: then the owner picks the value ("Stav": platná / ukončená).
const CHECK_WORDS = ["stav", "stavu", "status", "check", "kontrola", "kontroly", "kontrolu", "chyba", "chyby", "ověření", "overenie"];

export function isCheckHeader(header: unknown): boolean {
  const words = normalizeHeader(header)
    .toLocaleLowerCase("cs")
    .split(/[^\p{L}\p{N}]+/u);
  return words.some((word) => CHECK_WORDS.includes(word));
}
