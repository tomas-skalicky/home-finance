import { describe, expect, it } from "vitest";
import { FREE_TEXT_MIN_CH, MAX_FIELD_CH, MIN_FIELD_CH, fieldWidth } from "./fieldWidths";

// covers: SCN-ADD-ROW
describe("fieldWidth", () => {
  it("gives dates and amounts a field as long as their values", () => {
    expect(fieldWidth(["5. 1. 2026", "12. 11. 2026"], "Datum", "text")).toBe(13);
    expect(fieldWidth(["15 000,00", "2 400,00"], "Částka", "text")).toBe(10);
  });

  it("gives free text at least a medium field, and long notes a long one", () => {
    expect(fieldWidth(["leden", "únor"], "Poznámka", "text")).toBe(FREE_TEXT_MIN_CH);
    expect(fieldWidth(["x".repeat(30)], "Poznámka", "text")).toBe(31);
    expect(fieldWidth(["x".repeat(300)], "Poznámka", "text")).toBe(MAX_FIELD_CH);
  });

  it("sizes a dropdown by its longest choice", () => {
    expect(fieldWidth(["PD", "PN", "VD"], "Daňový / Nedaňový", "select")).toBe(14);
    expect(fieldWidth(["Pojištění nemovitosti", "Nájemné"], "Popis transakce", "select")).toBe(25);
  });

  it("keeps empty columns usable", () => {
    expect(fieldWidth([], "Č.", "text")).toBe(MIN_FIELD_CH);
    expect(fieldWidth(["", " "], "Nemovitost", "text")).toBe(10);
  });
});
