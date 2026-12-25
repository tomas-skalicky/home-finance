import { describe, expect, it } from "vitest";
import type { ReceivableRow } from "./alerts";
import { openReceivables, templatesToRecord } from "./overview";
import { type RecordedItem, type SavedTemplate, templateFromAlert } from "./templates";

const receivable = (rowNumber: number, dueDate: string | null, state: Partial<ReceivableRow> = {}): ReceivableRow => ({
  rowNumber,
  counterparty: "Nájemce A",
  itemSubtype: "Nájemné",
  property: "",
  amount: 15000,
  dueDate,
  paid: false,
  ...state,
});

const template = (changes: Partial<SavedTemplate> = {}): SavedTemplate => ({
  ...templateFromAlert(
    {
      active: true,
      counterparty: "Nájemce A",
      tenantEmail: "",
      itemSubtype: "Nájemné",
      property: "",
      amount: 15000,
      period: "monthly",
      dueDay: 15,
      dueMonth: null,
      graceDays: 0,
      lastAlertedPeriod: "",
      note: "",
    },
    { itemKind: "Krátkodobá", mapping: { documentType: "Příjem", taxCategoryCode: "PD", transactionType: "Nájemné" } },
  ),
  rowNumber: 2,
  ...changes,
});

// covers: SCN-OVERVIEW
describe("openReceivables", () => {
  it("lists unpaid receivables past their due date, the oldest first", () => {
    const rows = [receivable(9, "2026-04-15"), receivable(8, "2026-03-15"), receivable(7, "2026-02-15", { paid: true }), receivable(10, "2026-04-25")];
    expect(openReceivables(rows, [], "2026-04-25")).toMatchObject([
      { kind: "recorded", row: { rowNumber: 8 }, daysOverdue: 41 },
      { kind: "recorded", row: { rowNumber: 9 }, daysOverdue: 10 },
    ]);
  });

  it("lists a partly paid receivable also before its due date, and one without a due date last", () => {
    const rows = [receivable(7, null, { remaining: 100 }), receivable(8, "2026-05-15", { remaining: 5000 }), receivable(9, null)];
    expect(openReceivables(rows, [], "2026-04-25")).toMatchObject([
      { row: { rowNumber: 8 }, daysOverdue: null },
      { row: { rowNumber: 7 }, daysOverdue: null },
    ]);
  });

  it("names an alerted item whose receivable is not in the sheet, also when it was alerted already", () => {
    const rows = [receivable(8, "2026-03-15", { paid: true })];
    const missing = [{ kind: "missing", periodKey: "2026-04", dueDate: "2026-04-15", daysOverdue: 10 }];
    expect(openReceivables(rows, [template()], "2026-04-25")).toMatchObject(missing);
    expect(openReceivables(rows, [template({ lastAlertedPeriod: "2026-04" })], "2026-04-25")).toMatchObject(missing);
    expect(openReceivables(rows, [template({ alert: "off" })], "2026-04-25")).toEqual([]);
  });

  it("names an unpaid receivable of an alerted item once", () => {
    expect(openReceivables([receivable(9, "2026-04-15")], [template()], "2026-04-25")).toHaveLength(1);
  });
});

// covers: SCN-OVERVIEW
describe("templatesToRecord", () => {
  const item = (dueDate: string, entryDate: string): RecordedItem => ({ ...receivable(8, dueDate), itemType: "Pohledávka", itemKind: "Krátkodobá", entryDate });

  it("lists active templates whose usual entry date has come and whose period has no row", () => {
    // Usually entered 14 days before the due date: on the 1st.
    const items = [item("2026-03-15", "2026-03-01"), item("2026-04-15", "2026-04-01")];
    expect(templatesToRecord([template()], items, "2026-04-30")).toEqual([]);
    expect(templatesToRecord([template()], items, "2026-05-01")).toMatchObject([{ next: { periodKey: "2026-05", dueDate: "2026-05-15" } }]);
    expect(templatesToRecord([template({ active: false })], items, "2026-05-01")).toEqual([]);
  });
});
