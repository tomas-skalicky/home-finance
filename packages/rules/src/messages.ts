// Texts of the overdue e-mails (ADR-0006), in Czech. The draft to the tenant is never sent
// automatically: the owner reviews and sends it.
import type { AlertDefinition, OverdueResult } from "./alerts";
import { PERIODS } from "./alerts";
import { type IsoDate, parts } from "./dates";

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

function describe(definition: AlertDefinition): string {
  const amount = definition.amount === null ? "" : `, ${formatAmountCs(definition.amount)}`;
  return `${definition.itemSubtype} (${PERIODS[definition.period]}${amount})`;
}

export function ownerAlert(definition: AlertDefinition, result: Overdue, context: { tenantEmail: string | null; spreadsheetUrl: string }): Email {
  const recorded = result.row
    ? `Pohledávka je v listu „Pohledávky a závazky“ na řádku ${result.row.rowNumber} a není označená jako uhrazená.`
    : `Pohledávka za toto období v listu „Pohledávky a závazky“ chybí, takže úhradu nelze ověřit.`;
  const draft = context.tenantEmail
    ? `Koncept e-mailu nájemci (${context.tenantEmail}) je připravený v Gmailu; dostanete o něm zvláštní zprávu.`
    : `Koncept e-mailu nájemci připravený není: v listu „Seznamy“ ve sloupci K chybí jeho e-mailová adresa.`;
  return {
    subject: `Platba po splatnosti: ${definition.counterparty}, ${definition.itemSubtype} ${result.periodKey}`,
    body: [
      `Nájemce: ${definition.counterparty}`,
      `Platba: ${describe(definition)}`,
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
  const amount = definition.amount === null ? "" : ` ve výši ${formatAmountCs(definition.amount)}`;
  return {
    subject: `Připomenutí platby: ${definition.itemSubtype} za ${result.periodKey}`,
    body: [
      "Dobrý den,",
      "",
      `dovoluji si připomenout platbu ${definition.itemSubtype.toLocaleLowerCase("cs")} za období ${result.periodKey}${amount}, která byla splatná ${formatDateCs(result.dueDate)}. K dnešnímu dni ji neevidujeme.`,
      "",
      "Prosím o její úhradu. Pokud jste platbu již odeslali, dejte mi prosím vědět a tuto zprávu považujte za bezpředmětnou.",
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
