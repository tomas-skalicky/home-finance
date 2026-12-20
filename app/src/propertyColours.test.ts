import { describe, expect, it } from "vitest";
import { COLOURS, RED_HUES, assignColours, propertyColumnByValues, propertyKey } from "./propertyColours";

// covers: SCN-PROPERTY-COLOUR
describe("property colours", () => {
  const names = (count: number) => Array.from({ length: count }, (_, i) => `Byt ${i + 1}`);

  it("gives every property and every group of properties a colour of its own", () => {
    const texts = [...names(COLOURS.length - 1), "Byt 1, Byt 2"];
    const colours = assignColours(texts);
    expect(colours.size).toBe(COLOURS.length);
    expect(new Set(colours.values()).size).toBe(COLOURS.length);
  });

  it("uses no red, which would look like an error", () => {
    const red = (hue: number) => hue >= RED_HUES.from || hue <= RED_HUES.to;
    for (const { name, hue, saturation } of COLOURS) expect({ name, red: saturation > 0 && red(hue) }).toEqual({ name, red: false });
  });

  it("has distinct colours, with gray, yellow, light orange and deep ones among them", () => {
    expect(new Set(COLOURS.map(({ hue, saturation, deep }) => `${hue}/${saturation}/${deep}`)).size).toBe(COLOURS.length);
    expect(new Set(COLOURS.map(({ name }) => name)).size).toBe(COLOURS.length);
    expect(COLOURS.map(({ name }) => name)).toEqual(expect.arrayContaining(["gray", "yellow", "light orange", "navy", "forest green"]));
  });

  it("makes neighbouring slots differ in depth or lie far apart in hue", () => {
    const hueGap = (a: number, b: number) => Math.min(Math.abs(a - b), 360 - Math.abs(a - b));
    COLOURS.forEach((colour, i) => {
      const next = COLOURS[(i + 1) % COLOURS.length]!;
      const apart = colour.deep !== next.deep || colour.saturation === 0 || next.saturation === 0 || hueGap(colour.hue, next.hue) >= 60;
      expect({ pair: `${colour.name} → ${next.name}`, apart }).toEqual({ pair: `${colour.name} → ${next.name}`, apart: true });
    });
  });

  it("gives a property the same colour whatever order the texts come in", () => {
    const texts = names(8);
    expect(assignColours([...texts].reverse())).toEqual(assignColours(texts));
  });

  it("treats texts that differ in spaces as one property and leaves out empty ones", () => {
    expect(propertyKey("  Byt   A ")).toBe("Byt A");
    expect([...assignColours(["Byt A", " Byt  A", "", "  "]).keys()]).toEqual(["Byt A"]);
  });

  it("shares colours again only beyond the number of colours", () => {
    const colours = assignColours(names(COLOURS.length + 3));
    expect(colours.size).toBe(COLOURS.length + 3);
    expect(new Set(colours.values()).size).toBe(COLOURS.length);
  });
});

// covers: SCN-PROPERTY-COLOUR, SCN-OTHER-SHEETS
describe("propertyColumnByValues", () => {
  const known = new Set(["Byt A", "Garáž 1"]);

  it("finds the column whose values are known properties, whatever its header", () => {
    const rows = [
      ["31.12.2026", "Odpisy", "Byt A", "-1000"],
      ["31.12.2026", "Odpisy", " Garáž  1", "-500"],
      ["31.12.2026", "Odpisy", "Kuchyňská linka", "-200"],
    ];
    expect(propertyColumnByValues(rows, 4, known)).toBe(2);
  });

  it("finds none when fewer than half of a column's values are properties", () => {
    const rows = [["Byt A"], ["Kuchyňská linka"], ["Automobil"], [""]];
    expect(propertyColumnByValues(rows, 1, known)).toBeNull();
    expect(propertyColumnByValues([["x", "y"]], 2, known)).toBeNull();
  });
});
