import { describe, expect, it } from "vitest";
import { guessHeaderRow } from "./headerRow";

const HEADER = ["Datum", "Název", "Druh", "Nemovitost", "Peněžní suma", "Poznámka"];

// covers: SCN-OTHER-SHEETS
describe("guessHeaderRow", () => {
  it("takes row 1 when the table starts there", () => {
    expect(guessHeaderRow([HEADER, ["1. 1. 2026", "Linka", "Pořízení", "Byt B", "-60000", ""]])).toBe(1);
  });

  it("passes over a title and empty rows above the table", () => {
    expect(guessHeaderRow([["Zásoby a majetek"], HEADER, ["1. 1. 2026", "Linka", "Pořízení", "Byt B", "-60000"]])).toBe(2);
    expect(guessHeaderRow([["Přehled za rok", "2026"], [], HEADER])).toBe(3);
  });

  it("looks only at the top 10 rows and falls back to row 1", () => {
    expect(guessHeaderRow([])).toBe(1);
    expect(guessHeaderRow([["Poznámka"], ["jen text"]])).toBe(1);
    expect(guessHeaderRow([...Array.from({ length: 10 }, () => ["x"]), HEADER])).toBe(1);
  });
});
