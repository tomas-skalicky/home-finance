import { describe, expect, it } from "vitest";
import {
  ALERT_HEADER_ROW,
  type AlertDefinition,
  type ReceivableRow,
  checkOverdue,
  definitionToRow,
  definitionToSheetRow,
  detectExtraColumns,
  detectPaymentColumns,
  dueDateInPeriod,
  isPeriodKey,
  parsePaid,
  type DefinitionInput,
  isEmailAddress,
  parseDefinitionInput,
  proposeAlerts,
  periodKey,
  proposeRecurring,
  readDefinitions,
  readPaidState,
  readReceivables,
  rejectionToSheetRow,
} from "./alerts";
import { PROPERTY_HEADER } from "./sheets";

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
  return { rowNumber: rowNumber++, counterparty, itemSubtype: "Nájemné", property: "", amount: 15000, dueDate, paid: true, ...options };
}

// The header with the two columns of a payment in parts, and a rent of April in it.
const PARTS_HEADER = [...HEADER, "Částka inkasa / úhrady", "Nedoplatek pohledávky / závazku"];
const rentCells = (...payment: unknown[]) => ["", "Pohledávka", "Nájemné", "Nájemce A", "Krátkodobá", "15 000,00", "15. 4. 2026", ...payment];

const monthly = (counterparty: string, months: string[], day = 15, amount = 15000) =>
  months.map((m) => row(counterparty, `${m}-${String(day).padStart(2, "0")}`, { amount }));

