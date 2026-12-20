// The colour of a property, or of a group of properties, in every list (SCN-PROPERTY-COLOUR). A
// property's text ("Byt A", or a group such as "Byt A, Byt B") gets a colour of its own: each text
// prefers a colour derived from the text and takes the next free one when an earlier text (by name)
// has it, so no two texts share a colour while there are no more texts than colours. The
// texts are those of "Příjmy a výdaje" and "Pohledávky a závazky", read once per spreadsheet, and
// of every list shown, so a property has the same colour in all lists.
import { INCOME_EXPENSES, RECEIVABLES_PAYABLES, detectPropertyColumn, normalizeHeader } from "@home-finance/rules";
import { type StyleValue, computed, ref } from "vue";
import { a1Range, getValues } from "./google/sheets";

// The colours of properties: a hue (degrees) and a saturation, light tints with dark text and deep ones
// (navy, forest green, …) with light text (index.css). Red never: faulty rows are red, so a red tint
// would look like an error. Yellow and orange are pale and light, unlike the dark amber of warnings,
// which tints no row. Few colours that differ a lot rather than many close ones; light and deep
// alternate, so neighbouring slots look very different, as a text whose colour is taken moves to the
// next slot.
export interface PropertyColour {
  name: string;
  hue: number;
  saturation: number;
  deep: boolean;
}

const light = (name: string, hue: number, saturation: number): PropertyColour => ({ name, hue, saturation, deep: false });
const deep = (name: string, hue: number, saturation: number): PropertyColour => ({ name, hue, saturation, deep: true });

export const COLOURS: readonly PropertyColour[] = [
  light("green", 135, 70),
  deep("navy", 222, 55),
  light("yellow", 56, 90),
  deep("plum", 292, 35),
  light("sky blue", 200, 70),
  deep("olive", 68, 40),
  light("orchid", 315, 60),
  deep("forest green", 150, 45),
  light("light orange", 32, 90),
  deep("slate", 210, 15),
  light("lavender", 265, 65),
  deep("brown", 28, 40),
  light("lime", 88, 70),
  deep("petrol", 188, 55),
  light("gray", 0, 0),
];

// Hues of red and pink-red (degrees, across 0°), which no colour with a tint may have.
export const RED_HUES = { from: 345, to: 15 } as const;

// Texts that differ only in spaces are one property.
export const propertyKey = (text: string) => text.replace(/\s+/g, " ").trim();

// FNV-1a: a stable number from a text, the same on every device.
function hash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0;
  return h;
}

export function assignColours(texts: Iterable<string>): Map<string, PropertyColour> {
  const keys = [...new Set([...texts].map(propertyKey).filter(Boolean))].sort((a, b) => a.localeCompare(b, "cs"));
  const taken = new Set<number>();
  const colours = new Map<string, PropertyColour>();
  for (const key of keys) {
    let slot = hash(key) % COLOURS.length;
    // With every colour taken, texts share them again.
    if (taken.size >= COLOURS.length) taken.clear();
    while (taken.has(slot)) slot = (slot + 1) % COLOURS.length;
    taken.add(slot);
    colours.set(key, COLOURS[slot]!);
  }
  return colours;
}

const known = ref<string[]>([]);
let loadedFor: string | null = null;
const colours = computed(() => assignColours(known.value));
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

const colourOf = (text: string | null | undefined) => (text ? colours.value.get(propertyKey(text)) : undefined);

// The classes of a row of this property: "property", and "property-deep" for a deep colour (index.css).
export function propertyClass(text: string | null | undefined): Record<string, boolean> {
  const colour = colourOf(text);
  return { property: colour !== undefined, "property-deep": colour?.deep === true };
}

// The style of a row of this property: its hue and saturation, for the "property" class (index.css).
export function propertyStyle(text: string | null | undefined): StyleValue | undefined {
  const colour = colourOf(text);
  return colour === undefined ? undefined : { "--property-hue": String(colour.hue), "--property-sat": `${colour.saturation}%` };
}
