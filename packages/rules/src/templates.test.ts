import { describe, expect, it } from "vitest";
import {
  type RecordedItem,
  type Template,
  TEMPLATE_HEADER_ROW,
  detectEntryDateColumn,
  dueForAutoRecording,
  guessPaymentMapping,
  itemRowValues,
  orderTemplates,
  paidRowCells,
  paymentAmountOf,
  parseTemplateInput,
  paymentRowValues,
  paymentValuesOf,
  readItems,
  readTemplates,
  scheduleOf,
  templateFromItem,
  templateNoteFromItem,
  fillPlaceholders,
  lastPaymentAccount,
  nextDocumentNumber,
  templateTitle,
  templateOf,
  templateToInput,
  templateToSheetRow,
  usualLeadDays,
} from "./templates";

const template = (overrides: Partial<Template> = {}): Template => ({
  active: true,
  itemType: "Pohledávka",
  itemSubtype: "Nájemné",
  property: "",
  counterparty: "Nájemce A",
  itemKind: "Krátkodobá",
  amount: 15000,
  fixedAmount: true,
  period: "monthly",
  dueDay: 15,
  dueMonth: null,
  documentType: "Příjem",
  taxCategoryCode: "PD",
  transactionType: "Nájemné",
  note: "",
  alert: "undecided",
  tenantEmail: "",
  graceDays: 0,
  lastAlertedPeriod: "",
  ...overrides,
});

let nextRow = 7;
const item = (overrides: Partial<RecordedItem> = {}): RecordedItem => ({
  rowNumber: nextRow++,
  itemType: "Pohledávka",
  itemSubtype: "Nájemné",
  property: "",
  counterparty: "Nájemce A",
  itemKind: "Krátkodobá",
  amount: 15000,
  dueDate: "2026-04-15",
  entryDate: "2026-04-01",
  paid: true,
  ...overrides,
});

const RECEIVABLES_HEADER = [
  "Datum vzniku",
  "Pohledávka / Závazek",
  "Typ pohledávky / závazku",
  "Odběratel / Dodavatel",
  "Druh pohledávky / závazku",
  "Částka",
  "Splatnost",
  "Uhrazeno",
];
const INCOME_HEADER = ["Datum", "Číslo dokladu", "Druh dokladu", "Daňový / Nedaňový", "Popis transakce", "Nemovitost", "Částka", "Poznámka"];

describe("the sheet Opakované položky", () => {
  // covers: SCN-TEMPLATE-SAVE
  it("writes a template under its headers and reads it back, wherever the columns are", () => {
    const header = [...TEMPLATE_HEADER_ROW].reverse();
    const saved = template({ period: "quarterly", dueMonth: 2, amount: null, fixedAmount: false, note: "byt A" });
    const row = templateToSheetRow(header, saved)!;
    expect(row[header.indexOf("Opakování")]).toBe("čtvrtletně");
    expect(row[header.indexOf("Pevná částka")]).toBe("ne");
    const read = readTemplates(header, [row, ["", "", ""]]);
    expect(read).toEqual({ ok: true, templates: [{ ...saved, rowNumber: 2 }], missingAlertHeaders: [] });
  });

  // covers: SCN-TEMPLATE-SAVE
  it("names the columns a sheet lacks", () => {
    expect(readTemplates(["Aktivní", "Částka"], [])).toMatchObject({ ok: false, missingHeaders: expect.arrayContaining(["Pevná částka", "Popis transakce"]) });
    expect(templateToSheetRow(["Aktivní"], template())).toBeNull();
  });

  // covers: SCN-TEMPLATE-SAVE
  it("checks a template the owner entered", () => {
    const input = templateToInput(template());
    expect(parseTemplateInput(input)).toEqual({ ok: true, template: template() });
    expect(parseTemplateInput({ ...input, counterparty: " ", dueDay: "32", amount: "", fixedAmount: true, taxCategoryCode: "VD" })).toEqual({
      ok: false,
      errors: {
        counterparty: { code: "required" },
        dueDay: { code: "number", min: 1, max: 31 },
        amount: { code: "fixed-needs-amount" },
        taxCategoryCode: { code: "tax-category", documentType: "Příjem" },
      },
    });
    expect(parseTemplateInput({ ...input, period: "yearly", dueMonth: "13", amount: "hodně" }).ok).toBe(false);
    // A varying amount (energy) is fine when the amount is not fixed.
    expect(parseTemplateInput({ ...input, amount: "", fixedAmount: false })).toMatchObject({ ok: true, template: { amount: null } });
  });

  // covers: SCN-TEMPLATE-SAVE
  it("refuses a second template for the same item, but not the one being edited", () => {
    const existing = [{ ...template(), rowNumber: 2 }];
    const input = templateToInput(template());
    expect(parseTemplateInput(input, existing)).toMatchObject({ ok: false, errors: { counterparty: { code: "duplicate", counterparty: "Nájemce A" } } });
    expect(parseTemplateInput(input, existing, 2).ok).toBe(true);
    expect(parseTemplateInput({ ...input, itemSubtype: "Služby" }, existing).ok).toBe(true);
  });
});

