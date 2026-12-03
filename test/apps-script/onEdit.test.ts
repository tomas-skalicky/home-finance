// The onEdit behaviour of the Apps Script, cell by cell. Written against the original scripts
// before they were changed to use @home-finance/rules, so both must pass.
import { describe, expect, it } from "vitest";
import { runEdit, type SheetSpec } from "./harness";

const INCOME: SheetSpec = {
  name: "Příjmy a výdaje",
  rows: { 3: ["Datum", "Druh dokladu", "Daňový /\nNedaňový", "Popis transakce", "Částka"] },
};
const RECEIVABLES: SheetSpec = {
  name: "Pohledávky a závazky",
  rows: { 6: ["Datum", "Pohledávka / Závazek", "Typ pohledávky / závazku", "Odběratel / Dodavatel", "Druh pohledávky / závazku"] },
};
const OTHER: SheetSpec = { name: "Přehled", rows: { 1: ["Druh dokladu"] } };
const SHEETS = [INCOME, RECEIVABLES, OTHER];
const ALL_RANGES = [
  "bereich__danovy_alebo_nedanovy_prijem",
  "bereich__danovy_alebo_nedanovy_vydaj",
  "bereich__danovy_zavierkovy",
  "bereich__druhy_danovych_prijmov",
  "bereich__druhy_nedanovych_prijmov",
  "bereich__druhy_danovych_vydavkov",
  "bereich__druhy_nedanovych_vydavkov",
  "bereich__druhy_zavierkovy",
  "bereich__typy_pohladavok",
  "bereich__typy_zavazkov",
  "bereich__odberatelia",
  "bereich__dodavatelia",
  "bereich__druhy_pohladavok",
  "bereich__druhy_zavazkov",
];

const edit = (sheet: string, row: number, column: number, value: unknown, extra = {}) =>
  runEdit({ sheets: SHEETS, namedRanges: ALL_RANGES, edit: { sheet, row, column, value, ...extra } });

// covers: SCN-ONEDIT
describe("Příjmy a výdaje", () => {
  it("document type sets the tax category list and blocks the transaction type", () => {
    expect(edit(INCOME.name, 7, 2, "Příjem")).toEqual([
      "C7 list bereich__danovy_alebo_nedanovy_prijem",
      "C7 clear",
      "D7 list A1",
      "D7 clear",
    ]);
    expect(edit(INCOME.name, 8, 2, "Výdaj")[0]).toBe("C8 list bereich__danovy_alebo_nedanovy_vydaj");
  });

  it("tax category sets the transaction type list", () => {
    expect(edit(INCOME.name, 7, 3, "VDZ")).toEqual(["D7 list bereich__druhy_zavierkovy", "D7 clear"]);
  });

  it("ignores other columns, header rows, empty values and multi-cell edits", () => {
    expect(edit(INCOME.name, 7, 4, "Nájemné")).toEqual([]);
    expect(edit(INCOME.name, 7, 5, "100")).toEqual([]);
    expect(edit(INCOME.name, 3, 2, "Příjem")).toEqual([]);
    expect(edit(INCOME.name, 7, 2, "")).toEqual([]);
    expect(edit(INCOME.name, 7, 2, "Příjem", { numRows: 2 })).toEqual([]);
  });

  it("unknown values leave the dependent column alone", () => {
    expect(edit(INCOME.name, 7, 2, "Něco")).toEqual(["D7 list A1", "D7 clear"]);
    expect(edit(INCOME.name, 7, 3, "XX")).toEqual([]);
  });

  it("a missing named range leaves that column alone", () => {
    const operations = runEdit({ sheets: SHEETS, namedRanges: [], edit: { sheet: INCOME.name, row: 7, column: 2, value: "Příjem" } });
    expect(operations).toEqual(["D7 list A1", "D7 clear"]);
  });

  it("does nothing when a required header is missing", () => {
    const broken: SheetSpec = { name: INCOME.name, rows: { 3: ["Datum", "Druh dokladu", "Popis transakce"] } };
    expect(runEdit({ sheets: [broken], namedRanges: ALL_RANGES, edit: { sheet: INCOME.name, row: 7, column: 2, value: "Příjem" } })).toEqual([]);
  });
});

// covers: SCN-ONEDIT
describe("Pohledávky a závazky", () => {
  it("item type sets all three dependent lists", () => {
    expect(edit(RECEIVABLES.name, 9, 2, "Pohledávka")).toEqual([
      "C9 list bereich__typy_pohladavok",
      "C9 clear",
      "D9 list bereich__odberatelia",
      "D9 clear",
      "E9 list bereich__druhy_pohladavok",
      "E9 clear",
    ]);
    expect(edit(RECEIVABLES.name, 9, 2, "Závazek").filter((o) => o.includes("list"))).toEqual([
      "C9 list bereich__typy_zavazkov",
      "D9 list bereich__dodavatelia",
      "E9 list bereich__druhy_zavazkov",
    ]);
  });

  it("ignores other columns, the header row and unknown values", () => {
    expect(edit(RECEIVABLES.name, 9, 3, "Nájem")).toEqual([]);
    expect(edit(RECEIVABLES.name, 6, 2, "Pohledávka")).toEqual([]);
    expect(edit(RECEIVABLES.name, 9, 2, "Jiné")).toEqual([]);
  });
});

// covers: SCN-ONEDIT
it("ignores sheets without a handler", () => {
  expect(edit(OTHER.name, 2, 1, "Příjem")).toEqual([]);
});
