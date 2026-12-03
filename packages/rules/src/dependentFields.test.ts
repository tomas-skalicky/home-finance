import { describe, expect, it } from "vitest";
import { DEPENDENT_SHEETS, finalDependentRanges, incomeExpensesChanges, receivablesPayablesChanges } from "./dependentFields";

// These mirror apps-script/prijmy-a-vydavky.js and apps-script/pohladavky-a-zavazky.js.
// covers: SCN-ONEDIT, SCN-ADD-ROW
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

// covers: SCN-ONEDIT, SCN-ADD-ROW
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

// covers: SCN-ADD-ROW
describe("finalDependentRanges", () => {
  const income = DEPENDENT_SHEETS.incomeExpenses;
  const changes = income.changes as (key: string, value: unknown) => ReturnType<typeof incomeExpensesChanges>;

  it("follows the whole chain of a finished row", () => {
    expect(finalDependentRanges(changes, income.rootKey, { documentType: "Výdaj", taxCategoryCode: "VD", transactionType: "Opravy" })).toEqual({
      taxCategoryCode: "bereich__danovy_alebo_nedanovy_vydaj",
      transactionType: "bereich__druhy_danovych_vydavkov",
    });
  });

  it("leaves the transaction type without a list until a tax category is chosen", () => {
    expect(finalDependentRanges(changes, income.rootKey, { documentType: "Příjem" })).toEqual({
      taxCategoryCode: "bereich__danovy_alebo_nedanovy_prijem",
    });
  });

  it("gives nothing for an empty root", () => {
    expect(finalDependentRanges(changes, income.rootKey, {})).toEqual({});
  });

  it("covers the receivables chain", () => {
    const receivables = DEPENDENT_SHEETS.receivablesPayables;
    expect(
      finalDependentRanges(receivables.changes as (key: string, value: unknown) => ReturnType<typeof receivablesPayablesChanges>, receivables.rootKey, {
        itemType: "Závazek",
      }),
    ).toEqual({ itemSubtype: "bereich__typy_zavazkov", counterparty: "bereich__dodavatelia", itemKind: "bereich__druhy_zavazkov" });
  });
});