describe("the rows of Pohledávky a závazky", () => {
  // covers: SCN-TEMPLATE-ORDER
  it("reads receivables and liabilities with their dates", () => {
    const result = readItems(
      RECEIVABLES_HEADER,
      [
        ["1. 4. 2026", "Závazek", "Energie", "Energie s.r.o.", "Krátkodobý", "1 800,00", "10. 4. 2026", ""],
        ["", "", "", "", "", "", "", ""],
      ],
      7,
    );
    expect(result).toEqual({
      ok: true,
      items: [
        {
          rowNumber: 7,
          itemType: "Závazek",
          itemSubtype: "Energie",
          counterparty: "Energie s.r.o.",
          property: "",
          itemKind: "Krátkodobý",
          amount: 1800,
          dueDate: "2026-04-10",
          entryDate: "2026-04-01",
          paid: false,
        },
      ],
    });
  });

  // covers: SCN-TEMPLATE-ORDER
  it("finds the date an item arose", () => {
    expect(detectEntryDateColumn(RECEIVABLES_HEADER)).toBe(0);
    expect(detectEntryDateColumn(["Splatnost", "Datum úhrady", "Datum zápisu"])).toBe(2);
    expect(detectEntryDateColumn(["Splatnost", "Částka"])).toBeNull();
  });

  // covers: SCN-TEMPLATE-PAID
  it("finds the template a row belongs to", () => {
    const templates = [template({ counterparty: "Nájemce B" }), template()];
    expect(templateOf(item(), templates)).toBe(templates[1]);
    expect(templateOf(item({ itemType: "Závazek" }), templates)).toBeNull();
  });
});

