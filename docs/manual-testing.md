# Manual testing

How to run everything locally, and how to check each scenario by hand. Use only the demo spreadsheet or a copy with made-up data, never the real records ([ADR-0001](adr/0001-public-repository-data-only-in-google-sheets.md)). Automated coverage per scenario is in the [test matrix](test-matrix.md).

## Run everything locally

```mermaid
flowchart LR
    clone[Clone + setup<br/>README] --> install[npm install]
    install --> env[app/.env with the<br/>three Google values]
    env --> verify[npm run verify<br/>all automated checks]
    env --> dev[npm run dev<br/>localhost:5173/home-finance/]
    dev --> demo[Settings → sign in →<br/>Vytvořit demo tabulku]
    demo --> checklist[Checklist below]
```

1. Set up the repository as described in the [README](../README.md#setup-after-cloning) (hooks, `.denylist`, `app/.env`).
2. Run all automated checks the way CI does:

   ```bash
   npm run verify
   ```

   It runs the formatting check, lint, typecheck, the Apps Script bundle, unit and Apps Script tests, the web and Android builds, the end-to-end tests and the secret scan. End-to-end tests use the installed Google Chrome; without it, run `npx playwright install chromium` once. Test output is compact: Vitest's `minimal` reporter and Playwright's `dot` reporter print a summary and every failure in full. For a line per test, run `npm test` or `npm run e2e` on their own.
3. Start the app:

   ```bash
   npm run dev
   ```

   Open `http://localhost:5173/home-finance/`. Port 5173 is fixed because it is the origin registered with Google.
4. In "Nastavení", sign in and click "Vytvořit demo tabulku". Use this spreadsheet for everything below.

Single parts:

| What | Command |
|---|---|
| Unit and Apps Script tests | `npm test` |
| End-to-end tests (fake Google, no account) | `npm run e2e` |
| One end-to-end file, with the browser visible | `npx playwright test -c e2e e2e/editDelete.spec.ts --headed --project=desktop` |
| Typecheck | `npm run typecheck` |
| Lint (ESLint) | `npm run lint`; with `-- --fix` it fixes what it can |
| Check formatting (Prettier) | `npm run format:check` |
| Format every file (Prettier) | `npm run format` |
| Production build served locally | `npm run build:e2e -w app` then `npm run preview:e2e -w app` (port 5174; Google sign-in does not accept this origin) |

## Checklist per scenario

Each item names the scenario it checks. Expected results are in quotes as the app shows them, in Czech.

**Access**
- [ ] [SCN-SIGNIN-WEB] "Přihlásit se přes Google" → Google's window → "Přihlášeno, platnost do …". Close the window instead: "Okno přihlášení se zavřelo dřív, než se přihlášení dokončilo. Zkuste to znovu.".
- [ ] [SCN-PICK-WEB] "Vybrat tabulku" → Picker lists your spreadsheets → pick the demo → "Vybraná tabulka: …". Open Picker again and close it: the selection stays.
- [ ] [SCN-DEMO] "Vytvořit demo tabulku" → a new spreadsheet in Drive with "Příjmy a výdaje", "Pohledávky a závazky", "Seznamy"; it is selected.
- [ ] [SCN-LANGUAGE] Switch to "Slovenčina": navigation reads "Príjmy a výdavky"; reload: still Slovak.
- [ ] [SCN-SESSION-EXPIRED] Wait more than an hour (or revoke access in your Google account), open a list: "Platnost přihlášení vypršela. Přihlaste se znovu." and "Přihlásit se znovu", which loads it. The same with a filled-in "Přidat řádek": "Uložit" says so, the form stays; after "Přihlásit se znovu", "Uložit" adds the row once. Check it in the Android app too.
- [ ] [SCN-ERRORS] Switch the network off and press "Načíst znovu": after a few seconds "Nepodařilo se spojit s Googlem…", with the technical text behind "Podrobnosti". Switch it on during the wait: the list loads without an error.

**Overview**
- [ ] [SCN-OVERVIEW] "Přehled" on the demo: "Pohledávky čekající na úhradu" lists Nájemce A's April rent and B's "Vyúčtování" with the days past due, "Kontrola dat" says that both sheets follow the rules. Change a tax category in the sheet to a wrong one, "Načíst znovu": "1 řádek s chybou". Open the app's address without a page and sign in: it goes on to "Přehled".

**Records**
- [ ] [SCN-LIST] "Příjmy a výdaje": 6 demo rows, dates and amounts formatted in Czech. Search "nájemné": "Zobrazeno 2 z 6".
- [ ] [SCN-PAGINATION] "Pohledávky a závazky": "12 řádků", the table shows sheet rows 9–18 and "Stránka 2 z 2 (3–12 z 12)". "‹" shows rows 7–8; "Na stránku" 20 shows all 12. Search "nájemné": the matches start again on their last page.
- [ ] [SCN-SHEET-STRUCTURE] In a copy of the demo, rename the header "Popis transakce": the list says "V listu „Příjmy a výdaje“ chybí sloupce: Popis transakce."
- [ ] [SCN-VALIDATE-DATA] "Kontrola dat: všechny řádky odpovídají pravidlům." Then type "PD" into the tax category of an expense row directly in the sheet, reload: "1 řádek s chybou", the row is marked, "Jen řádky s chybou" shows only it and lists the reasons above the table.
- [ ] [SCN-ADD-ROW] "Přidat řádek": dependent fields are locked until the previous one is chosen; saving empty says "Vyberte hodnotu."; a saved row appears at the end and its cells in the sheet have the matching dropdowns. If the app says "Rozbalovací pole řádku … se nepodařilo nastavit", the row is there once, and "Upravit" and "Uložit" give it the dropdowns. Add a column "Stav dokladu" and a column without a header to the sheet: neither appears in the form of "Přidat řádek", "Upravit" or "Zopakovat", and a new row leaves them empty. Dates and "Daňový / Nedaňový" get short fields, "Poznámka" a long one.
- [ ] [SCN-EDIT-ROW] "Upravit" on a row: the chain is prefilled; change the transaction type and the note, save: "Řádek … byl uložen." Put a formula into a cell of that row first: the field is read-only and the formula stays. Change the row in the sheet while the form is open, then save: "Řádek … se mezitím změnil…", nothing written.
- [ ] [SCN-REPEAT-ROW] "Zopakovat" on a paid rent receivable: "Datum vzniku" and "Splatnost" are a month later, "Uhrazeno" is empty (so are "Částka inkasa / úhrady" and "Nedoplatek pohledávky / závazku", if the sheet has them), the rest is copied; "Uložit" adds the row at the end. On "Příjmy a výdaje", "Číslo dokladu" is empty and a formula cell of the source row stays empty in the form.
- [ ] [SCN-TEMPLATE-PAID] "Pohledávky a závazky" → "Uhrazeno" on Nájemce A's unpaid April rent: "Úhrada řádku …" with today's date, "Příjem", "PD", "Nájemné", 15 000 and "Nájemce A (demo)" in "Poznámka". "Uložit": a new row at the end of "Příjmy a výdaje", and the rent's "Uhrazeno" holds the date; its menu has no "Uhrazeno" any more. "Zrušit" instead writes nothing.
- [ ] [SCN-PAY-FORM] On a sheet whose "Pohledávky a závazky" has "Částka inkasa / úhrady" and "Nedoplatek pohledávky / závazku": "Uhrazeno" on an unpaid item, "Uložit". The item's "Částka inkasa / úhrady" holds the amount saved and "Nedoplatek pohledávky / závazku" holds 0. On another unpaid item save a smaller amount: the message says how much remains, "Nedoplatek pohledávky / závazku" holds it, and "Uhrazeno" is still in the menu. "Uhrazeno" again offers the rest; after "Uložit" the shortfall is 0 and "Uhrazeno" is gone. An item with a date typed by hand and an empty "Částka inkasa / úhrady" offers no "Uhrazeno".
- [ ] [SCN-DELETE-ROW] "Smazat" → confirmation → "Zrušit" keeps the row; confirm: "Řádek … byl smazán.", rows below moved up.
- [ ] [SCN-CONFIRM] Scroll to the last row, "Smazat": the question is in the middle of the window and "Zrušit" has the focus, also on a phone. Escape closes it.
- [ ] [SCN-FORM-IN-VIEW] "Upravit" on the last row: the page scrolls to the form, and the cursor is in its first field.
- [ ] [SCN-ROW-MENU] Every row ends with a button with three lines and no other button. On "Pohledávky a závazky" it offers "Upravit", "Zopakovat", "Uhrazeno" (unpaid and partly paid items), "Uložit jako šablonu", "Smazat". Open it on the last row of a page on a phone: the whole menu is visible. Tab to the button, Enter, arrow keys, Escape: the focus returns to the button. A click elsewhere closes the menu.
- [ ] [SCN-BULK-DELETE] "Příjmy a výdaje": tick two rows, "Vybráno: 2", "Smazat vybrané (2)": the confirmation lists both; "Smazat": "Smazané řádky: …", both are gone from the sheet. Tick the header checkbox, then search for "Byt B": the count drops to the rows shown. Tick a row, change it in the sheet, then confirm: "Nic nebylo smazáno…", nothing deleted. In "Seznamy" tick every item of a list: "Seznam musí mít aspoň jednu položku."; in "Opakované položky" delete two templates at once.
- [ ] [SCN-OTHER-SHEETS] Add a sheet "Nájemní smlouvy" with a header in row 1 and two rows, one column with a dropdown (Data → Data validation). "Další listy" offers only that sheet; add a row (the dropdown column offers its list), edit it, delete it, and check the sheet each time. Enter header row 0: "Zadejte číslo řádku od 1." Pick "Zásoby a majetek" of the demo: "Řádek záhlaví" is 2 by itself, and its rows of "Byt B (demo)" have the same colour as on "Příjmy a výdaje".
- [ ] [SCN-ONEDIT] Directly in the sheet (spreadsheet with the Apps Script), change "Druh dokladu" of a row: the tax category and transaction type are cleared and get the right lists.

**Tax overview**
- [ ] [SCN-TAX-OVERVIEW] "Daňový přehled" on the demo: year 2026; "Byt A (demo)" has 30 000,00 PD, 2 400,00 VD, 42 000,00 VDZ and "Výsledek" -14 400,00; "Celkem" -30 000,00. Clear the date of a row in "Příjmy a výdaje", "Načíst znovu": "Nezapočtené řádky" names it. Rename "Nemovitost" in "Příjmy a výdaje": its rows are in one total, "Bez nemovitosti", and the page says the column is missing. Split amounts: in "Příjmy a výdaje" write "Příjem" into G2 and "Výdaj" into I2, rename G3 to "Zdanitelná částka", write "Zdanitelná částka" into I3, and move the amounts of the VD and VDZ rows from G to I as negative numbers; "Načíst znovu": the same totals as before, nothing under "Nezapočtené řádky".
- [ ] [SCN-TAX-DEPRECIATION] Same page: "Byt B (demo)" has 12 000,00 VDZ and 4 000,00 VN from "Zásoby a majetek"; "Odpisy podle listů" shows 42 000,00 VDZ from "Příjmy a výdaje" for Byt A and 12 000,00 "Odpisy" and 4 000,00 not claimable for Byt B. Copy Byt B's "Odpisy" row of "Zásoby a majetek" with "Byt A (demo)" and -42 000: Byt A shows 42 000,00 in both depreciation columns and 84 000,00 VDZ. Rename "Druh" on "Zásoby a majetek": the page says the column is missing and counts only "Příjmy a výdaje". Rename the sheet: the page says it is missing.
- [ ] [SCN-TAX-FLAT-RATE] Same page: "Výhodnější jsou skutečné výdaje: základ daně je o 51 000,00 Kč nižší." Delete the "Odpisy" rows of both sheets: the flat rate wins.

**Recurring items**
- [ ] [SCN-TEMPLATE-SAVE] "Uložit jako šablonu" on a rent row of Nájemce A: "měsíčně", due day 15, "Pevná částka" ticked, "Příjem" / "PD" / "Nájemné". Save: "Šablona pro Nájemce A (demo) byla uložena do listu „Opakované položky“."; the sheet exists with one row. The same button again says the template exists. On the energy liability: "Výdaj", the amount not fixed. Type, counterparty, properties, kind, due day and "Daňový / Nedaňový" are select boxes; their lists change with "Pohledávka / Závazek" and "Druh dokladu", a value missing from the list shows "(není v seznamu)". Untick nothing but clear "Částka" with "Pevná částka" ticked: "Pevná částka potřebuje částku."
- [ ] [SCN-TEMPLATE-ORDER] "Opakované položky": with templates due on different days, the one expected soonest (or late this month) is on top; a template whose period is recorded shows "zapsáno za toto období" and next month's date. Switch one off in "Upravit": it moves to the end.
- [ ] [SCN-TEMPLATE-RECORD] "Zapsat" on a template not recorded this month: "Zapsána 1 položka: …", the row at the end of "Pohledávky a závazky" with the due date, "Datum vzniku" and dropdowns. For the energy template type an amount next to "Zapsat" first; without one: "Zadejte částku pro …". Tick several templates, one of them without an amount: "Zapsat vybrané (n)" writes the others and names the one without an amount; a ticked switched-off template is not counted.
- [ ] [SCN-TEMPLATE-AUTO] See [Apps Script](#apps-script) below.

**Lists**
- [ ] [SCN-LISTS-EDIT] "Seznamy" → list "bereich__typy_pohladavok": add "Kauce" (in the sheet the named range now ends one row lower, other columns unchanged; "Kauce" is first); add "služby": "Položka „služby“ už v seznamu je."; rename "Služby"; delete "Vyúčtování" (cells below move up). In "Pohledávky a závazky" → "Přidat řádek" → "Pohledávka": the type dropdown offers "Kauce". Deleting the only item of "bereich__danovy_zavierkovy": "Seznam musí mít aspoň jednu položku."
- [ ] [SCN-LISTS-SORTED] Every list of the demo is in alphabetical order. Type "Aaa" at the end of "bereich__dodavatelia" in the sheet, then add "Zzz" in the app: the list is "Aaa", …, "Zzz", in that order, in the sheet too. Rename "Zzz" to "Bbb": it moves to second place. Put a formula into a cell of a list in the sheet: the page shows the list without add, rename and delete, and says why.

**Overdue receivables**
- [ ] [SCN-ALERT-PROPOSE] "Upozornění": a proposal for each of the three demo tenants with receivables: A and B from their monthly rents, C "návrh k doplnění" from its single receivable. None for "Nájemce D (demo)", whom the owner only owes a deposit. The "E-mail dlužníka" fields are empty until a template of that tenant has an address. Save Nájemce A's rent as a template first ("Uložit jako šablonu"): A's proposal says "ze šablony" and is pre-selected.
- [ ] [SCN-ALERT-SAVE] Enter an address for A, tick A and B, save: "Uloženo: 2". The sheet "Opakované položky" has a template per tenant with "Upozornit" "ano", A's address in "E-mail dlužníka", "Pevná částka" "ne", "Příjem" / "PD" / "Nájemné"; no sheet "Upozornění" is created. Each saved alert shows today's status and A's address, B "E-mail dlužníka chybí…". Enter due day 40: "Zadejte celé číslo od 1 do 31."
- [ ] [SCN-ALERT-ADD] "Přidat upozornění": fill every field, choose "čtvrtletně", enter due month 13, period "2026-04" and e-mail "najemce(at)example.com": all three are refused; correct them, save: a new template in "Opakované položky" holds exactly the entered values, the period as text. A second alert for the same tenant and type is refused.
- [ ] [SCN-ALERT-EDIT] "Upravit" on a saved alert: change the amount, grace days, "Upozorněno za období" and note; save: the template's row and the status below the alert change accordingly.
- [ ] [SCN-ALERT-MANAGE] "Vypnout" → "vypnuto", the template says "Upozornit" "ne"; "Smazat" → confirmation says the template stays → the alert is gone, the template's "Upozornit" is empty, and the item is proposed again "ze šablony".
- [ ] [SCN-ALERT-TEMPLATE] "Opakované položky" → "Upravit" on a rent template: the part "Upozornění na platbu po splatnosti" with "Upozornit, když platba nepřijde"; tick it, enter an address and grace days, save: "upozornění zapnuto" in the list, the alert on the "Upozornění" page. Change "Pohledávka / Závazek" to "Závazek" in a new template: the alert part disappears. Type "ano" into "Upozornit" of a liability template directly in the sheet: neither page nor the daily check treats it as an alert.
- [ ] [SCN-ALERT-REJECT] "Zamítnout" on C's proposal: "Návrh pro Nájemce C (demo) (Nájemné) byl zamítnut…"; C leaves "Návrhy" and appears under "Zamítnuté návrhy"; the sheet "Upozornění" is created, C's row has "Aktivní" "ne" and "Stav" "zamítnuto". "Načíst znovu", or open the app on another device: C is still rejected and not proposed. "Přidat upozornění" for C with type "Nájemné": "Návrh pro Nájemce C (demo) (Nájemné) je zamítnutý…". "Obnovit": the row is gone and C is proposed again. Save A, reject B: only C is left in "Návrhy", once.
- [ ] [SCN-ALERT-MIGRATE] See [Migrating the alert definitions](#migrating-the-alert-definitions) below.
- [ ] [SCN-OVERDUE-CHECK] The status shown under each saved alert matches the table: an unpaid receivable after due date + grace days is "… dní po splatnosti", a partly paid one also says "zbývá uhradit …"; a switched-off template says the check does not watch it.
- [ ] [SCN-OVERDUE-NOTIFY] See [Apps Script](#apps-script) below.
- [ ] [SCN-PUSH] See [Apps Script](#apps-script) below.

## Apps Script

The script is bound to the real spreadsheet, so test on a **copy**: in Google Sheets, File → Make a copy copies the script with it. Replace the copy's data with made-up rows, or start from the demo spreadsheet's sheets.

1. Deploy your local code to the copy's script: put the copy's Script ID into `.clasp.json`, then

   ```bash
   npm run build:apps-script
   ```

   ```bash
   clasp push
   ```

2. [SCN-ONEDIT] Edit the type columns in the copy and watch the dependent dropdowns change.
3. [SCN-OVERDUE-NOTIFY] In the copy, save alerts with the app (they land on the templates), make one receivable unpaid and past due + grace days. In the Apps Script editor, run `checkOverdueReceivables`. Expected:
   - an e-mail "Platba po splatnosti: …",
   - a draft in Gmail to the address in the template's "E-mail dlužníka" (not sent); an address in "Seznamy" K is ignored,
   - a second e-mail "Koncept e-mailu nájemci připraven: …",
   - the template's "Upozorněno za období" filled in; running again sends nothing new.
   - Clear "Upozorněno za období" and record a part of the receivable's amount with "Uhrazeno" (the sheet needs "Částka inkasa / úhrady" or "Nedoplatek pohledávky / závazku"): the alert and the draft name what remains, not the full amount.
   - With "E-mail dlužníka" empty or "x(at)y": no draft, and the alert says the address is missing in that column of "Opakované položky". Rename the header "E-mail dlužníka": "Kontrola plateb po splatnosti neproběhla … List „Opakované položky“ nemá sloupce: E-mail dlužníka."
   - [SCN-ALERT-TEMPLATE] Type "ano" into "Upozornit" of a liability template whose expense is unpaid and overdue: nothing is sent for it.
   - [SCN-ALERT-REJECT] A rejected row in "Upozornění", even with "Aktivní" "ano": nothing is sent for it.
   - [SCN-ALERT-MIGRATE] Add a row without "Stav" to "Upozornění" by hand: "Kontrola plateb po splatnosti neproběhla" names it and asks for "Převést do šablon"; the templates are still checked.
4. [SCN-TEMPLATE-AUTO] In the copy, save a template with "Pevná částka" whose period has no row and whose due day has passed. Run `recordRecurringItems`: the row appears at the end of "Pohledávky a závazky" with its dropdowns, and the log says "Recorded … ✅". Run again: "Nothing to record today". Run `installDailyRecurringItems` once to install the 6:00 trigger.
5. [SCN-PUSH] Set up push as described in [push notifications](push-notifications.md) and run `sendTestNotification`: "✅ Test upozornění" from the bot in Telegram. Then clear "Upozorněno za období" and run `checkOverdueReceivables` again: a message "⚠️ Platba po splatnosti" without names or amounts, whose button opens the spreadsheet, and a silent "✉️ Koncept připomenutí připraven" whose button opens the draft.
6. Delete the test drafts in Gmail, and switch the copy's triggers off if you installed them.

The automated harness (`test/apps-script/`) covers the same logic with fake services; this manual run checks the real Google services, scopes and permissions.

## Migrating the alert definitions

[SCN-ALERT-MIGRATE] What the owner does once with an existing spreadsheet, and how to test it on a copy:

1. Deploy the new Apps Script (`npm run build:apps-script`, then `clasp push`). Run `checkOverdueReceivables`: while "Upozornění" holds definitions, "Kontrola plateb po splatnosti neproběhla" names them and asks for "Převést do šablon"; they are not checked.
2. If the app says "List „Upozornění“ nemá sloupce: …", press "Doplnit chybějící sloupce" first.
3. In the app, open "Upozornění": the definitions are listed under "Upozornění k převodu do šablon", and are neither saved alerts nor proposals. Press "Převést do šablon (n)". Expected:
   - "Převedeno do šablon: n." and one line per definition: "vytvořena nová šablona" (check its kind and payment side), "upozornění zapsáno do šablony", or which values ("částka", "opakování", …) the existing template had otherwise; the template's values stay.
   - "Opakované položky" has the columns "Upozornit", "E-mail dlužníka", "Tolerance (dny)" and "Upozorněno za období" (at the end of an older header row); each migrated template has "Upozornit" "ano" (or "ne" for a switched-off definition), the address, grace days and alerted period of the definition; a new template has "Pevná částka" "ne".
   - "Upozornění" keeps only the rows with "Stav" "zamítnuto"; the rejected proposals are still listed.
4. On "Opakované položky", check the new templates and tick "Pevná částka" where the daily job should write the rent itself.
5. Run `checkOverdueReceivables` again: no "neproběhla" e-mail; the alerts are checked from the templates, and an alerted period is not alerted again.
6. If no rejected proposal is left, the sheet "Upozornění" may be deleted; the first rejection creates it again.

## Android

Needs JDK 21, the Android SDK (platform 37) and a phone with Android 8 or newer and USB debugging ([README](../README.md#setup-after-cloning), step 5).

1. In `app/.env` set `VITE_WEB_APP_URL=http://localhost:5173/home-finance/`, start `npm run dev`, and forward the port:

   ```bash
   adb reverse tcp:5173 tcp:5173
   ```

2. Build and install:

   ```bash
   npm run build:android
   ```

   ```bash
   cd app/android && ./gradlew assembleDebug && adb install -r app/build/outputs/apk/debug/app-debug.apk
   ```

3. [SCN-SIGNIN-ANDROID] "Přihlásit se přes Google" → Android's account sheet → consent → "Přihlášeno".
4. [SCN-PICK-ANDROID] "Vybrat tabulku" → the phone's browser opens the "Výběr tabulky pro aplikaci" page → sign in there → Picker → pick → back in the app, the spreadsheet is selected and the lists load. Firefox may ask once whether docs.google.com may use its cookies; allow it.
5. Repeat the record checks above on the phone.

To inspect the app's web view from the computer, open `chrome://inspect` in Chrome while the phone is connected (debug builds only).
