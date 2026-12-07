import { describe, expect, it } from "vitest";
import {
  FLAT_RATE_RENTAL,
  compareWithFlatRate,
  detectAmountColumns,
  detectPropertyColumn,
  readDepreciationRows,
  readTaxRows,
  taxOverview,
  taxYears,
} from "./taxOverview";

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

// The amounts split into an income and an expense group: merged labels in the row above the header.
const SPLIT_GROUPS = ["", "", "", "", "", "", "", "", "Příjem", "", "", "Výdaj", "", ""];
const SPLIT_HEADER = [
  "Datum",
  "Interní číslo dokladu",
  "Druh dokladu",
  "Daňový / Nedaňový",
  "Banka / Interní doklad / Pokladna",
  "Popis transakce",
  "Poznámka",
  "Týkající se těchto nemovitostí",
  "Zdanitelná částka",
  "Nezdanitelná částka",
  "Dohromady",
  "Zdanitelná částka",
  "Nezdanitelná částka",
  "Dohromady",
];
type Amounts = [unknown, unknown, unknown, unknown, unknown, unknown];
const splitRow = (date: unknown, code: string, property: string, amounts: Amounts) => [date, "X-1", "", code, "Banka", "", "", property, ...amounts];

// covers: SCN-TAX-OVERVIEW
describe("readTaxRows with income and expense amounts in separate groups", () => {
  it("finds both groups, and in each the total, taxable and non-taxable amount", () => {
    expect(detectAmountColumns(SPLIT_HEADER, [SPLIT_GROUPS])).toEqual({
      ok: true,
      amount: { kind: "split", income: { total: [10], taxable: [8], nonTaxable: [9] }, expense: { total: [13], taxable: [11], nonTaxable: [12] } },
    });
  });

  it("reads income from the income group and expenses, depreciation too, from the expense group", () => {
    const result = readTaxRows(
      SPLIT_HEADER,
      [
        splitRow("5. 1. 2026", "PD", "Byt A", [15000, "", 15000, 0, 0, 0]),
        splitRow("20. 2. 2026", "PN", "Byt A", ["", 30000, "", "", "", ""]),
        splitRow("12. 1. 2026", "VD", "Byt A", [0, 0, 0, -2400, "", -2400]),
        splitRow("31. 12. 2026", "VDZ", "Byt A", ["", "", "", "-42 000,00 Kč", "", ""]),
        splitRow("1. 3. 2026", "VN", "Byt B", ["", "", "", "", -1000, ""]),
        // A refund of an expense, written the other way.
        splitRow("2. 3. 2026", "VD", "Byt A", ["", "", "", 400, "", 400]),
        // An expense typed in the income group: its own group is empty.
        splitRow("3. 3. 2026", "VD", "Byt B", [700, "", 700, 0, 0, 0]),
        // Only what the formulas show on an empty row.
        ["", "", "", "", "", "", "", "", 0, 0, 0, 0, 0, 0],
      ],
      4,
      [SPLIT_GROUPS],
    );
    expect(result).toEqual({
      ok: true,
      entries: [
        { rowNumber: 4, year: 2026, property: "Byt A", bucket: "taxableIncome", amount: 15000 },
        { rowNumber: 5, year: 2026, property: "Byt A", bucket: "nonTaxableIncome", amount: 30000 },
        { rowNumber: 6, year: 2026, property: "Byt A", bucket: "taxableExpenses", amount: 2400 },
        { rowNumber: 7, year: 2026, property: "Byt A", bucket: "closingExpenses", amount: 42000 },
        { rowNumber: 8, year: 2026, property: "Byt B", bucket: "nonTaxableExpenses", amount: 1000 },
        { rowNumber: 9, year: 2026, property: "Byt A", bucket: "taxableExpenses", amount: -400 },
      ],
      skipped: [{ rowNumber: 10, year: 2026, reason: "no-amount" }],
      hasPropertyColumn: true,
    });
    const overview = taxOverview(result.ok ? result.entries : [], 2026);
    expect(overview.total).toMatchObject({ taxableIncome: 15000, taxableExpenses: 2000, closingExpenses: 42000, taxResult: -29000 });
    expect(overview.comparison).toMatchObject({ actualExpenses: 44000, flatRateExpenses: 4500, better: "actual" });
  });

  it("keeps expenses written as positive amounts", () => {
    const result = readTaxRows(
      SPLIT_HEADER,
      [splitRow("31. 12. 2026", "VDZ", "", ["", "", "", 42000, "", 42000]), splitRow("2. 3. 2026", "VD", "", ["", "", "", -400, "", -400])],
      4,
      [SPLIT_GROUPS],
    );
    expect(result.ok && result.entries.map((e) => e.amount)).toEqual([42000, -400]);
  });

  it("takes the group from the header itself", () => {
    const header = ["Datum", "Daňový / Nedaňový", "Částka příjmu", "Částka výdaje"];
    expect(
      readTaxRows(
        header,
        [
          ["2026-01-05", "PD", 100, ""],
          ["2026-01-06", "VD", "", 30],
        ],
        4,
      ),
    ).toMatchObject({
      ok: true,
      entries: [{ amount: 100 }, { amount: 30 }],
    });
  });

  it("names the group labels when the repeated amount columns cannot be told apart", () => {
    expect(readTaxRows(SPLIT_HEADER, [], 4)).toEqual({ ok: false, missingHeaders: ["Příjem", "Výdaj"] });
    expect(readTaxRows(SPLIT_HEADER, [], 4, [["", "", "", "", "", "", "", "", "Příjem"]])).toEqual({ ok: false, missingHeaders: ["Výdaj"] });
  });

  it("does not take a title over the table for a group", () => {
    expect(detectAmountColumns(HEADER, [["Příjmy a výdaje 2026"]])).toEqual({ ok: true, amount: { kind: "single", index: 6 } });
  });

  it("finds the labels in row 1 over a row of group totals, as the owner's sheet has them", () => {
    // Row 1: a tax base and its sum, the merged labels and a check; row 2: the sums of the groups and
    // a status text; row 3: the header.
    const labels = ["Základ daně", 12345, "", "", "", "", "", "", "Příjem", "", "", "Výdaj", "", "", "", "Kontrola"];
    const totals = ["", "", "", "", "", "", "", "", 45000, 30000, 75000, -44000, -1000, -45000, "", "V pořádku"];
    const expected = {
      ok: true,
      amount: { kind: "split", income: { total: [10], taxable: [8], nonTaxable: [9] }, expense: { total: [13], taxable: [11], nonTaxable: [12] } },
    };
    expect(detectAmountColumns([...SPLIT_HEADER, "", "V pořádku"], [labels, totals])).toEqual(expected);
    // Totals as text, and an empty row between the labels and the header.
    expect(detectAmountColumns(SPLIT_HEADER, [labels, totals.map(String), []])).toEqual(expected);
    const result = readTaxRows(SPLIT_HEADER, [splitRow("5. 1. 2026", "PD", "Byt A", [15000, "", 15000, "", "", ""])], 4, [labels, totals]);
    expect(result).toMatchObject({ ok: true, entries: [{ rowNumber: 4, bucket: "taxableIncome", amount: 15000 }] });
  });

  it("takes the group from the nearest row upwards that labels the column", () => {
    // A title naming both in row 1, the labels in row 2; then a row labelling only the expenses.
    const title = ["Příjmy a výdaje 2026"];
    const near = ["", "", "", "", "", "", "", "", "", "", "", "Výdaj"];
    expect(detectAmountColumns(SPLIT_HEADER, [title, SPLIT_GROUPS])).toMatchObject({ ok: true, amount: { kind: "split" } });
    expect(detectAmountColumns(SPLIT_HEADER, [["", "", "", "", "", "", "", "", "Příjem"], near])).toMatchObject({
      ok: true,
      amount: { income: { total: [10], taxable: [8], nonTaxable: [9] }, expense: { total: [13], taxable: [11], nonTaxable: [12] } },
    });
    // Only a title and totals: the repeated amount columns cannot be told apart.
    expect(detectAmountColumns(SPLIT_HEADER, [title, ["", "", "", "", "", "", "", "", 1, 2, 3, 4, 5, 6]])).toEqual({
      ok: false,
      missingHeaders: ["Příjem", "Výdaj"],
    });
  });

  it("turns expenses around in one amount column too when most of them are negative", () => {
    const result = readTaxRows(HEADER, [row("2026-01-05", "PD", "", 1000), row("2026-01-06", "VD", "", -300), row("2026-12-31", "VDZ", "", -500)], 4);
    expect(result.ok && result.entries.map((e) => e.amount)).toEqual([1000, 300, 500]);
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

// "Zásoby a majetek": a title, a blank row, then the header row (its number is not fixed).
const ASSETS_HEADER = ["Datum pořízení", "Název", "Druh", "Nemovitost", "Peněžní suma"];
const asset = (date: unknown, kind: string, property: string, amount: unknown) => [date, "Kotel", kind, property, amount];

// covers: SCN-TAX-DEPRECIATION
describe("readDepreciationRows", () => {
  it("finds the header row and the columns by text, and turns negative depreciation into expenses", () => {
    const result = readDepreciationRows([
      ["Zásoby a majetek"],
      [],
      ASSETS_HEADER,
      asset("31. 12. 2026", "Odpisy", "Byt A", "-12 000,00 Kč"),
      asset("31. 12. 2026", "Odpisy, které není možné uplatnit", "Byt A", -4000),
      asset("15. 1. 2026", "Pořízení", "Byt A", -60000),
      asset("31. 12. 2026", "Zásoby", "Byt A", -500),
    ]);
    expect(result).toEqual({
      ok: true,
      headerRowNumber: 3,
      entries: [
        { rowNumber: 4, year: 2026, property: "Byt A", bucket: "closingExpenses", amount: 12000, source: "assets" },
        { rowNumber: 5, year: 2026, property: "Byt A", bucket: "nonTaxableExpenses", amount: 4000, source: "assets" },
      ],
      skipped: [],
      hasPropertyColumn: true,
    });
  });

  it("takes positive depreciation as written, and a correction written the other way takes from it", () => {
    const result = readDepreciationRows([ASSETS_HEADER, asset(46387, "Odpisy", "", 3000), asset(46387, "odpisy", "", 1000), asset(46387, "Odpisy", "", -500)]);
    expect(result.ok && result.entries.map((e) => e.amount)).toEqual([3000, 1000, -500]);
  });

  it("knows the Slovak kind of depreciation that cannot be claimed", () => {
    const result = readDepreciationRows([ASSETS_HEADER, asset(46387, "Odpisy, ktoré nie je možné uplatniť", "", -100)]);
    expect(result.ok && result.entries.map((e) => e.bucket)).toEqual(["nonTaxableExpenses"]);
  });

  it("works without a property column, and finds another amount header", () => {
    const result = readDepreciationRows([
      ["Datum", "Druh", "Částka"],
      [46387, "Odpisy", -700],
    ]);
    expect(result).toMatchObject({ ok: true, hasPropertyColumn: false, entries: [{ property: "", amount: 700 }] });
  });

  it("lists depreciation rows it cannot count and ignores the others", () => {
    const result = readDepreciationRows([
      ASSETS_HEADER,
      asset("", "Odpisy", "Byt A", -100),
      asset(46387, "Odpisy", "Byt A", "hodně"),
      asset("", "Pořízení", "", ""),
    ]);
    expect(result.ok && result.skipped).toEqual([
      { rowNumber: 2, year: null, reason: "no-date" },
      { rowNumber: 3, year: 2026, reason: "no-amount" },
    ]);
  });

  it("names the columns it cannot find", () => {
    expect(readDepreciationRows([["Název", "Druh"]])).toEqual({ ok: false, missingHeaders: ["Datum", "Peněžní suma"] });
    expect(readDepreciationRows([["Datum", "Peněžní suma"]])).toEqual({ ok: false, missingHeaders: ["Druh"] });
    expect(readDepreciationRows([["Název"], ["Kotel"]])).toEqual({ ok: false, missingHeaders: ["Peněžní suma", "Druh"] });
    expect(readDepreciationRows([])).toEqual({ ok: false, missingHeaders: ["Peněžní suma", "Druh"] });
  });
});

// covers: SCN-TAX-DEPRECIATION, SCN-TAX-FLAT-RATE
describe("taxOverview with depreciation from Zásoby a majetek", () => {
  const income = readTaxRows(HEADER, [row("2026-01-05", "PD", "Byt A", 100000), row("2026-12-31", "VDZ", "Byt A", 20000)], 4);
  const assets = readDepreciationRows([
    ASSETS_HEADER,
    asset(46387, "Odpisy", "Byt A", -20000),
    asset(46387, "Odpisy", "Byt B", -5000),
    asset(46387, "Odpisy, které není možné uplatnit", "Byt B", -3000),
  ]);
  const entries = [...(income.ok ? income.entries : []), ...(assets.ok ? assets.entries : [])];

  it("counts both sheets: depreciation recorded on both is counted twice, not merged", () => {
    const overview = taxOverview(entries, 2026);
    expect(overview.properties).toEqual([
      {
        property: "Byt A",
        totals: { taxableIncome: 100000, nonTaxableIncome: 0, taxableExpenses: 0, closingExpenses: 40000, nonTaxableExpenses: 0, taxResult: 60000 },
      },
      {
        property: "Byt B",
        totals: { taxableIncome: 0, nonTaxableIncome: 0, taxableExpenses: 0, closingExpenses: 5000, nonTaxableExpenses: 3000, taxResult: -5000 },
      },
    ]);
    // Depreciation that cannot be claimed is no actual expense: 45 000, not 48 000.
    expect(overview.comparison.actualExpenses).toBe(45000);
  });

  it("shows where the depreciation comes from, so a duplicate is easy to see", () => {
    expect(taxOverview(entries, 2026).depreciation).toEqual({
      properties: [
        { property: "Byt A", closingRows: 20000, assets: 20000, assetsNonDeductible: 0 },
        { property: "Byt B", closingRows: 0, assets: 5000, assetsNonDeductible: 3000 },
      ],
      total: { property: "", closingRows: 20000, assets: 25000, assetsNonDeductible: 3000 },
    });
  });

  it("has no depreciation breakdown in a year without depreciation from Zásoby a majetek", () => {
    expect(taxOverview(income.ok ? income.entries : [], 2026).depreciation).toBeNull();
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
