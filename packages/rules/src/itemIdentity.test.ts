// The properties an item concerns ("Týkající se těchto nemovitostí") are part of its identity
// (SCN-ITEM-IDENTITY): two flats of one tenant with the same type are two items, for templates and alerts.
import { describe, expect, it } from "vitest";
import { type AlertDefinition, type ReceivableRow, checkOverdue, itemLabel, parseDefinitionInput, proposeRecurring, readReceivables } from "./alerts";
import { ownerAlert, tenantDraft } from "./messages";
import { PROPERTY_HEADER } from "./sheets";
import {
  type RecordedItem,
  type Template,
  TEMPLATE_HEADER_ROW,
  TEMPLATES,
  isRecorded,
  itemRowValues,
  parseTemplateInput,
  propertiesOf,
  readItems,
  readTemplates,
  templateForAlert,
  templateFromItem,
  templateOf,
  templateToInput,
  templateToSheetRow,
} from "./templates";

const template = (overrides: Partial<Template> = {}): Template => ({
  active: true,
  itemType: "Pohledávka",
  itemSubtype: "Nájemné",
  counterparty: "Nájemce A",
  property: "",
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
  graceDays: 5,
  lastAlertedPeriod: "",
  ...overrides,
});

let nextRow = 7;
const item = (overrides: Partial<RecordedItem> = {}): RecordedItem => ({
  rowNumber: nextRow++,
  itemType: "Pohledávka",
  itemSubtype: "Nájemné",
  counterparty: "Nájemce A",
  property: "",
  itemKind: "Krátkodobá",
  amount: 15000,
  dueDate: "2026-04-15",
  entryDate: "2026-04-01",
  paid: true,
  ...overrides,
});

const ITEMS_HEADER = [
  "Datum vzniku",
  "Pohledávka / Závazek",
  "Typ pohledávky / závazku",
  "Odběratel / Dodavatel",
  PROPERTY_HEADER,
  "Druh pohledávky / závazku",
  "Částka",
  "Splatnost",
  "Uhrazeno",
];

// covers: SCN-ITEM-IDENTITY
describe("the properties as part of an item", () => {
  it("reads the properties of a row, and none from a sheet without the column", () => {
    const row = ["2026-04-01", "Pohledávka", "Nájemné", "Nájemce A", " Byt  B ", "Krátkodobá", 15000, "2026-04-15", ""];
    expect(readItems(ITEMS_HEADER, [row], 7)).toMatchObject({ ok: true, items: [{ property: "Byt B" }] });
    expect(readReceivables(ITEMS_HEADER, [row], { dueDate: 7, amount: 6, paid: 8 }, 7)).toMatchObject({ ok: true, rows: [{ property: "Byt B" }] });
    const without = ITEMS_HEADER.filter((h) => h !== PROPERTY_HEADER);
    expect(readItems(without, [row.filter((_, i) => i !== 4)], 7)).toMatchObject({ ok: true, items: [{ property: "" }] });
  });

  it("matches a row to the template with exactly the same properties", () => {
    const flatA = template({ property: "Byt A" });
    const flatB = template({ property: "Byt B" });
    const none = template();
    expect(templateOf(item({ property: "Byt B" }), [flatA, flatB, none])).toBe(flatB);
    expect(templateOf(item(), [flatA, flatB, none])).toBe(none);
    // A template without properties does not match a row with them, nor the other way round.
    expect(templateOf(item({ property: "Byt C" }), [flatA, flatB, none])).toBeNull();
    expect(templateOf(item(), [flatA])).toBeNull();
  });

  it("counts a period as recorded only by a row of the same properties", () => {
    const rows = [item({ property: "Byt A", dueDate: "2026-04-15" })];
    expect(isRecorded(template({ property: "Byt A" }), rows, "2026-04")).toBe(true);
    expect(isRecorded(template({ property: "Byt B" }), rows, "2026-04")).toBe(false);
  });

  it("allows a second template that differs only in the properties, and refuses the same ones", () => {
    const existing = [{ ...template({ property: "Byt A" }), rowNumber: 2 }];
    expect(parseTemplateInput(templateToInput(template({ property: "Byt B" })), existing).ok).toBe(true);
    expect(parseTemplateInput(templateToInput(template({ property: "Byt A" })), existing)).toMatchObject({
      ok: false,
      errors: { counterparty: { code: "duplicate", counterparty: "Nájemce A", type: "Nájemné, Byt A" } },
    });
  });

  it("stores the properties in their column of Opakované položky, which a new sheet has after the counterparty", () => {
    expect(TEMPLATE_HEADER_ROW.indexOf(PROPERTY_HEADER)).toBe(TEMPLATE_HEADER_ROW.indexOf(TEMPLATES.headers.counterparty) + 1);
    const row = templateToSheetRow(TEMPLATE_HEADER_ROW, template({ property: "Byt A" }))!;
    expect(row[TEMPLATE_HEADER_ROW.indexOf(PROPERTY_HEADER)]).toBe("Byt A");
    expect(readTemplates(TEMPLATE_HEADER_ROW, [row])).toMatchObject({ ok: true, templates: [{ property: "Byt A" }] });
    // A sheet made before the column: no properties, and nothing written for them.
    const older = TEMPLATE_HEADER_ROW.filter((h) => h !== PROPERTY_HEADER);
    const olderRow = templateToSheetRow(older, template({ property: "Byt A" }))!;
    expect(olderRow).not.toContain("Byt A");
    expect(readTemplates(older, [olderRow])).toMatchObject({ ok: true, templates: [{ property: "" }] });
  });

  it("writes the template's properties into a new row of Pohledávky a závazky, and takes them from a row for a new template", () => {
    const occurrence = { periodKey: "2026-05", dueDate: "2026-05-15", entryDate: "2026-05-01" } as const;
    const written = itemRowValues(ITEMS_HEADER, template({ property: "Byt A" }), occurrence, 15000);
    expect("values" in written && written.values[ITEMS_HEADER.indexOf(PROPERTY_HEADER)]).toBe("Byt A");
    const source = item({ property: "Byt A" });
    const mapping = { documentType: "Příjem", taxCategoryCode: "PD", transactionType: "Nájemné" };
    expect(templateFromItem(source, [source], mapping).property).toBe("Byt A");
  });

  it("offers each property once, in Czech order", () => {
    expect(propertiesOf([item({ property: "Byt Č" }), item({ property: "Byt C" }), item(), item({ property: "Byt C" })])).toEqual(["Byt C", "Byt Č"]);
  });
});

