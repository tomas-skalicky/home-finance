import { INCOME_EXPENSES, RECEIVABLES_PAYABLES, findColumns } from "@home-finance/rules";
import { describe, expect, it } from "vitest";
import {
  DEMO_ASSETS_HEADERS,
  DEMO_ASSETS_HEADER_ROW_NUMBER,
  DEMO_ASSETS_ROWS,
  DEMO_INCOME_HEADERS,
  DEMO_INCOME_ROWS,
  DEMO_LISTS,
  DEMO_RECEIVABLES_HEADERS,
  DEMO_RECEIVABLES_ROWS,
  dateSerial,
  demoSetupRequests,
  demoSpreadsheetBody,
  listColumns,
} from "./demoSpreadsheet";
import { detectExtraColumns, proposeAlerts, proposeRecurring, readDepreciationRows, readReceivables, sortListItems } from "@home-finance/rules";

// covers: SCN-DEMO
describe("demo spreadsheet", () => {
  it("has every header the rules require", () => {
    expect(findColumns(DEMO_INCOME_HEADERS, INCOME_EXPENSES.headers).ok).toBe(true);
    expect(findColumns(DEMO_RECEIVABLES_HEADERS, RECEIVABLES_PAYABLES.headers).ok).toBe(true);
  });

  it("has a list for every named range the rules use", () => {
    const used = [
      ...Object.values(INCOME_EXPENSES.taxCategoryRangeByDocumentType),
      ...Object.values(INCOME_EXPENSES.transactionTypeRangeByTaxCategoryCode),
      ...RECEIVABLES_PAYABLES.dependentColumns.flatMap((c) => Object.values(c.rangeNameByItemType)),
    ];
    for (const name of used) expect(DEMO_LISTS[name]?.length, name).toBeGreaterThan(0);
  });

  // covers: SCN-LISTS-SORTED
  it("has every list in alphabetical order", () => {
    for (const [name, values] of Object.entries(DEMO_LISTS)) expect(values, name).toEqual(sortListItems(values));
  });

  it("uses only listed values in its rows", () => {
    const docIndex = DEMO_INCOME_HEADERS.indexOf(INCOME_EXPENSES.headers.documentType);
    const taxIndex = DEMO_INCOME_HEADERS.indexOf(INCOME_EXPENSES.headers.taxCategoryCode);
    const typeIndex = DEMO_INCOME_HEADERS.indexOf(INCOME_EXPENSES.headers.transactionType);
    for (const row of DEMO_INCOME_ROWS) {
      const docType = String(row[docIndex]) as keyof typeof INCOME_EXPENSES.taxCategoryRangeByDocumentType;
      const taxCode = String(row[taxIndex]) as keyof typeof INCOME_EXPENSES.transactionTypeRangeByTaxCategoryCode;
      expect(DEMO_LISTS[INCOME_EXPENSES.taxCategoryRangeByDocumentType[docType]]).toContain(taxCode);
      expect(DEMO_LISTS[INCOME_EXPENSES.transactionTypeRangeByTaxCategoryCode[taxCode]]).toContain(row[typeIndex]);
    }
    const itemIndex = DEMO_RECEIVABLES_HEADERS.indexOf(RECEIVABLES_PAYABLES.headers.itemType);
    for (const row of DEMO_RECEIVABLES_ROWS) {
      const itemType = String(row[itemIndex]) as "Pohledávka" | "Závazek";
      for (const dependent of RECEIVABLES_PAYABLES.dependentColumns) {
        const index = DEMO_RECEIVABLES_HEADERS.indexOf(RECEIVABLES_PAYABLES.headers[dependent.columnKey]);
        expect(DEMO_LISTS[dependent.rangeNameByItemType[itemType]]).toContain(row[index]);
      }
    }
  });

  it("has depreciation on Zásoby a majetek that the tax overview finds", () => {
    const result = readDepreciationRows([["Zásoby a majetek (demo)"], DEMO_ASSETS_HEADERS, ...DEMO_ASSETS_ROWS]);
    expect(result).toMatchObject({ ok: true, headerRowNumber: DEMO_ASSETS_HEADER_ROW_NUMBER, hasPropertyColumn: true });
    expect(result.ok && result.entries.map((e) => [e.bucket, e.amount])).toEqual([
      ["closingExpenses", 12000],
      ["nonTaxableExpenses", 4000],
    ]);
  });

  it("puts the header rows where the rules expect them", () => {
    const [income, receivables] = demoSpreadsheetBody().sheets;
    const headerCells = (sheet: typeof income, rowNumber: number) =>
      sheet!.data[0]!.rowData[rowNumber - 1]!.values.map((v) => ("stringValue" in v.userEnteredValue ? v.userEnteredValue.stringValue : null));
    expect(headerCells(income, INCOME_EXPENSES.headerRowNumber)).toEqual(DEMO_INCOME_HEADERS);
    expect(headerCells(receivables, RECEIVABLES_PAYABLES.headerRowNumber)).toEqual(DEMO_RECEIVABLES_HEADERS);
  });

  it("creates a named range per list and two dropdowns", () => {
    const requests = demoSetupRequests();
    expect(requests.filter((r) => "addNamedRange" in r)).toHaveLength(Object.keys(DEMO_LISTS).length);
    expect(requests.filter((r) => "setDataValidation" in r)).toHaveLength(2);
  });

  it("converts dates to Sheets serial numbers", () => {
    expect(dateSerial("1899-12-31")).toBe(1);
    expect(dateSerial("2026-01-01")).toBe(46023);
  });
});

// covers: SCN-DEMO, SCN-ALERT-PROPOSE
describe("demo for alerts", () => {
  it("puts the tenants in column J of Seznamy, without e-mail addresses (those are in Upozornění)", () => {
    const columns = listColumns();
    expect(columns[9]!.rangeName).toBe("bereich__odberatelia");
    expect(columns.every((c) => c.values.every((v) => !v.includes("@")))).toBe(true);
    expect(demoSpreadsheetBody().sheets.map((s) => s.properties.title)).toEqual(["Příjmy a výdaje", "Pohledávky a závazky", "Zásoby a majetek", "Seznamy"]);
  });

  it("has a liability to a tenant that gets no proposal", () => {
    const result = readReceivables(DEMO_RECEIVABLES_HEADERS, DEMO_RECEIVABLES_ROWS, detectExtraColumns(DEMO_RECEIVABLES_HEADERS), 7);
    const proposals = proposeAlerts({ rows: result.ok ? result.rows : [], saved: [], defaultSubtype: "Nájemné" });
    expect(DEMO_LISTS["bereich__odberatelia"]).toContain("Nájemce D (demo)");
    expect(proposals.map((p) => p.counterparty)).toEqual(["Nájemce A (demo)", "Nájemce B (demo)", "Nájemce C (demo)"]);
  });

  it("has two monthly rents the alerts propose", () => {
    const result = readReceivables(DEMO_RECEIVABLES_HEADERS, DEMO_RECEIVABLES_ROWS, detectExtraColumns(DEMO_RECEIVABLES_HEADERS), 7);
    expect(result.ok).toBe(true);
    const proposals = proposeRecurring(result.ok ? result.rows : []);
    expect(proposals.map((p) => [p.counterparty, p.period, p.dueDay, p.amount, p.unpaidCount])).toEqual([
      ["Nájemce A (demo)", "monthly", 15, 15000, 1],
      ["Nájemce B (demo)", "monthly", 10, 12000, 0],
    ]);
  });
});
