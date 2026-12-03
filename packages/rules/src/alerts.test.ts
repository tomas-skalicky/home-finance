import { describe, expect, it } from "vitest";
import {
  ALERT_HEADER_ROW,
  type AlertDefinition,
  type ReceivableRow,
  checkOverdue,
  definitionToRow,
  detectExtraColumns,
  dueDateInPeriod,
  isPeriodKey,
  parsePaid,
  proposeAlerts,
  periodKey,
  proposeRecurring,
  readDefinitions,
  readReceivables,
} from "./alerts";

const HEADER = [
  "Datum vzniku",
  "Pohledávka / Závazek",
  "Typ pohledávky / závazku",
  "Odběratel / Dodavatel",
  "Druh pohledávky / závazku",
  "Částka",
  "Splatnost",
  "Uhrazeno",
];

let rowNumber = 7;
function row(counterparty: string, dueDate: string | null, options: Partial<ReceivableRow> = {}): ReceivableRow {
  return { rowNumber: rowNumber++, counterparty, itemSubtype: "Nájemné", amount: 15000, dueDate, paid: true, ...options };
}

const monthly = (counterparty: string, months: string[], day = 15, amount = 15000) =>
  months.map((m) => row(counterparty, `${m}-${String(day).padStart(2, "0")}`, { amount }));

// covers: SCN-ALERT-PROPOSE
describe("detectExtraColumns and readReceivables", () => {
  it("finds due date, amount and paid by header text", () => {
    expect(detectExtraColumns(HEADER)).toEqual({ dueDate: 6, amount: 5, paid: 7 });
    expect(detectExtraColumns(["Datum splatnosti", "Suma Kč", "Datum úhrady"])).toEqual({ dueDate: 0, amount: 1, paid: 2 });
    expect(detectExtraColumns(["A", "B"])).toEqual({ dueDate: null, amount: null, paid: null });
  });

  it("reads only receivables, with parsed values", () => {
    const result = readReceivables(
      HEADER,
      [
        ["", "Pohledávka", "Nájemné", "Nájemce A", "Krátkodobá", "15 000,00", "15. 3. 2026", "ano"],
        ["", "Závazek", "Energie", "Dodavatel", "Krátkodobý", 1800, 46142, "ne"],
        ["", "Pohledávka", "Nájemné", "Nájemce A", "Krátkodobá", 15000, 46126, ""],
      ],
      detectExtraColumns(HEADER),
      7,
    );
    expect(result).toEqual({
      ok: true,
      rows: [
        { rowNumber: 7, counterparty: "Nájemce A", itemSubtype: "Nájemné", amount: 15000, dueDate: "2026-03-15", paid: true },
        { rowNumber: 9, counterparty: "Nájemce A", itemSubtype: "Nájemné", amount: 15000, dueDate: "2026-04-14", paid: false },
      ],
    });
  });

  it("treats dates and yes as paid, empty and no as unpaid", () => {
    expect(parsePaid("ano")).toBe(true);
    expect(parsePaid("12. 3. 2026")).toBe(true);
    expect(parsePaid(46096)).toBe(true);
    expect(parsePaid("ne")).toBe(false);
    expect(parsePaid("")).toBe(false);
    expect(parsePaid(null)).toBe(false);
  });
});

