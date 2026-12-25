import { describe, expect, it } from "vitest";
import { repeatRowValues, shiftDateText } from "./repeat";

// covers: SCN-REPEAT-ROW
describe("shiftDateText", () => {
  it("moves dates one month ahead in the format they came in", () => {
    expect(shiftDateText("15. 3. 2026", 1)).toBe("15. 4. 2026");
    expect(shiftDateText("15.3.2026", 1)).toBe("15.4.2026");
    expect(shiftDateText("05.03.2026", 1)).toBe("05.04.2026");
    expect(shiftDateText("05.12.2026", 1)).toBe("05.01.2027");
    expect(shiftDateText("2026-03-15", 1)).toBe("2026-04-15");
    expect(shiftDateText(" 1. 12. 2026 ", 1)).toBe("1. 1. 2027");
  });

  it("uses the last day of a shorter month", () => {
    expect(shiftDateText("31. 1. 2026", 1)).toBe("28. 2. 2026");
    expect(shiftDateText("2028-01-31", 1)).toBe("2028-02-29");
    expect(shiftDateText("31. 3. 2026", 1)).toBe("30. 4. 2026");
  });

  it("leaves anything else alone", () => {
    expect(shiftDateText("31. 2. 2026", 1)).toBeNull();
    expect(shiftDateText("15 000,00", 1)).toBeNull();
    expect(shiftDateText("P-2026-001", 1)).toBeNull();
    expect(shiftDateText("", 1)).toBeNull();
  });
});

// covers: SCN-REPEAT-ROW
describe("repeatRowValues", () => {
  it("repeats a receivable: dates a month later, paid column cleared", () => {
    const headers = [
      "Datum vzniku",
      "Pohledávka / Závazek",
      "Typ pohledávky / závazku",
      "Odběratel / Dodavatel",
      "Druh pohledávky / závazku",
      "Částka",
      "Splatnost",
      "Uhrazeno",
    ];
    const row = ["1. 4. 2026", "Pohledávka", "Nájemné", "Nájemce A", "Krátkodobá", "15 000,00", "15. 4. 2026", "ano"];
    expect(repeatRowValues(headers, row)).toEqual(["1. 5. 2026", "Pohledávka", "Nájemné", "Nájemce A", "Krátkodobá", "15 000,00", "15. 5. 2026", ""]);
  });

  it("clears a paid column holding the payment date instead of moving it", () => {
    const headers = ["Splatnost", "Datum úhrady", "Částka"];
    expect(repeatRowValues(headers, ["10. 4. 2026", "9. 4. 2026", "1 800"])).toEqual(["10. 5. 2026", "", "1 800"]);
  });

  it("clears the amount paid and the shortfall, so the new row starts unpaid", () => {
    const headers = ["Splatnost", "Částka", "Datum inkasa / úhrady", "Částka inkasa / úhrady", "Nedoplatek pohledávky / závazku"];
    expect(repeatRowValues(headers, ["10. 4. 2026", "15 000,00", "9. 4. 2026", "5 000,00", "10 000,00"])).toEqual(["10. 5. 2026", "15 000,00", "", "", ""]);
  });

  it("repeats an income row: the document number is cleared, the document type kept", () => {
    const headers = ["Datum", "Číslo dokladu", "Druh dokladu", "Daňový / Nedaňový", "Popis transakce", "Částka", "Poznámka"];
    const row = ["5. 2. 2026", "P-2026-002", "Příjem", "PD", "Nájemné", "15 000,00", "únor"];
    expect(repeatRowValues(headers, row)).toEqual(["5. 3. 2026", "", "Příjem", "PD", "Nájemné", "15 000,00", "únor"]);
  });

  it("leaves formula cells empty", () => {
    const headers = ["Datum", "Částka", "Celkem"];
    expect(repeatRowValues(headers, ["5. 2. 2026", "100", "121"], [false, false, true])).toEqual(["5. 3. 2026", "100", ""]);
  });
});