describe("when an item is expected next", () => {
  // covers: SCN-TEMPLATE-ORDER
  it("orders by the next expected date: the 15th before the 4th on the 12th", () => {
    const energy = template({ itemType: "Závazek", itemSubtype: "Energie", counterparty: "Energie s.r.o.", dueDay: 4, amount: null, fixedAmount: false });
    const cleaning = template({ itemType: "Závazek", itemSubtype: "Správa domu", counterparty: "Správa a.s.", dueDay: 15 });
    const items = [
      item({ itemType: "Závazek", itemSubtype: "Energie", counterparty: "Energie s.r.o.", dueDate: "2026-11-04", entryDate: "2026-11-04" }),
      item({ itemType: "Závazek", itemSubtype: "Energie", counterparty: "Energie s.r.o.", dueDate: "2026-12-04", entryDate: "2026-12-04" }),
      item({ itemType: "Závazek", itemSubtype: "Správa domu", counterparty: "Správa a.s.", dueDate: "2026-11-15", entryDate: "2026-11-15" }),
    ];
    const order = orderTemplates([energy, cleaning], items, "2026-12-12");
    expect(order.map((s) => [s.template.itemSubtype, s.next.entryDate, s.currentRecorded])).toEqual([
      ["Správa domu", "2026-12-15", false],
      ["Energie", "2027-01-04", true],
    ]);
  });

  // covers: SCN-TEMPLATE-ORDER
  it("puts an item that is late this period first", () => {
    const early = template({ counterparty: "Nájemce A", dueDay: 4 });
    const later = template({ counterparty: "Nájemce B", dueDay: 15 });
    const order = orderTemplates([later, early], [], "2026-12-12");
    expect(order.map((s) => [s.template.counterparty, s.next.dueDate])).toEqual([
      ["Nájemce A", "2026-12-04"],
      ["Nájemce B", "2026-12-15"],
    ]);
  });

  // covers: SCN-TEMPLATE-ORDER
  it("uses when past rows were usually entered, not only the due day", () => {
    // Rent due on the 15th, but always entered on the 1st: 14 days ahead.
    const rent = template({ dueDay: 15 });
    // Energy due on the 10th, entered when the bill comes, 2 days after.
    const energy = template({ itemType: "Závazek", itemSubtype: "Energie", counterparty: "Energie s.r.o.", dueDay: 10 });
    const items = [
      item({ dueDate: "2026-10-15", entryDate: "2026-10-01" }),
      item({ dueDate: "2026-11-15", entryDate: "2026-11-01" }),
      item({ itemType: "Závazek", itemSubtype: "Energie", counterparty: "Energie s.r.o.", dueDate: "2026-11-10", entryDate: "2026-11-12" }),
    ];
    expect(usualLeadDays(rent, items)).toBe(14);
    expect(usualLeadDays(energy, items)).toBe(-2);
    expect(usualLeadDays(template({ counterparty: "nobody" }), items)).toBe(0);
    expect(usualLeadDays(rent, [item({ dueDate: "2026-11-15", entryDate: "2025-11-01" })])).toBe(0);
    const order = orderTemplates([energy, rent], items, "2026-11-28");
    expect(order.map((s) => [s.template.itemSubtype, s.next.entryDate, s.next.dueDate])).toEqual([
      ["Nájemné", "2026-12-01", "2026-12-15"],
      ["Energie", "2026-12-12", "2026-12-10"],
    ]);
  });

  // covers: SCN-TEMPLATE-ORDER
  it("skips periods already recorded, also ahead, and puts switched-off templates last", () => {
    const quarterly = template({ counterparty: "Nájemce C", period: "quarterly", dueMonth: 2, dueDay: 20 });
    const off = template({ counterparty: "Nájemce A", active: false });
    const items = [item({ counterparty: "Nájemce C", dueDate: "2026-11-20" }), item({ counterparty: "Nájemce C", dueDate: "2027-02-20" })];
    const order = orderTemplates([off, quarterly], items, "2026-12-12");
    expect(order.map((s) => [s.template.counterparty, s.next.periodKey, s.next.dueDate])).toEqual([
      ["Nájemce C", "2027-Q2", "2027-05-20"],
      ["Nájemce A", "2026-12", "2026-12-15"],
    ]);
    // A row without a due date counts by the date it arose.
    expect(scheduleOf(template(), [item({ dueDate: null, entryDate: "2026-12-01" })], "2026-12-12").currentRecorded).toBe(true);
  });

  // covers: SCN-TEMPLATE-AUTO
  it("records by itself only fixed amounts whose entry date has come", () => {
    const rent = template({ dueDay: 15 });
    const energy = template({ itemType: "Závazek", itemSubtype: "Energie", counterparty: "Energie s.r.o.", amount: null, fixedAmount: false });
    const notFixed = template({ counterparty: "Nájemce B", fixedAmount: false });
    const items = [item({ dueDate: "2026-11-15", entryDate: "2026-11-01" })];
    // Entered on the 1st (lead 14 days): on 7 December it is time for December's rent.
    expect(dueForAutoRecording([rent, energy, notFixed], items, "2026-12-07")).toEqual([
      { template: rent, occurrence: { periodKey: "2026-12", dueDate: "2026-12-15", entryDate: "2026-12-01" } },
    ]);
    // Not before the entry date, and not twice.
    expect(dueForAutoRecording([rent], [], "2026-12-07")).toEqual([]);
    expect(dueForAutoRecording([rent], [...items, item({ dueDate: "2026-12-15", entryDate: "2026-12-01" })], "2026-12-20")).toEqual([]);
    expect(dueForAutoRecording([{ ...rent, active: false }], items, "2026-12-07")).toEqual([]);
  });
});

