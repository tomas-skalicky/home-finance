// Texts of the overdue e-mails (SCN-OVERDUE-NOTIFY), in Czech. The draft to the tenant is never sent
// automatically: the owner reviews and sends it.
import type { AlertDefinition, OverdueResult } from "./alerts";
import { ALERTS, PERIODS, itemLabel } from "./alerts";
import { type IsoDate, parts } from "./dates";
import { TEMPLATES } from "./templates";

export type Email = { subject: string; body: string };

export function formatDateCs(date: IsoDate): string {
  const { year, month, day } = parts(date);
  return `${day}. ${month}. ${year}`;
}

// "15 000,00 Kč": spaces between thousands (no-break), comma before the hellers.
export function formatAmountCs(amount: number): string {
  const [whole, fraction] = Math.abs(amount).toFixed(2).split(".") as [string, string];
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  return `${amount < 0 ? "-" : ""}${grouped},${fraction} Kč`;
}

type Overdue = Extract<OverdueResult, { status: "overdue" }>;

// A partly paid receivable is described by what remains of it, not by its full amount.
function describe(definition: AlertDefinition, result: Overdue): string {
  const remaining = result.row?.remaining;
  const full = definition.amount === null ? "" : `, ${formatAmountCs(definition.amount)}`;
  const amount = remaining === undefined ? full : `, zbývá ${formatAmountCs(remaining)}`;
  return `${itemLabel(definition)} (${PERIODS[definition.period]}${amount})`;
}

export function ownerAlert(definition: AlertDefinition, result: Overdue, context: { tenantEmail: string | null; spreadsheetUrl: string }): Email {
  const recorded = result.row
    ? `Pohledávka je v listu „Pohledávky a závazky“ na řádku ${result.row.rowNumber} a ${result.row.remaining === undefined ? "není označená jako uhrazená" : "je uhrazená jen zčásti"}.`
    : `Pohledávka za toto období v listu „Pohledávky a závazky“ chybí, takže úhradu nelze ověřit.`;
  const draft = context.tenantEmail
    ? `Koncept e-mailu nájemci (${context.tenantEmail}) je připravený v Gmailu; dostanete o něm zvláštní zprávu.`
    : `Koncept e-mailu nájemci připravený není: v listu „${TEMPLATES.sheetName}“ ve sloupci „${TEMPLATES.alertHeaders.tenantEmail}“ chybí jeho platná e-mailová adresa.`;
  return {
    subject: `Platba po splatnosti: ${definition.counterparty}, ${itemLabel(definition)} ${result.periodKey}`,
    body: [
      `Nájemce: ${definition.counterparty}`,
      `Platba: ${describe(definition, result)}`,
      `Období: ${result.periodKey}`,
      `Splatnost: ${formatDateCs(result.dueDate)} (tolerance ${definition.graceDays} dní)`,
      `Po splatnosti: ${result.daysOverdue} dní`,
      "",
      recorded,
      draft,
      "",
      `Tabulka: ${context.spreadsheetUrl}`,
      "",
      "Toto upozornění posílá denní kontrola v Apps Scriptu. Za toto období už další nepřijde.",
    ].join("\n"),
  };
}

export function tenantDraft(definition: AlertDefinition, result: Overdue): Email {
  const remaining = result.row?.remaining;
  const amount = definition.amount === null || remaining !== undefined ? "" : ` ve výši ${formatAmountCs(definition.amount)}`;
  const state = remaining === undefined ? "ji neevidujeme" : `z ní evidujeme jen část, zbývá uhradit ${formatAmountCs(remaining)}`;
  return {
    subject: `Připomenutí platby: ${itemLabel(definition)} za ${result.periodKey}`,
    body: [
      "Dobrý den,",
      "",
      `dovoluji si připomenout platbu ${definition.itemSubtype.toLocaleLowerCase("cs")}${definition.property ? ` (${definition.property})` : ""} za období ${result.periodKey}${amount}, která byla splatná ${formatDateCs(result.dueDate)}. K dnešnímu dni ${state}.`,
      "",
      `Prosím o ${remaining === undefined ? "její úhradu" : "úhradu zbývající částky"}. Pokud jste platbu již odeslali, dejte mi prosím vědět a tuto zprávu považujte za bezpředmětnou.`,
      "",
      "Děkuji a přeji hezký den.",
    ].join("\n"),
  };
}

export function draftNotice(definition: AlertDefinition, result: Overdue, context: { tenantEmail: string; draftUrl: string }): Email {
  return {
    subject: `Koncept e-mailu nájemci připraven: ${definition.counterparty}, ${result.periodKey}`,
    body: [
      `V Gmailu je připravený koncept připomenutí platby pro ${definition.counterparty} (${context.tenantEmail}).`,
      "Nebyl odeslán. Zkontrolujte ho, případně upravte, a odešlete sami:",
      context.draftUrl,
    ].join("\n"),
  };
}

// The draft could not be made, after the owner was alerted. The period counts as alerted, so the check
// does not try again: the owner is told once and writes to the tenant.
export function draftFailed(definition: AlertDefinition, result: Overdue): Email {
  return {
    subject: `Koncept e-mailu nájemci se nepodařilo vytvořit: ${definition.counterparty}, ${result.periodKey}`,
    body: [
      `Gmail nevytvořil koncept připomenutí platby pro ${definition.counterparty} (${itemLabel(definition)}, ${result.periodKey}).`,
      "Za toto období se to už znovu nezkusí. Napište nájemci prosím sami.",
    ].join("\n"),
  };
}

