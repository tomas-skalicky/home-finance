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
  return String(value ?? "").replace(/\s+/g, " ").trim();
}

export type ColumnLookup<K extends string> =
  | { ok: true; columns: Record<K, Column> }
  | { ok: false; missingHeaders: string[] };

// Finds every header of headersByKey in a header row. Reports all missing headers at once.
export function findColumns<K extends string>(
  headerRow: readonly unknown[],
  headersByKey: Readonly<Record<K, string>>,
): ColumnLookup<K> {
  const normalized = headerRow.map(normalizeHeader);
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
