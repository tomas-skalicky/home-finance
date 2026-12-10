// The overdue alert as a flag on the template of a recurring receivable (SCN-ALERT-TEMPLATE).
import { describe, expect, it } from "vitest";
import { type AlertDefinition, type ReceivableRow, checkOverdue } from "./alerts";
import {
  type RecordedItem,
  type SavedTemplate,
  TEMPLATE_HEADER_ROW,
  TEMPLATES,
  alertDefinitionOf,
  alertDefinitions,
  alertFlagFrom,
  alertedTemplates,
  latestItemKind,
  migrateDefinition,
  parseTemplateInput,
  proposeTemplateAlerts,
  readTemplates,
  templateForAlert,
  templateFromAlert,
  templateToInput,
  templateToSheetRow,
  withAlert,
} from "./templates";

let nextRow = 2;
const template = (overrides: Partial<SavedTemplate> = {}): SavedTemplate => ({
  rowNumber: nextRow++,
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
  alert: "on",
  tenantEmail: "najemce.a@example.com",
  graceDays: 0,
  lastAlertedPeriod: "",
  ...overrides,
});

const definition = (overrides: Partial<AlertDefinition> = {}): AlertDefinition => ({
  active: true,
  counterparty: "Nájemce A",
  tenantEmail: "najemce.a@example.com",
  itemSubtype: "Nájemné",
  property: "",
  amount: 15000,
  period: "monthly",
  dueDay: 15,
  dueMonth: null,
  graceDays: 5,
  lastAlertedPeriod: "",
  note: "",
  ...overrides,
});

let nextReceivable = 7;
const receivable = (counterparty: string, dueDate: string, options: Partial<ReceivableRow> = {}): ReceivableRow => ({
  rowNumber: nextReceivable++,
  counterparty,
  itemSubtype: "Nájemné",
  property: "",
  amount: 15000,
  dueDate,
  paid: true,
  ...options,
});

const LEGACY_HEADER = TEMPLATE_HEADER_ROW.filter((h) => !Object.values(TEMPLATES.alertHeaders).includes(h as never));

