// Slovak texts. Must have exactly the keys of cs.ts.
import type cs from "./cs";

const sk: typeof cs = {
  app: {
    title: "Domáce financie",
    subtitle: "Daňová evidencia prenajímaných nehnuteľností",
  },
  nav: {
    label: "Hlavná navigácia",
    incomeExpenses: "Príjmy a výdavky",
    receivablesPayables: "Pohľadávky a záväzky",
    settings: "Nastavenia",
  },
  common: {
    working: "Pracujem…",
    error: "Chyba: {message}",
    reload: "Načítať znova",
    cancel: "Zrušiť",
    save: "Uložiť",
  },
  errors: {
    sessionExpired: "Platnosť prihlásenia vypršala. Prihláste sa znova.",
    needSpreadsheet: "Najprv sa v Nastaveniach prihláste a vyberte tabuľku.",
  },
  google: {
    title: "Nastavenia Google",
    set: "nastavené",
    missing: "chýba",
    missingHint: "Chýbajúce hodnoty doplňte do súboru {file} (lokálne) alebo do premenných GitHub Actions (nasadenie): {names}.",
  },
  account: {
    title: "Účet Google",
    signIn: "Prihlásiť sa cez Google",
    signedIn: "Prihlásené, platnosť do {time}.",
    signOut: "Odhlásiť",
  },
  spreadsheet: {
    title: "Tabuľka",
    pick: "Vybrať tabuľku",
    selected: "Vybraná tabuľka: {name}",
    none: "Zatiaľ nie je vybraná žiadna tabuľka.",
    nativeHint: "Tabuľka sa vyberá v prehliadači telefónu, kde ste prihlásení do Google. Po výbere sa vrátite sem.",
  },
  language: {
    title: "Jazyk",
  },
  placeholder: "Tento prehľad sa pripravuje.",
  pickForApp: {
    title: "Výber tabuľky pre aplikáciu",
    hint: "Vyberte tabuľku tu v prehliadači. Aplikácia potom dostane len jej identifikátor a názov.",
    signedIn: "Prihlásené.",
    picked: "Vybrané: {name}.",
    backToApp: "Vrátiť sa do aplikácie",
    noConfig: "aplikácia nemá nastavené hodnoty Google.",
    badLink: "odkaz je neplatný. Spustite výber znova z aplikácie v telefóne.",
  },
};

export default sk;