export function draftFailedPush(definition: AlertDefinition, result: Overdue, context: { details: boolean }): Push {
  return {
    emoji: "✉️",
    title: "Koncept připomenutí se nepodařil",
    message: `${context.details ? `Pro ${definition.counterparty}` : "Pro nájemce"} za ${result.periodKey} se v Gmailu nepodařilo vytvořit koncept. Napište mu prosím sami.`,
    silent: false,
  };
}

// What went wrong in a daily job, as the subject and the end of the owner's message.
export const PROBLEMS = {
  check: {
    subject: "Kontrola plateb po splatnosti neproběhla",
    title: "Kontrola plateb neproběhla",
    advice: "Opravte prosím tabulku; kontrola se zopakuje zítra.",
  },
  checkPartly: {
    subject: "Kontrola plateb po splatnosti proběhla jen zčásti",
    title: "Kontrola plateb proběhla jen zčásti",
    advice: "Ostatní položky jsou zkontrolované. Zítra se to zkusí znovu.",
  },
  record: {
    subject: "Zápis opakovaných položek neproběhl",
    title: "Zápis opakovaných položek neproběhl",
    advice: "Opravte prosím tabulku; zápis se zopakuje zítra.",
  },
  recordPartly: {
    subject: "Zápis opakovaných položek proběhl jen zčásti",
    title: "Zápis opakovaných položek proběhl jen zčásti",
    advice: "Ostatní položky jsou zapsané. Podívejte se prosím do tabulky; co chybí, zkusí se zapsat znovu zítra.",
  },
} as const;
export type ProblemKind = keyof typeof PROBLEMS;

// The items a daily job could not finish, each as "tenant / type: error". A push names them only with
// details, because Telegram sees the text.
export function failedItems(items: readonly string[], context: { details: boolean }): { text: string; pushText: string } {
  const text = `Nepodařilo se zpracovat: ${items.join("; ")}.`;
  return { text, pushText: context.details ? text : `Nepodařilo se zpracovat položky: ${items.length}. Podrobnosti jsou v záznamu spuštění v Apps Scriptu.` };
}

// Why the daily check skips the definitions still in the old "Upozornění" (SCN-ALERT-MIGRATE): they wait for
// "Převést do šablon" in the app. `items` are "tenant (type)".
export function legacyDefinitionsProblem(items: readonly string[]): string {
  return [
    `V listu „${ALERTS.sheetName}“ jsou upozornění, která ještě nejsou převedená do šablon: ${items.join(", ")}.`,
    `Denní kontrola je nehlídá. V aplikaci otevřete „${ALERTS.sheetName}“ a stiskněte „Převést do šablon“.`,
  ].join(" ");
}

// Push notifications (SCN-PUSH), sent by a Telegram bot to the owner's chat; why Telegram:
// docs/push-notifications.md. Telegram sees the text, so by default it names no tenant and no
// amount; with `details` it does.
export type Push = { emoji: string; title: string; message: string; silent: boolean; link?: { label: string; url: string } };

export function overduePush(definition: AlertDefinition, result: Overdue, context: { details: boolean; spreadsheetUrl: string }): Push {
  const what = context.details ? `${definition.counterparty}: ${describe(definition, result)}` : "Jedna z hlídaných plateb";
  return {
    emoji: "⚠️",
    title: "Platba po splatnosti",
    message: `${what} za ${result.periodKey} je ${result.daysOverdue} dní po splatnosti (${formatDateCs(result.dueDate)}).${context.details ? "" : " Podrobnosti jsou v e-mailu nebo v tabulce."}`,
    silent: false,
    link: { label: "Otevřít tabulku", url: context.spreadsheetUrl },
  };
}

// Silent: it follows right after the overdue push for the same payment.
export function draftPush(definition: AlertDefinition, result: Overdue, context: { details: boolean; draftUrl: string }): Push {
  return {
    emoji: "✉️",
    title: "Koncept připomenutí připraven",
    message: `${context.details ? `Pro ${definition.counterparty}` : "Pro nájemce"} za ${result.periodKey} je v Gmailu koncept připomenutí. Nebyl odeslán: zkontrolujte ho a odešlete sami.`,
    silent: true,
    link: { label: "Otevřít koncept", url: context.draftUrl },
  };
}

export function problemEmail(text: string, kind: ProblemKind = "check"): Email {
  return { subject: PROBLEMS[kind].subject, body: `${text}\n\n${PROBLEMS[kind].advice}` };
}

export function problemPush(message: string, kind: ProblemKind = "check"): Push {
  return { emoji: "🚨", title: PROBLEMS[kind].title, message, silent: false };
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

// The request body for Telegram's sendMessage: bold title, the message, and a button with the link.
export function telegramMessage(push: Push, chatId: string): Record<string, unknown> {
  return {
    chat_id: chatId,
    text: `${push.emoji} <b>${escapeHtml(push.title)}</b>\n${escapeHtml(push.message)}`,
    parse_mode: "HTML",
    disable_notification: push.silent,
    link_preview_options: { is_disabled: true },
    ...(push.link ? { reply_markup: { inline_keyboard: [[{ text: push.link.label, url: push.link.url }]] } } : {}),
  };
}

// For sendTestNotification in Apps Script: checks the channels without an overdue payment.
export function testEmail(): Email {
  return {
    subject: "Test upozornění: home-finance",
    body: "Toto je zkušební upozornění z Apps Scriptu home-finance. Pokud ho čtete, e-mailová upozornění fungují.",
  };
}

export function testPush(): Push {
  return { emoji: "✅", title: "Test upozornění", message: "Push upozornění z home-finance fungují.", silent: false };
}
