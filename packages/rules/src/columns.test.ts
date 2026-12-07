import { describe, expect, it } from "vitest";
import { columnNumberToLetter, findColumns, isCheckHeader, normalizeHeader } from "./columns";

// covers: SCN-ONEDIT, SCN-SHEET-STRUCTURE
describe("columnNumberToLetter", () => {
  it.each([
    [1, "A"],
    [26, "Z"],
    [27, "AA"],
    [52, "AZ"],
    [53, "BA"],
    [702, "ZZ"],
    [703, "AAA"],
  ])("%i → %s", (number, letter) => {
    expect(columnNumberToLetter(number)).toBe(letter);
  });

  it("rejects numbers below 1 and non-integers", () => {
    expect(() => columnNumberToLetter(0)).toThrow(RangeError);
    expect(() => columnNumberToLetter(1.5)).toThrow(RangeError);
  });
});

// covers: SCN-SHEET-STRUCTURE
describe("normalizeHeader", () => {
  it("collapses whitespace and line breaks", () => {
    expect(normalizeHeader("  Daňový /\n Nedaňový ")).toBe("Daňový / Nedaňový");
  });

  it("turns empty cells into empty strings", () => {
    expect(normalizeHeader(null)).toBe("");
    expect(normalizeHeader(undefined)).toBe("");
  });
});

// covers: SCN-SHEET-STRUCTURE, SCN-ONEDIT
describe("findColumns", () => {
  const headers = { documentType: "Druh dokladu", amount: "Částka" };

  it("finds columns wherever they are", () => {
    const result = findColumns(["Datum", "Částka", "", "Druh\ndokladu"], headers);
    expect(result).toEqual({
      ok: true,
      columns: {
        documentType: { index: 3, number: 4, letter: "D" },
        amount: { index: 1, number: 2, letter: "B" },
      },
    });
  });

  it("reports every missing header", () => {
    expect(findColumns(["Datum"], headers)).toEqual({ ok: false, missingHeaders: ["Druh dokladu", "Částka"] });
  });
});

// covers: SCN-ADD-ROW
describe("isCheckHeader", () => {
  it("recognises headers of check results", () => {
    for (const header of ["Stav dokladu", "Kontrola", "Stav", "Chyba v řádku", "STATUS", "Ověření (vzorec)"]) expect(isCheckHeader(header)).toBe(true);
  });

  it("leaves headers of entry values alone", () => {
    for (const header of ["Datum", "Číslo dokladu", "Druh dokladu", "Stavební úpravy", "Poznámka", "Částka", ""]) expect(isCheckHeader(header)).toBe(false);
  });
});