describe("writing rows", () => {
  // covers: SCN-TEMPLATE-RECORD
  it("writes a receivable of a template under the sheet's headers", () => {
    const occurrence = { periodKey: "2026-12", dueDate: "2026-12-15", entryDate: "2026-12-01" };
    expect(itemRowValues(RECEIVABLES_HEADER, template(), occurrence, 15000)).toEqual({
      values: ["2026-12-01", "Pohledávka", "Nájemné", "Nájemce A", "Krátkodobá", 15000, "2026-12-15", ""],
      dateIndexes: [6, 0],
      documentNumber: "",
    });
    expect(itemRowValues(RECEIVABLES_HEADER, template(), occurrence, null)).toMatchObject({ values: expect.arrayContaining([""]) });
    expect(itemRowValues(RECEIVABLES_HEADER.slice(1, 5), template(), occurrence, 1)).toEqual({ missingHeaders: ["Splatnost"] });
    expect(itemRowValues(["Splatnost"], template(), occurrence, 1)).toMatchObject({ missingHeaders: expect.arrayContaining(["Pohledávka / Závazek"]) });
  });

  // covers: SCN-TEMPLATE-VALUES
  it("numbers the document in the year the row arose, not the year it is due", () => {
    const header = [...RECEIVABLES_HEADER, "Interní číslo dokladu"];
    const numbered = template({ documentNumber: "ABC-SPR-YYYY-NNN" });
    const used = ["ABC-SPR-2026-003"];
    const acrossNewYear = { periodKey: "2027-01", dueDate: "2027-01-05", entryDate: "2026-12-20" };
    expect(itemRowValues(header, numbered, acrossNewYear, 15000, used)).toMatchObject({ documentNumber: "ABC-SPR-2026-004" });
    const inNewYear = { periodKey: "2027-01", dueDate: "2027-01-15", entryDate: "2027-01-01" };
    expect(itemRowValues(header, numbered, inNewYear, 15000, used)).toMatchObject({ documentNumber: "ABC-SPR-2027-001" });
  });

  // covers: SCN-TEMPLATE-PAID
  it("prefills the income row of a payment from the template", () => {
    const paid = item({ amount: 15000.5 });
    expect(paymentRowValues(INCOME_HEADER, paid, template(), "2026-12-07")).toEqual(["07.12.2026", "", "Příjem", "PD", "Nájemné", "", "15000,5", ""]);
    // Without a template: the document type that fits a liability, the rest chosen in the form.
    expect(paymentRowValues(INCOME_HEADER, item({ itemType: "Závazek", amount: null }), null, "2026-12-07")).toEqual([
      "07.12.2026",
      "",
      "Výdaj",
      "",
      "",
      "",
      "",
      "",
    ]);
  });

  // covers: SCN-PAY-FORM, SCN-TEMPLATE-PAID
  it("prefills the payment of a partly paid item with what remains", () => {
    const partly = item({ paid: false, remaining: 10000 });
    expect(paymentRowValues(INCOME_HEADER, partly, template(), "2026-12-07")[6]).toBe("10000");
    const amounts = ["Zdanitelná částka", "Nezdanitelná částka", "Dohromady"];
    const split = ["Datum", "Druh dokladu", "Daňový / Nedaňový", "Popis transakce", ...amounts, ...amounts];
    // The total too.
    expect(paymentRowValues(split, partly, template(), "2026-12-07").slice(4)).toEqual(["10000", "", "10000", "", "", ""]);
  });

  // covers: SCN-PAY-FORM
  it("reads the amount of a saved payment row", () => {
    expect(paymentAmountOf(INCOME_HEADER, ["7. 12. 2026", "", "Příjem", "PD", "Nájemné", "", "15000,5", ""])).toBe(15000.5);
    expect(paymentAmountOf(INCOME_HEADER, ["7. 12. 2026", "", "Příjem", "PD", "Nájemné", "", "", ""])).toBeNull();
    const amounts = ["Zdanitelná částka", "Nezdanitelná částka", "Dohromady"];
    const split = ["Datum", "Popis transakce", ...amounts, ...amounts];
    // Only the amount fields count, not "Dohromady".
    expect(paymentAmountOf(split, ["7. 12. 2026", "Nájemné", "", "500", "500", "", "", ""])).toBe(500);
  });

  // covers: SCN-PAY-FORM
  it("writes the date, the amount paid and the shortfall to the paid item", () => {
    const header = ["Datum vzniku", "Pohledávka / Závazek", "Částka", "Splatnost", "Datum úhrady", "Částka inkasa / úhrady", "Nedoplatek pohledávky / závazku"];
    const row = ["1. 4. 2026", "Pohledávka", "15 000,00 Kč", "15. 4. 2026", "", "", ""];
    expect(paidRowCells(header, row, "2. 5. 2026", 15000)).toEqual([
      { index: 4, value: "2. 5. 2026" },
      { index: 5, value: "15000" },
      { index: 6, value: "0" },
    ]);
    // Paid in parts: the earlier part is added; a smaller payment leaves a shortfall.
    expect(paidRowCells(header, [...row.slice(0, 5), "5000", "10000"], "2. 5. 2026", 4000.25)).toEqual([
      { index: 4, value: "2. 5. 2026" },
      { index: 5, value: "9000,25" },
      { index: 6, value: "5999,75" },
    ]);
    // A formula cell is left alone; without an amount only the date is written.
    expect(paidRowCells(header, row, "2. 5. 2026", 15000, [false, false, false, false, false, false, true])).toEqual([
      { index: 4, value: "2. 5. 2026" },
      { index: 5, value: "15000" },
    ]);
    expect(paidRowCells(header, row, "2. 5. 2026", null)).toEqual([{ index: 4, value: "2. 5. 2026" }]);
    // A sheet without the two columns gets the date only, as before.
    expect(paidRowCells(header.slice(0, 5), row, "2. 5. 2026", 15000)).toEqual([{ index: 4, value: "2. 5. 2026" }]);
  });

  // covers: SCN-PAY-FORM, SCN-TEMPLATE-PAID
  it("settles an item with its second payment, with or without the amount paid in the sheet", () => {
    const base = [...RECEIVABLES_HEADER.slice(0, 5), "Částka", "Splatnost", "Uhrazeno"];
    const unpaid = ["1. 4. 2026", "Pohledávka", "Nájemné", "Nájemce A", "Krátkodobá", "15 000,00", "15. 4. 2026", ""];
    const both = [...base, "Částka inkasa / úhrady", "Nedoplatek pohledávky / závazku"];
    for (const [header, first, second] of [
      [both, ["5000", "10000"], ["15000", "0"]],
      [[...base, "Nedoplatek pohledávky / závazku"], ["10000"], ["0"]],
      [[...base, "Částka inkasa / úhrady"], ["5000"], ["15000"]],
    ] as const) {
      const pay = (cells: string[], paidOn: string, amount: number) => {
        const paid = [...cells];
        for (const { index, value } of paidRowCells(header, cells, paidOn, amount)) paid[index] = value;
        return paid;
      };
      const state = (cells: string[]) => {
        const result = readItems(header, [cells], 7);
        return result.ok ? result.items[0] : undefined;
      };
      const partly = pay([...unpaid, ...first.map(() => "")], "2. 5. 2026", 5000);
      expect(partly.slice(7)).toEqual(["2. 5. 2026", ...first]);
      expect(state(partly)).toMatchObject({ paid: false, remaining: 10000 });
      const settled = pay(partly, "9. 5. 2026", 10000);
      expect(settled.slice(7)).toEqual(["9. 5. 2026", ...second]);
      expect(state(settled)).toMatchObject({ paid: true });
      expect(state(settled)).not.toHaveProperty("remaining");
    }
  });

  // covers: SCN-TEMPLATE-SAVE
  it("guesses the income side from the spreadsheet's lists", () => {
    const lists = new Map([
      ["bereich__danovy_alebo_nedanovy_prijem", ["PD", "PN"]],
      ["bereich__danovy_alebo_nedanovy_vydaj", ["VD", "VN"]],
      ["bereich__druhy_danovych_prijmov", ["Nájemné", "Zálohy na služby"]],
      ["bereich__druhy_nedanovych_vydavkov", ["Vrácení kauce"]],
    ]);
    expect(guessPaymentMapping("Pohledávka", "Nájemné", lists)).toEqual({ documentType: "Příjem", taxCategoryCode: "PD", transactionType: "Nájemné" });
    expect(guessPaymentMapping("Závazek", "Vrácení kauce", lists)).toEqual({ documentType: "Výdaj", taxCategoryCode: "VN", transactionType: "Vrácení kauce" });
    expect(guessPaymentMapping("Závazek", "Energie", lists)).toEqual({ documentType: "Výdaj", taxCategoryCode: "", transactionType: "" });
  });

  // covers: SCN-TEMPLATE-SAVE
  it("makes a template from a row and the item's earlier rows", () => {
    const mapping = { documentType: "Příjem", taxCategoryCode: "PD", transactionType: "Nájemné" };
    const series = ["2026-01-15", "2026-02-15", "2026-03-15", "2026-04-15"].map((dueDate) => item({ dueDate }));
    // A row without a note gives the template the note "Za YYYY-MM" (SCN-TEMPLATE-SAVE).
    expect(templateFromItem(series[3]!, series, mapping)).toEqual(template({ name: "Nájemce A || Krátkodobá", note: "Za YYYY-MM" }));
    // A quarterly series keeps its due month; one row alone is monthly and not fixed.
    const quarterly = ["2026-02-20", "2026-05-20", "2026-08-20"].map((dueDate) => item({ dueDate, amount: 3000 }));
    expect(templateFromItem(quarterly[2]!, quarterly, mapping)).toMatchObject({ period: "quarterly", dueDay: 20, dueMonth: 8, fixedAmount: true });
    const single = item({ counterparty: "Nájemce C", dueDate: "2026-04-05", amount: 9000 });
    expect(templateFromItem(single, [single], mapping)).toMatchObject({ period: "monthly", dueDay: 5, dueMonth: null, amount: 9000, fixedAmount: false });
  });

  // covers: SCN-TEMPLATE-SAVE
  it("names the template after the counterparty and the kind, and takes the row's note and the account", () => {
    const mapping = { documentType: "Příjem", taxCategoryCode: "PN", transactionType: "Ostatní", account: "Banka A" };
    const noted = item({ note: "byt A, 2. patro" });
    expect(templateFromItem(noted, [noted], mapping)).toMatchObject({ ...mapping, name: "Nájemce A || Krátkodobá", note: "byt A, 2. patro" });
    const unnamed = item({ itemKind: "" });
    const plain = templateFromItem(unnamed, [unnamed], { documentType: "Příjem", taxCategoryCode: "", transactionType: "" });
    expect(plain.name).toBe("Nájemce A");
    expect(plain).not.toHaveProperty("account");
  });

  // covers: SCN-TEMPLATE-SAVE
  it("turns the month in the row's note and the year in its document number into placeholders", () => {
    const mapping = { documentType: "Příjem", taxCategoryCode: "PD", transactionType: "Nájemné" };
    const row = item({ dueDate: "2026-12-15", note: "Za 2026-12", documentNumber: "ABC-SPR-2026-004" });
    expect(templateFromItem(row, [row], mapping)).toMatchObject({ note: "Za YYYY-MM", documentNumber: "ABC-SPR-YYYY-NNN" });
    expect(templateFromItem(row, [row], mapping)).not.toHaveProperty("dueIn");
    // Paid in advance: the note names the month after the due date's.
    const advance = item({ dueDate: "2026-11-25", note: "Za 2026-12 a za 2 obyvatele" });
    expect(templateFromItem(advance, [advance], mapping)).toMatchObject({ note: "Za YYYY-MM a za 2 obyvatele", dueIn: "previous" });
  });

  // covers: SCN-TEMPLATE-SAVE
  it("finds the months a note names, but not whole dates", () => {
    expect(templateNoteFromItem("Za 2026-12", "2026-12-15")).toEqual({ note: "Za YYYY-MM", dueIn: "same" });
    expect(templateNoteFromItem("za 12/2026", "2026-11-20")).toEqual({ note: "za MM/YYYY", dueIn: "previous" });
    expect(templateNoteFromItem("Nájem 2026/01, splatno 2025-12-20", "2025-12-20")).toEqual({ note: "Nájem YYYY/MM, splatno 2025-12-20", dueIn: "previous" });
    expect(templateNoteFromItem("", "2026-12-15")).toEqual({ note: "Za YYYY-MM", dueIn: "same" });
    expect(templateNoteFromItem("byt A, 2. patro", null)).toEqual({ note: "byt A, 2. patro", dueIn: "same" });
    expect(templateNoteFromItem("Vyúčtování 15/12/2026 a 2026-13", "2026-12-15")).toEqual({ note: "Vyúčtování 15/12/2026 a 2026-13", dueIn: "same" });
  });

  // covers: SCN-TEMPLATE-SAVE
  it("takes the payment side and the account from the payment with the same document number", () => {
    const header = ["Datum", "Interní číslo dokladu", "Druh dokladu", "Daňový / Nedaňový", "Popis transakce", "Banka / Interní doklad / Pokladna"];
    const rows = [
      ["1. 4. 2026", "ABC-2026-004", "Příjem", "PD", "Nájemné", "Banka A"],
      ["2. 4. 2026", "OTHER", "Výdaj", "VD", "Opravy", "Banka B"],
      ["3. 4. 2026", " ABC-2026-004 ", "Příjem", "PN", "Zálohy na služby", ""],
    ];
    // The lowest such row decides; an empty cell is left to the guess.
    expect(paymentValuesOf(header, rows, "ABC-2026-004")).toEqual({ documentType: "Příjem", taxCategoryCode: "PN", transactionType: "Zálohy na služby" });
    expect(paymentValuesOf(header, rows, "OTHER")).toEqual({ documentType: "Výdaj", taxCategoryCode: "VD", transactionType: "Opravy", account: "Banka B" });
    expect(paymentValuesOf(header, rows, "MISSING")).toEqual({});
    expect(paymentValuesOf(header, rows, undefined)).toEqual({});
    expect(paymentValuesOf(["Datum", "Číslo dokladu", "Druh dokladu"], [["", "OTHER", "Výdaj"]], "OTHER")).toEqual({});
  });
});

