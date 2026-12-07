import { describe, expect, it } from "vitest";
import { FLAT_RATE_RENTAL, compareWithFlatRate, detectPropertyColumn, readTaxRows, taxOverview, taxYears } from "./taxOverview";

const HEADER = ["Datum", "Číslo dokladu", "Druh dokladu", "Daňový / Nedaňový", "Popis transakce", "Nemovitost", "Částka", "Poznámka"];
const row = (date: unknown, code: string, property: string, amount: unknown) => [date, "X-1", "", code, "", property, amount, ""];

// covers: SCN-TAX-OVERVIEW
describe("readTaxRows", () => {
  it("reads date, tax category, property and amount, wherever the columns are", () => {
    const header = ["Částka (Kč)", "Týkající se těchto nemovitostí", "Daňový / Nedaňový", "Datum úhrady"];
    const result = readTaxRows(header, [[1500, "Byt A", "pd", "15. 3. 2026"]], 4);
    expect(result).toEqual({
      ok: true,
      entries: [{ rowNumber: 4, year: 2026, property: "Byt A", bucket: "taxableIncome", amount: 1500 }],
      skipped: [],
      hasPropertyColumn: true,
    });
  });

  it("names the columns it cannot find", () => {
    expect(readTaxRows(["Poznámka"], [], 4)).toEqual({ ok: false, missingHeaders: ["Daňový / Nedaňový", "Datum", "Částka"] });
  });

  it("works without a property column: every row in one total", () => {
    const result = readTaxRows(["Datum", "Daňový / Nedaňový", "Částka"], [[46027, "VD", "2 400,50 Kč"]], 4);
    expect(result).toEqual({
      ok: true,
      entries: [{ rowNumber: 4, year: 2026, property: "", bucket: "taxableExpenses", amount: 2400.5 }],
      skipped: [],
      hasPropertyColumn: false,
    });
  });

  it("skips empty rows silently and reports rows it cannot count", () => {
    const result = readTaxRows(
      HEADER,
      [
        row("", "PD", "Byt A", 100),
        ["", "", "", "", "", "", "", ""],
        row("2026-01-05", "", "Byt A", 100),
        row("2026-01-05", "PD", "Byt A", "hodně"),
        row("2025-12-31", "XX", "", 5),
      ],
      4,
    );
    expect(result.ok && result.entries).toEqual([]);
    expect(result.ok && result.skipped).toEqual([
      { rowNumber: 4, year: null, reason: "no-date" },
      { rowNumber: 6, year: 2026, reason: "no-category" },
      { rowNumber: 7, year: 2026, reason: "no-amount" },
      { rowNumber: 8, year: 2025, reason: "no-category" },
    ]);
  });
});

// covers: SCN-TAX-OVERVIEW
describe("detectPropertyColumn", () => {
  it("finds the property column in Czech and Slovak", () => {
    expect(detectPropertyColumn(["Datum", "Nemovitost"])).toBe(1);
    expect(detectPropertyColumn(["Týkající se těchto nemovitostí"])).toBe(0);
    expect(detectPropertyColumn(["Nehnuteľnosť"])).toBe(0);
    expect(detectPropertyColumn(["Datum", "Částka"])).toBeNull();
  });
});

// covers: SCN-TAX-OVERVIEW
describe("taxOverview", () => {
  const read = readTaxRows(
    HEADER,
    [
      row("2026-01-05", "PD", "Byt B", 15000),
      row("2026-01-12", "VD", "Byt B", 2400),
      row("2026-02-05", "PD", "Byt A", 12000.1),
      row("2026-02-06", "PD", "Byt A", 0.2),
      row("2026-02-20", "PN", "Byt A", 30000),
      row("2026-03-01", "VN", "Byt A", 1000),
      row("2026-12-31", "VDZ", "Byt B", 4200),
      row("2026-06-01", "VD", "", 300),
      row("2025-12-31", "PD", "Byt A", 99999),
    ],
    4,
  );
  const entries = read.ok ? read.entries : [];

  it("lists the years with entries, newest first", () => {
    expect(taxYears(entries)).toEqual([2026, 2025]);
  });

  it("sums each tax category per property and in total for the chosen year", () => {
    const overview = taxOverview(entries, 2026);
    expect(overview.properties).toEqual([
      {
        property: "Byt A",
        totals: { taxableIncome: 12000.3, nonTaxableIncome: 30000, taxableExpenses: 0, closingExpenses: 0, nonTaxableExpenses: 1000, taxResult: 12000.3 },
      },
      {
        property: "Byt B",
        totals: { taxableIncome: 15000, nonTaxableIncome: 0, taxableExpenses: 2400, closingExpenses: 4200, nonTaxableExpenses: 0, taxResult: 8400 },
      },
      {
        property: "",
        totals: { taxableIncome: 0, nonTaxableIncome: 0, taxableExpenses: 300, closingExpenses: 0, nonTaxableExpenses: 0, taxResult: -300 },
      },
    ]);
    expect(overview.total).toEqual({
      taxableIncome: 27000.3,
      nonTaxableIncome: 30000,
      taxableExpenses: 2700,
      closingExpenses: 4200,
      nonTaxableExpenses: 1000,
      taxResult: 20100.3,
    });
  });

  it("compares the actual expenses of all properties together with the flat rate", () => {
    // 27 000,30 × 30 % = 8 100,09 > 6 900 of actual expenses.
    expect(taxOverview(entries, 2026).comparison).toEqual({
      income: 27000.3,
      actualExpenses: 6900,
      flatRateExpenses: 8100.09,
      capped: false,
      actualBase: 20100.3,
      flatRateBase: 18900.21,
      better: "flat-rate",
      difference: 1200.09,
    });
  });

  it("is empty for a year without entries", () => {
    const overview = taxOverview(entries, 2024);
    expect(overview.properties).toEqual([]);
    expect(overview.comparison.better).toBe("equal");
  });
});

// covers: SCN-TAX-FLAT-RATE
describe("compareWithFlatRate", () => {
  it("prefers the actual expenses when they exceed 30 % of the income", () => {
    expect(compareWithFlatRate(30000, 48000)).toMatchObject({
      flatRateExpenses: 9000,
      actualBase: -18000,
      flatRateBase: 21000,
      better: "actual",
      difference: 39000,
    });
  });

  it("prefers the flat rate when it is higher", () => {
    expect(compareWithFlatRate(100000, 10000)).toMatchObject({ flatRateExpenses: 30000, better: "flat-rate", difference: 20000 });
  });

  it("caps the flat rate", () => {
    expect(compareWithFlatRate(3_000_000, 0)).toMatchObject({ flatRateExpenses: FLAT_RATE_RENTAL.cap, capped: true, flatRateBase: 2_400_000 });
    expect(compareWithFlatRate(2_000_000, 0)).toMatchObject({ flatRateExpenses: 600_000, capped: false });
  });

  it("says when both give the same base", () => {
    expect(compareWithFlatRate(10000, 3000)).toMatchObject({ better: "equal", difference: 0 });
  });

  it("gives no flat rate on a loss of income", () => {
    expect(compareWithFlatRate(-500, 0)).toMatchObject({ flatRateExpenses: 0, better: "equal" });
  });
});
