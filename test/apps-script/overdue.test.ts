// The daily overdue check in apps-script/overdue-alerts.js, run against fake Apps Script services.
import { runInContext } from "node:vm";
import { beforeEach, describe, expect, it } from "vitest";
import { loadAppsScript } from "./harness";

type Grid = unknown[][];
type Sent = { to: string; subject: string; body: string };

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
const ALERTS_HEADER = [
  "Aktivní",
  "Odběratel",
  "E-mail dlužníka",
  "Typ pohledávky",
  "Částka",
  "Opakování",
  "Den splatnosti",
  "Měsíc splatnosti",
  "Tolerance (dny)",
  "Upozorněno za období",
  "Poznámka",
];

// "Opakované položky" with the alert columns (SCN-ALERT-TEMPLATE).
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
  "Upozornit",
  "E-mail dlužníka",
  "Tolerance (dny)",
  "Upozorněno za období",
];
const ALERTED = TEMPLATES_HEADER.indexOf("Upozorněno za období");
const EMAIL = TEMPLATES_HEADER.indexOf("E-mail dlužníka");

const d = (y: number, m: number, day: number) => new Date(y, m - 1, day);
const rent = (tenant: string, due: Date, paid: string) => [due, "Pohledávka", "Nájemné", tenant, "Krátkodobá", 15000, due, paid];
const rentTemplate = (tenant: string, alert: string, email: string, dueDay: number, active = "ano") => [
  active,
  "Pohledávka",
  "Nájemné",
  tenant,
  "Krátkodobá",
  15000,
  "ne",
  "měsíčně",
  dueDay,
  "",
  "Příjem",
  "PD",
  "Nájemné",
  "",
  alert,
  email,
  5,
  "",
];

type Push = { url: string; body: Record<string, unknown> };