// covers: SCN-TEMPLATE-VALUES
describe("values a template gives its rows", () => {
  it("numbers the document after the highest used one and fills the month paid for", () => {
    const used = ["ABC-SPR-2026-001", "ABC-SPR-2026-003", "ABC-SPR-2025-009", "XYZ-SPR-2026-007"];
    expect(nextDocumentNumber("ABC-SPR-YYYY-NNN", used, "2026-12-15")).toBe("ABC-SPR-2026-004");
    expect(nextDocumentNumber("ABC-SPR-YYYY-NNN", used, "2027-01-15")).toBe("ABC-SPR-2027-001");
    // RRRR, saved by older templates, still works, so they need no edit.
    expect(nextDocumentNumber("ABC-SPR-RRRR-NNN", used, "2026-12-15")).toBe("ABC-SPR-2026-004");
    expect(fillPlaceholders("Za RRRR-MM", "2026-12-15")).toBe("Za 2026-12");
    expect(fillPlaceholders("Za YYYY-MM", "2026-12-15")).toBe("Za 2026-12");
    expect(fillPlaceholders("Za MM/YYYY", "2026-12-15", "previous")).toBe("Za 01/2027");
  });

  it("names a template without a name after its counterparty and kind", () => {
    expect(templateTitle({ counterparty: "Nájemce A", itemKind: "Nájemné" })).toBe("Nájemce A || Nájemné");
    expect(templateTitle({ counterparty: "Nájemce A", itemKind: "Nájemné", name: "Byt A" })).toBe("Byt A");
  });
});

