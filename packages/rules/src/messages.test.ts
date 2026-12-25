import { describe, expect, it } from "vitest";
import type { AlertDefinition, OverdueResult } from "./alerts";
import {
  draftFailedPush,
  failedItems,
  draftNotice,
  draftPush,
  formatAmountCs,
  formatDateCs,
  legacyDefinitionsProblem,
  overduePush,
  ownerAlert,
  problemPush,
  telegramMessage,
  tenantDraft,
} from "./messages";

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
const result: Extract<OverdueResult, { status: "overdue" }> = {
  status: "overdue",
  periodKey: "2026-04",
  dueDate: "2026-04-15",
  row: { rowNumber: 14, counterparty: "Nájemce A", itemSubtype: "Nájemné", property: "", amount: 15000, dueDate: "2026-04-15", paid: false },
  daysOverdue: 10,
};

// The same receivable with 5 000 of the 15 000 paid.
const partly = { ...result, row: { ...result.row!, remaining: 10000 } };

// covers: SCN-OVERDUE-NOTIFY
describe("formatting", () => {
  it("formats Czech amounts and dates", () => {
    expect(formatAmountCs(15000)).toBe("15 000,00 Kč");
    expect(formatAmountCs(1234567.5)).toBe("1 234 567,50 Kč");
    expect(formatAmountCs(-80)).toBe("-80,00 Kč");
    expect(formatDateCs("2026-04-05")).toBe("5. 4. 2026");
  });
});

// covers: SCN-OVERDUE-NOTIFY
describe("overdue e-mails", () => {
  it("tells the owner what is overdue, where, and whether a draft exists", () => {
    const email = ownerAlert(definition, result, { tenantEmail: "a@example.com", spreadsheetUrl: "https://docs.google.com/x" });
    expect(email.subject).toBe("Platba po splatnosti: Nájemce A, Nájemné 2026-04");
    expect(email.body).toContain("Splatnost: 15. 4. 2026 (tolerance 5 dní)");
    expect(email.body).toContain("Po splatnosti: 10 dní");
    expect(email.body).toContain("na řádku 14");
    expect(email.body).toContain("Koncept e-mailu nájemci (a@example.com) je připravený");
  });

  it("says when the receivable is not recorded and no e-mail address is known", () => {
    const body = ownerAlert(definition, { ...result, row: null }, { tenantEmail: null, spreadsheetUrl: "u" }).body;
    expect(body).toContain("chybí, takže úhradu nelze ověřit");
    expect(body).toContain("v listu „Opakované položky“ ve sloupci „E-mail dlužníka“ chybí jeho platná e-mailová adresa");
  });

  // covers: SCN-ALERT-MIGRATE
  it("names the definitions still waiting for the migration", () => {
    expect(legacyDefinitionsProblem(["Nájemce A (Nájemné)", "Nájemce B (Služby)"])).toBe(
      "V listu „Upozornění“ jsou upozornění, která ještě nejsou převedená do šablon: Nájemce A (Nájemné), Nájemce B (Služby). " +
        "Denní kontrola je nehlídá. V aplikaci otevřete „Upozornění“ a stiskněte „Převést do šablon“.",
    );
  });

  it("drafts a polite reminder for the tenant", () => {
    const draft = tenantDraft(definition, result);
    expect(draft.subject).toBe("Připomenutí platby: Nájemné za 2026-04");
    expect(draft.body).toContain("platbu nájemné za období 2026-04 ve výši 15 000,00 Kč, která byla splatná 15. 4. 2026");
  });

  it("name what remains of a partly paid receivable, not the full amount", () => {
    const { body } = ownerAlert(definition, partly, { tenantEmail: null, spreadsheetUrl: "u" });
    expect(body).toContain("Platba: Nájemné (měsíčně, zbývá 10 000,00 Kč)");
    expect(body).toContain("na řádku 14 a je uhrazená jen zčásti.");
    expect(body).not.toContain("15 000");
    const draft = tenantDraft(definition, partly).body;
    expect(draft).toContain(
      "platbu nájemné za období 2026-04, která byla splatná 15. 4. 2026. K dnešnímu dni z ní evidujeme jen část, zbývá uhradit 10 000,00 Kč.",
    );
    expect(draft).toContain("Prosím o úhradu zbývající částky. Pokud jste platbu již odeslali,");
    expect(draft).not.toContain("15 000");
  });

  it("keep their words for a receivable not paid at all", () => {
    expect(ownerAlert(definition, result, { tenantEmail: null, spreadsheetUrl: "u" }).body).toContain("na řádku 14 a není označená jako uhrazená.");
    const draft = tenantDraft(definition, result).body;
    expect(draft).toContain("která byla splatná 15. 4. 2026. K dnešnímu dni ji neevidujeme.\n");
    expect(draft).toContain("Prosím o její úhradu. Pokud jste platbu již odeslali,");
  });

  it("points the owner to the unsent draft", () => {
    const notice = draftNotice(definition, result, { tenantEmail: "a@example.com", draftUrl: "https://mail.google.com/d" });
    expect(notice.subject).toBe("Koncept e-mailu nájemci připraven: Nájemce A, 2026-04");
    expect(notice.body).toContain("Nebyl odeslán.");
    expect(notice.body).toContain("https://mail.google.com/d");
  });
});

