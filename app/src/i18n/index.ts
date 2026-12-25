// Czech and Slovak UI (see ADR-0002). The chosen language is a per-device preference.
import { createI18n } from "vue-i18n";
import cs from "./cs";
import { slavicPlural } from "./plural";
import sk from "./sk";

export const LOCALES = ["cs", "sk"] as const;
export type Locale = (typeof LOCALES)[number];

export const LOCALE_NAMES: Record<Locale, string> = { cs: "Čeština", sk: "Slovenčina" };
// Locale tags for dates and numbers.
export const LOCALE_TAGS: Record<Locale, string> = { cs: "cs-CZ", sk: "sk-SK" };

const STORAGE_KEY = "home-finance.locale";

function isLocale(value: unknown): value is Locale {
  return LOCALES.includes(value as Locale);
}

function initialLocale(): Locale {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (isLocale(saved)) return saved;
  } catch {
    // Storage can be unavailable; fall back to the browser language.
  }
  return navigator.language.toLowerCase().startsWith("sk") ? "sk" : "cs";
}

export const i18n = createI18n({
  legacy: false,
  locale: initialLocale(),
  fallbackLocale: "cs",
  messages: { cs, sk },
  pluralRules: { cs: slavicPlural, sk: slavicPlural },
});

document.documentElement.lang = i18n.global.locale.value;

export function currentLocale(): Locale {
  return i18n.global.locale.value;
}

export function setLocale(locale: Locale): void {
  i18n.global.locale.value = locale;
  document.documentElement.lang = locale;
  try {
    localStorage.setItem(STORAGE_KEY, locale);
  } catch {
    // Not saved; the choice still applies for this visit.
  }
}

// A date as the chosen language shows it.
export function formatDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y!, m! - 1, d).toLocaleDateString(LOCALE_TAGS[currentLocale()]);
}
