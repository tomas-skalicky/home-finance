import { describe, expect, it } from "vitest";
import { MAX_CHOICES, describeColumn, matchesFilter, tableWidth } from "./columnFilters";

// covers: SCN-LIST-COLUMNS
describe("tableWidth", () => {
  it("ends the table at the first column without a header and without values", () => {
    expect(tableWidth(["Datum", "Částka", "", "Legenda"], [["1. 1. 2026", "5", "", "text"]])).toBe(2);
  });

  it("keeps a column without a header that has values, and a leading empty one", () => {
    expect(tableWidth(["", "Datum", ""], [["", "x", "y"]])).toBe(3);
  });
});

// covers: SCN-COLUMN-FILTER
describe("column filters", () => {
  const numbered = (count: number) => Array.from({ length: count }, (_, i) => `položka ${i}`);

  it("tells dates, numbers, small and large domains apart", () => {
    expect(describeColumn("d", ["02.01.2026", ""]).kind).toBe("date");
    expect(describeColumn("n", ["3 100,00 Kč", "-0,02 Kč"]).kind).toBe("number");
    expect(describeColumn("c", ["b", "a", "b"])).toMatchObject({ kind: "choice", options: ["a", "b"] });
    expect(describeColumn("c", numbered(MAX_CHOICES)).kind).toBe("choice");
    expect(describeColumn("t", numbered(MAX_CHOICES + 1)).kind).toBe("text");
  });

  it("searches document numbers, symbols and notes as text, whatever they hold", () => {
    for (const header of ["Interní číslo dokladu", "Externí číslo dokladu", "Variabilní symbol", "Poznámka", "Poznámky"])
      expect(describeColumn(header, ["1", "2"]).kind).toBe("text");
  });

  it("matches numbers exactly or in a range", () => {
    const range = { kind: "number", exact: false, from: "100", to: "" } as const;
    expect(matchesFilter("3 100,00 Kč", range)).toBe(true);
    expect(matchesFilter("99", range)).toBe(false);
    expect(matchesFilter("", range)).toBe(false);
    expect(matchesFilter("3 100,00 Kč", { kind: "number", exact: true, from: "3100", to: "" })).toBe(true);
    expect(matchesFilter("3 101", { kind: "number", exact: true, from: "3100", to: "" })).toBe(false);
  });

  it("matches dates in a range, both ends included", () => {
    const range = { kind: "date", exact: false, from: "2026-01-02", to: "2026-01-31" } as const;
    expect(["01.01.2026", "02.01.2026", "31. 1. 2026", "01.02.2026"].map((d) => matchesFilter(d, range))).toEqual([false, true, true, false]);
  });

  it("keeps a due date column with texts a date: exact takes a text, a range only dates", () => {
    expect(describeColumn("Datum splatnosti", ["02.01.2026", "suma", "-", "suma"])).toMatchObject({ kind: "date", options: ["-", "suma"] });
    const exact = { kind: "date", exact: true, from: "suma", to: "" } as const;
    expect(["suma", "-", "02.01.2026"].map((d) => matchesFilter(d, exact))).toEqual([true, false, false]);
    const range = { kind: "date", exact: false, from: "2026-01-01", to: "" } as const;
    expect(["suma", "02.01.2026"].map((d) => matchesFilter(d, range))).toEqual([false, true]);
  });

  it("matches a chosen value whole and a typed text anywhere", () => {
    expect(matchesFilter("Nájemné za garáž", { kind: "value", value: "Nájemné" })).toBe(false);
    expect(matchesFilter("Nájemné za garáž", { kind: "text", text: "GARÁŽ" })).toBe(true);
  });
});
