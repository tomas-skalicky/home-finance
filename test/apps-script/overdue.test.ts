// The daily overdue check in apps-script/overdue-alerts.js, run against fake Apps Script services.
import { runInContext } from "node:vm";
import { beforeEach, describe, expect, it } from "vitest";
import { loadAppsScript } from "./harness";

type Grid = unknown[][];
type Sent = { to: string; subject: string; body: string };

const RECEIVABLES_HEADER = ["Datum vzniku", "Pohledávka / Závazek", "Typ pohledávky / závazku", "Odběratel / Dodavatel", "Druh pohledávky / závazku", "Částka", "Splatnost", "Uhrazeno"];
const ALERTS_HEADER = ["Aktivní", "Odběratel", "Typ pohledávky", "Částka", "Opakování", "Den splatnosti", "Měsíc splatnosti", "Tolerance (dny)", "Upozorněno za období", "Poznámka"];

const d = (y: number, m: number, day: number) => new Date(y, m - 1, day);
const rent = (tenant: string, due: Date, paid: string) => [due, "Pohledávka", "Nájemné", tenant, "Krátkodobá", 15000, due, paid];

function setup(options: { alerts?: Grid | null; receivables?: Grid | null; withEmails?: boolean } = {}) {
  const sheets: Record<string, Grid> = {};
  const blank = () => ["", "", "", "", "", "", "", ""];
  sheets["Pohledávky a závazky"] = options.receivables === undefined
    ? [
        ["Pohledávky a závazky"], blank(), blank(), blank(), blank(),
        RECEIVABLES_HEADER,
        rent("Nájemce A", d(2026, 4, 15), "ne"),
        rent("Nájemce B", d(2026, 4, 10), "ano"),
        rent("Nájemce C", d(2026, 3, 15), "ano"),
      ]
    : options.receivables!;
  if (options.alerts !== null) {
    sheets["Upozornění"] = options.alerts ?? [
      ALERTS_HEADER,
      ["ano", "Nájemce A", "Nájemné", 15000, "měsíčně", 15, "", 5, "", ""],
      ["ano", "Nájemce B", "Nájemné", 15000, "měsíčně", 10, "", 5, "", ""],
      ["ano", "Nájemce C", "Nájemné", 15000, "měsíčně", 15, "", 5, "", ""],
      ["ne", "Nájemce D", "Nájemné", 15000, "měsíčně", 1, "", 5, "", ""],
    ];
  }
  sheets["Seznamy"] = [["Odběratelé", "E-mail"], ["Nájemce A"], ["Nájemce B"], ["Nájemce C"]].map((r) => {
    const row: unknown[] = Array(11).fill("");
    row[9] = r[0];
    if (options.withEmails !== false && r[0] === "Nájemce A") row[10] = "a@example.com";
    if (options.withEmails !== false && r[0] === "Nájemce B") row[10] = "b@example.com";
    return row;
  });

  const mails: Sent[] = [];
  const drafts: { mime: string }[] = [];
  const triggers: { handler: string; hour?: number; deleted?: boolean }[] = [{ handler: "checkOverdueReceivables" }, { handler: "somethingElse" }];

  const range = (grid: Grid, row: number, column: number, rows = 1, columns = 1) => ({
    getRow: () => row,
    getValues: () => Array.from({ length: rows }, (_, r) => Array.from({ length: columns }, (_, c) => grid[row - 1 + r]?.[column - 1 + c] ?? "")),
    setValue: (value: unknown) => {
      (grid[row - 1] ??= [])[column - 1] = value;
    },
  });
  const sheet = (name: string) => {
    const grid = sheets[name];
    if (!grid) return null;
    return {
      getDataRange: () => ({ getValues: () => grid.map((r) => [...r]) }),
      getRange: (a: string | number, b?: number) => {
        if (typeof a === "number") return range(grid, a, b!);
        const m = /^([A-Z]+)(\d+):([A-Z]+)(\d+)$/.exec(a)!;
        const col = m[1]!.charCodeAt(0) - 64;
        return range(grid, Number(m[2]), col, Number(m[4]) - Number(m[2]) + 1, 1);
      },
    };
  };

  const context = loadAppsScript({
    SpreadsheetApp: {
      getActive: () => ({
        getSheetByName: sheet,
        getUrl: () => "https://docs.google.com/spreadsheets/d/demo",
        getRangeByName: (name: string) => (name === "bereich__odberatelia" ? range(sheets["Seznamy"]!, 2, 10, 3, 1) : null),
      }),
    },
    Session: { getEffectiveUser: () => ({ getEmail: () => "owner@example.com" }) },
    MailApp: { sendEmail: (to: string, subject: string, body: string) => mails.push({ to, subject, body }) },
    Gmail: {
      Users: {
        Drafts: {
          create: (resource: { message: { raw: string } }, user: string) => {
            expect(user).toBe("me");
            drafts.push({ mime: Buffer.from(resource.message.raw, "base64url").toString("utf8") });
            return { id: `draft-${drafts.length}`, message: { id: `msg-${drafts.length}` } };
          },
        },
      },
    },
    Utilities: {
      Charset: { UTF_8: "UTF-8" },
      base64Encode: (text: string) => Buffer.from(text, "utf8").toString("base64"),
      base64EncodeWebSafe: (text: string) => Buffer.from(text, "utf8").toString("base64url"),
    },
    ScriptApp: {
      getProjectTriggers: () => triggers.filter((t) => !t.deleted).map((t) => ({ getHandlerFunction: () => t.handler, t })),
      deleteTrigger: (trigger: { t: { deleted?: boolean } }) => (trigger.t.deleted = true),
      newTrigger: (handler: string) => {
        const created: { handler: string; hour?: number } = { handler };
        const builder = { timeBased: () => builder, everyDays: () => builder, atHour: (h: number) => ((created.hour = h), builder), create: () => triggers.push(created) };
        return builder;
      },
    },
  });

  const run = (now: Date) => {
    context.__now = now;
    runInContext("OverdueAlerts.run(__now)", context);
  };
  return { sheets, mails, drafts, triggers, run, context };
}