// covers: SCN-ALERT-TEMPLATE
describe("the alert columns of Opakované položky", () => {
  it("writes and reads the alert under its headers, wherever they are", () => {
    const header = [...TEMPLATE_HEADER_ROW].reverse();
    const saved = template({ alert: "off", graceDays: 7, lastAlertedPeriod: "2026-04", rowNumber: 2 });
    const row = templateToSheetRow(header, saved)!;
    expect(row[header.indexOf("Upozornit")]).toBe("ne");
    expect(row[header.indexOf("E-mail dlužníka")]).toBe("najemce.a@example.com");
    expect(row[header.indexOf("Tolerance (dny)")]).toBe(7);
    expect(readTemplates(header, [row])).toEqual({ ok: true, templates: [saved], missingAlertHeaders: [] });
  });

  it("works without the alert columns: no alert, and the missing ones are named", () => {
    const row = templateToSheetRow(LEGACY_HEADER, template())!;
    expect(row).toHaveLength(LEGACY_HEADER.length);
    const read = readTemplates(LEGACY_HEADER, [row]);
    expect(read).toMatchObject({ ok: true, missingAlertHeaders: ["Upozornit", "E-mail dlužníka", "Tolerance (dny)", "Upozorněno za období"] });
    expect(read.ok && read.templates[0]).toMatchObject({ alert: "undecided", tenantEmail: "", graceDays: 0, lastAlertedPeriod: "" });
  });

  it("leaves the alert cells of a template without an alert decision empty", () => {
    const row = templateToSheetRow(TEMPLATE_HEADER_ROW, template({ alert: "undecided", tenantEmail: "" }))!;
    expect(row.slice(-4)).toEqual(["", "", "", ""]);
    expect(readTemplates(TEMPLATE_HEADER_ROW, [row])).toMatchObject({ ok: true, templates: [{ alert: "undecided", graceDays: 0 }] });
  });

  it("reads Upozornit: ano is on, empty undecided, anything else off", () => {
    expect(["ano", "Ano", true, "", null, "ne", false, "zamítnuto"].map(alertFlagFrom)).toEqual([
      "on",
      "on",
      "on",
      "undecided",
      "undecided",
      "off",
      "off",
      "off",
    ]);
  });

  it("reads an alerted period that Sheets turned into a date or a number", () => {
    const header = TEMPLATE_HEADER_ROW;
    const row = templateToSheetRow(header, template({ period: "yearly", dueMonth: 3 }))!;
    row[header.indexOf("Upozorněno za období")] = 2026;
    expect(readTemplates(header, [row])).toMatchObject({ ok: true, templates: [{ lastAlertedPeriod: "2026" }] });
  });

  it("never stores an alert on a liability, whatever its cells say", () => {
    const liability = template({ itemType: "Závazek", itemSubtype: "Energie", counterparty: "Energie s.r.o.", alert: "on", lastAlertedPeriod: "2026-04" });
    const row = templateToSheetRow(TEMPLATE_HEADER_ROW, liability)!;
    expect(row[TEMPLATE_HEADER_ROW.indexOf("Upozornit")]).toBe("");
    expect(row[TEMPLATE_HEADER_ROW.indexOf("E-mail dlužníka")]).toBe("");
    row[TEMPLATE_HEADER_ROW.indexOf("Upozornit")] = "ano";
    expect(readTemplates(TEMPLATE_HEADER_ROW, [row])).toMatchObject({ ok: true, templates: [{ alert: "undecided", tenantEmail: "" }] });
  });

  it("checks the alert's values of a receivable in the template form, and drops them for a liability", () => {
    const input = templateToInput(template());
    expect(parseTemplateInput({ ...input, tenantEmail: "najemce(at)example.com", graceDays: "61", lastAlertedPeriod: "2026-Q2" })).toEqual({
      ok: false,
      errors: {
        tenantEmail: { code: "email" },
        graceDays: { code: "number", min: 0, max: 60 },
        lastAlertedPeriod: { code: "period-format", period: "monthly" },
      },
    });
    // An empty tolerance is none (SCN-ALERT-TEMPLATE): the alert comes the day after the due date.
    expect(parseTemplateInput({ ...input, graceDays: "" })).toMatchObject({ ok: true, template: { graceDays: 0, alert: "on" } });
    const liability = { ...input, itemType: "Závazek", documentType: "Výdaj", taxCategoryCode: "VD", tenantEmail: "x", graceDays: "x" };
    expect(parseTemplateInput(liability)).toMatchObject({ ok: true, template: { alert: "undecided", tenantEmail: "", graceDays: 0 } });
  });
});

// covers: SCN-ALERT-TEMPLATE, SCN-OVERDUE-CHECK
describe("which templates are alerted", () => {
  it("checks only active receivable templates with Upozornit ano", () => {
    const on = template({ counterparty: "Nájemce A" });
    const templates = [
      on,
      template({ counterparty: "Nájemce B", alert: "off" }),
      template({ counterparty: "Nájemce C", alert: "undecided" }),
      template({ counterparty: "Nájemce D", active: false }),
      { ...template({ itemType: "Závazek", counterparty: "Dodavatel E" }), alert: "on" as const },
    ];
    expect(alertDefinitions(templates)).toEqual([{ ...alertDefinitionOf(on), rowNumber: on.rowNumber }]);
    expect(alertedTemplates(templates).map((t) => t.counterparty)).toEqual(["Nájemce A", "Nájemce B", "Nájemce D"]);
  });

  it("judges a template's alert like a definition", () => {
    const [d] = alertDefinitions([template({ graceDays: 3 })]);
    expect(checkOverdue(d!, [receivable("Nájemce A", "2026-04-15", { paid: false })], "2026-04-19")).toMatchObject({ status: "overdue", daysOverdue: 4 });
    expect(checkOverdue({ ...d!, lastAlertedPeriod: "2026-04" }, [], "2026-04-19").status).toBe("already-alerted");
  });
});

