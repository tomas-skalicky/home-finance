import { describe, expect, it } from "vitest";
import { incomeExpensesChanges, receivablesPayablesChanges } from "./dependentFields";

// These mirror apps-script/prijmy-a-vydavky.js and apps-script/pohladavky-a-zavazky.js.
describe("incomeExpensesChanges", () => {
  it("document type: tax category gets its list, transaction type is blocked", () => {
    expect(incomeExpensesChanges("documentType", "Příjem")).toEqual([
      { columnKey: "taxCategoryCode", kind: "range", rangeName: "bereich__danovy_alebo_nedanovy_prijem" },
      { columnKey: "transactionType", kind: "blocked" },
    ]);
    expect(incomeExpensesChanges("documentType", "Závěrkový")[0]).toEqual({
      columnKey: "taxCategoryCode",
      kind: "range",
      rangeName: "bereich__danovy_zavierkovy",
    });
  });

  it("tax category: transaction type gets its list", () => {
    expect(incomeExpensesChanges("taxCategoryCode", "VN")).toEqual([
      { columnKey: "transactionType", kind: "range", rangeName: "bereich__druhy_nedanovych_vydavkov" },
    ]);
  });

  it("unknown values leave the dependent column alone but still block the transaction type", () => {
    expect(incomeExpensesChanges("documentType", "Něco jiného")).toEqual([
      { columnKey: "taxCategoryCode", kind: "unknown", value: "Něco jiného" },
      { columnKey: "transactionType", kind: "blocked" },
    ]);
    expect(incomeExpensesChanges("taxCategoryCode", "XX")).toEqual([
      { columnKey: "transactionType", kind: "unknown", value: "XX" },
    ]);
  });

  it("empty values and the transaction type itself change nothing", () => {
    expect(incomeExpensesChanges("documentType", "")).toEqual([]);
    expect(incomeExpensesChanges("documentType", "  ")).toEqual([]);
    expect(incomeExpensesChanges("taxCategoryCode", null)).toEqual([]);
    expect(incomeExpensesChanges("transactionType", "Nájemné")).toEqual([]);
  });

  it("does not treat inherited object keys as configured values", () => {
    expect(incomeExpensesChanges("taxCategoryCode", "toString")).toEqual([
      { columnKey: "transactionType", kind: "unknown", value: "toString" },
    ]);
  });
});

describe("receivablesPayablesChanges", () => {
  it("item type: all three dependent columns get the list for receivables", () => {
    expect(receivablesPayablesChanges("itemType", "Pohledávka")).toEqual([
      { columnKey: "itemSubtype", kind: "range", rangeName: "bereich__typy_pohladavok" },
      { columnKey: "counterparty", kind: "range", rangeName: "bereich__odberatelia" },
      { columnKey: "itemKind", kind: "range", rangeName: "bereich__druhy_pohladavok" },
    ]);
  });

  it("item type: payables get their lists", () => {
    expect(receivablesPayablesChanges("itemType", "Závazek").map((c) => c.kind === "range" && c.rangeName)).toEqual([
      "bereich__typy_zavazkov",
      "bereich__dodavatelia",
      "bereich__druhy_zavazkov",
    ]);
  });

  it("other columns, empty and unknown values", () => {
    expect(receivablesPayablesChanges("counterparty", "Někdo")).toEqual([]);
    expect(receivablesPayablesChanges("itemType", "")).toEqual([]);
    expect(receivablesPayablesChanges("itemType", "Jiné").every((c) => c.kind === "unknown")).toBe(true);
  });
});