function setup(
  options: {
    templates?: Grid | null;
    alerts?: Grid | null;
    receivables?: Grid | null;
    properties?: Record<string, string>;
    pushStatus?: number;
    pushError?: string;
    updates?: unknown;
  } = {},
) {
  const sheets: Record<string, Grid> = {};
  const blank = () => ["", "", "", "", "", "", "", ""];
  sheets["Pohledávky a závazky"] =
    options.receivables === undefined
      ? [
          ["Pohledávky a závazky"],
          blank(),
          blank(),
          blank(),
          blank(),
          RECEIVABLES_HEADER,
          rent("Nájemce A", d(2026, 4, 15), "ne"),
          rent("Nájemce B", d(2026, 4, 10), "ano"),
          rent("Nájemce C", d(2026, 3, 15), "ano"),
          // The owner's own debt, unpaid and long overdue: never alerted.
          [d(2026, 4, 1), "Závazek", "Energie", "Energie s.r.o.", "Krátkodobý", 1800, d(2026, 4, 5), "ne"],
        ]
      : options.receivables!;
  if (options.templates !== null) {
    sheets["Opakované položky"] = options.templates ?? [
      TEMPLATES_HEADER,
      rentTemplate("Nájemce A", "ano", "a@example.com", 15),
      rentTemplate("Nájemce B", "ano", "b@example.com", 10),
      rentTemplate("Nájemce C", "ano", "", 15),
      rentTemplate("Nájemce D", "ne", "d@example.com", 1),
      rentTemplate("Nájemce E", "", "e@example.com", 1),
      rentTemplate("Nájemce F", "ano", "f@example.com", 1, "ne"),
      // A liability with "Upozornit" "ano" typed by hand.
      ["ano", "Závazek", "Energie", "Energie s.r.o.", "Krátkodobý", 1800, "ne", "měsíčně", 5, "", "Výdaj", "VD", "Energie", "", "ano", "x@example.com", 0, ""],
    ];
  }
  // The old place of the definitions (before alerts moved onto templates, SCN-ALERT-MIGRATE): only given when a test needs it.
  if (options.alerts) sheets["Upozornění"] = options.alerts;
  // The old place of the tenants' e-mails ("Seznamy", column K, before they moved to the alerts): no longer read.
  sheets["Seznamy"] = [
    ["Odběratelé", "E-mail"],
    ["Nájemce A", "old-a@example.com"],
    ["Nájemce C", "old-c@example.com"],
  ].map((r) => {
    const row: unknown[] = Array(11).fill("");
    row[9] = r[0];
    row[10] = r[1];
    return row;
  });

  const mails: Sent[] = [];
  const pushes: Push[] = [];
  const logs: string[] = [];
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
        getRangeByName: (name: string) => (name === "bereich__odberatelia" ? range(sheets["Seznamy"]!, 2, 10, 2, 1) : null),
      }),
    },
    Session: { getEffectiveUser: () => ({ getEmail: () => "owner@example.com" }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (name: string) => options.properties?.[name] ?? null }) },
    Logger: { log: (message: string) => logs.push(message) },
    UrlFetchApp: {
      // A fake Telegram Bot API: sendMessage records the push, getUpdates returns options.updates.
      fetch: (url: string, request: { method?: string; contentType?: string; payload?: string; muteHttpExceptions: boolean }) => {
        expect(request.muteHttpExceptions).toBe(true);
        const answer = (status: number, body: unknown) => ({ getResponseCode: () => status, getContentText: () => JSON.stringify(body) });
        if (url.endsWith("/getUpdates"))
          return answer((options.updates as { error_code?: number } | undefined)?.error_code ?? 200, options.updates ?? { ok: true, result: [] });
        expect(request).toMatchObject({ method: "post", contentType: "application/json" });
        pushes.push({ url, body: JSON.parse(request.payload!) });
        if (options.pushError) throw new Error(options.pushError);
        const status = options.pushStatus ?? 200;
        return answer(status, status === 200 ? { ok: true } : { ok: false, error_code: status, description: "Too Many Requests: retry after 5" });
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
        const builder = {
          timeBased: () => builder,
          everyDays: () => builder,
          atHour: (h: number) => ((created.hour = h), builder),
          create: () => triggers.push(created),
        };
        return builder;
      },
    },
  });

  const run = (now: Date) => {
    context.__now = now;
    runInContext("OverdueAlerts.run(__now)", context);
  };
  return { sheets, mails, drafts, pushes, logs, triggers, run, context };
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
    expect(env.mails[2]!.body).toContain("v listu „Opakované položky“ ve sloupci „E-mail dlužníka“ chybí jeho platná e-mailová adresa");

    expect(env.drafts).toHaveLength(1);
    // From the template's "E-mail dlužníka", not from the old column K of "Seznamy".
    expect(env.drafts[0]!.mime).toContain("To: a@example.com");
    expect(env.drafts[0]!.mime).toContain(`Subject: =?UTF-8?B?${Buffer.from("Připomenutí platby: Nájemné za 2026-04").toString("base64")}?=`);
    const body = Buffer.from(env.drafts[0]!.mime.split("\r\n\r\n")[1]!, "base64").toString("utf8");
    expect(body).toContain("splatná 15. 4. 2026");
  });

  it("records the alerted period and alerts each period only once", () => {
    env.run(d(2026, 4, 25));
    // Into the template's row, as text, so Sheets keeps "2026-04" instead of turning it into a date.
    expect(env.sheets["Opakované položky"]![1]![ALERTED]).toBe("2026-04");
    expect(env.sheets["Opakované položky"]![3]![ALERTED]).toBe("2026-04");
    expect(env.sheets["Opakované položky"]![2]![ALERTED]).toBe("");
    env.run(d(2026, 4, 26));
    expect(env.mails).toHaveLength(3);
    expect(env.drafts).toHaveLength(1);
  });

  // covers: SCN-ALERT-TEMPLATE
  it("never alerts a liability, an undecided or switched-off alert, or a switched-off template", () => {
    env.run(d(2026, 4, 25));
    const text = JSON.stringify(env.mails);
    for (const name of ["Energie s.r.o.", "Nájemce D", "Nájemce E", "Nájemce F"]) expect(text).not.toContain(name);
    expect(env.sheets["Opakované položky"]![7]![ALERTED]).toBe("");
  });

  it("does nothing before the deadline or for inactive definitions", () => {
    env.sheets["Pohledávky a závazky"]!.push(rent("Nájemce A", d(2026, 3, 15), "ano"));
    env.sheets["Pohledávky a závazky"]!.push(rent("Nájemce B", d(2026, 3, 10), "ano"));
    // 9 April: April's deadlines are ahead and March is paid by everyone; D is inactive.
    env.run(d(2026, 4, 9));
    expect(env.mails).toEqual([]);
  });

  it("makes no draft when the tenant's e-mail address is not one", () => {
    const typo = setup();
    typo.sheets["Opakované položky"]![1]![EMAIL] = "a(at)example.com";
    typo.run(d(2026, 4, 25));
    expect(typo.drafts).toEqual([]);
    expect(typo.mails.map((m) => m.subject)).toEqual(["Platba po splatnosti: Nájemce A, Nájemné 2026-04", "Platba po splatnosti: Nájemce C, Nájemné 2026-04"]);
    expect(typo.mails[0]!.body).toContain("ve sloupci „E-mail dlužníka“ chybí jeho platná e-mailová adresa");
    expect(typo.logs).toContain('Nájemce A: "a(at)example.com" is not an e-mail address => no draft');
  });

  it("alerts a partly paid rent once, with what remains of it, and takes a rent marked paid by hand for paid", () => {
    const partly = setup({
      templates: [TEMPLATES_HEADER, rentTemplate("Nájemce A", "ano", "a@example.com", 15), rentTemplate("Nájemce B", "ano", "b@example.com", 10)],
      receivables: [
        ...Array.from({ length: 5 }, () => [""]),
        [...RECEIVABLES_HEADER, "Částka inkasa / úhrady", "Nedoplatek pohledávky / závazku"],
        [...rent("Nájemce A", d(2026, 4, 15), "").slice(0, 7), d(2026, 4, 20), 5000, 10000],
        [...rent("Nájemce B", d(2026, 4, 10), "ano"), "", 15000],
      ],
    });
    partly.run(d(2026, 4, 25));
    expect(partly.mails.map((m) => m.subject)).toEqual([
      "Platba po splatnosti: Nájemce A, Nájemné 2026-04",
      "Koncept e-mailu nájemci připraven: Nájemce A, 2026-04",
    ]);
    expect(partly.mails[0]!.body).toContain("Platba: Nájemné (měsíčně, zbývá 10 000,00 Kč)");
    expect(partly.mails[0]!.body).toContain("na řádku 7 a je uhrazená jen zčásti");
    expect(partly.drafts).toHaveLength(1);
    const draft = Buffer.from(partly.drafts[0]!.mime.split("\r\n\r\n")[1]!, "base64").toString("utf8");
    expect(draft).toContain("zbývá uhradit 10 000,00 Kč");
    expect(draft).not.toContain("15 000");

    partly.run(d(2026, 4, 26));
    expect(partly.mails).toHaveLength(2);
  });

  it("alerts once and goes on to the next tenant when a draft cannot be made, and tells the owner", () => {
    runInContext("Gmail.Users.Drafts.create = () => { throw new Error('Gmail API down'); }", env.context);
    env.run(d(2026, 4, 25));
    expect(env.mails.map((m) => m.subject)).toEqual([
      "Platba po splatnosti: Nájemce A, Nájemné 2026-04",
      "Koncept e-mailu nájemci se nepodařilo vytvořit: Nájemce A, 2026-04",
      "Platba po splatnosti: Nájemce C, Nájemné 2026-04",
    ]);
    env.run(d(2026, 4, 26));
    expect(env.mails).toHaveLength(3);
  });

  it("checks the others when one item fails, and reports it at the end", () => {
    runInContext(
      `const send = MailApp.sendEmail;
       MailApp.sendEmail = (to, subject, body) => { if (subject.includes("Nájemce A, Nájemné")) throw new Error("Service unavailable"); send(to, subject, body); };`,
      env.context,
    );
    env.run(d(2026, 4, 25));
    expect(env.mails.map((m) => m.subject)).toEqual(["Platba po splatnosti: Nájemce C, Nájemné 2026-04", "Kontrola plateb po splatnosti proběhla jen zčásti"]);
    expect(env.mails[1]!.body).toContain("Nájemce A / Nájemné: Service unavailable");
    // Not alerted, so it is tried again tomorrow.
    const templates = env.sheets["Opakované položky"]!;
    expect([templates[1]![ALERTED], templates[3]![ALERTED]]).toEqual(["", "2026-04"]);
  });

  it("tells the owner when the templates sheet has some alert columns but not all", () => {
    const partial = setup();
    partial.sheets["Opakované položky"] = partial.sheets["Opakované položky"]!.map((r) => r.filter((_, i) => i !== EMAIL));
    partial.run(d(2026, 4, 25));
    expect(partial.drafts).toEqual([]);
    expect(partial.mails).toEqual([
      expect.objectContaining({
        subject: "Kontrola plateb po splatnosti neproběhla",
        body: expect.stringContaining("List „Opakované položky“ nemá sloupce: E-mail dlužníka."),
      }),
    ]);
  });

  it("does nothing without the templates sheet, or without any alert column", () => {
    const withoutTemplates = setup({ templates: null });
    withoutTemplates.run(d(2026, 4, 25));
    expect(withoutTemplates.mails).toEqual([]);

    const noAlertColumns = setup();
    noAlertColumns.sheets["Opakované položky"] = noAlertColumns.sheets["Opakované položky"]!.map((r) => r.slice(0, 14));
    noAlertColumns.run(d(2026, 4, 25));
    expect(noAlertColumns.mails).toEqual([]);
  });

  // covers: SCN-ALERT-MIGRATE, SCN-ALERT-REJECT
  it("reports definitions still in the old Upozornění instead of checking them, and ignores rejected rows", () => {
    const old = setup({
      templates: [TEMPLATES_HEADER, rentTemplate("Nájemce C", "ano", "", 15)],
      alerts: [
        [...ALERTS_HEADER, "Stav"],
        ["ano", "Nájemce A", "a@example.com", "Nájemné", 15000, "měsíčně", 15, "", 5, "", ""],
        ["ano", "Nájemce B", "b@example.com", "Nájemné", 15000, "měsíčně", 10, "", 5, "", "", "zamítnuto"],
      ],
    });
    old.run(d(2026, 4, 25));
    expect(old.drafts).toEqual([]);
    expect(old.mails.map((m) => m.subject)).toEqual(["Kontrola plateb po splatnosti neproběhla", "Platba po splatnosti: Nájemce C, Nájemné 2026-04"]);
    expect(old.mails[0]!.body).toContain("nejsou převedená do šablon: Nájemce A (Nájemné).");
    expect(old.mails[0]!.body).toContain("„Převést do šablon“");
    // Nothing is written into the old sheet.
    expect(old.sheets["Upozornění"]![1]![9]).toBe("");
  });

  it("checks the templates when only rejected proposals are left in Upozornění", () => {
    const migrated = setup({
      alerts: [
        [...ALERTS_HEADER, "Stav"],
        ["ne", "Nájemce G", "", "Nájemné", 15000, "měsíčně", 15, "", 5, "", "", "zamítnuto"],
      ],
    });
    migrated.run(d(2026, 4, 25));
    expect(migrated.mails.map((m) => m.subject)).not.toContain("Kontrola plateb po splatnosti neproběhla");
    expect(migrated.mails).toHaveLength(3);
  });

  it("tells the owner when the due-date column is missing", () => {
    const broken = setup();
    broken.sheets["Pohledávky a závazky"]![5] = RECEIVABLES_HEADER.filter((h) => h !== "Splatnost");
    broken.run(d(2026, 4, 25));
    expect(broken.mails).toEqual([
      expect.objectContaining({
        to: "owner@example.com",
        subject: "Kontrola plateb po splatnosti neproběhla",
        body: expect.stringContaining("chybí sloupec se splatností"),
      }),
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
  const telegram = { NOTIFY_CHANNELS: "push", TELEGRAM_BOT_TOKEN: "123:secret", TELEGRAM_CHAT_ID: "42" };
  const text = (push: Push) => String(push.body.text);
  const button = (push: Push) => (push.body.reply_markup as { inline_keyboard: { url: string }[][] } | undefined)?.inline_keyboard[0]![0]!.url;

  it("are off by default: only e-mails", () => {
    const env = setup();
    env.run(april25);
    expect(env.pushes).toEqual([]);
    expect(env.mails).toHaveLength(3);
  });

  it("replace e-mails when only push is chosen, without names or amounts", () => {
    const env = setup({ properties: telegram });
    env.run(april25);
    expect(env.mails).toEqual([]);
    expect(env.drafts).toHaveLength(1);
    expect(env.pushes.map((p) => [p.url, p.body.chat_id, text(p).split("\n")[0]])).toEqual([
      ["https://api.telegram.org/bot123:secret/sendMessage", "42", "⚠️ <b>Platba po splatnosti</b>"],
      ["https://api.telegram.org/bot123:secret/sendMessage", "42", "✉️ <b>Koncept připomenutí připraven</b>"],
      ["https://api.telegram.org/bot123:secret/sendMessage", "42", "⚠️ <b>Platba po splatnosti</b>"],
    ]);
    expect(env.pushes.map((p) => p.body.disable_notification)).toEqual([false, true, false]);
    expect(button(env.pushes[0]!)).toBe("https://docs.google.com/spreadsheets/d/demo");
    expect(button(env.pushes[1]!)).toBe("https://mail.google.com/mail/#drafts?compose=msg-1");
    expect(JSON.stringify(env.pushes)).not.toContain("Nájemce");
  });

  it("go alongside e-mails when both are chosen, with details when configured", () => {
    const env = setup({ properties: { ...telegram, NOTIFY_CHANNELS: "email, push", NOTIFY_DETAILS: "true" } });
    env.run(april25);
    expect(env.mails).toHaveLength(3);
    expect(env.pushes).toHaveLength(3);
    expect(text(env.pushes[0]!)).toContain("Nájemce A");
  });

  it("fall back to e-mail without a chat ID, or when the push fails", () => {
    const noChat = setup({ properties: { ...telegram, TELEGRAM_CHAT_ID: "" } });
    noChat.run(april25);
    expect(noChat.pushes).toEqual([]);
    expect(noChat.mails).toHaveLength(3);
    expect(noChat.logs).toContain("NOTIFY_CHANNELS asks for push but TELEGRAM_BOT_TOKEN or TELEGRAM_CHAT_ID is empty => e-mail instead");

    const failing = setup({ properties: telegram, pushStatus: 429 });
    failing.run(april25);
    expect(failing.pushes).toHaveLength(3);
    expect(failing.mails.map((m) => m.subject)).toEqual([
      "Platba po splatnosti: Nájemce A, Nájemné 2026-04",
      "Koncept e-mailu nájemci připraven: Nájemce A, 2026-04",
      "Platba po splatnosti: Nájemce C, Nájemné 2026-04",
    ]);
    expect(failing.logs).toContain("Push failed (Telegram answered 429: Too Many Requests: retry after 5) => e-mail instead");
  });

  it("keep the bot token out of the log when the request fails", () => {
    const env = setup({ properties: telegram, pushError: "Address unavailable: https://api.telegram.org/bot123:secret/sendMessage" });
    env.run(april25);
    expect(env.mails).toHaveLength(3);
    expect(env.logs).toContain("Push failed (Address unavailable: https://api.telegram.org/bot…/sendMessage) => e-mail instead");
    expect(env.logs.join("\n")).not.toContain("secret");
  });

  it("report a check that could not run", () => {
    const broken = setup({ properties: telegram });
    broken.sheets["Pohledávky a závazky"]![5] = RECEIVABLES_HEADER.filter((h) => h !== "Splatnost");
    broken.run(april25);
    expect(broken.mails).toEqual([]);
    expect(broken.pushes.map((p) => text(p).split("\n")[0])).toEqual(["🚨 <b>Kontrola plateb neproběhla</b>"]);
  });
});

// covers: SCN-PUSH
describe("test notification", () => {
  it("goes through the configured channels", () => {
    const both = setup({ properties: { NOTIFY_CHANNELS: "email,push", TELEGRAM_BOT_TOKEN: "123:secret", TELEGRAM_CHAT_ID: "42" } });
    runInContext("sendTestNotification()", both.context);
    expect(both.mails.map((m) => m.subject)).toEqual(["Test upozornění: home-finance"]);
    expect(both.pushes.map((p) => p.body.text)).toEqual(["✅ <b>Test upozornění</b>\nPush upozornění z home-finance fungují."]);

    const emailOnly = setup();
    runInContext("sendTestNotification()", emailOnly.context);
    expect(emailOnly.mails).toHaveLength(1);
    expect(emailOnly.pushes).toEqual([]);
  });
});

// covers: SCN-PUSH
describe("finding the Telegram chat ID", () => {
  it("lists the private chats that wrote to the bot", () => {
    const env = setup({
      properties: { TELEGRAM_BOT_TOKEN: "123:secret" },
      updates: {
        ok: true,
        result: [
          { message: { chat: { id: 42, type: "private", first_name: "Owner", username: "owner" } } },
          { message: { chat: { id: 42, type: "private", first_name: "Owner", username: "owner" } } },
          { message: { chat: { id: -7, type: "group", title: "Some group" } } },
        ],
      },
    });
    runInContext("findTelegramChatId()", env.context);
    expect(env.logs).toEqual(["Chat with Owner @owner: set TELEGRAM_CHAT_ID to 42"]);
  });

  it("explains what is missing", () => {
    const noToken = setup();
    runInContext("findTelegramChatId()", noToken.context);
    expect(noToken.logs).toEqual(["Set the script property TELEGRAM_BOT_TOKEN first ❌"]);

    const noMessages = setup({ properties: { TELEGRAM_BOT_TOKEN: "123:secret" } });
    runInContext("findTelegramChatId()", noMessages.context);
    expect(noMessages.logs).toEqual(["No messages found: send your bot any message in Telegram, then run this again."]);

    const wrongToken = setup({ properties: { TELEGRAM_BOT_TOKEN: "bad" }, updates: { ok: false, error_code: 401, description: "Unauthorized" } });
    runInContext("findTelegramChatId()", wrongToken.context);
    expect(wrongToken.logs).toEqual(["Telegram answered 401: Unauthorized ❌"]);
  });
});