// covers: SCN-ALERT-SAVE, SCN-ALERT-ADD, SCN-ALERT-EDIT
describe("saving an alert onto a template", () => {
  it("flags the item's template with the confirmed values", () => {
    const own = template({ alert: "undecided", tenantEmail: "", fixedAmount: true });
    const d = definition({ amount: null, dueDay: 20, graceDays: 10, tenantEmail: "a@example.com", note: "byt A" });
    expect(templateForAlert([template({ itemType: "Závazek" }), own], d)).toBe(own);
    expect(templateForAlert([own], { counterparty: "Nájemce A", itemSubtype: "Služby", property: "" })).toBeNull();
    expect(withAlert(own, d)).toMatchObject({
      alert: "on",
      amount: null,
      // A varying amount cannot be written by the daily job.
      fixedAmount: false,
      dueDay: 20,
      graceDays: 10,
      tenantEmail: "a@example.com",
      note: "byt A",
      documentType: "Příjem",
    });
    expect(withAlert(own, { ...d, active: false }).alert).toBe("off");
  });

  it("creates a receivable template when the item has none, with Pevná částka off", () => {
    const created = templateFromAlert(definition({ period: "quarterly", dueMonth: 2 }), {
      itemKind: "Krátkodobá",
      mapping: { documentType: "", taxCategoryCode: "PD", transactionType: "Nájemné" },
    });
    expect(created).toMatchObject({
      active: true,
      itemType: "Pohledávka",
      itemKind: "Krátkodobá",
      fixedAmount: false,
      period: "quarterly",
      dueMonth: 2,
      documentType: "Příjem",
      taxCategoryCode: "PD",
      alert: "on",
    });
    expect(parseTemplateInput(templateToInput(created))).toEqual({ ok: true, template: created });
  });

  it("takes the kind of the item's latest receivable", () => {
    const item = (itemKind: string, dueDate: string, itemType = "Pohledávka") =>
      ({ itemType, itemSubtype: "Nájemné", counterparty: "Nájemce A", property: "", itemKind, dueDate }) as RecordedItem;
    const items = [item("Dlouhodobá", "2026-05-15"), item("Krátkodobá", "2026-04-15"), item("Závazková", "2026-06-15", "Závazek")];
    expect(latestItemKind(items, definition())).toBe("Dlouhodobá");
    expect(latestItemKind([], definition())).toBe("");
  });
});

// covers: SCN-ALERT-MIGRATE
describe("migrateDefinition", () => {
  const context = { itemKind: "Krátkodobá", mapping: { documentType: "Příjem", taxCategoryCode: "PD", transactionType: "Nájemné" } };

  it("creates a template for a definition without one", () => {
    const result = migrateDefinition(definition({ active: false, lastAlertedPeriod: "2026-03" }), null, context);
    expect(result).toMatchObject({ created: true, differences: [], template: { alert: "off", fixedAmount: false, lastAlertedPeriod: "2026-03" } });
  });

  it("flags an existing template, keeps its item values and names the differences", () => {
    const own = template({ alert: "undecided", tenantEmail: "", amount: 16000, dueDay: 10, note: "" });
    const result = migrateDefinition(definition({ graceDays: 8, lastAlertedPeriod: "2026-04", note: "stará" }), own, context);
    expect(result.created).toBe(false);
    expect(result.differences).toEqual(["amount", "dueDay"]);
    expect(result.template).toMatchObject({
      amount: 16000,
      dueDay: 10,
      alert: "on",
      tenantEmail: "najemce.a@example.com",
      graceDays: 8,
      lastAlertedPeriod: "2026-04",
      note: "stará",
    });
  });

  it("keeps an alert the template decided already, filling only what is empty", () => {
    const own = template({ alert: "off", graceDays: 2, tenantEmail: "", lastAlertedPeriod: "" });
    const result = migrateDefinition(definition({ graceDays: 9, lastAlertedPeriod: "2026-04" }), own, context);
    expect(result.template).toMatchObject({ alert: "off", graceDays: 2, tenantEmail: "najemce.a@example.com", lastAlertedPeriod: "2026-04" });
  });

  it("drops an alerted period of another repetition", () => {
    const own = template({ alert: "undecided", period: "quarterly", dueMonth: 1 });
    const result = migrateDefinition(definition({ lastAlertedPeriod: "2026-04" }), own, context);
    expect(result.differences).toEqual(["period"]);
    expect(result.template.lastAlertedPeriod).toBe("");
  });
});

