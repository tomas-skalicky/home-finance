// The daily recording of recurring items in apps-script/recurring-items.js, against fake Apps Script services.
import { runInContext } from "node:vm";
import { describe, expect, it } from "vitest";
import { loadAppsScript } from "./harness";

type Grid = unknown[][];

const ITEMS_HEADER = [
  "Datum vzniku",
  "Pohledávka / Závazek",
  "Typ pohledávky / závazku",
  "Odběratel / Dodavatel",
  "Druh pohledávky / závazku",
  "Částka",
  "Splatnost",
  "Uhrazeno",
];
const TEMPLATES_HEADER = [
  "Aktivní",
  "Pohledávka / Závazek",
  "Typ pohledávky / závazku",
  "Odběratel / Dodavatel",
  "Druh pohledávky / závazku",
  "Částka",
  "Pevná částka",
  "Opakování",
  "Den splatnosti",
  "Měsíc splatnosti",
  "Druh dokladu",
  "Daňový / Nedaňový",
  "Popis transakce",
  "Poznámka",
];

const d = (y: number, m: number, day: number) => new Date(y, m - 1, day);
const rentTemplate = (tenant: string, fixed: string, amount: unknown = 15000) => [
  "ano",
  "Pohledávka",
  "Nájemné",
  tenant,
  "Krátkodobá",
  amount,
  fixed,
  "měsíčně",
  15,
  "",
  "Příjem",
  "PD",
  "Nájemné",
  "",
];
const rent = (tenant: string, entry: Date, due: Date) => [entry, "Pohledávka", "Nájemné", tenant, "Krátkodobá", 15000, due, "ano"];

function setup(options: { templates?: Grid | null; items?: Grid; namedRanges?: string[] } = {}) {
  const blank = () => [""];
  const sheets: Record<string, Grid> = {
    "Pohledávky a závazky": [
      ["Pohledávky a závazky"],
      blank(),
      blank(),
      blank(),
      blank(),
      ITEMS_HEADER,
      ...(options.items ?? [rent("Nájemce A", d(2026, 11, 1), d(2026, 11, 15)), rent("Nájemce B", d(2026, 11, 1), d(2026, 11, 15))]),
    ],
  };
  if (options.templates !== null) {
    sheets["Opakované položky"] = options.templates ?? [
      TEMPLATES_HEADER,
      rentTemplate("Nájemce A", "ano"),
      rentTemplate("Nájemce B", "ne"),
      ["ano", "Závazek", "Energie", "Energie s.r.o.", "Krátkodobý", "", "ne", "měsíčně", 10, "", "Výdaj", "VD", "Energie", ""],
    ];
  }
  const dropdowns: string[] = [];
  const mails: { subject: string; body: string }[] = [];
  const logs: string[] = [];
  const triggers: { handler: string; hour?: number; deleted?: boolean }[] = [{ handler: "recordRecurringItems" }, { handler: "checkOverdueReceivables" }];
  const sheet = (name: string) => {
    const grid = sheets[name];
    if (!grid) return null;
    return {
      getDataRange: () => ({ getValues: () => grid.map((r) => [...r]) }),
      appendRow: (row: unknown[]) => grid.push(row),
      getLastRow: () => grid.length,
      getRange: (row: number, column: number) => ({
        setDataValidation: (rule: { range: string }) => dropdowns.push(`${String.fromCharCode(64 + column)}${row} ${rule.range}`),
      }),
    };
  };
  const named = options.namedRanges ?? ["bereich__typy_pohladavok", "bereich__odberatelia", "bereich__druhy_pohladavok"];
  const context = loadAppsScript({
    SpreadsheetApp: {
      getActive: () => ({ getSheetByName: sheet, getRangeByName: (name: string) => (named.includes(name) ? name : null) }),
      newDataValidation: () => {
        let range = "";
        const builder = {
          requireValueInRange: (r: string) => ((range = r), builder),
          setAllowInvalid: () => builder,
          build: () => ({ range }),
        };
        return builder;
      },
    },
    ScriptApp: {
      getProjectTriggers: () => triggers.map((t) => ({ getHandlerFunction: () => t.handler, t })),
      deleteTrigger: (trigger: { t: { deleted?: boolean } }) => (trigger.t.deleted = true),
      newTrigger: (handler: string) => {
        const created: { handler: string; hour?: number } = { handler };
        const builder = {
          timeBased: () => builder,
          everyDays: () => builder,
          atHour: (hour: number) => ((created.hour = hour), builder),
          create: () => triggers.push(created),
        };
        return builder;
      },
    },
    Logger: { log: (message: string) => logs.push(message) },
    Session: { getEffectiveUser: () => ({ getEmail: () => "owner@example.com" }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: () => null }) },
    MailApp: { sendEmail: (_to: string, subject: string, body: string) => mails.push({ subject, body }) },
  });
  const run = (now: Date) => {
    context.__now = now;
    return runInContext("RecurringItems.run(__now)", context) as string[];
  };
  return { sheets, dropdowns, logs, mails, triggers, run, context };
}