// covers: SCN-PAY-FORM
describe("the payment of an item", () => {
  const header = [
    "Datum",
    "Interní číslo dokladu",
    "Druh dokladu",
    "Daňový / Nedaňový",
    "Banka / Interní doklad / Pokladna",
    "Popis transakce",
    "Poznámka",
    "Týkající se těchto nemovitostí",
    "Zdanitelná částka",
    "Nezdanitelná částka",
    "Dohromady",
    "Zdanitelná částka",
    "Nezdanitelná částka",
    "Dohromady",
  ];
  const paid = item({ amount: 500, documentNumber: "ABC-SPR-2026-001", note: "Za 2026-12", property: "Byt A" });
  const mapping = { documentType: "Výdaj", taxCategoryCode: "VN", transactionType: "VN – Jiné" };

  it("books the amount and total of the tax category and copies the item's values", () => {
    expect(paymentRowValues(header, paid, mapping, "2026-12-07", "Pokladna")).toEqual(
      ["07.12.2026", "ABC-SPR-2026-001", "Výdaj", "VN", "Pokladna", "VN – Jiné", "Za 2026-12", "Byt A"].concat(["", "", "", "", "500", "500"]),
    );
  });

  it("finds the account of the item's last payment", () => {
    const rows = [
      ["", "ABC-SPR-2026-001", "", "", "Banka A"],
      ["", "OTHER", "", "", "Banka B"],
    ];
    expect(lastPaymentAccount(header, rows, [paid], paid)).toBe("Banka A");
  });
});