// covers: SCN-ALERT-PROPOSE, SCN-ALERT-REJECT
describe("proposeTemplateAlerts", () => {
  const months = ["2026-01", "2026-02", "2026-03", "2026-04"];
  const series = (counterparty: string, itemSubtype = "Nájemné") => months.map((m) => receivable(counterparty, `${m}-15`, { itemSubtype }));

  it("proposes an active receivable template without a decision, with its own values", () => {
    const own = template({ alert: "undecided", tenantEmail: "", dueDay: 20, amount: 14000 });
    const [proposal, ...rest] = proposeTemplateAlerts({ rows: series("Nájemce A"), templates: [own], defaultSubtype: "Nájemné" });
    expect(rest).toEqual([]);
    expect(proposal).toMatchObject({ templateRowNumber: own.rowNumber, confidence: "high", dueDay: 20, amount: 14000, occurrences: 4, active: true });
  });

  it("proposes analysed series only for items without a template", () => {
    const templates = [template({ counterparty: "Nájemce A", alert: "on" }), template({ counterparty: "Nájemce B", active: false, alert: "undecided" })];
    const rows = [...series("Nájemce A"), ...series("Nájemce B"), ...series("Nájemce C")];
    const proposals = proposeTemplateAlerts({ rows, templates, defaultSubtype: "Nájemné" });
    expect(proposals.map((p) => [p.counterparty, p.templateRowNumber])).toEqual([["Nájemce C", null]]);
  });

  it("never proposes a rejected item, or one still waiting in the old Upozornění", () => {
    const templates = [template({ counterparty: "Nájemce A", alert: "undecided" }), template({ counterparty: "Nájemce B", alert: "undecided" })];
    const rows = [...series("Nájemce A"), ...series("Nájemce B"), ...series("Nájemce C"), ...series("Nájemce D")];
    const proposals = proposeTemplateAlerts({
      rows,
      templates,
      rejected: [
        { counterparty: "Nájemce A", itemSubtype: "Nájemné", property: "" },
        { counterparty: "Nájemce C", itemSubtype: "Nájemné", property: "" },
      ],
      legacy: [{ counterparty: "Nájemce B", itemSubtype: "Nájemné", property: "", tenantEmail: "" }],
      defaultSubtype: "Nájemné",
    });
    expect(proposals.map((p) => p.counterparty)).toEqual(["Nájemce D"]);
  });

  it("never proposes from a liability template, and prefills the tenant's address from a template", () => {
    const templates = [
      { ...template({ itemType: "Závazek", counterparty: "Nájemce A", itemSubtype: "Kauce" }), alert: "undecided" as const },
      template({ counterparty: "Nájemce A", itemSubtype: "Služby", alert: "off", tenantEmail: "a@example.com" }),
    ];
    const proposals = proposeTemplateAlerts({ rows: series("Nájemce A"), templates, defaultSubtype: "Nájemné" });
    expect(proposals).toMatchObject([{ counterparty: "Nájemce A", itemSubtype: "Nájemné", tenantEmail: "a@example.com", templateRowNumber: null }]);
  });
});

// covers: SCN-ALERT-TEMPLATE
describe('the former header "E-mail nájemce"', () => {
  it('is still read and written as "E-mail dlužníka"', () => {
    const header = TEMPLATE_HEADER_ROW.map((h) => (h === "E-mail dlužníka" ? "E-mail nájemce" : h));
    const row = templateToSheetRow(header, template())!;
    expect(row[header.indexOf("E-mail nájemce")]).toBe("najemce.a@example.com");
    expect(readTemplates(header, [row])).toMatchObject({ ok: true, missingAlertHeaders: [], templates: [{ tenantEmail: "najemce.a@example.com" }] });
  });
});