// covers: SCN-ALERT-PROPOSE
describe("detectExtraColumns and readReceivables", () => {
  it("finds due date, amount and paid by header text", () => {
    expect(detectExtraColumns(HEADER)).toEqual({ dueDate: 6, amount: 5, paid: 7 });
    expect(detectExtraColumns(["Datum splatnosti", "Suma Kč", "Datum úhrady"])).toEqual({ dueDate: 0, amount: 1, paid: 2 });
    expect(detectExtraColumns(["A", "B"])).toEqual({ dueDate: null, amount: null, paid: null });
  });

  // covers: SCN-PAY-FORM
  it("tells the amount paid and the shortfall apart from the amount and paid columns", () => {
    const header = ["Částka inkasa / úhrady", "Nedoplatek pohledávky / závazku", "Částka", "Splatnost", "Uhrazeno"];
    expect(detectExtraColumns(header)).toEqual({ dueDate: 3, amount: 2, paid: 4 });
    expect(detectPaymentColumns(header)).toEqual({ paidAmount: 0, shortfall: 1 });
    expect(detectPaymentColumns(HEADER)).toEqual({ paidAmount: null, shortfall: null });
  });

  // covers: SCN-OVERDUE-CHECK, SCN-PAY-FORM
  it("takes the payment date column for the paid column, not for the amount paid", () => {
    const header = [
      "Datum evidence",
      "Pohledávka / Závazek",
      "Datum splatnosti",
      "Částka pohledávky / závazku",
      "Datum inkasa / úhrady",
      "Částka inkasa / úhrady",
      "Nedoplatek pohledávky / závazku",
    ];
    expect(detectExtraColumns(header)).toEqual({ dueDate: 2, amount: 3, paid: 4 });
    expect(detectPaymentColumns(header)).toEqual({ paidAmount: 5, shortfall: 6 });
    expect(detectExtraColumns(["Splatnost", "Částka", "Datum inkasa"]).paid).toBe(2);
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
        { rowNumber: 7, counterparty: "Nájemce A", itemSubtype: "Nájemné", property: "", amount: 15000, dueDate: "2026-03-15", paid: true },
        { rowNumber: 9, counterparty: "Nájemce A", itemSubtype: "Nájemné", property: "", amount: 15000, dueDate: "2026-04-14", paid: false },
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
      graceDays: 0,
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
  tenantEmail: "a@example.com",
  itemSubtype: "Nájemné",
  property: "",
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

// covers: SCN-PAY-FORM, SCN-OVERDUE-CHECK
describe("readPaidState", () => {
  const state = (header: string[], ...payment: unknown[]) => readPaidState(rentCells(...payment), detectExtraColumns(header), detectPaymentColumns(header));
  const PAID_AMOUNT_HEADER = PARTS_HEADER.slice(0, 9);
  const SHORTFALL_HEADER = [...HEADER, "Nedoplatek pohledávky / závazku"];

  it("takes a row with a payment date and a shortfall for partly paid", () => {
    expect(state(PARTS_HEADER, "3. 5. 2026", "5 000,00", "10 000,00")).toEqual({ paid: false, remaining: 10000 });
    expect(state(PARTS_HEADER, 46145, 5000, 10000)).toEqual({ paid: false, remaining: 10000 });
    expect(state(PARTS_HEADER, "3. 5. 2026", "15 000,00", "0,00")).toEqual({ paid: true });
  });

  it("without a shortfall takes the amount less the amount paid", () => {
    expect(state(PARTS_HEADER, "3. 5. 2026", "5 000,00", "")).toEqual({ paid: false, remaining: 10000 });
    expect(state(PAID_AMOUNT_HEADER, "3. 5. 2026", "5 000,00")).toEqual({ paid: false, remaining: 10000 });
    expect(state(PAID_AMOUNT_HEADER, "3. 5. 2026", "15 000,00")).toEqual({ paid: true });
    expect(state(PAID_AMOUNT_HEADER, "3. 5. 2026", "převodem")).toEqual({ paid: true });
  });

  it("keeps a row marked paid by hand settled, whatever its shortfall shows", () => {
    expect(state(PARTS_HEADER, "ano", "", "15 000,00")).toEqual({ paid: true });
    expect(state(PARTS_HEADER, "ano", null, 15000)).toEqual({ paid: true });
    expect(state(PAID_AMOUNT_HEADER, "ano", "")).toEqual({ paid: true });
  });

  it("counts a shortfall in a sheet without the amount paid", () => {
    expect(state(SHORTFALL_HEADER, "3. 5. 2026", "10 000,00")).toEqual({ paid: false, remaining: 10000 });
    expect(state(SHORTFALL_HEADER, "3. 5. 2026", "0")).toEqual({ paid: true });
    expect(state(SHORTFALL_HEADER, "3. 5. 2026", "")).toEqual({ paid: true });
  });

  it("goes by the paid column alone when it says unpaid, or without the payment columns", () => {
    expect(state(PARTS_HEADER, "ne", "5 000,00", "10 000,00")).toEqual({ paid: false });
    expect(state(PARTS_HEADER, "", "", "")).toEqual({ paid: false });
    expect(state(HEADER, "3. 5. 2026")).toEqual({ paid: true });
    expect(state(HEADER, "ne")).toEqual({ paid: false });
  });

  it("takes an overpayment for paid, and rounds to cents", () => {
    expect(state(PARTS_HEADER, "3. 5. 2026", 15500, -500)).toEqual({ paid: true });
    expect(state(PAID_AMOUNT_HEADER, "3. 5. 2026", 15500)).toEqual({ paid: true });
    expect(state(PARTS_HEADER, "3. 5. 2026", 14999.99, 0.01)).toEqual({ paid: false, remaining: 0.01 });
    expect(state(PARTS_HEADER, "3. 5. 2026", 15000, 0.004)).toEqual({ paid: true });
    // 15000 - 14999.9 is 0.1000000000003638 in floating point.
    expect(state(PAID_AMOUNT_HEADER, "3. 5. 2026", "14 999,90")).toEqual({ paid: false, remaining: 0.1 });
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

  it("is overdue when the period's receivable is only partly paid, once per period", () => {
    const read = (...payment: unknown[]) => {
      const result = readReceivables(PARTS_HEADER, [rentCells(...payment)], detectExtraColumns(PARTS_HEADER), 7);
      return result.ok ? result.rows : [];
    };
    const partly = read("20. 4. 2026", 5000, 10000);
    expect(checkOverdue(definition, partly, "2026-04-25")).toMatchObject({ status: "overdue", row: { rowNumber: 7, paid: false, remaining: 10000 } });
    expect(checkOverdue({ ...definition, lastAlertedPeriod: "2026-04" }, partly, "2026-04-25").status).toBe("already-alerted");
    expect(checkOverdue(definition, read("24. 4. 2026", 15000, 0), "2026-04-25").status).toBe("paid");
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
    expect(result).toEqual({ ok: true, definitions: [{ ...definition, lastAlertedPeriod: "2026-03", rowNumber: 2 }], rejected: [] });
  });

  it("puts each value under its header, also in a sheet with moved or added columns", () => {
    const moved = ["Poznámka", ...ALERT_HEADER_ROW.filter((h) => h !== "Poznámka" && h !== "E-mail dlužníka"), "Vlastní sloupec", "E-mail dlužníka"];
    const row = definitionToSheetRow(moved, { ...definition, note: "pozn." })!;
    expect(row[0]).toBe("pozn.");
    expect(row[moved.indexOf("Vlastní sloupec")]).toBe("");
    expect(row.at(-1)).toBe("a@example.com");
    expect(readDefinitions(moved, [row])).toEqual({ ok: true, definitions: [{ ...definition, note: "pozn.", rowNumber: 2 }], rejected: [] });
    expect(definitionToSheetRow(["Aktivní", "Odběratel"], definition)).toBeNull();
  });

  it("keeps the tenant's e-mail address in its own column, which an older sheet lacks", () => {
    expect(ALERT_HEADER_ROW.slice(0, 4)).toEqual(["Aktivní", "Odběratel", "E-mail dlužníka", "Typ pohledávky"]);
    const older = ALERT_HEADER_ROW.filter((h) => h !== "E-mail dlužníka");
    expect(readDefinitions(older, [])).toEqual({ ok: false, missingHeaders: ["E-mail dlužníka"] });
  });
});

// covers: SCN-ALERT-REJECT
describe("rejected proposals in the definitions sheet", () => {
  // A sheet made before properties were part of an item: "Stav" at the end, no property column.
  const withState = ALERT_HEADER_ROW.filter((h) => h !== PROPERTY_HEADER);

  it("ends a new sheet's header row with the optional columns Stav and Týkající se těchto nemovitostí", () => {
    expect(ALERT_HEADER_ROW.slice(-2)).toEqual(["Stav", PROPERTY_HEADER]);
  });

  it("writes a rejected proposal switched off and marked zamítnuto, under the headers", () => {
    const moved = ["Stav", ...withState.filter((h) => h !== "Stav")];
    const row = rejectionToSheetRow(moved, { ...definition, lastAlertedPeriod: "2026-03" })!;
    expect(row[0]).toBe("zamítnuto");
    expect(row[moved.indexOf("Aktivní")]).toBe("ne");
    expect(row[moved.indexOf("Odběratel")]).toBe("Nájemce A");
    expect(row[moved.indexOf("Upozorněno za období")]).toBe("");
    // At the end of the header row, as the app adds it to an older sheet.
    const atEnd = rejectionToSheetRow(withState, definition)!;
    expect(atEnd).toHaveLength(withState.length);
    expect(atEnd.at(-1)).toBe("zamítnuto");
  });

  it("needs the column Stav to write a rejection", () => {
    expect(rejectionToSheetRow(withState.slice(0, -1), definition)).toBeNull();
  });

  it("reads rejected rows apart from the definitions, and every row as a definition without Stav", () => {
    const approved = definitionToRow(definition);
    const rejected = rejectionToSheetRow(withState, { ...definition, counterparty: "Nájemce C", itemSubtype: "Služby" })!;
    // A rejection typed by hand needs only the tenant and type.
    const byHand = ["", "Nájemce D", "", "Nájemné", "", "", "", "", "", "", "", " Zamítnuto "];
    expect(readDefinitions(withState, [approved, rejected, byHand])).toEqual({
      ok: true,
      definitions: [{ ...definition, rowNumber: 2 }],
      rejected: [
        { rowNumber: 3, counterparty: "Nájemce C", itemSubtype: "Služby", property: "" },
        { rowNumber: 4, counterparty: "Nájemce D", itemSubtype: "Nájemné", property: "" },
      ],
    });
    const withoutState = withState.slice(0, -1);
    const result = readDefinitions(withoutState, [approved, rejected.slice(0, -1)]);
    expect(result.ok && result.definitions.map((d) => [d.counterparty, d.active])).toEqual([
      ["Nájemce A", true],
      ["Nájemce C", false],
    ]);
    expect(result.ok && result.rejected).toEqual([]);
  });

  // covers: SCN-ITEM-IDENTITY
  it("writes and reads the properties of a rejected item in their column", () => {
    const rejected = rejectionToSheetRow(ALERT_HEADER_ROW, { ...definition, property: "Byt B" })!;
    expect(rejected[ALERT_HEADER_ROW.indexOf(PROPERTY_HEADER)]).toBe("Byt B");
    expect(readDefinitions(ALERT_HEADER_ROW, [rejected])).toMatchObject({
      rejected: [{ counterparty: "Nájemce A", itemSubtype: "Nájemné", property: "Byt B" }],
    });
  });
});

// covers: SCN-ALERT-PROPOSE
describe("proposeAlerts", () => {
  const recurringA = monthly("Nájemce A", ["2026-01", "2026-02", "2026-03"]);
  const singleC = [row("Nájemce C", "2026-03-20", { amount: 9000, itemSubtype: "Nájemné", paid: false })];

  it("proposes recurring series and a starting point for every other counterparty with receivables", () => {
    const proposals = proposeAlerts({ rows: [...recurringA, ...singleC], saved: [], defaultSubtype: "Nájemné" });
    expect(proposals.map((p) => [p.counterparty, p.confidence, p.amount, p.dueDay, p.occurrences])).toEqual([
      ["Nájemce A", "medium", 15000, 15, 3],
      // One receivable: its type, amount and due day.
      ["Nájemce C", "low", 9000, 20, 1],
    ]);
    expect(proposals[1]).toMatchObject({ firstDueDate: "2026-03-20", lastDueDate: "2026-03-20", period: "monthly", tenantEmail: "" });
  });

  it("skips tenants that already have a saved definition, and saved series", () => {
    const proposals = proposeAlerts({
      rows: [...recurringA, ...singleC],
      saved: [
        { counterparty: "Nájemce A", itemSubtype: "Nájemné", property: "", tenantEmail: "" },
        { counterparty: "Nájemce C", itemSubtype: "Služby", property: "", tenantEmail: "" },
      ],
      defaultSubtype: "Nájemné",
    });
    expect(proposals).toEqual([]);
  });

  it("takes the tenant's e-mail address from a saved definition of the same tenant", () => {
    const services = monthly("Nájemce A", ["2026-01", "2026-02", "2026-03"]).map((r) => ({ ...r, itemSubtype: "Služby" }));
    const proposals = proposeAlerts({
      rows: [...recurringA, ...services],
      saved: [{ counterparty: "Nájemce A", itemSubtype: "Nájemné", property: "", tenantEmail: "a@example.com" }],
      defaultSubtype: "Nájemné",
    });
    expect(proposals.map((p) => [p.itemSubtype, p.tenantEmail])).toEqual([["Služby", "a@example.com"]]);
  });

  it("never proposes alerts for the owner's liabilities", () => {
    // "Nájemce D" is a tenant the owner owes a deposit to, and the supplier is owed for energy: both
    // only in liabilities (Závazek), which readReceivables leaves out.
    const sheet = readReceivables(
      HEADER,
      [
        ["", "Závazek", "Vrácení kauce", "Nájemce D", "Krátkodobý", 30000, "15. 3. 2026", "ne"],
        ...["1", "2", "3"].map((m) => ["", "Závazek", "Energie", "Energie s.r.o.", "Krátkodobý", 1800, `10. ${m}. 2026`, "ne"]),
        ["", "Pohledávka", "Nájemné", "Nájemce C", "Krátkodobá", 9000, "20. 3. 2026", "ne"],
      ],
      detectExtraColumns(HEADER),
      7,
    );
    expect(sheet.ok).toBe(true);
    const proposals = proposeAlerts({ rows: sheet.ok ? sheet.rows : [], saved: [], defaultSubtype: "Nájemné" });
    expect(proposals.map((p) => p.counterparty)).toEqual(["Nájemce C"]);
  });
});

// covers: SCN-ALERT-REJECT
describe("proposeAlerts with approved, pending and rejected items", () => {
  const recurringA = monthly("Nájemce A", ["2026-01", "2026-02", "2026-03"]);
  const servicesA = monthly("Nájemce A", ["2026-01", "2026-02", "2026-03"], 20, 2000).map((r) => ({ ...r, itemSubtype: "Služby" }));
  const singleC = [row("Nájemce C", "2026-03-20", { amount: 9000, itemSubtype: "Nájemné", paid: false })];
  const items = (proposals: { counterparty: string; itemSubtype: string }[]) => proposals.map((p) => `${p.counterparty} · ${p.itemSubtype}`);

  it("never proposes a rejected item again, recurring or a starting point", () => {
    const proposals = proposeAlerts({
      rows: [...recurringA, ...servicesA, ...singleC],
      saved: [],
      rejected: [
        { counterparty: "Nájemce A", itemSubtype: "Nájemné", property: "" },
        { counterparty: "Nájemce C", itemSubtype: "Nájemné", property: "" },
      ],
      defaultSubtype: "Nájemné",
    });
    // A's other series is another item, so it is still proposed.
    expect(items(proposals)).toEqual(["Nájemce A · Služby"]);
  });

  it("gives no starting point to a tenant with a rejected item of another type", () => {
    const proposals = proposeAlerts({
      rows: singleC,
      saved: [],
      rejected: [{ counterparty: "Nájemce C", itemSubtype: "Služby", property: "" }],
      defaultSubtype: "Nájemné",
    });
    expect(proposals).toEqual([]);
  });

  it("proposes each item at most once, even with several receivables in one period", () => {
    const twice = [...recurringA, ...recurringA.map((r) => ({ ...r, rowNumber: r.rowNumber + 100 }))];
    expect(items(proposeAlerts({ rows: twice, saved: [], defaultSubtype: "Nájemné" }))).toEqual(["Nájemce A · Nájemné"]);
  });

  it("does not take an e-mail address from a rejected item", () => {
    const proposals = proposeAlerts({
      rows: [...recurringA, ...servicesA],
      saved: [],
      rejected: [
        { counterparty: "Nájemce A", itemSubtype: "Nájemné", property: "", tenantEmail: "a@example.com" } as {
          counterparty: string;
          itemSubtype: string;
          property: string;
        },
      ],
      defaultSubtype: "Nájemné",
    });
    expect(proposals.map((p) => [p.itemSubtype, p.tenantEmail])).toEqual([["Služby", ""]]);
  });
});

// covers: SCN-ALERT-ADD, SCN-ALERT-SAVE
describe("parseDefinitionInput", () => {
  const input: DefinitionInput = {
    active: true,
    counterparty: " Nájemce A ",
    tenantEmail: "a@example.com",
    itemSubtype: "Nájemné",
    property: "",
    amount: "15 000,50",
    period: "monthly",
    dueDay: "15",
    dueMonth: "",
    graceDays: "5",
    lastAlertedPeriod: "",
    note: " pozn. ",
  };

  it("turns valid input into a definition", () => {
    expect(parseDefinitionInput(input)).toEqual({
      ok: true,
      definition: { ...definition, amount: 15000.5, note: "pozn." },
    });
    expect(parseDefinitionInput({ ...input, tenantEmail: "", amount: "" })).toMatchObject({ ok: true, definition: { tenantEmail: "", amount: null } });
  });

  it("reports every problem by field", () => {
    const result = parseDefinitionInput({
      ...input,
      counterparty: "",
      tenantEmail: "nájemce A",
      amount: "hodně",
      period: "quarterly",
      dueDay: "40",
      dueMonth: "13",
      graceDays: "-1",
      lastAlertedPeriod: "2026-04",
    });
    expect(result).toEqual({
      ok: false,
      errors: {
        counterparty: { code: "required" },
        tenantEmail: { code: "email" },
        amount: { code: "amount" },
        dueDay: { code: "number", min: 1, max: 31 },
        dueMonth: { code: "number", min: 1, max: 12 },
        graceDays: { code: "number", min: 0, max: 60 },
        lastAlertedPeriod: { code: "period-format", period: "quarterly" },
      },
    });
  });

  it("refuses a second definition for the same tenant and type, but not the edited one itself", () => {
    const existing = [{ counterparty: "Nájemce A", itemSubtype: "Nájemné", property: "", rowNumber: 2 }];
    expect(parseDefinitionInput(input, existing)).toEqual({ ok: false, errors: { counterparty: { code: "duplicate", tenant: "Nájemce A", type: "Nájemné" } } });
    expect(parseDefinitionInput(input, existing, 2).ok).toBe(true);
  });

  // covers: SCN-ALERT-REJECT
  it("refuses a definition for a rejected item, saying it is rejected", () => {
    const existing = [{ counterparty: "Nájemce A", itemSubtype: "Nájemné", property: "", rowNumber: 3, rejected: true }];
    expect(parseDefinitionInput(input, existing)).toEqual({ ok: false, errors: { counterparty: { code: "rejected", tenant: "Nájemce A", type: "Nájemné" } } });
  });

  it("knows a plausible e-mail address", () => {
    expect(isEmailAddress("najemce.a@example.com")).toBe(true);
    expect(isEmailAddress(" a@b.cz ")).toBe(true);
    expect(isEmailAddress("a@b")).toBe(false);
    expect(isEmailAddress("a b@c.cz")).toBe(false);
    expect(isEmailAddress("")).toBe(false);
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
