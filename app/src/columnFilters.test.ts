import { describe, expect, it } from "vitest";
import { MAX_CHOICES, describeColumn, matchesFilter, periodRange, tableWidth } from "./columnFilters";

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

// covers: SCN-DATE-PERIOD
describe("date periods", () => {
  it("counts the periods back from today, both ends included", () => {
    expect(periodRange("today", "2026-03-04")).toEqual({ from: "2026-03-04", to: "2026-03-04" });
    expect(periodRange("last7Days", "2026-03-04")).toEqual({ from: "2026-02-26", to: "2026-03-04" });
    expect(periodRange("thisMonth", "2026-02-10")).toEqual({ from: "2026-02-01", to: "2026-02-28" });
    expect(periodRange("thisAndLastMonth", "2026-03-04")).toEqual({ from: "2026-02-01", to: "2026-03-31" });
  });

  it("goes back into the previous year in January", () => {
    expect(periodRange("last7Days", "2027-01-03")).toEqual({ from: "2026-12-28", to: "2027-01-03" });
    expect(periodRange("thisAndLastMonth", "2027-01-15")).toEqual({ from: "2026-12-01", to: "2027-01-31" });
  });

  it("matches the dates of a period, which moves on with today, and never a text", () => {
    const filter = { kind: "date", exact: false, from: "", to: "", period: "last7Days" } as const;
    const cells = ["25. 2. 2026", "26.02.2026", "2026-03-04", "5. 3. 2026", "suma"];
    expect(cells.map((cell) => matchesFilter(cell, filter, "2026-03-04"))).toEqual([false, true, true, false, false]);
    expect(matchesFilter("26.02.2026", filter, "2026-03-05")).toBe(false);
  });
});