describe("daily overdue check", () => {
  let env: ReturnType<typeof setup>;
  beforeEach(() => {
    env = setup();
  });

  it("alerts the owner, drafts to the tenant and notifies about the draft", () => {
    env.run(d(2026, 4, 25));
    const subjects = env.mails.map((m) => m.subject);
    expect(subjects).toEqual([
      "Platba po splatnosti: Nájemce A, Nájemné 2026-04",
      "Koncept e-mailu nájemci připraven: Nájemce A, 2026-04",
      "Platba po splatnosti: Nájemce C, Nájemné 2026-04",
    ]);
    expect(env.mails.every((m) => m.to === "owner@example.com")).toBe(true);
    expect(env.mails[0]!.body).toContain("na řádku 7");
    expect(env.mails[1]!.body).toContain("https://mail.google.com/mail/#drafts?compose=msg-1");
    // Tenant C has no e-mail address and no receivable for April.
    expect(env.mails[2]!.body).toContain("chybí, takže úhradu nelze ověřit");
    expect(env.mails[2]!.body).toContain("chybí jeho e-mailová adresa");

    expect(env.drafts).toHaveLength(1);
    expect(env.drafts[0]!.mime).toContain("To: a@example.com");
    expect(env.drafts[0]!.mime).toContain(`Subject: =?UTF-8?B?${Buffer.from("Připomenutí platby: Nájemné za 2026-04").toString("base64")}?=`);
    const body = Buffer.from(env.drafts[0]!.mime.split("\r\n\r\n")[1]!, "base64").toString("utf8");
    expect(body).toContain("splatná 15. 4. 2026");
  });

  it("records the alerted period and alerts each period only once", () => {
    env.run(d(2026, 4, 25));
    expect(env.sheets["Upozornění"]![1]![8]).toBe("2026-04");
    expect(env.sheets["Upozornění"]![3]![8]).toBe("2026-04");
    expect(env.sheets["Upozornění"]![2]![8]).toBe("");
    env.run(d(2026, 4, 26));
    expect(env.mails).toHaveLength(3);
    expect(env.drafts).toHaveLength(1);
  });

  it("does nothing before the deadline or for inactive definitions", () => {
    env.sheets["Pohledávky a závazky"]!.push(rent("Nájemce A", d(2026, 3, 15), "ano"));
    env.sheets["Pohledávky a závazky"]!.push(rent("Nájemce B", d(2026, 3, 10), "ano"));
    // 9 April: April's deadlines are ahead and March is paid by everyone; D is inactive.
    env.run(d(2026, 4, 9));
    expect(env.mails).toEqual([]);
  });

  it("does nothing without the alerts sheet", () => {
    const withoutAlerts = setup({ alerts: null });
    withoutAlerts.run(d(2026, 4, 25));
    expect(withoutAlerts.mails).toEqual([]);
  });

  it("tells the owner when the due-date column is missing", () => {
    const broken = setup();
    broken.sheets["Pohledávky a závazky"]![5] = RECEIVABLES_HEADER.filter((h) => h !== "Splatnost");
    broken.run(d(2026, 4, 25));
    expect(broken.mails).toEqual([
      expect.objectContaining({ to: "owner@example.com", subject: "Kontrola plateb po splatnosti neproběhla", body: expect.stringContaining("chybí sloupec se splatností") }),
    ]);
  });

  it("installs one daily trigger and replaces the old one", () => {
    runInContext("installDailyOverdueCheck()", env.context);
    const active = env.triggers.filter((t) => !t.deleted);
    expect(active.map((t) => [t.handler, t.hour])).toEqual([
      ["somethingElse", undefined],
      ["checkOverdueReceivables", 7],
    ]);
  });
});
