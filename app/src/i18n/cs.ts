// Czech texts. Keys are shared with sk.ts; the type check keeps both files in step.
export default {
  app: {
    title: "Domácí finance",
    subtitle: "Daňová evidence pronajímaných nemovitostí",
  },
  nav: {
    label: "Hlavní navigace",
    incomeExpenses: "Příjmy a výdaje",
    receivablesPayables: "Pohledávky a závazky",
    settings: "Nastavení",
  },
  common: {
    working: "Pracuji…",
    error: "Chyba: {message}",
    reload: "Načíst znovu",
    cancel: "Zrušit",
    save: "Uložit",
  },
  errors: {
    sessionExpired: "Platnost přihlášení vypršela. Přihlaste se znovu.",
    needSpreadsheet: "Nejdřív se v Nastavení přihlaste a vyberte tabulku.",
  },
  google: {
    title: "Nastavení Google",
    set: "nastaveno",
    missing: "chybí",
    missingHint: "Chybějící hodnoty doplňte do souboru {file} (lokálně) nebo do proměnných GitHub Actions (nasazení): {names}.",
  },
  account: {
    title: "Účet Google",
    signIn: "Přihlásit se přes Google",
    signedIn: "Přihlášeno, platnost do {time}.",
    signOut: "Odhlásit",
  },
  spreadsheet: {
    title: "Tabulka",
    pick: "Vybrat tabulku",
    selected: "Vybraná tabulka: {name}",
    none: "Zatím není vybraná žádná tabulka.",
    nativeHint: "Tabulka se vybírá v prohlížeči telefonu, kde jste přihlášeni ke Google. Po výběru se vrátíte sem.",
    createDemo: "Vytvořit demo tabulku",
    demoHint: "Vytvoří ve vašem Disku Google novou tabulku s vymyšlenými daty a vybere ji. Hodí se k vyzkoušení aplikace.",
  },
  language: {
    title: "Jazyk",
  },
  list: {
    filter: "Hledat",
    filterPlaceholder: "Hledat v řádcích",
    count: "žádný řádek | {n} řádek | {n} řádky | {n} řádků",
    shown: "Zobrazeno {shown} z {total}",
    empty: "List nemá žádné řádky.",
    noMatch: "Hledání neodpovídá žádný řádek.",
    missingSheet: "Tabulka nemá list „{sheet}“.",
    missingHeaders: "V listu „{sheet}“ chybí sloupce: {headers}.",
  },
  pickForApp: {
    title: "Výběr tabulky pro aplikaci",
    hint: "Vyberte tabulku zde v prohlížeči. Aplikace pak dostane jen její identifikátor a název.",
    signedIn: "Přihlášeno.",
    picked: "Vybráno: {name}.",
    backToApp: "Vrátit se do aplikace",
    noConfig: "aplikace nemá nastavené hodnoty Google.",
    badLink: "odkaz je neplatný. Spusťte výběr znovu z aplikace v telefonu.",
  },
};