describe("daily recording of recurring items", () => {
  // covers: SCN-TEMPLATE-AUTO
  it("writes a fixed-amount rent once its usual entry date has come, with its dropdowns", () => {
    const { sheets, dropdowns, run } = setup();
    // Entered on the 1st, due on the 15th: on 7 December it is time for December.
    expect(run(d(2026, 12, 7))).toEqual(["Nájemce A / Nájemné / 2026-12 => row 9"]);
    const row = sheets["Pohledávky a závazky"]![8]!;
    expect(row).toEqual([d(2026, 12, 1), "Pohledávka", "Nájemné", "Nájemce A", "Krátkodobá", 15000, d(2026, 12, 15), ""]);
    expect(dropdowns).toEqual(["C9 bereich__typy_pohladavok", "D9 bereich__odberatelia", "E9 bereich__druhy_pohladavok"]);
  });

  // covers: SCN-TEMPLATE-AUTO
  it("does not write a period twice, nor templates that are not fixed", () => {
    const { sheets, run } = setup();
    run(d(2026, 12, 7));
    expect(run(d(2026, 12, 8))).toEqual([]);
    expect(sheets["Pohledávky a závazky"]).toHaveLength(9);
  });

  // covers: SCN-TEMPLATE-AUTO
  it("waits for the entry date", () => {
    // No history: the due date itself is expected.
    const { run } = setup({ items: [] });
    expect(run(d(2026, 12, 14))).toEqual([]);
    expect(run(d(2026, 12, 15))).toEqual(["Nájemce A / Nájemné / 2026-12 => row 7"]);
  });

  // covers: SCN-TEMPLATE-AUTO
  it("does nothing without the sheet, and stops on missing columns", () => {
    expect(setup({ templates: null }).run(d(2026, 12, 7))).toEqual([]);
    const broken = setup({
      templates: [
        ["Aktivní", "Částka"],
        ["ano", 1],
      ],
    });
    expect(broken.run(d(2026, 12, 7))).toEqual([]);
    expect(broken.mails).toHaveLength(1);
    expect(broken.mails[0]!.subject).toBe("Zápis opakovaných položek neproběhl");
    expect(broken.mails[0]!.body).toContain("List „Opakované položky“ nemá sloupce: Pohledávka / Závazek");
  });

  // covers: SCN-TEMPLATE-AUTO
  it("records the other items when one fails, and tells the owner", () => {
    const env = setup({ templates: [TEMPLATES_HEADER, rentTemplate("Nájemce A", "ano"), rentTemplate("Nájemce B", "ano")] });
    env.sheets["Pohledávky a závazky"]!.push = function (row: unknown[]) {
      if (row[3] === "Nájemce A") throw new Error("Service unavailable");
      return Array.prototype.push.call(this, row);
    };
    expect(env.run(d(2026, 12, 7))).toEqual(["Nájemce B / Nájemné / 2026-12 => row 9"]);
    expect(env.mails.map((m) => m.subject)).toEqual(["Zápis opakovaných položek proběhl jen zčásti"]);
    expect(env.mails[0]!.body).toContain("Nájemce A / Nájemné / 2026-12: Service unavailable");
  });

  // covers: SCN-TEMPLATE-AUTO, SCN-ITEM-IDENTITY
  it("keeps two flats of one tenant apart and writes each row's property", () => {
    const P = "Týkající se těchto nemovitostí";
    const itemsHeader = [...ITEMS_HEADER.slice(0, 4), P, ...ITEMS_HEADER.slice(4)];
    const flatRent = (flat: string, entry: Date, due: Date) => [entry, "Pohledávka", "Nájemné", "Nájemce A", flat, "Krátkodobá", 15000, due, "ano"];
    const flatTemplate = (flat: string) => [...rentTemplate("Nájemce A", "ano"), flat];
    const { sheets, run } = setup({
      // Byt A has December already; Byt B does not.
      items: [flatRent("Byt A", d(2026, 12, 1), d(2026, 12, 15)), flatRent("Byt B", d(2026, 11, 1), d(2026, 11, 15))],
      templates: [[...TEMPLATES_HEADER, P], flatTemplate("Byt A"), flatTemplate("Byt B")],
    });
    sheets["Pohledávky a závazky"]![5] = itemsHeader;
    expect(run(d(2026, 12, 7))).toEqual(["Nájemce A / Nájemné, Byt B / 2026-12 => row 9"]);
    expect(sheets["Pohledávky a závazky"]![8]).toEqual([
      d(2026, 12, 1),
      "Pohledávka",
      "Nájemné",
      "Nájemce A",
      "Byt B",
      "Krátkodobá",
      15000,
      d(2026, 12, 15),
      "",
    ]);
  });

  // covers: SCN-TEMPLATE-AUTO
  it("installs one daily trigger at 6:00, replacing an older one", () => {
    const { context, triggers } = setup();
    runInContext("installDailyRecurringItems()", context);
    expect(triggers).toEqual([
      { handler: "recordRecurringItems", deleted: true },
      { handler: "checkOverdueReceivables" },
      { handler: "recordRecurringItems", hour: 6 },
    ]);
  });
});
