import { describe, expect, it } from "vitest";
import { HUES, SAFE_HUES, assignHues, propertyColumnByValues, propertyKey } from "./propertyColours";

// covers: SCN-PROPERTY-COLOUR
describe("property colours", () => {
  const names = (count: number) => Array.from({ length: count }, (_, i) => `Byt ${i + 1}`);

  it("gives every property and every group of properties a hue of its own", () => {
    const texts = [...names(HUES.length - 1), "Byt 1, Byt 2"];
    const hues = assignHues(texts);
    expect(hues.size).toBe(HUES.length);
    expect(new Set(hues.values()).size).toBe(HUES.length);
  });

  it("uses no red, orange or yellow, which would look like an error or a warning", () => {
    for (const hue of HUES) expect(hue >= SAFE_HUES.from && hue <= SAFE_HUES.to).toBe(true);
    expect(new Set(HUES).size).toBe(HUES.length);
  });

  it("gives a property the same hue whatever order the texts come in", () => {
    const texts = names(8);
    expect(assignHues([...texts].reverse())).toEqual(assignHues(texts));
  });

  it("treats texts that differ in spaces as one property and leaves out empty ones", () => {
    expect(propertyKey("  Byt   A ")).toBe("Byt A");
    expect([...assignHues(["Byt A", " Byt  A", "", "  "]).keys()]).toEqual(["Byt A"]);
  });

  it("shares hues again only beyond the number of hues", () => {
    const hues = assignHues(names(HUES.length + 3));
    expect(hues.size).toBe(HUES.length + 3);
    expect(new Set(hues.values()).size).toBe(HUES.length);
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
