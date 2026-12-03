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

type Push = { url: string; headers: Record<string, string>; body: Record<string, unknown> };

function setup(options: { alerts?: Grid | null; receivables?: Grid | null; withEmails?: boolean; properties?: Record<string, string>; pushStatus?: number } = {}) {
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
  const pushes: Push[] = [];
  const drafts: { mime: string }[] = [];
  const triggers: { handler: string; hour?: number; deleted?: boolean }[] = [{ handler: "checkOverdueReceivables" }, { handler: "somethingElse" }];

  let textFormat = false;
  const range = (grid: Grid, row: number, column: number, rows = 1, columns = 1) => ({
    getRow: () => row,
    getValues: () => Array.from({ length: rows }, (_, r) => Array.from({ length: columns }, (_, c) => grid[row - 1 + r]?.[column - 1 + c] ?? "")),
    // Like Sheets: a value such as "2026-04" becomes a date unless the cell is formatted as text.
    setNumberFormat(format: string) {
      textFormat = format === "@";
      return this;
    },
    setValue(value: unknown) {
      const month = typeof value === "string" && !textFormat ? /^(\d{4})-(\d{2})$/.exec(value) : null;
      (grid[row - 1] ??= [])[column - 1] = month ? new Date(Number(month[1]), Number(month[2]) - 1, 1) : value;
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
    PropertiesService: { getScriptProperties: () => ({ getProperty: (name: string) => options.properties?.[name] ?? null }) },
    UrlFetchApp: {
      fetch: (url: string, request: { method: string; contentType: string; headers: Record<string, string>; payload: string; muteHttpExceptions: boolean }) => {
        expect(request).toMatchObject({ method: "post", contentType: "application/json", muteHttpExceptions: true });
        pushes.push({ url, headers: request.headers, body: JSON.parse(request.payload) });
        return { getResponseCode: () => options.pushStatus ?? 200 };
      },
    },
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
  return { sheets, mails, drafts, pushes, triggers, run, context };
}

// covers: SCN-OVERDUE-NOTIFY, SCN-OVERDUE-CHECK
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
    // Written as text, so Sheets keeps "2026-04" instead of turning it into a date.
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

// covers: SCN-PUSH
describe("push notifications", () => {
  const april25 = d(2026, 4, 25);

  it("are off by default: only e-mails", () => {
    const env = setup();
    env.run(april25);
    expect(env.pushes).toEqual([]);
    expect(env.mails).toHaveLength(3);
  });

  it("replace e-mails when only push is chosen, without names or amounts", () => {
    const env = setup({ properties: { NOTIFY_CHANNELS: "push", NTFY_TOPIC: "secret-topic" } });
    env.run(april25);
    expect(env.mails).toEqual([]);
    expect(env.drafts).toHaveLength(1);
    expect(env.pushes.map((p) => [p.url, p.body.topic, p.body.title])).toEqual([
      ["https://ntfy.sh", "secret-topic", "Platba po splatnosti"],
      ["https://ntfy.sh", "secret-topic", "Koncept připomenutí připraven"],
      ["https://ntfy.sh", "secret-topic", "Platba po splatnosti"],
    ]);
    expect(env.pushes[0]!.body.click).toBe("https://docs.google.com/spreadsheets/d/demo");
    expect(env.pushes[1]!.body.click).toBe("https://mail.google.com/mail/#drafts?compose=msg-1");
    expect(JSON.stringify(env.pushes)).not.toContain("Nájemce");
    expect(env.pushes[0]!.headers).toEqual({});
  });

  it("go alongside e-mails when both are chosen, with details and a token when configured", () => {
    const env = setup({
      properties: { NOTIFY_CHANNELS: "email, push", NTFY_TOPIC: "t", NTFY_SERVER: "https://ntfy.example.com/", NTFY_TOKEN: "tk", NTFY_DETAILS: "true" },
    });
    env.run(april25);
    expect(env.mails).toHaveLength(3);
    expect(env.pushes).toHaveLength(3);
    expect(env.pushes[0]!.url).toBe("https://ntfy.example.com");
    expect(env.pushes[0]!.headers).toEqual({ Authorization: "Bearer tk" });
    expect(env.pushes[0]!.body.message).toContain("Nájemce A");
  });

  it("fall back to e-mail without a topic, or when the push fails", () => {
    const noTopic = setup({ properties: { NOTIFY_CHANNELS: "push" } });
    noTopic.run(april25);
    expect(noTopic.pushes).toEqual([]);
    expect(noTopic.mails).toHaveLength(3);

    const failing = setup({ properties: { NOTIFY_CHANNELS: "push", NTFY_TOPIC: "t" }, pushStatus: 500 });
    failing.run(april25);
    expect(failing.pushes).toHaveLength(3);
    expect(failing.mails.map((m) => m.subject)).toEqual([
      "Platba po splatnosti: Nájemce A, Nájemné 2026-04",
      "Koncept e-mailu nájemci připraven: Nájemce A, 2026-04",
      "Platba po splatnosti: Nájemce C, Nájemné 2026-04",
    ]);
  });

  it("report a check that could not run", () => {
    const broken = setup({ properties: { NOTIFY_CHANNELS: "push", NTFY_TOPIC: "t" } });
    broken.sheets["Pohledávky a závazky"]![5] = RECEIVABLES_HEADER.filter((h) => h !== "Splatnost");
    broken.run(april25);
    expect(broken.mails).toEqual([]);
    expect(broken.pushes.map((p) => p.body.title)).toEqual(["Kontrola plateb neproběhla"]);
  });
});

// covers: SCN-PUSH
describe("test notification", () => {
  it("goes through the configured channels", () => {
    const both = setup({ properties: { NOTIFY_CHANNELS: "email,push", NTFY_TOPIC: "t" } });
    runInContext("sendTestNotification()", both.context);
    expect(both.mails.map((m) => m.subject)).toEqual(["Test upozornění: home-finance"]);
    expect(both.pushes.map((p) => p.body.title)).toEqual(["Test upozornění"]);

    const emailOnly = setup();
    runInContext("sendTestNotification()", emailOnly.context);
    expect(emailOnly.mails).toHaveLength(1);
    expect(emailOnly.pushes).toEqual([]);
  });
});
