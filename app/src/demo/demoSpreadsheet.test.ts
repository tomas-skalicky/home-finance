import { INCOME_EXPENSES, RECEIVABLES_PAYABLES, findColumns } from "@home-finance/rules";
import { describe, expect, it } from "vitest";
import {
  DEMO_INCOME_HEADERS,
  DEMO_INCOME_ROWS,
  DEMO_LISTS,
  DEMO_RECEIVABLES_HEADERS,
  DEMO_RECEIVABLES_ROWS,
  dateSerial,
  DEMO_TENANT_EMAILS,
  demoSetupRequests,
  demoSpreadsheetBody,
  listColumns,
} from "./demoSpreadsheet";
import { TENANT_EMAILS, detectExtraColumns, proposeRecurring, readReceivables } from "@home-finance/rules";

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
  it("puts the tenants in column J and their e-mails in column K of Seznamy", () => {
    const columns = listColumns();
    expect(columns[9]!.rangeName).toBe(TENANT_EMAILS.namesRangeName);
    expect(columns[10]!.rangeName).toBeNull();
    expect(columns[10]!.values).toEqual(columns[9]!.values.map((name) => DEMO_TENANT_EMAILS[name]));
    expect(demoSpreadsheetBody().sheets[2]!.properties.title).toBe("Seznamy");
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