// covers: SCN-ALERT-PROPOSE
describe("proposeRecurring", () => {
  it("finds a monthly rent with its due day and amount", () => {
    const rows = monthly("Nájemce A", ["2026-01", "2026-02", "2026-03", "2026-04", "2026-05", "2026-06"]);
    const [proposal, ...rest] = proposeRecurring(rows);
    expect(rest).toEqual([]);
    expect(proposal).toMatchObject({
      counterparty: "Nájemce A",
      itemSubtype: "Nájemné",
      period: "monthly",
      dueDay: 15,
      dueMonth: null,
      amount: 15000,
      graceDays: 5,
      occurrences: 6,
      firstDueDate: "2026-01-15",
      lastDueDate: "2026-06-15",
      confidence: "high",
    });
  });

  it("tolerates one missing month and prefers the recent amount", () => {
    const rows = [...monthly("Nájemce B", ["2025-10", "2025-11"], 10, 12000), ...monthly("Nájemce B", ["2026-01", "2026-02", "2026-03"], 10, 12500)];
    expect(proposeRecurring(rows)[0]).toMatchObject({ period: "monthly", amount: 12500, confidence: "medium" });
  });

  it("finds quarterly and yearly receivables with their due month", () => {
    const quarterly = monthly("Nájemce C", ["2025-02", "2025-05", "2025-08", "2025-11"], 20);
    const yearly = monthly("Nájemce D", ["2023-06", "2024-06", "2025-06"], 30).map((r) => ({ ...r, itemSubtype: "Vyúčtování" }));
    const proposals = proposeRecurring([...quarterly, ...yearly]);
    expect(proposals.map((p) => [p.counterparty, p.period, p.dueMonth, p.dueDay])).toEqual([
      ["Nájemce C", "quarterly", 11, 20],
      ["Nájemce D", "yearly", 6, 30],
    ]);
  });

  it("ignores irregular, too short and undated series", () => {
    const irregular = monthly("X", ["2026-01", "2026-02", "2026-06", "2026-07"]);
    const short = monthly("Y", ["2026-01", "2026-02"]);
    const undated = [row("Z", null), row("Z", null), row("Z", null)];
    expect(proposeRecurring([...irregular, ...short, ...undated])).toEqual([]);
  });

  it("counts several receivables in one month once", () => {
    const rows = [...monthly("E", ["2026-01", "2026-02", "2026-03"]), row("E", "2026-03-20")];
    expect(proposeRecurring(rows)[0]?.occurrences).toBe(3);
  });
});

const definition: AlertDefinition = {
  active: true,
  counterparty: "Nájemce A",
  itemSubtype: "Nájemné",
  amount: 15000,
  period: "monthly",
  dueDay: 15,
  dueMonth: null,
  graceDays: 5,
  lastAlertedPeriod: "",
  note: "",
};

// covers: SCN-OVERDUE-CHECK
describe("periods and due dates", () => {
  it("names periods", () => {
    expect(periodKey("monthly", "2026-04-30")).toBe("2026-04");
    expect(periodKey("quarterly", "2026-04-30")).toBe("2026-Q2");
    expect(periodKey("yearly", "2026-04-30")).toBe("2026");
  });

  it("clamps the due day to the month and places quarterly and yearly due months", () => {
    expect(dueDateInPeriod({ ...definition, dueDay: 31 }, "2026-02-10")).toBe("2026-02-28");
    expect(dueDateInPeriod({ ...definition, period: "quarterly", dueMonth: 11 }, "2026-04-01")).toBe("2026-05-15");
    expect(dueDateInPeriod({ ...definition, period: "yearly", dueMonth: 6 }, "2026-01-01")).toBe("2026-06-15");
  });
});

// covers: SCN-OVERDUE-CHECK
describe("checkOverdue", () => {
  const april = (options: Partial<ReceivableRow> = {}) => row("Nájemce A", "2026-04-15", options);

  const paidMarch = () => row("Nájemce A", "2026-03-15");

  it("before the current deadline (due date + grace days) it checks the previous period", () => {
    expect(checkOverdue(definition, [paidMarch(), april({ paid: false })], "2026-04-20")).toMatchObject({ status: "paid", periodKey: "2026-03" });
    expect(checkOverdue(definition, [april({ paid: false })], "2026-04-20")).toMatchObject({ status: "overdue", periodKey: "2026-03", row: null });
  });

  it("is overdue after the deadline when unpaid", () => {
    const unpaid = april({ paid: false });
    expect(checkOverdue(definition, [unpaid], "2026-04-21")).toEqual({
      status: "overdue",
      periodKey: "2026-04",
      dueDate: "2026-04-15",
      row: unpaid,
      daysOverdue: 6,
    });
  });

  it("is overdue when the period's receivable is not recorded at all", () => {
    expect(checkOverdue(definition, [row("Nájemce A", "2026-03-15", { paid: false })], "2026-04-25")).toMatchObject({
      status: "overdue",
      periodKey: "2026-04",
      row: null,
    });
  });

  it("is fine when paid, and alerts only once per period", () => {
    expect(checkOverdue(definition, [april()], "2026-04-25").status).toBe("paid");
    expect(checkOverdue({ ...definition, lastAlertedPeriod: "2026-04" }, [april({ paid: false })], "2026-04-25").status).toBe("already-alerted");
  });

  it("does not miss a deadline that falls into the next month", () => {
    const late = { ...definition, dueDay: 28 };
    const march = row("Nájemce A", "2026-03-28", { paid: false });
    // 28 March + 5 days = 2 April; on 3 April the current (April) deadline is still ahead.
    expect(checkOverdue(late, [march], "2026-04-03")).toMatchObject({ status: "overdue", periodKey: "2026-03", row: march });
    // On 2 April the March deadline is today, not passed yet (February was checked in early March).
    expect(checkOverdue(late, [march], "2026-04-02").status).toBe("not-due");
  });

  it("ignores other tenants and types", () => {
    const other = row("Nájemce B", "2026-04-15", { paid: true });
    const otherType = april({ itemSubtype: "Služby", paid: true });
    expect(checkOverdue(definition, [other, otherType], "2026-04-25")).toMatchObject({ status: "overdue", row: null });
  });
});

