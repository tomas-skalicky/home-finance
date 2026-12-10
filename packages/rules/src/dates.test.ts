import { describe, expect, it } from "vitest";
import { addDays, daysBetween, fromSheetsSerial, isIsoDate, parseAmount, parseDate, sheetDate } from "./dates";

// covers: SCN-ALERT-PROPOSE, SCN-OVERDUE-CHECK
describe("dates", () => {
  it("validates ISO dates including month lengths", () => {
    expect(isIsoDate("2026-02-28")).toBe(true);
    expect(isIsoDate("2026-02-29")).toBe(false);
    expect(isIsoDate("2028-02-29")).toBe(true);
    expect(isIsoDate("2026-13-01")).toBe(false);
  });

  it("parses what sheet cells hold", () => {
    expect(parseDate("2026-03-15")).toBe("2026-03-15");
    expect(parseDate("15. 3. 2026")).toBe("2026-03-15");
    expect(parseDate("5.1.2026")).toBe("2026-01-05");
    expect(parseDate(46096)).toBe("2026-03-15");
    expect(parseDate(new Date(2026, 2, 15))).toBe("2026-03-15");
    expect(parseDate("31. 2. 2026")).toBeNull();
    expect(parseDate("ne")).toBeNull();
    expect(parseDate("")).toBeNull();
  });

  it("converts Sheets serial numbers", () => {
    expect(fromSheetsSerial(1)).toBe("1899-12-31");
    expect(fromSheetsSerial(46023)).toBe("2026-01-01");
  });

  it("adds days and counts days across months and years", () => {
    expect(addDays("2026-01-30", 5)).toBe("2026-02-04");
    expect(addDays("2026-12-30", 3)).toBe("2027-01-02");
    expect(daysBetween("2026-02-25", "2026-03-04")).toBe(7);
  });

  it("parses amounts", () => {
    expect(parseAmount(1200)).toBe(1200);
    expect(parseAmount("15 000,00")).toBe(15000);
    expect(parseAmount("15 000,50 Kč")).toBe(15000.5);
    expect(parseAmount("1200.5")).toBe(1200.5);
    expect(parseAmount("abc")).toBeNull();
    expect(parseAmount("")).toBeNull();
  });
});

// covers: SCN-TEMPLATE-RECORD, SCN-PAY-FORM
describe("sheetDate", () => {
  it("writes a date as DD.MM.YYYY, as the sheets show dates", () => {
    expect(sheetDate("2027-01-05")).toBe("05.01.2027");
    expect(sheetDate("2026-12-31")).toBe("31.12.2026");
    expect(parseDate(sheetDate("2027-01-05"))).toBe("2027-01-05");
  });
});