const definition = (overrides: Partial<AlertDefinition> = {}): AlertDefinition => ({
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
  ...overrides,
});

const receivable = (property: string, dueDate: string, paid: boolean): ReceivableRow => ({
  rowNumber: nextRow++,
  counterparty: "Nájemce A",
  itemSubtype: "Nájemné",
  property,
  amount: 15000,
  dueDate,
  paid,
});

// covers: SCN-ITEM-IDENTITY, SCN-OVERDUE-CHECK
describe("the properties in the overdue alerts", () => {
  it("checks only the rows of the alert's properties", () => {
    const rows = [receivable("Byt A", "2026-04-15", true), receivable("Byt B", "2026-04-15", false)];
    expect(checkOverdue(definition({ property: "Byt A" }), rows, "2026-04-25").status).toBe("paid");
    expect(checkOverdue(definition({ property: "Byt B" }), rows, "2026-04-25")).toMatchObject({ status: "overdue", row: rows[1] });
  });

  it("proposes one series per property", () => {
    const months = ["2026-01", "2026-02", "2026-03"];
    const rows = months.flatMap((m) => [receivable("Byt A", `${m}-15`, true), receivable("Byt B", `${m}-20`, true)]);
    expect(proposeRecurring(rows).map((p) => [p.property, p.dueDay])).toEqual([
      ["Byt A", 15],
      ["Byt B", 20],
    ]);
  });

  it("finds the template and refuses a duplicate by tenant, type and properties", () => {
    const flatB = template({ property: "Byt B" });
    expect(templateForAlert([template({ property: "Byt A" }), flatB], definition({ property: "Byt B" }))).toBe(flatB);
    const input = { ...templateToInput(flatB), counterparty: "Nájemce A", tenantEmail: "", itemSubtype: "Nájemné", note: "" };
    const existing = [{ counterparty: "Nájemce A", itemSubtype: "Nájemné", property: "Byt A", rowNumber: 2 }];
    expect(parseDefinitionInput({ ...input, property: "Byt B" }, existing).ok).toBe(true);
    expect(parseDefinitionInput({ ...input, property: "Byt A" }, existing)).toMatchObject({
      ok: false,
      errors: { counterparty: { code: "duplicate", type: "Nájemné, Byt A" } },
    });
  });

  it("names the properties in the e-mails", () => {
    const result = { status: "overdue", periodKey: "2026-04", dueDate: "2026-04-15", row: null, daysOverdue: 10 } as const;
    const flat = definition({ property: "Byt B" });
    expect(itemLabel(flat)).toBe("Nájemné, Byt B");
    expect(itemLabel(definition())).toBe("Nájemné");
    expect(ownerAlert(flat, result, { tenantEmail: null, spreadsheetUrl: "https://example.com" }).subject).toContain("Nájemné, Byt B");
    expect(tenantDraft(flat, result).body).toContain("nájemné (Byt B) za období 2026-04");
  });
});
