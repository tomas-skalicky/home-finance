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
  "E-mail nájemce",
  "Typ pohledávky",
  "Částka",
  "Opakování",
  "Den splatnosti",
  "Měsíc splatnosti",
  "Tolerance (dny)",
  "Upozorněno za období",
  "Poznámka",
];

const d = (y: number, m: number, day: number) => new Date(y, m - 1, day);
const rent = (tenant: string, due: Date, paid: string) => [due, "Pohledávka", "Nájemné", tenant, "Krátkodobá", 15000, due, paid];

type Push = { url: string; body: Record<string, unknown> };

function setup(
  options: {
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
        ]
      : options.receivables!;
  if (options.alerts !== null) {
    sheets["Upozornění"] = options.alerts ?? [
      ALERTS_HEADER,
      ["ano", "Nájemce A", "a@example.com", "Nájemné", 15000, "měsíčně", 15, "", 5, "", ""],
      ["ano", "Nájemce B", "b@example.com", "Nájemné", 15000, "měsíčně", 10, "", 5, "", ""],
      ["ano", "Nájemce C", "", "Nájemné", 15000, "měsíčně", 15, "", 5, "", ""],
      ["ne", "Nájemce D", "d@example.com", "Nájemné", 15000, "měsíčně", 1, "", 5, "", ""],
    ];
  }
  // The old place of the tenants' e-mails ("Seznamy", column K, before ADR-0010): no longer read.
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
    expect(env.mails[2]!.body).toContain("ve sloupci „E-mail nájemce“ chybí jeho platná e-mailová adresa");

    expect(env.drafts).toHaveLength(1);
    // From the definition's "E-mail nájemce", not from the old column K of "Seznamy".
    expect(env.drafts[0]!.mime).toContain("To: a@example.com");
    expect(env.drafts[0]!.mime).toContain(`Subject: =?UTF-8?B?${Buffer.from("Připomenutí platby: Nájemné za 2026-04").toString("base64")}?=`);
    const body = Buffer.from(env.drafts[0]!.mime.split("\r\n\r\n")[1]!, "base64").toString("utf8");
    expect(body).toContain("splatná 15. 4. 2026");
  });

  it("records the alerted period and alerts each period only once", () => {
    env.run(d(2026, 4, 25));
    // Written as text, so Sheets keeps "2026-04" instead of turning it into a date.
    expect(env.sheets["Upozornění"]![1]![9]).toBe("2026-04");
    expect(env.sheets["Upozornění"]![3]![9]).toBe("2026-04");
    expect(env.sheets["Upozornění"]![2]![9]).toBe("");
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

  it("makes no draft when the tenant's e-mail address is not one", () => {
    const typo = setup();
    typo.sheets["Upozornění"]![1]![2] = "a(at)example.com";
    typo.run(d(2026, 4, 25));
    expect(typo.drafts).toEqual([]);
    expect(typo.mails.map((m) => m.subject)).toEqual(["Platba po splatnosti: Nájemce A, Nájemné 2026-04", "Platba po splatnosti: Nájemce C, Nájemné 2026-04"]);
    expect(typo.mails[0]!.body).toContain("ve sloupci „E-mail nájemce“ chybí jeho platná e-mailová adresa");
    expect(typo.logs).toContain('Nájemce A: "a(at)example.com" is not an e-mail address => no draft');
  });

  it("tells the owner when the alerts sheet lacks the e-mail column (sheets made before ADR-0010)", () => {
    const older = setup();
    older.sheets["Upozornění"] = older.sheets["Upozornění"]!.map((r) => r.filter((_, i) => i !== 2));
    older.run(d(2026, 4, 25));
    expect(older.drafts).toEqual([]);
    expect(older.mails).toEqual([
      expect.objectContaining({
        subject: "Kontrola plateb po splatnosti neproběhla",
        body: expect.stringContaining("List „Upozornění“ nemá sloupce: E-mail nájemce."),
      }),
    ]);
  });

  // covers: SCN-ALERT-REJECT
  it("never checks a rejected proposal, even one typed by hand as active", () => {
    const withRejected = setup({
      alerts: [
        [...ALERTS_HEADER, "Stav"],
        ["ano", "Nájemce A", "a@example.com", "Nájemné", 15000, "měsíčně", 15, "", 5, "", "", "zamítnuto"],
        ["ano", "Nájemce C", "", "Nájemné", 15000, "měsíčně", 15, "", 5, "", "", ""],
      ],
    });
    withRejected.run(d(2026, 4, 25));
    expect(withRejected.drafts).toEqual([]);
    expect(withRejected.mails.map((m) => m.subject)).toEqual(["Platba po splatnosti: Nájemce C, Nájemné 2026-04"]);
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