// covers: SCN-ALERT-SAVE
describe("definitions sheet", () => {
  it("writes and reads a definition back", () => {
    const row = definitionToRow({ ...definition, dueMonth: null, lastAlertedPeriod: "2026-03" });
    const result = readDefinitions(ALERT_HEADER_ROW, [row, ["", "", "", "", ""]]);
    expect(result).toEqual({ ok: true, definitions: [{ ...definition, lastAlertedPeriod: "2026-03", rowNumber: 2 }] });
  });
});

// covers: SCN-ALERT-PROPOSE
describe("proposeAlerts", () => {
  const recurringA = monthly("Nájemce A", ["2026-01", "2026-02", "2026-03"]);
  const singleC = [row("Nájemce C", "2026-03-20", { amount: 9000, itemSubtype: "Nájemné", paid: false })];

  it("proposes at least one alert for every tenant", () => {
    const proposals = proposeAlerts({
      rows: [...recurringA, ...singleC],
      tenants: ["Nájemce A", "Nájemce B", "Nájemce C"],
      saved: [],
      defaultSubtype: "Nájemné",
    });
    expect(proposals.map((p) => [p.counterparty, p.confidence, p.amount, p.dueDay, p.occurrences])).toEqual([
      ["Nájemce A", "medium", 15000, 15, 3],
      // No receivables at all: the default type and due day, no amount.
      ["Nájemce B", "low", null, 15, 0],
      // One receivable: its type, amount and due day.
      ["Nájemce C", "low", 9000, 20, 1],
    ]);
    expect(proposals[1]).toMatchObject({ firstDueDate: null, lastDueDate: null, period: "monthly" });
  });

  it("skips tenants that already have a saved definition, and saved series", () => {
    const proposals = proposeAlerts({
      rows: [...recurringA, ...singleC],
      tenants: ["Nájemce A", "Nájemce C"],
      saved: [
        { counterparty: "Nájemce A", itemSubtype: "Nájemné" },
        { counterparty: "Nájemce C", itemSubtype: "Služby" },
      ],
      defaultSubtype: "Nájemné",
    });
    expect(proposals).toEqual([]);
  });

  it("also covers counterparties that appear only in the receivables", () => {
    expect(proposeAlerts({ rows: singleC, tenants: [], saved: [], defaultSubtype: "Nájemné" }).map((p) => p.counterparty)).toEqual(["Nájemce C"]);
  });
});

// covers: SCN-ALERT-EDIT, SCN-OVERDUE-NOTIFY
describe("period keys", () => {
  it("must match the repetition", () => {
    expect(isPeriodKey("monthly", "2026-04")).toBe(true);
    expect(isPeriodKey("monthly", "2026-13")).toBe(false);
    expect(isPeriodKey("quarterly", "2026-Q2")).toBe(true);
    expect(isPeriodKey("quarterly", "2026-04")).toBe(false);
    expect(isPeriodKey("yearly", "2026")).toBe(true);
  });

  it("are read back even when Sheets turned them into dates or numbers", () => {
    const header = ALERT_HEADER_ROW;
    const base = definitionToRow(definition);
    const lastAlertedIndex = header.indexOf("Upozorněno za období");
    const asDate = [...base];
    asDate[lastAlertedIndex] = new Date(2026, 3, 1) as unknown as string;
    const asSerial = [...base];
    asSerial[lastAlertedIndex] = 46113;
    const yearly = definitionToRow({ ...definition, period: "yearly", dueMonth: 6 });
    yearly[lastAlertedIndex] = 2026;
    const result = readDefinitions(header, [asDate, asSerial, yearly]);
    expect(result.ok && result.definitions.map((d) => d.lastAlertedPeriod)).toEqual(["2026-04", "2026-04", "2026"]);
  });
});