// covers: SCN-PUSH
describe("push notifications", () => {
  it("say only that a payment is overdue unless details are allowed", () => {
    const push = overduePush(definition, result, { details: false, spreadsheetUrl: "https://docs.google.com/x" });
    expect(push).toEqual({
      emoji: "⚠️",
      title: "Platba po splatnosti",
      message: "Jedna z hlídaných plateb za 2026-04 je 10 dní po splatnosti (15. 4. 2026). Podrobnosti jsou v e-mailu nebo v tabulce.",
      silent: false,
      link: { label: "Otevřít tabulku", url: "https://docs.google.com/x" },
    });
    expect(push.message).not.toContain("Nájemce A");
    expect(push.message).not.toContain("15 000");
  });

  it("name the tenant and amount when details are allowed", () => {
    const push = overduePush(definition, result, { details: true, spreadsheetUrl: "u" });
    expect(push.message).toBe("Nájemce A: Nájemné (měsíčně, 15 000,00 Kč) za 2026-04 je 10 dní po splatnosti (15. 4. 2026).");
  });

  it("say what remains of a partly paid receivable only when details are allowed", () => {
    expect(overduePush(definition, partly, { details: true, spreadsheetUrl: "u" }).message).toContain("Nájemce A: Nájemné (měsíčně, zbývá 10 000,00 Kč) za");
    const context = { details: false, spreadsheetUrl: "u" };
    expect(overduePush(definition, partly, context)).toEqual(overduePush(definition, result, context));
  });

  it("point to the unsent draft silently, and report problems", () => {
    expect(draftPush(definition, result, { details: false, draftUrl: "https://mail.google.com/d" })).toMatchObject({
      message: "Pro nájemce za 2026-04 je v Gmailu koncept připomenutí. Nebyl odeslán: zkontrolujte ho a odešlete sami.",
      silent: true,
      link: { label: "Otevřít koncept", url: "https://mail.google.com/d" },
    });
    expect(problemPush("Chybí list.")).toEqual({ emoji: "🚨", title: "Kontrola plateb neproběhla", message: "Chybí list.", silent: false });
  });

  it("become a Telegram message with an escaped bold title and a link button", () => {
    const message = telegramMessage({ emoji: "⚠️", title: "A <b>", message: "x & y", silent: true, link: { label: "Otevřít", url: "https://e.x/#a" } }, "42");
    expect(message).toEqual({
      chat_id: "42",
      text: "⚠️ <b>A &lt;b&gt;</b>\nx &amp; y",
      parse_mode: "HTML",
      disable_notification: true,
      link_preview_options: { is_disabled: true },
      reply_markup: { inline_keyboard: [[{ text: "Otevřít", url: "https://e.x/#a" }]] },
    });
    expect(telegramMessage(problemPush("p"), "42")).not.toHaveProperty("reply_markup");
  });
});

// covers: SCN-OVERDUE-NOTIFY, SCN-PUSH
it("names the items a job could not finish in a push only with details", () => {
  const items = ["Nájemce A / Nájemné: Service unavailable"];
  expect(failedItems(items, { details: true }).pushText).toContain("Nájemce A");
  const { text, pushText } = failedItems(items, { details: false });
  expect(text).toContain("Nájemce A");
  expect(pushText).not.toContain("Nájemce A");
  expect(draftFailedPush(definition, result, { details: false }).message).not.toContain("Nájemce A");
});
