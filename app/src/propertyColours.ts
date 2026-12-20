// The colour of a property, or of a group of properties, in every list (SCN-PROPERTY-COLOUR,
// SCN-PROPERTY-COLOUR). A property's text ("Byt A", or a group such as "Byt A, Byt B") gets a hue of its own:
// each text prefers a hue derived from the text and takes the next free one when an earlier text
// (by name) has it, so no two texts share a colour while there are no more texts than hues. The
// texts are those of "Příjmy a výdaje" and "Pohledávky a závazky", read once per spreadsheet, and
// of every list shown, so a property has the same colour in all lists.
import { INCOME_EXPENSES, RECEIVABLES_PAYABLES, detectPropertyColumn, normalizeHeader } from "@home-finance/rules";
import { type StyleValue, computed, ref } from "vue";
import { a1Range, getValues } from "./google/sheets";

// Hues (degrees) from green over blue to violet only: red, orange and yellow mean an error or a
// warning in the app (faulty rows), so no property gets them. Neighbouring slots lie far apart, as
// a text whose hue is taken moves to the next slot; a second round lies between the first.
export const SAFE_HUES = { from: 90, to: 305 } as const;
const BASE_HUES = [95, 204, 149, 259, 113, 222, 168, 277, 131, 240, 186, 295];
export const HUES = [...BASE_HUES, ...BASE_HUES.map((hue) => hue + 9)];

// Texts that differ only in spaces are one property.
export const propertyKey = (text: string) => text.replace(/\s+/g, " ").trim();

// FNV-1a: a stable number from a text, the same on every device.
function hash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0;
  return h;
}

export function assignHues(texts: Iterable<string>): Map<string, number> {
  const keys = [...new Set([...texts].map(propertyKey).filter(Boolean))].sort((a, b) => a.localeCompare(b, "cs"));
  const taken = new Set<number>();
  const hues = new Map<string, number>();
  for (const key of keys) {
    let slot = hash(key) % HUES.length;
    // With every hue taken, texts share them again.
    if (taken.size >= HUES.length) taken.clear();
    while (taken.has(slot)) slot = (slot + 1) % HUES.length;
    taken.add(slot);
    hues.set(key, HUES[slot]!);
  }
  return hues;
}

const known = ref<string[]>([]);
let loadedFor: string | null = null;
const hues = computed(() => assignHues(known.value));
// The property texts known so far, for finding a property column by its values.
export const knownProperties = computed(() => new Set(known.value));

// The property column of a sheet whose header names none, found by its values: the column holding
// the most known property texts, if at least half of its filled cells are such texts. "Zásoby a
// majetek" names the property in "Název" ("Byt č. 13 …", as in "Příjmy a výdaje").
export function propertyColumnByValues(rows: readonly (readonly string[])[], width: number, known: ReadonlySet<string>): number | null {
  let best: { column: number; matches: number } | null = null;
  for (let column = 0; column < width; column++) {
    const filled = rows.map((row) => propertyKey(row[column] ?? "")).filter(Boolean);
    const matches = filled.filter((text) => known.has(text)).length;
    if (matches > 0 && matches * 2 >= filled.length && matches > (best?.matches ?? 0)) best = { column, matches };
  }
  return best?.column ?? null;
}

// Adds the property texts of a list shown.
export function rememberProperties(texts: Iterable<string>) {
  const next = new Set(known.value);
  for (const text of texts) if (propertyKey(text)) next.add(propertyKey(text));
  if (next.size !== known.value.length) known.value = [...next];
}

type Call = <T>(call: (accessToken: string) => Promise<T>) => Promise<T>;

// Reads the property texts of the two record sheets, once per spreadsheet. Colours only decorate,
// so a sheet that cannot be read (missing, no property column) is passed over without an error.
export async function loadProperties(withToken: Call, spreadsheetId: string): Promise<void> {
  if (loadedFor === spreadsheetId) return;
  loadedFor = spreadsheetId;
  known.value = [];
  await Promise.all(
    [INCOME_EXPENSES, RECEIVABLES_PAYABLES].map(async ({ sheetName, headerRowNumber }) => {
      try {
        const [header = [], ...rows] = await withToken((t) => getValues(t, spreadsheetId, a1Range(sheetName, `A${headerRowNumber}:ZZ`)));
        const column = detectPropertyColumn(header);
        if (column !== null) rememberProperties(rows.map((row) => normalizeHeader(row[column])));
      } catch {
        // No colours from this sheet.
      }
    }),
  );
}

// The style of a row of this property: its hue, for the "property" class (index.css).
export function propertyStyle(text: string | null | undefined): StyleValue | undefined {
  const hue = text ? hues.value.get(propertyKey(text)) : undefined;
  return hue === undefined ? undefined : { "--property-hue": String(hue) };
}
