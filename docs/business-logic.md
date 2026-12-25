# Business logic

What home-finance does for the owner, scenario by scenario. Each scenario has an ID (`SCN-…`); tests that cover it say so in a `// covers:` comment, and the [test matrix](test-matrix.md) is generated from that. Sheet names, headers and named ranges are defined once in [`packages/rules/src/sheets.ts`](../packages/rules/src/sheets.ts).

```mermaid
flowchart LR
    subgraph access[Access]
        SI[Sign in] --> PK[Choose spreadsheet]
    end
    subgraph records[Records: Příjmy a výdaje, Pohledávky a závazky, any other sheet]
        LS[List, pages and search] --> VD[Validation results]
        LS --> AD[Add] & ED[Edit] & RP[Repeat a month later] & DL[Delete]
        LS --> PD[Uhrazeno: payment into Příjmy a výdaje] & ST[Save as a template]
    end
    subgraph recurring[Opakované položky: templates]
        OR[Ordered by next expected entry] --> ZA[Zapsat, Zapsat vybrané] & AU[Daily: fixed amounts]
    end
    subgraph tax[Daňový přehled: one year]
        TY[Pick a year] --> TP[Totals per property] & TF[Actual expenses or 30 % flat rate]
    end
    subgraph lists[Seznamy: dropdown lists]
        LL[Pick a list] --> LA[Add] & LR[Rename] & LD[Delete item]
    end
    subgraph alerts[Overdue receivables]
        PR[Propose: only from receivables] --> SV[Confirm and save]
        AA[Add with every field] --> SV
        SV --> MG[Edit every field, switch off, delete]
        SV --> CK[Daily check] --> NT[E-mail or push + draft to tenant]
    end
    access --> OV[Přehled: what needs attention]
    access --> records & recurring & tax & lists & alerts
    ST --> recurring
    records --> tax
    ONE[Edits in the sheet itself: dependent dropdowns kept consistent]
```

## Access

### SCN-SIGNIN-WEB: Sign in on the web

The owner signs in with Google Identity Services (token model). The app asks only for `drive.file`: access to files the owner selects in the app. The token stays in memory for about an hour; there is no refresh token and no client secret ([ADR-0003](adr/0003-github-pages-and-google-sign-in-without-server.md)). A closed or blocked sign-in window is reported. Code: [`google/auth.ts`](../app/src/google/auth.ts), [`session.ts`](../app/src/session.ts).

### SCN-SIGNIN-ANDROID: Sign in in the Android app

Google blocks sign-in inside web views, so the app uses Credential Manager and `AuthorizationClient` through a Capacitor plugin, again for `drive.file` only. Google recognises the APK by its package name and signing key. Code: [`google/authNative.ts`](../app/src/google/authNative.ts), [`MainActivity.java`](../app/android/app/src/main/java/io/github/tomasskalicky/homefinance/MainActivity.java).

### SCN-PICK-WEB: Choose a spreadsheet on the web

Google Picker lists the owner's spreadsheets; picking one grants the app access to it. The picker gets the access token, the API key and the project number. Only the spreadsheet's ID and name are stored on the device. Closing the picker keeps the previous choice. Code: [`google/picker.ts`](../app/src/google/picker.ts).

### SCN-PICK-ANDROID: Choose a spreadsheet on Android

Google Picker cannot run in the app's web view ([ADR-0005](adr/0005-android-picks-spreadsheets-in-the-browser.md)), so the phone's browser does the picking:

```mermaid
sequenceDiagram
    actor O as Owner
    participant A as Android app
    participant B as Phone browser (web app)
    participant G as Google sign-in
    participant P as Google Picker
    A->>A: one-time state, saved for 15 min
    A->>B: open ?pickForApp=1&state=…
    O->>B: Sign in
    B->>G: redirect sign-in (state)
    G-->>B: back with token in the URL fragment
    B->>P: open picker
    O->>P: select spreadsheet
    B->>A: io.github.tomasskalicky.homefinance://picked?id, name, state
    A->>A: accept only if state matches, once
    A->>A: read the spreadsheet with its own token
```

Code: [`appLink.ts`](../app/src/appLink.ts), [`google/pickerNative.ts`](../app/src/google/pickerNative.ts), [`components/PickForApp.vue`](../app/src/components/PickForApp.vue).

### SCN-DEMO: Create the demo spreadsheet

"Vytvořit demo tabulku" creates a spreadsheet with made-up data in the owner's Drive and selects it ([ADR-0001](adr/0001-public-repository-data-only-in-google-sheets.md)). It has every sheet, header and named range the rules use, "Seznamy" with every list as a named range, monthly rents (one unpaid) for trying the alerts, and a liability to a former tenant, which the alerts must not propose. It has no "Upozornění"; the app creates it with the first alert. "Zásoby a majetek" has its header in row 2 and depreciation of "Byt B (demo)", one that counts and one that cannot be claimed, for the tax overview. Code: [`demo/demoSpreadsheet.ts`](../app/src/demo/demoSpreadsheet.ts).

### SCN-LANGUAGE: Switch language

Czech or Slovak; the choice is remembered on the device. Both languages must have the same texts, which a test checks. Code: [`i18n/`](../app/src/i18n/).

### SCN-SESSION-EXPIRED: Expired sign-in

When Google rejects the token (HTTP 401), the app says why, on whichever screen it happened, and offers "Přihlásit se znovu" there. The page stays as it was: an open form keeps what the owner has typed, and can be saved after signing in again. Google opens its sign-in window only after a click, so the app cannot renew the sign-in by itself.

After the new sign-in the app reads again only what the expired sign-in left unfinished: a list that did not load, or the choices of a dropdown. A list behind an open form is read again once the form is saved; saving an edit checks the row anyway (SCN-EDIT-ROW).

The typed values are only in the page's memory, never in the browser's storage ([ADR-0001](adr/0001-public-repository-data-only-in-google-sheets.md)), so reloading the page, opening another page of the app, or signing out drops them. Code: [`session.ts`](../app/src/session.ts), [`components/SessionError.vue`](../app/src/components/SessionError.vue).

### SCN-ERRORS: Errors that say what to do

An error is shown in the language of the app and says what the owner can do: sign in again, allow popups, check the sharing, wait a minute, check the connection. The technical text, usually Google's in English, is behind "Podrobnosti".

**Reads are tried again** up to three times, after half a second, one and two seconds, when the error may pass by itself: an exhausted quota (429), an error of Google's servers (5xx) or a lost connection. **Writes never are**: Google may have written the change although its answer got lost, and repeating it would add a row twice. In that case the app says that it is not certain whether the change was written, and asks to look into the sheet before saving again. Code: [`errors.ts`](../app/src/errors.ts), [`google/sheets.ts`](../app/src/google/sheets.ts), texts in [`i18n/`](../app/src/i18n/).

### SCN-ACCESSIBLE: Usable with a keyboard and a screen reader

Every page follows the rules of WCAG 2.1, levels A and AA, that a tool can check: names of fields and buttons, roles, contrast. The end-to-end tests run axe on each page, with a form, a menu and a dialog open, in light and dark mode. What a tool cannot judge, such as the order of the focus or the wording, is described where it matters (SCN-ROW-MENU, SCN-CONFIRM, SCN-FORM-IN-VIEW).

## Overview

### SCN-OVERVIEW: What needs attention

The page "Přehled" gathers what is otherwise spread over several pages. It only reads, fresh each time ([ADR-0001](adr/0001-public-repository-data-only-in-google-sheets.md)). Each part shows at most five entries, says how many more there are, and links to its page, where they are dealt with:

| Part | What it lists | Page |
|---|---|---|
| "Pohledávky čekající na úhradu" | Receivables past their due date and not paid, and partly paid ones (SCN-TEMPLATE-PAID) with what remains, the oldest due date first. Also an alerted item whose receivable for the last period past its deadline is not in the sheet (SCN-OVERDUE-CHECK) | "Pohledávky a závazky" |
| "K zapsání" | Active templates whose expected entry date has come and whose period has no row (SCN-TEMPLATE-ORDER) | "Opakované položky" |
| "Kontrola dat" | The number of faulty rows of both record sheets, by the same check as on their pages (SCN-VALIDATE-DATA) | Both |

A receivable is listed from the day after its due date, with or without an alert, without the alert's grace days, and also after the daily check has alerted it: it still waits for its payment. Liabilities are not listed. A missing sheet or column is named in its part; the other parts still work.

The app opens on "Nastavení", because Google opens its sign-in window only after a click. Opened without a page in the address (also the Android app), it goes on to "Přehled" once the owner has signed in and a spreadsheet is chosen. Code: [`overview.ts`](../packages/rules/src/overview.ts), [`overviewData.ts`](../app/src/overviewData.ts), [`views/OverviewView.vue`](../app/src/views/OverviewView.vue).

## Records

### SCN-LIST: Browse and search a sheet

"Příjmy a výdaje" and "Pohledávky a závazky" are shown from their header row down, read fresh each time, with the columns of SCN-LIST-COLUMNS. Search matches any shown cell, ignoring case. Code: [`views/SheetListView.vue`](../app/src/views/SheetListView.vue).

### SCN-LIST-COLUMNS: Only the columns of the records

A list shows only what belongs to its records. The table ends at the first column with neither a header nor a value (a spacer): checks of the whole sheet (e.g. of the ordering) and legends to the right of it are not shown, searched or offered in the row form. A column of the table that is empty in every row is not shown either; the row form still has it. Code: [`columnFilters.ts`](../app/src/columnFilters.ts).

### SCN-COLUMN-FILTER: Filter by columns

"Přidat filtr" offers every shown column (not "#") of a list of records (any other sheet too) or of the "Seznamy" items; choosing one shows only that column's field. Each applied filter is a chip after "Kontrola dat": its "×" removes that filter alone, a click on it shows its field again, and "Zrušit filtry" removes all. Filters combine with each other and with the search. They are remembered on the device per spreadsheet and list, also after a restart, and not shared between devices. A filter may hold a value of a record, never a row: the one exception to "no browser storage of records" ([ADR-0001](adr/0001-public-repository-data-only-in-google-sheets.md)); the search and "Jen řádky s chybou" are not. A filter of a column the list no longer shows does not apply.

| Column | Field | Applied |
|---|---|---|
| "Interní číslo dokladu", "Externí číslo dokladu", "Variabilní symbol", "Poznámka", "Poznámky" | A text matched anywhere in the cell, ignoring case | After Enter |
| A column named "Datum …" or "Splatnost" with some dates and some texts ("-", "suma") | A date column: "Přesně" takes a date or one of the texts ("Nebo textová hodnota"), "Rozmezí" dates only, or a period (SCN-DATE-PERIOD) | While typing or picking |
| Every filled cell is a date, or a number | "Rozmezí" (from and/or to, ends included) or "Přesně"; a date column also a period (SCN-DATE-PERIOD) | While typing |
| Otherwise, up to 100 distinct values | A dropdown that narrows to the values containing what is typed; picking one keeps the rows with that value | On picking |
| Otherwise, more than 100 distinct values | A text matched anywhere in the cell, ignoring case | After Enter |

Code: [`components/ColumnFilters.vue`](../app/src/components/ColumnFilters.vue), [`columnFilters.ts`](../app/src/columnFilters.ts).

### SCN-DATE-PERIOD: Filter a date column by a period

Besides "Rozmezí" and "Přesně", "Způsob filtrování" of a date column (e.g. "Datum" of "Příjmy a výdaje", "Datum evidence" of "Pohledávky a závazky") offers periods counted from today; a period hides the date fields, and its chip reads e.g. "Datum: tento kalendářní měsíc". A remembered period moves on with the days: it is stored as the period, not as its dates. Cells that are not dates never match.

| Period | Dates kept (both ends included) |
|---|---|
| "Dnes" | today |
| "Posledních 7 kalendářních dní" | today and the 6 days before it |
| "Tento kalendářní měsíc" | the 1st to the last day of this month, also days after today |
| "Tento a předchozí kalendářní měsíc" | the 1st of the previous month to the last day of this month |

Code: [`columnFilters.ts`](../app/src/columnFilters.ts) (`periodRange`), [`components/ColumnFilters.vue`](../app/src/components/ColumnFilters.vue).

### SCN-PROPERTY-COLOUR: A colour per property

A row that concerns a property, or a group of properties, is tinted, with a stripe on its left, in that property's colour: the lists of records and of any other sheet with a property column (a header containing "nemovit" or "nehnute", e.g. "Nemovitost", "Týkající se těchto nemovitostí"; without such a header, the column with the most known property texts, if at least half of its filled cells are one, as "Název" on "Zásoby a majetek"), the templates of "Opakované položky", the saved and rejected alerts, and the rows of "Daňový přehled". Rows without a property, and faulty rows (SCN-VALIDATE-DATA, which keep their red), are not tinted.

Each property text has its own colour: a group ("Byt A, Byt B") is a text of its own, and texts differing only in spaces are one. The colour is the same in every list and on every device, because it follows from all the property texts of "Příjmy a výdaje" and "Pohledávky a závazky" (read once per spreadsheet) and of the list shown, not from the order the lists are opened. Each text prefers a colour from a hash of the text, and the texts take their colours in alphabetical order (a text whose colour is taken moves to the next one), so two properties rarely share one. Nothing about the colours is stored. Up to 15 texts get distinct colours; more share them.

The 15 colours, in slot order: light green, navy, yellow, plum, sky blue, olive, orchid, forest green, light orange, slate, lavender, brown, lime, petrol and gray. Light colours (pale tints) and deep ones (dark tints) alternate, so neighbouring slots look very different; fewer colours that differ a lot tell properties apart better than many close ones. A light colour has a pale tint with dark text. A deep colour has a dark tint in both modes, and its row takes the dark theme, so its text, buttons and badges are light in light mode too. In dark mode every row is dark: a light colour becomes a dim tint, a deep one a more saturated tint. Gray has no hue; its stripe tells it from a row without a property.

No colour is red or pink-red (hues 345° to 15°): faulty rows are red, so a red tint would look like an error. Yellow and light orange are allowed: they are pale and light, while warnings are a dark amber (text, dots and badges), and no row is tinted amber. Brown, the one deep colour near orange, is a dark, greyish brown, far from the bright red of errors. Text on every tint meets WCAG AA (4.5:1), in light and dark mode. Code: [`propertyColours.ts`](../app/src/propertyColours.ts).

### SCN-PAGINATION: Pages of a list

Every list in the app (records, any other sheet, the items of a dropdown list, saved alerts) is shown a page at a time, except the templates of "Opakované položky", which are few and ordered by relevance (SCN-TEMPLATE-ORDER), with 10, 20, 50 or 100 rows per page. It opens on the **last page with 10 rows**, because the newest rows are at the bottom of a sheet. Pages are counted from the end, so the last page always holds the newest full page (rows 3–12 of 12) and only the first page may be shorter.

```mermaid
flowchart LR
    open[Open a list] --> last[Last page, 10 rows]
    last -->|« ‹ › »| other[Another page]
    last & other -->|Na stránku: 10, 20, 50, 100| last
    last & other -->|search, only faulty rows| last
    last -->|row added| last
```

While the owner is on the last page, it follows the list as rows are added; on another page, the page stays, and moves back into range when rows are deleted. Searching or filtering pages through the matches, starting again on their last page. Code: [`pagination.ts`](../app/src/pagination.ts), [`components/Pager.vue`](../app/src/components/Pager.vue).

### SCN-SHEET-STRUCTURE: Missing sheet or column

Columns are found by header text, not by letter, so columns can be moved or added. If a required sheet or header is missing, the app names it instead of guessing. Code: [`columns.ts`](../packages/rules/src/columns.ts).

### SCN-VALIDATE-DATA: Validation results

Every row is checked against the same rules the dropdowns enforce. Each list shows a summary ("Kontrola dat"), marks faulty rows, and can show only those rows, listing their reasons above the table. Code: [`validation.ts`](../packages/rules/src/validation.ts).

| Problem | Example |
|---|---|
| A value its column does not allow, given the values before it | "VD" chosen, but the document type is "Příjem" |
| A missing choice | Tax category chosen, transaction type empty |
| A dependent value without the value it depends on | Tax category filled in, document type empty |
| Receivables: a due date that is not a date | "zítra" |
| Receivables: an amount that is not a number | "hodně" |

### SCN-DUE-EXCEPTION: Approved due dates that are not dates

Some documents have no due date as such ("do termínu připojení zařízení", "-"). With "Jen řádky s chybou", such a reason of a row with an "Interní číslo dokladu" has "Schválit výjimku", which adds the pair to the sheet "Výjimky splatnosti" (columns "Interní číslo dokladu", "Datum splatnosti"; created with the first approval). A row whose two cells equal a pair is no longer faulty. A changed text needs a new approval; an exception is revoked by deleting its row in the sheet. Pairs may also be typed into the sheet.

### SCN-ADD-ROW: Add a row

The first dropdown offers what the sheet's own validation allows. Each dependent dropdown stays locked until the one before it is chosen, then offers its named range; changing an earlier choice clears the later ones. Every offered dropdown is required. Values are written as if typed into the sheet, so dates and numbers are recognised. Rows written through the API do not trigger Apps Script, so the app sets the dependent dropdowns on the new row itself.

The row counts as saved as soon as Google has written it. The dropdowns are set in a second request, and when only that one fails, the form closes all the same: "Uložit" in a form left open would add the row twice, for "Uhrazeno" with the income counted twice. The app then says that the row is saved without its dropdowns; "Upravit" and "Uložit" set them. Both are not sent as one request, because that one takes no values as if typed and needs the row's number beforehand, so a mistake would hit the data and not just a dropdown.

The same form serves "Přidat řádek", "Upravit", "Zopakovat" and "Uhrazeno". It lists only the columns of the entry:

- A column without a header is left out.
- A column whose header names the result of a check is left out: a word such as "stav", "kontrola", "chyba", "ověření", "status" or "check" ("Stav dokladu"). If the sheet gives that column a dropdown, it is the owner's choice and stays in the form.
- A new row leaves the left-out columns empty, so "Zopakovat" does not copy a check result such as "OK". "Upravit" never writes them.

Each field is as wide as the values its column holds in the sheet, its current value and its choices: a date or "PD" gets a short field, a note a long one. Free text gets at least a medium field, since it may grow. Code: [`fieldWidths.ts`](../app/src/fieldWidths.ts), [`isCheckHeader`](../packages/rules/src/columns.ts).

```mermaid
flowchart LR
    D[Druh dokladu] -->|Příjem / Výdaj / Závěrkový| T[Daňový / Nedaňový]
    T -->|PD, PN, VD, VN, VDZ| P[Popis transakce]
    I[Pohledávka / Závazek] --> S[Typ] & C[Odběratel / Dodavatel] & K[Druh]
```

Code: [`components/RowForm.vue`](../app/src/components/RowForm.vue), [`dependentFields.ts`](../packages/rules/src/dependentFields.ts).

### SCN-EDIT-ROW: Edit a row

```mermaid
flowchart TD
    open[Upravit] --> f[Read the row's formulas]
    f --> form[Form with the chain rebuilt from the row's values;<br/>formula cells read-only]
    form --> save[Uložit]
    save --> check{Row still as it was?}
    check -->|no: rows moved or someone edited| stop[Nothing written; reload asked]
    check -->|yes| write[Write only changed, non-formula cells] --> dd[Set the dependent dropdowns again]
```

A value the list no longer offers stays visible, marked as not in the list.

### SCN-REPEAT-ROW: Repeat a row a month later

"Zopakovat" on a row of "Příjmy a výdaje" or "Pohledávky a závazky" opens the add form ("Nový řádek podle řádku …") prefilled from that row, so a recurring receivable, liability, income or expense takes two clicks: check the amount, "Uložit". The form is the one of SCN-ADD-ROW, with the dropdown chain built from the copied values as when editing. It copies whatever columns the row has, so it needs no new sheet and no knowledge of the owner's layout:

| Cell | In the new row |
|---|---|
| A date ("Datum vzniku", "Splatnost", "Datum", any other) | One month later, in the same format ("15. 3. 2026" → "15. 4. 2026"); in a shorter month the last day (31. 1. → 28. 2.) |
| The paid column, found as the alerts find it ("Uhrazeno", "Datum úhrady", …) | Empty |
| "Částka inkasa / úhrady" and "Nedoplatek pohledávky / závazku" (SCN-PAY-FORM) | Empty: a copied amount paid would count towards the new row's payments |
| "Číslo dokladu" | Empty |
| A formula | Empty: the app never writes over a formula, as in editing |
| Anything else | Copied as it is |

Other sheets ("Další listy") have no "Zopakovat": the app knows nothing about their columns. Code: [`repeat.ts`](../packages/rules/src/repeat.ts), [`views/SheetListView.vue`](../app/src/views/SheetListView.vue).

### SCN-FORM-IN-VIEW: An opened form is in view

The forms of a row, a template and an alert open above their list, often far from the record whose menu opened them. When a form would start outside the upper half of the window, the page scrolls to it; the cursor goes to its first field as soon as the field can be used. Code: [`formInView.ts`](../app/src/formInView.ts).

### SCN-CONFIRM: Confirm a deletion

Every deletion (a row, a template, a list item, an alert, or several records at once) is confirmed in a dialog in the middle of the window, wherever the page is scrolled. The page behind it cannot be used meanwhile. "Zrušit" has the focus first, so Enter alone deletes nothing; Escape cancels, too, except while the deletion runs. Closed without deleting, it gives the focus back to the button that opened it. An error, also an expired sign-in (SCN-SESSION-EXPIRED), is shown in the dialog, where the deletion can be tried again; if the record changed meanwhile, the dialog closes and the page says so. Code: [`components/ConfirmDialog.vue`](../app/src/components/ConfirmDialog.vue).

### SCN-DELETE-ROW: Delete a row

"Smazat" asks for confirmation (SCN-CONFIRM), checks that the row still holds what was shown, then deletes the sheet row; the rows below move up. Undo is possible only through the spreadsheet's version history.

### SCN-ROW-MENU: The operations on a record in its menu

The operations on one record are not buttons in the record but items of a menu behind the button with three lines at its end ("Akce řádku 14", "Akce šablony …", "Akce položky …", "Akce upozornění …", "Akce návrhu …"), so a row stays narrow and the table shows more of its columns. The menu offers only what applies to that record:

| List | Items |
|---|---|
| "Příjmy a výdaje" | "Upravit", "Zopakovat", "Smazat" |
| "Pohledávky a závazky" | "Upravit", "Zopakovat", "Uhrazeno" (unpaid and partly paid items only), "Uložit jako šablonu", "Smazat" |
| "Další listy" | "Upravit", "Smazat" |
| "Opakované položky" | "Zapsat" (active templates only; the amount of a template without one is still typed in the row), "Upravit", "Smazat" |
| "Seznamy" (not for a list computed by formulas) | "Přejmenovat", "Smazat" |
| "Upozornění": saved alerts / proposals / rejected proposals | "Upravit", "Vypnout" or "Zapnout", "Smazat" / "Otevřít ve formuláři", "Zamítnout" / "Obnovit" |

The menu opens under its button (above it near the bottom of the window) and lies over the page, so a table that scrolls sideways or the sticky last column does not cut it off; it follows the button when the page scrolls. Choosing an item runs it and closes the menu; so do a click elsewhere, Escape (the focus returns to the button), Tab, or the button scrolling out of view. With the keyboard, Enter or Space opens it with the focus on the first item, and the arrow keys, Home and End move between the items. Code: [`components/RowMenu.vue`](../app/src/components/RowMenu.vue).

### SCN-BULK-DELETE: Delete selected records at once

Where records are deleted one by one, they can also be selected and deleted together: the rows of "Příjmy a výdaje", "Pohledávky a závazky" and "Další listy", the templates of "Opakované položky", and the items of a list in "Seznamy" (not of a list computed by formulas). The alerts have no selection: there are few of them, and deleting one only clears its flag on the template.

A checkbox beside a record's number (beside its name for templates) selects it; the one in the header selects the records of the page shown, or lets them go when they are all selected. While something is selected, a bar shows "Vybráno: n" with "Smazat vybrané (n)" and "Zrušit výběr" ("Opakované položky" also "Zapsat vybrané (n)", SCN-TEMPLATE-RECORD). A record a search or filter hides leaves the selection, so nothing unseen is deleted; loading the list again (also after any change) clears it, because row numbers may then name other records.

"Smazat vybrané" asks for confirmation, listing every selected record. Then, all or nothing: the owner chose the whole set, and deleting only part of it after the sheet changed underneath would be harder to understand and to undo than deleting nothing. Each list deletes in one request, so a failure cannot leave part of the selection deleted:

| List | Checked before deleting | Deleted |
|---|---|---|
| Records, "Další listy" | Every selected row still holds what was shown | The sheet rows, in one request from the bottom up; rows below move up. Otherwise nothing, the list is loaded again and says which rows changed ("Nic nebylo smazáno: v tabulce se mezitím změnily vybrané řádky (…)") |
| "Opakované položky" | Every selected row still holds the same template | The template rows, in one request. Otherwise nothing, as for one template |
| "Seznamy" | The list still holds what was shown, and at least one item is not selected ("Seznam musí mít aspoň jednu položku.") | The cells, in one request from the bottom up; cells below move up and the range shrinks |

Undo is possible only through the spreadsheet's version history. Code: [`selection.ts`](../app/src/selection.ts), [`components/SelectionBar.vue`](../app/src/components/SelectionBar.vue), the views of each list.

### SCN-OTHER-SHEETS: Any other sheet

"Další listy" offers every sheet that has no page of its own (all but "Příjmy a výdaje", "Pohledávky a závazky", "Opakované položky", "Seznamy" and "Upozornění"). The chosen sheet gets the same list as the records: pages, search, add, edit and delete with the same safeguards (formula cells read-only, a changed row is not overwritten, deletion after confirmation). The header row is guessed from the top 10 rows when the sheet is picked: the first row with at least two filled cells and at least half as many as the fullest of those rows, so a title above the table (as on "Zásoby a majetek", whose header is in row 2) is passed over; without such a row it is row 1. The owner can enter another. With the right header row a property column is found and the rows get their property's colour (SCN-PROPERTY-COLOUR): by its header, or, without such a header, by its values (on "Zásoby a majetek" the property is in "Název"). The app knows no rules for such a sheet: a column with a dropdown in the sheet (its own data validation) is offered as that dropdown, every other column as free text. Code: [`views/OtherSheetsView.vue`](../app/src/views/OtherSheetsView.vue), [`headerRow.ts`](../app/src/headerRow.ts).

## Recurring items

Templates of recurring receivables and liabilities in the sheet "Opakované položky", page "Opakované položky". A receivable's template also carries its overdue alert (SCN-ALERT-TEMPLATE).

Why templates, and not only "Zopakovat" (SCN-REPEAT-ROW), which copies whatever row the owner picks:

- **The payment side is not 1:1.** The receivable "Nájemné" of a tenant becomes the income "Příjem / PD / Nájemné" when the money arrives. Which document type, tax category and transaction type belong to an item cannot be inferred reliably from the records, so the owner confirms it once, on the template.
- **A receivable nobody entered looks overdue.** The overdue check cannot confirm a payment without the receivable's row (SCN-OVERDUE-CHECK). The daily recording writes fixed amounts in time (SCN-TEMPLATE-AUTO).
- **The income row is written when the money arrives** ("Uhrazeno"), not together with the receivable: income is taxable when it is received, so writing it ahead would put unpaid rent into the records.

The templates are an ordinary sheet of the spreadsheet, not the app's storage or Script Properties, so the owner sees and edits them, and every device and Apps Script read the same ones ([ADR-0001](adr/0001-public-repository-data-only-in-google-sheets.md)). The rules are pure functions in [`templates.ts`](../packages/rules/src/templates.ts), shared by the app and Apps Script, and ready for a bank import.

```mermaid
flowchart LR
    row[Row of Pohledávky a závazky] -->|Uložit jako šablonu| tpl[(Opakované položky)]
    add[Přidat šablonu] --> tpl
    tpl -->|Zapsat, Zapsat vybrané| item[New receivable or liability]
    tpl -->|daily ~06:00, Pevná částka| item
    item -->|Uhrazeno, when the money arrives| pay[Row of Příjmy a výdaje + paid column filled]
```

### SCN-ITEM-IDENTITY: Which rows are one item

A recurring item is identified by four values: "Pohledávka / Závazek", "Odběratel / Dodavatel", "Typ pohledávky / závazku" and "Týkající se těchto nemovitostí". So a tenant who rents two flats has two items, with their own templates and alerts, without made-up subtypes. The values are compared exactly, after collapsing spaces. An empty property is a value of its own: a template without properties matches only rows without them. The owner chose this over "an empty property matches anything": it is predictable, and one template can never claim the rows of several flats. A template saved before properties counted has none, so once its rows have properties the owner fills them in once.

This one rule decides:

- which template a row of "Pohledávky a závazky" belongs to, and whether a template's period is recorded (SCN-TEMPLATE-ORDER, SCN-TEMPLATE-AUTO),
- whether "Uložit jako šablonu" or the template form would make a second template of an item (SCN-TEMPLATE-SAVE),
- which rows an alert checks, which series are proposed and which item a rejection blocks (SCN-OVERDUE-CHECK, SCN-ALERT-PROPOSE, SCN-ALERT-REJECT); an alert has no item type, as it is always a receivable.

"Týkající se těchto nemovitostí" is optional in each of "Pohledávky a závazky", "Opakované položky" and "Upozornění": without it every row has no property, as before. A new "Opakované položky" has it after "Odběratel / Dodavatel", a new "Upozornění" at the end. An older sheet gets it at the end of its header row when a template or rejection with properties is saved. The template form offers the properties used in "Pohledávky a závazky" in a select box; the alert form offers them and takes free text. Messages name the properties after the type: "Šablona pro Nájemce A (Nájemné, Byt B) …", and so do the e-mails of SCN-OVERDUE-NOTIFY.

A template saved before the column existed has no properties. Once the owner fills the column in "Pohledávky a závazky", such a template no longer matches its rows until its properties are filled in too. Code: [`isSameItem`, `itemLabel`](../packages/rules/src/alerts.ts), [`isOccurrence`](../packages/rules/src/templates.ts).

### SCN-TEMPLATE-SAVE: Save a row as a template

"Uložit jako šablonu" on a row of "Pohledávky a závazky" opens the template form ("Nová šablona") prefilled from the row:

| Field | Prefilled with |
|---|---|
| Pohledávka / Závazek, type, counterparty, Týkající se těchto nemovitostí, kind, amount | The row's values |
| Opakování, Den splatnosti, Měsíc splatnosti | From the item's earlier rows when they repeat monthly, quarterly or yearly (one missing period tolerated, the most frequent due day of the last six); otherwise monthly, on the row's due day |
| Pevná částka | Ticked when the last three or more occurrences all had this amount |
| Název šablony | "Odběratel / Dodavatel \|\| Druh pohledávky / závazku" of the row, e.g. "Nájemce A \|\| Krátkodobá" |
| Poznámka | The row's "Poznámka", each month it names as a placeholder: "Za 2026-12" becomes "Za YYYY-MM", "12/2026" "MM/YYYY"; a whole date stays. An empty note becomes "Za YYYY-MM"; a note naming no month is kept |
| Den splatnosti je dnem | "měsíce předcházejícího měsíci, za nějž se platí" when the month the note names is the one after the row's due date (paid in advance); otherwise "měsíce, za nějž se platí" |
| Interní číslo dokladu | A number like `ABC-SPR-2026-004` as the pattern `ABC-SPR-YYYY-NNN` (see SCN-TEMPLATE-VALUES) |
| Druh dokladu, Daňový / Nedaňový, Popis transakce, Banka / Interní doklad / Pokladna | The row of "Příjmy a výdaje" with the same "Interní číslo dokladu" (the lowest one, if several), each where that row fills it in |
| Druh dokladu, otherwise | "Příjem" for a receivable, "Výdaj" for a liability |
| Daňový / Nedaňový, Popis transakce, otherwise | The first tax category of that document type whose list of transaction types holds the row's type ("Nájemné" → PD / Nájemné); empty otherwise |

The form chooses from select boxes, because a mistyped counterparty or type made a template that matched none of its rows (SCN-ITEM-IDENTITY):

| Field | Choices |
|---|---|
| Typ pohledávky / závazku, Odběratel / Dodavatel, Druh pohledávky / závazku | The spreadsheet's list for the chosen "Pohledávka / Závazek" |
| Týkající se těchto nemovitostí | The properties used in "Pohledávky a závazky" |
| Den splatnosti | 1–31 |
| Daňový / Nedaňový | The list for the chosen "Druh dokladu" |

A saved or prefilled value that its list does not hold stays chosen, shown as "… (není v seznamu)", so opening and saving a template does not change it; the checks below still apply. "Popis transakce" takes free text with the list as suggestions. It checks that:

- the type, counterparty, subtype and document type are filled in,
- the due day is 1–31 and the due month 1–12,
- a fixed amount has an amount,
- the tax category fits the document type.

A second template for the same item ([SCN-ITEM-IDENTITY](#scn-item-identity-which-rows-are-one-item)) is refused. If the item has a template already, the button says so instead of opening the form. The first template creates the sheet "Opakované položky" with its header row. Values go under their headers, wherever the owner moved the columns.

A receivable's template also holds its overdue alert ([SCN-ALERT-TEMPLATE](#scn-alert-template-the-alert-as-a-flag-on-a-receivables-template)); a template saved from a row has none decided yet, so it is proposed on the "Upozornění" page.

"Přidat šablonu", "Upravit" and "Smazat" on the templates page use the same form and checks. Editing and deleting happen only if the template's row still holds the same item. Code: [`templates.ts`](../packages/rules/src/templates.ts), [`components/TemplateForm.vue`](../app/src/components/TemplateForm.vue).

### SCN-TEMPLATE-VALUES: A template's name and the values of its rows

The template form also has:

| Field (column of "Opakované položky") | Use |
|---|---|
| Název šablony ("Název") | Shown in the list; without one, "Odběratel / Dodavatel \|\| Druh pohledávky / závazku" |
| Den splatnosti je dnem | "měsíce, za nějž se platí" (default) or "měsíce předcházejícího měsíci, za nějž se platí" |
| Interní číslo dokladu | A pattern such as `ABC-SPR-YYYY-NNN`: YYYY is the year the row arose, the "Datum vzniku" it is written with (the due date minus the usual lead; with no lead, or no such column, the due date), because a series is numbered by the year a document is made, not the year it is paid; NNN the highest number used in "Pohledávky a závazky" with the same rest, plus one. RRRR, which older templates may hold, works as YYYY, so they need no edit |
| Vystavil, Externí číslo dokladu, Variabilní symbol | Written as they are |
| Poznámka | YYYY and MM become the year and month paid for ("Za YYYY-MM" → "Za 2026-12"); RRRR works as YYYY |
| Banka / Interní doklad / Pokladna | The account of the payment; empty, the form offers the one of the item's last payment, and each "Uhrazeno" saves the one used |

"Zapsat" and the daily recording write these into the columns of the same name, if the sheet has them. A new "Opakované položky" has all the columns; an older one gets them at the end of its header row when a template needs them. "Uložit jako šablonu" takes the pattern `ABC-SPR-YYYY-NNN` from a number like `ABC-SPR-2026-004`, the note with its month as a placeholder (SCN-TEMPLATE-SAVE), "Vystavil", "Variabilní symbol" and an external number "neznámé" or "nepřiřazeno".

### SCN-TEMPLATE-ORDER: Templates in the order they are entered

"Opakované položky" lists the templates **most likely to be entered next first**:

```mermaid
flowchart TD
    t[Active template, today] --> p[Period containing today]
    p --> r{Row of this item with a due date<br/>in the period?}
    r -->|yes| n[Next period] --> r
    r -->|no| d["Expected entry = due date − usual lead<br/>(Datum vzniku → Splatnost, most frequent of the last 6)"]
    d --> s[Sort by expected entry, then due date, then counterparty]
```

Example: on the 12th, a liability usually entered on the 15th comes first. One usually entered on the 4th, already recorded this month, comes second, expected on the 4th of next month. An item expected earlier this month but still not entered comes before both: it is late.

How the expected date is found:

- A rent always entered on the 1st and due on the 15th is expected on the 1st.
- Without earlier rows, the due date is expected.
- A lead longer than one period (a mistyped year) is ignored.
- A row without a due date counts by its "Datum vzniku".

Switched-off templates come last, by counterparty. Each template shows:

- its amount ("proměnlivá" when empty),
- its repetition,
- the next expected date, with its due date and period,
- whether this period is recorded ("zapsáno za toto období" / "nezapsáno").

The list is short and ordered by relevance, so it is not paged. Code: [`orderTemplates`](../packages/rules/src/templates.ts), [`views/TemplatesView.vue`](../app/src/views/TemplatesView.vue).

### SCN-TEMPLATE-RECORD: Record a receivable or liability from its template

"Zapsat" writes the template's next period without a row into "Pohledávky a závazky":

| Column | Value |
|---|---|
| Pohledávka / Závazek, type, counterparty, kind, Týkající se těchto nemovitostí (if the sheet has the column) | The template's |
| Částka (the amount column the alerts find) | The template's amount, or the one typed next to "Zapsat" when the template has none |
| Splatnost | The period's due date (due day, in shorter months the last day) |
| Datum vzniku (a header with "vznik", or the first other "Datum…") | The expected entry date |
| Everything else, including the paid column | Empty |

Dates are written as if typed, as "10.05.2026" (DD.MM.YYYY), so the sheet stores a date and shows it as the owner's rows do. ISO text ("2026-05-10") would also be read as a date, but the cell would show it as "2026-05-10". The daily recording (SCN-TEMPLATE-AUTO) writes dates as date values instead.

The new row gets the dependent dropdowns, as an added row does. The sheet is read again first, and a period recorded meanwhile is skipped ("Nic nezapsáno: …").

"Zapsat vybrané (n)" in the selection bar (SCN-BULK-DELETE) does this for every selected template, n being the selected active ones: switched-off templates cannot be recorded, as their menu has no "Zapsat". Each gets its next period without a row, whichever month it falls in: the owner chose the templates, so the page does not guess which ones are due. Templates without an amount are skipped unless one was typed next to them, and the page names them ("Bez částky, nezapsáno: …"). It asks no confirmation, as "Zapsat" does not: a wrong row is deleted like any other. Recording loads the list again, which clears the selection. Code: [`itemRowValues`](../packages/rules/src/templates.ts), [`templates/templatesData.ts`](../app/src/templates/templatesData.ts).

### SCN-TEMPLATE-PAID: Mark a receivable or liability as paid

"Uhrazeno" is offered on every row of "Pohledávky a závazky" whose paid column is empty or says no, and on every partly paid row. It opens the add form of "Příjmy a výdaje" ("Úhrada řádku …") as in SCN-PAY-FORM.

A payment writes its date into the paid column even when it covers only a part, so a row whose paid column says paid is settled only if nothing demonstrably remains:

| The row has | What remains |
|---|---|
| The column "Částka inkasa / úhrady", but the cell is empty | Nothing: the owner marked the row by hand. A shortfall is ignored, as it may be a formula showing the full amount |
| A number in "Nedoplatek pohledávky / závazku" | That number |
| Otherwise, numbers in both the amount and "Částka inkasa / úhrady" | Their difference |
| None of these | Nothing: the paid column alone decides |

Only a remainder above 0, rounded to cents, makes the row partly paid; an overpaid row is settled. The app and the overdue check (SCN-OVERDUE-CHECK) share this rule. Code: [`readPaidState`](../packages/rules/src/alerts.ts).

### SCN-PAY-FORM: What the payment form holds

- today's date in "Datum", as "03.05.2026" (DD.MM.YYYY, as SCN-TEMPLATE-RECORD writes dates),
- the document type, tax category and transaction type from the item's template, or guessed as in SCN-TEMPLATE-SAVE without one,
- the item's "Poznámka" and "Týkající se těchto nemovitostí",
- "Banka / Interní doklad / Pokladna" from the template, or from the item's last payment (found by its document numbers),
- the item's amount, or what remains of a partly paid item, in the one amount field of the tax category: "Zdanitelná částka" or "Nezdanitelná částka" of the income (PD, PN) or expense (VD, VN; VDZ is taxable) columns. It moves when the category changes. The other amount fields and both "Dohromady" are not shown; the "Dohromady" of that side gets the same amount. A sheet with a single "Částka" column gets it there,
- the item's "Interní číslo dokladu", written without a field.

The form is the one of SCN-ADD-ROW, with its dropdown chain. After "Uložit", the item's row gets:

- the date from the form's "Datum" in its paid column,
- the amount saved in the form (the amount fields, not "Dohromady") in "Částka inkasa / úhrady", added to what the cell already holds, for an item paid in parts,
- the item's amount less that in "Nedoplatek pohledávky / závazku" (0 when paid in full); a further payment lowers what remained.

If something remains, the message says how much ("… na řádku … zbývá uhradit …") instead of calling the row paid, and "Uhrazeno" stays in its menu for the rest.

The two amount columns are optional and found by header text (an amount header with "inkas" or "úhrad", and "nedoplat"); they are never taken for the item's amount or paid column. "Datum inkasa / úhrady" is no amount: it is the paid column. A formula cell among them is left alone. This happens only if the row still holds what was shown. Otherwise the income row is kept, and the owner is told to add the payment to the item by hand, not to enter it again. The same message comes when an error stops the app between the two writes. "Zrušit" writes nothing. Code: [`paymentRowValues`, `paidRowCells`](../packages/rules/src/templates.ts), [`records/payment.ts`](../app/src/records/payment.ts).

### SCN-TEMPLATE-AUTO: Daily recording of fixed amounts

```mermaid
sequenceDiagram
    participant T as Daily trigger ~06:00
    participant S as Apps Script
    participant Sh as Spreadsheet
    T->>S: recordRecurringItems
    S->>Sh: read "Opakované položky", "Pohledávky a závazky"
    loop active templates with "Pevná částka" and an amount
        loop the current period and up to two ahead, while their entry date has come
            alt the period has no row
                S->>Sh: append the row (as SCN-TEMPLATE-RECORD), set its dropdowns
            end
        end
    end
```

It runs before the overdue check, so a fixed rent is recorded before its deadline is judged. It sets the dependent dropdowns itself, because rows written by a script trigger no onEdit (SCN-ONEDIT). It writes only templates with "Pevná částka": a varying amount (energy bills) would be written wrong or empty, so those stay one click in the app (SCN-TEMPLATE-RECORD). Without the sheet "Opakované položky" it does nothing; with a missing sheet or missing columns it stops and tells the owner (SCN-PUSH), because a rent that silently stops being recorded soon looks overdue. An item that fails does not keep the others from being recorded; the owner is told which one and why. What it wrote it only logs. Code: [`apps-script/recurring-items.js`](../apps-script/recurring-items.js), [`dueForAutoRecording`](../packages/rules/src/templates.ts).

## Tax overview

The page "Daňový přehled" sums the rows of "Příjmy a výdaje", and the depreciation of "Zásoby a majetek" (SCN-TAX-DEPRECIATION), for one year. It only reads, fresh each time: no summary sheet, no formulas, no cached totals, because the spreadsheet is the only store of the data ([ADR-0001](adr/0001-public-repository-data-only-in-google-sheets.md)). So the overview always matches the sheet: correcting a row and pressing "Načíst znovu" is enough. The sums are pure functions in `packages/rules`, so Apps Script could use them later. It is a guide for the tax return, not tax advice: the page says it does not replace the tax return or a tax adviser, and it does not take into account other income, deductions or the other conditions of the flat rate. Code: [`taxOverview.ts`](../packages/rules/src/taxOverview.ts), [`views/TaxOverviewView.vue`](../app/src/views/TaxOverviewView.vue).

```mermaid
flowchart LR
    rows[Rows of Příjmy a výdaje] --> read{Date, Daňový / Nedaňový<br/>and amount readable?}
    assets[Odpisy rows of Zásoby a majetek] --> readA{Date and Peněžní suma readable?}
    read -->|no| skip[Nezapočtené řádky: row and reason]
    readA -->|no| skip
    read -->|yes| year[Year of the date] --> sum[Totals per property and category]
    readA -->|yes, Odpisy as VDZ,<br/>not claimable as VN| year
    sum --> total[Celkem] --> cmp[PD − VD − VDZ against PD − 30 %]
```

### SCN-TAX-OVERVIEW: Annual totals per property

The year is picked from the years that have rows, the newest first. Each row counts in the year of its date, under its property and its tax category:

| "Daňový / Nedaňový" | Column |
|---|---|
| PD | Daňové příjmy |
| PN | Nedaňové příjmy |
| VD | Daňové výdaje |
| VDZ | Závěrkové výdaje (depreciation, accruals: tax expenses that only count with the actual expenses) |
| VN | Nedaňové výdaje |

"Výsledek" is PD − VD − VDZ, the tax base with the actual expenses. "Celkem" sums every property.

The columns are found by header text, as elsewhere: the date is "Datum" or the first header starting with "Datum" (as "Uhrazeno" writes it), the property the first header with "nemovit" or "nehnuteľ" ("Nemovitost", "Týkající se těchto nemovitostí"). Without a property column every row is in one total, and the page says so; rows with an empty property are listed as "Bez nemovitosti". A cell naming several properties is its own group: the app does not split amounts between properties. Splitting them would need the shares from the owner (a column with shares, or one row per property).

The amount is in one of two layouts:

- **One amount column**: the first header with "částka", "suma" or "Kč" ("Částka" in the demo), for every row.
- **Income and expense groups**: a row above the header row labels the amount columns "Příjem" and "Výdaj" (merged cells: a label holds up to the next non-empty cell), each group with "Zdanitelná částka", "Nezdanitelná částka" and "Dohromady". PD and PN rows read the "Příjem" group, VD, VN and VDZ rows the "Výdaj" group. In the group the first non-zero amount counts: "Dohromady", then the amount matching the category ("Nezdanitelná částka" for PN and VN, "Zdanitelná částka" for the others), then the other one. An amount header with "příjem" or "výdaj" in its own text ("Částka příjmu") needs no label above it. The labels may be in any row above the header, not only the one directly above: on the owner's sheet they are in row 1, and row 2 holds the sums of the groups. A column takes its group from the nearest row upwards that labels it; numbers, empty cells, other texts ("Základ daně", "Kontrola") and a title naming both ("Příjmy a výdaje") label nothing.

Expenses may be written positive or negative: when most expense amounts are negative, all expense amounts are turned around, so an expense (depreciation too) always adds to the expenses and a refund written the other way takes from them. Without the date or "Daňový / Nedaňový" column, without an amount column, or with repeated amount headers but no "Příjem" / "Výdaj" labels, the page names the missing ones.

Empty rows are ignored, also rows where formulas show only zeros. A row that cannot be counted is listed under "Nezapočtené řádky" with its number and reason instead of being guessed: no date (listed in every year), no amount or one that is not a number, no or an unknown tax category.

### SCN-TAX-DEPRECIATION: Depreciation from "Zásoby a majetek"

The owner keeps depreciation on the sheet "Zásoby a majetek", which the overview reads too. Its header row is the first of the top 10 rows with "Peněžní suma" or "Druh"; in it the columns are found by text: "Druh", the amount "Peněžní suma" (or another amount header), the date and the property as on "Příjmy a výdaje". Only two values of "Druh" count, in the year of the row's date:

| "Druh" | Column | Lowers the tax base |
|---|---|---|
| Odpisy | Závěrkové výdaje (VDZ) | yes, with the actual expenses |
| Odpisy, které není možné uplatnit | Nedaňové výdaje (VN) | no |

Other kinds ("Pořízení", stock) are no expense of the year and are left out without a note. The amounts are written negative; when most of them are, all are turned around, as for expenses on "Příjmy a výdaje". A depreciation row without a date or amount is listed under "Nezapočtené řádky" as "Zásoby a majetek, řádek …".

**Both sheets count, nothing is deduplicated.** VDZ rows of "Příjmy a výdaje" and "Odpisy" of "Zásoby a majetek" are added together; the app does not try to match them, because a match by amount, date and property would be a guess that could drop a real expense. The owner keeps each depreciation in one place. To make a duplicate easy to see, the page shows a table "Odpisy podle listů" whenever the year has depreciation from "Zásoby a majetek": per property, VDZ from "Příjmy a výdaje", "Odpisy" from "Zásoby a majetek", and the depreciation that cannot be claimed. The same amount in the first two columns is a depreciation recorded twice.

Without the sheet "Zásoby a majetek", or without its date, amount or "Druh" column, the overview works from "Příjmy a výdaje" alone and says so ("Tabulka nemá list „Zásoby a majetek“…", "List „Zásoby a majetek“ nemá tyto sloupce: …"). Without its property column its depreciation is under "Bez nemovitosti", and the page says so.

### SCN-TAX-FLAT-RATE: Actual expenses or the 30 % flat rate

Rental income may be reduced by 30 % instead of the actual expenses, at most by 600 000 Kč (§ 9 (4) of the Czech income tax act). The choice applies to all rental income of the year, so the page compares the totals of all properties, not each property:

| | Skutečné výdaje | Paušál 30 % |
|---|---|---|
| Daňové příjmy | PD | PD |
| Výdaje | VD + VDZ | 30 % of PD, at most 600 000 |
| Základ daně | PD − VD − VDZ | PD − paušál |

The lower tax base wins: "Výhodnější jsou skutečné výdaje…" or "Výhodnější je paušál 30 %…", with the difference in Kč, or "Obě možnosti dávají stejný základ daně." The page says when the cap applied, and that a year without taxable income gives no flat rate. With the flat rate, depreciation and other actual expenses cannot be claimed, which is why VDZ counts only on the actual side. The rate and the cap are constants in the rules (`FLAT_RATE_RENTAL` in [`taxOverview.ts`](../packages/rules/src/taxOverview.ts)): a change in the law is a change there. Slovak rental income has no such flat rate; Slovak tax records would need a rule per country.

## Lists

### SCN-LISTS-EDIT: Edit the dropdown lists

"Seznamy" holds the values of every dropdown, each list as a single-column named range (`bereich__…`). The "Seznamy" page lets the owner pick a list and add, rename or delete its items, a page at a time.

```mermaid
flowchart TD
    pick[Pick a list] --> op{Change}
    op -->|add| check1{Empty, or already in the list?<br/>ignoring case}
    check1 -->|yes| refuse[Refused, says why]
    check1 -->|no| room{Empty cell left<br/>inside the range?}
    room -->|yes| fill[Write the list back sorted]
    room -->|no| grow[Insert one cell below the range,<br/>in its column only; extend the range] --> fill
    op -->|rename| check1
    op -->|delete| last{Last item?}
    last -->|yes| keep[Refused: a list keeps one item]
    last -->|no| del[Delete the cell, cells below move up,<br/>the range shrinks]
    fill & grow & del --> same{List still as shown?}
    same -->|no| conflict[Nothing written; reload asked]
```

Only the cells of the chosen range change; the other lists, even in the same rows, stay where they are, and every dropdown that points at the range offers the new values at once. Adding and renaming keep the list sorted (SCN-LISTS-SORTED). Items are stored as text. Renaming or deleting an item does not change rows that use it; the validation of the records then marks them. Several items can be deleted at once (SCN-BULK-DELETE). Code: [`views/ListsView.vue`](../app/src/views/ListsView.vue), rules in [`lists.ts`](../packages/rules/src/lists.ts).

### SCN-LISTS-SORTED: Lists in alphabetical order

Every list in "Seznamy" is in ascending alphabetical order, so every dropdown that uses it is too, and an item is found without reading the whole list. The order is Czech: case is ignored, "č" comes after "c" and "ch" after "h", and numbers count by value ("Byt 2" before "Byt 10").

Adding or renaming an item writes the whole list back into its range in that order: the items from the range's first cell, the empty cells after them. So an added "Kauce" lands before "Nájemné", and a list typed unsorted into the sheet is sorted with the next change from the app. The range grows only when no empty cell is left in it. Deleting keeps the order. Edits typed straight into "Seznamy" are not sorted until then. A list whose cells hold formulas (e.g. `=CONCAT(B2; " – "; C2)`, a type and a name joined) is only shown, with "Tento seznam počítají vzorce v listu „Seznamy“…": writing it would replace the formulas with text, so the owner sorts and edits its source columns in the sheet. The demo spreadsheet's lists are sorted. Code: [`sortListItems`](../packages/rules/src/lists.ts), [`views/ListsView.vue`](../app/src/views/ListsView.vue).

### SCN-ONEDIT: Dependent dropdowns when editing the sheet

When the owner edits the spreadsheet directly, Apps Script keeps the chain consistent: changing a type column clears the dependent cells and gives them the right list (the transaction type is blocked until a tax category is chosen). Only single-cell edits below the header row of the two sheets count. Code: [`apps-script/`](../apps-script/), using the same rules as the app.

## Overdue receivables

The owner learns by e-mail (or a push, SCN-PUSH) when a recurring receivable is overdue, with a reminder to the tenant prepared as a draft. How it is built, and why:

- **The daily check runs in Apps Script**, bound to the spreadsheet, under the owner's account: the app has no server ([ADR-0003](adr/0003-github-pages-and-google-sign-in-without-server.md)), so anything scheduled runs there. The rules (recurrence, overdue check, e-mail texts) are in `packages/rules`, shared with the app.
- **The app proposes, the owner confirms.** The amount, due day and repetition of each receivable are in the records already, so they are inferred and shown for the owner to check, not typed in from scratch.
- **Nothing reaches a tenant without the owner.** The reminder is only a Gmail draft: a wrong alert (a payment that arrived but is not marked as paid yet) would otherwise go to the tenant.
- **Least privilege.** `appsscript.json` lists its scopes: `spreadsheets.currentonly` (the bound spreadsheet, not all of the owner's), `script.send_mail` (the owner's alerts), `gmail.compose` (drafts through the Gmail API advanced service; `GmailApp` would need the whole mailbox), `script.scriptapp` (the daily trigger) and `userinfo.email` (the owner's address).
- **Overdue is judged from the spreadsheet only.** A payment that arrived but is not marked as paid, or a receivable that is not recorded, triggers an alert. Only the latest period whose deadline has passed is checked: if the trigger did not run for longer than a whole period, the older periods are not alerted.

The overdue alert is a flag on the template of a recurring receivable in "Opakované položky". An item (tenant, receivable type and properties, [SCN-ITEM-IDENTITY](#scn-item-identity-which-rows-are-one-item)) is in one of these states:

| State | What it is | Where it is | Shown under |
|---|---|---|---|
| Pending | A proposal not decided yet | Computed in the browser | "Návrhy" |
| Approved, on | The alert the daily check watches | The receivable template, "Upozornit" "ano" | "Uložená upozornění" |
| Approved, off | An alert the owner switched off | The receivable template, "Upozornit" "ne" | "Uložená upozornění", "vypnuto" |
| Rejected | A proposal the owner dismissed | A row of "Upozornění", "Stav" "zamítnuto" | "Zamítnuté návrhy" |
| Waiting for the migration | A definition from before alerts moved onto templates (December 2026) | A row of "Upozornění" without "Stav" "zamítnuto" | "Upozornění k převodu do šablon" |

```mermaid
stateDiagram-v2
    [*] --> Pending: proposed (template without a decision, or analysis)
    Pending --> On: Uložit vybrané / form (flags or creates the template)
    Pending --> Rejected: Zamítnout
    Rejected --> Pending: Obnovit (row deleted)
    On --> Off: Vypnout
    Off --> On: Zapnout
    On --> Pending: Smazat (Upozornit cleared, template kept)
    Off --> Pending: Smazat
    Waiting --> On: Převést do šablon
    Waiting --> Off: Převést do šablon (Aktivní "ne")
```

### SCN-ALERT-TEMPLATE: The alert as a flag on a receivable's template

"Opakované položky" has four alert columns, found by header text:

| Column | Meaning |
|---|---|
| Upozornit | "ano": on; "ne": switched off; empty: not decided yet |
| E-mail dlužníka | The tenant's address for the reminder draft; empty: no draft. A column still headed "E-mail nájemce", its former name, is read the same |
| Tolerance (dny) | Grace days, 0–60; empty means 0, so the owner learns of a missed payment the day after (5 until December 2026). An alert turned on in the template form, or proposed, starts with 0 |
| Upozorněno za období | The period alerted last, as text ("2026-04", "2026-Q2", "2026") |

The alert's other values are the template's: tenant, receivable type, properties, amount (empty: the alert names no amount), repetition, due day and month, note. The template is the one description of a recurring item: when alerts had their own definitions in "Upozornění", a rent was described twice, and a new amount or due day in one was not seen by the other. The columns are optional, so templates made before them keep working without columns only alerts need: a sheet without them still has templates, and no alerts. A new sheet gets them in its header row; an older one gets the missing ones at the end of its header row as soon as a template with alert values is saved. A template without a decision leaves the alert cells empty.

**Only a receivable is alerted.** The daily check takes a template only when it is a "Pohledávka", "Aktivní" "ano" and "Upozornit" "ano". A switched-off template is a recurring item that ended, so its alert stops too. A liability is never alerted, even with "ano" typed into its cell: it is read and written without alert values. The template form shows the part "Upozornění na platbu po splatnosti" only for a receivable: "Upozornit, když platba nepřijde", and when ticked, "E-mail dlužníka", "Tolerance (dny)" and "Upozorněno za období", checked as in SCN-ALERT-ADD. Unticking a saved alert switches it off ("ne"); unticking an undecided one leaves it undecided. The templates page marks a template "upozornění zapnuto" or "upozornění vypnuto". Code: [`alertDefinitions`, `readTemplates`, `templateToSheetRow`](../packages/rules/src/templates.ts), [`components/TemplateForm.vue`](../app/src/components/TemplateForm.vue).

### SCN-ALERT-PROPOSE: Propose alerts for recurring receivables

The "Upozornění" page proposes from two sources:

1. **Receivable templates without a decision** ("Upozornit" empty, template active): their own values, marked "ze šablony" and pre-selected. The evidence counts the item's receivables.
2. **The analysis of "Pohledávky a závazky"** for items without any template, **only the owner's receivables** ("Pohledávka"); liabilities ("Závazek") never lead to a proposal, not even when their counterparty is a tenant:

```mermaid
flowchart TD
    all[Rows of Pohledávky a závazky] --> type{Pohledávka?}
    type -->|Závazek: the owner's liability| none[Never proposed]
    type -->|yes| rows[Receivables with a due date]
    rows --> group[Group by tenant, type and properties]
    group --> tpl{Item has a template?}
    tpl -->|yes| skip
    tpl -->|no| enough{At least 3 periods?}
    enough -->|no| skip[No proposal]
    enough -->|yes| regular{One per month, quarter or year?<br/>one gap tolerated}
    regular -->|no| skip
    regular -->|yes| propose["Proposal: amount and due day<br/>(most frequent of the last 6), due month,<br/>0 days' grace, evidence, confidence"]
```

**Every tenant with a receivable gets at least one proposal**: a counterparty with receivables but neither a template, nor a rejected proposal, nor a definition waiting for the migration, nor a recurring series gets a starting point, marked "návrh k doplnění", from its latest receivable (type, amount and due day). A tenant without any receivable gets no proposal; the owner can add one by hand. An item is proposed at most once, and never when it is approved, rejected ([SCN-ALERT-REJECT](#scn-alert-reject-reject-a-proposal-and-list-the-rejected-ones)) or waiting for the migration. Due date, amount and paid columns are found by header text; the owner can pick others. Each proposal has a field for the tenant's e-mail address, prefilled from a template of the same tenant, and can be opened in the full form. Code: [`proposeTemplateAlerts`](../packages/rules/src/templates.ts), [`proposeAlerts`](../packages/rules/src/alerts.ts), [`components/AlertProposals.vue`](../app/src/components/AlertProposals.vue).

### SCN-ALERT-SAVE: Save alerts

The owner edits and confirms proposals; they are checked (due day 1–31, due month 1–12, grace 0–60, amount a number, the e-mail address empty or an address). "Uložit vybrané" then, for each:

- **flags the item's receivable template**: "Upozornit" "ano", the address, the grace days, and the values edited in the proposal (amount, repetition, due day and month, note). A template whose amount is cleared loses "Pevná částka";
- or, **without a template, creates one**: "Pohledávka", the tenant, type and properties, the kind ("Druh pohledávky / závazku") of the item's latest receivable, the payment side guessed as in SCN-TEMPLATE-SAVE ("Příjem", the first tax category whose list holds the type), and **"Pevná částka" "ne"**, so the daily job does not start writing rows. The sheet "Opakované položky" is created if needed.

The proposals are saved one after another, and a template is written only if its row still holds the same item. If the row changed meanwhile, saving stops there: the proposals before it stay saved, the list is loaded again, and the page names the tenant and says how many were saved ("Uložená upozornění: 1 z 2"), also when it was none. The rest is proposed again with the values from the sheet.

Each value goes under its header, wherever the column is. For each saved alert the app shows the tenant's address (or that it is missing) and what the daily check would do today; a switched-off template says the check does not watch it. The saved alerts are paged like every list. The checks are shared with the alert form: [`parseDefinitionInput`](../packages/rules/src/alerts.ts); writing in [`alerts/alertsData.ts`](../app/src/alerts/alertsData.ts) (`saveAlert`).

### SCN-ALERT-ADD: Add an alert

"Přidat upozornění" opens a form with every field of the alert: on, tenant, the tenant's e-mail address (empty: no draft to the tenant), receivable type (offered from the spreadsheet's lists, free text allowed), amount, repetition, due day, due month (quarterly and yearly), grace days, "Upozorněno za období" and a note. The values are checked (numbers in range, an e-mail address that looks like one, the period written as `2026-04`, `2026-Q2` or `2026` to match the repetition). An item that already has an alert, waits for the migration, or is rejected is refused. Saving flags or creates the item's template as in SCN-ALERT-SAVE. Values are written as stored values, so Sheets cannot turn a period like "2026-04" into a date. Code: [`components/AlertForm.vue`](../app/src/components/AlertForm.vue).

### SCN-ALERT-EDIT: Edit an alert

"Upravit" on a saved alert opens the same form, prefilled, above the lists; the page scrolls to it and puts the cursor in its first text field (so does "Otevřít ve formuláři" on a proposal). Every field can be changed, including "Upozorněno za období" (clear it to be alerted again for that period). The template's row is rewritten column by column, so the owner may reorder the sheet's columns, and only if it still holds the same item. The template's amount, repetition, due day and note change with it: they are one description of the item.

### SCN-ALERT-MANAGE: Switch off or delete an alert

"Vypnout" / "Zapnout" sets "Upozornit" "ne" / "ano". "Smazat", after a confirmation saying the template stays, clears "Upozornit": the recurring item is still recorded, and the item is proposed again ("ze šablony"). Deleting the template on the templates page removes its alert too. Each only if the template's row still holds the same item.

### SCN-ALERT-REJECT: Reject a proposal and list the rejected ones

"Zamítnout" on a proposal stores it as a row of "Upozornění" with the proposal's values, "Aktivní" "ne" and "Stav" "zamítnuto", so it stays rejected after a reload and on other devices. "Upozornění" holds only these rows (and definitions waiting for the migration): a rejection is about an item that may have no template, so it does not live on a template. Stored on a template, a rejection would create a switched-off template for every rejected proposal, also for one-off "starting points" such as a deposit, and fill the templates page with items that do not recur. The sheet is created if needed; an older sheet without the column "Stav" gets it at the end of its header row, and so does "Týkající se těchto nemovitostí" when the proposal has properties. Without that column every row is a definition waiting for the migration. "Stav" is optional, unlike the other columns, so an older sheet is not stopped for a column that only marks rejections; "Aktivní" "ne" keeps an older Apps Script from checking the row.

A rejected item is never proposed again, also not from its template, and a tenant with a rejected item gets no starting point; the tenant's other recurring series are still proposed. The rejected proposals are listed under "Zamítnuté návrhy" on the same page, paged; "Obnovit" deletes the row (only if it is still the same item), and the item is proposed again. The form refuses to add a rejected item ("Návrh pro … je zamítnutý. Obnovte ho v části „Zamítnuté návrhy“."). The daily check never checks a rejected row. Code: [`proposeTemplateAlerts`](../packages/rules/src/templates.ts), [`readDefinitions`, `rejectionToSheetRow`](../packages/rules/src/alerts.ts).

### SCN-ALERT-MIGRATE: Move the old alert definitions onto templates

A spreadsheet from before alerts moved onto templates (December 2026) has its definitions in "Upozornění". The page lists them under "Upozornění k převodu do šablon"; they are neither saved alerts nor proposals, and the daily check reports them instead of checking them (SCN-OVERDUE-NOTIFY). "Převést do šablon (n)" does, for each:

```mermaid
flowchart TD
    d[Definition in Upozornění] --> t{Receivable template<br/>of the same tenant, type and properties?}
    t -->|no| new["New template from the definition<br/>(kind of the latest receivable, payment side guessed,<br/>Pevná částka ne)"]
    t -->|yes| keep["Template keeps its amount, repetition, due day and month;<br/>differences are named"]
    keep --> fill["Undecided alert takes Aktivní as Upozornit (ano / ne) and the grace days;<br/>empty address, alerted period and note are filled in"]
    new --> del
    fill --> del[Delete the definition's row,<br/>if it still holds the same item]
```

An existing template keeps its values because it is the newer description of the item. The migration runs in the app, not in Apps Script by itself, so the owner sees the created templates and the differences. The definition's row is deleted, not kept marked as migrated, so the item is not described twice again; the spreadsheet's version history can undo the migration. Until it is done, the daily check reports the old definitions instead of checking them: checking both would mean two sources and two code paths, and an old definition and a template of the same item could both alert. A missing piece is reported, never skipped silently. The owner's steps: [manual testing](manual-testing.md#migrating-the-alert-definitions).

An alerted period of another repetition than the template's is dropped. The alert columns are added to an older "Opakované položky" first. Rows are deleted from the bottom up; rejected proposals stay. The page then says "Převedeno do šablon: n." and, per definition, whether a template was created (check its kind and payment side) or flagged, and which values differed. If a row changed meanwhile, the migration stops and says so; the rest can be migrated after a reload. A sheet "Upozornění" that lacks a column (such as "E-mail dlužníka") is reported first, and "Doplnit chybějící sloupce" adds it, so its rows can be read. Code: [`migrateDefinition`](../packages/rules/src/templates.ts), `migrateDefinitions` in [`alerts/alertsData.ts`](../app/src/alerts/alertsData.ts).

### SCN-OVERDUE-CHECK: Decide whether a receivable is overdue

```mermaid
flowchart TD
    start[Active receivable template with Upozornit ano, today] --> latest[Latest period whose deadline<br/>= due date + grace days has passed]
    latest --> none{Such a period?}
    none -->|no| nd[Not due]
    none -->|yes| alerted{Already alerted<br/>for this period?}
    alerted -->|yes| skip[Nothing]
    alerted -->|no| rec{Tenant's receivable of this type and properties<br/>with a due date in the period}
    rec -->|all paid| ok[Paid]
    rec -->|one unpaid or partly paid, or none recorded| od[Overdue]
```

Looking at the latest passed deadline, not just the current month, means a deadline that falls into the next month (due on the 28th, 5 days' grace) is not missed. A payment date or "ano" in the paid column counts as paid, unless a part of the amount still remains (SCN-TEMPLATE-PAID): a partly paid receivable is overdue, and the page "Upozornění" says how much remains. The paid column is the first header with "uhrazen", "zaplacen", "úhrad", "platba" or "inkas" that is not an amount ("Uhrazeno", "Datum úhrady", "Datum inkasa / úhrady"); "Částka inkasa / úhrady" is the amount paid, never the paid column. Without a paid column every receivable would look unpaid. A fixed rent written by the daily recording ([SCN-TEMPLATE-AUTO](#scn-template-auto-daily-recording-of-fixed-amounts)) an hour earlier counts as recorded. Code: [`checkOverdue`](../packages/rules/src/alerts.ts), [`alertDefinitions`](../packages/rules/src/templates.ts).

### SCN-OVERDUE-NOTIFY: Daily overdue notifications and draft to the tenant

```mermaid
sequenceDiagram
    participant T as Daily trigger ~07:00
    participant S as Apps Script
    participant Sh as Spreadsheet
    participant N as Owner's channel (e-mail or push)
    participant G as Gmail
    T->>S: checkOverdueReceivables
    S->>Sh: read "Upozornění"
    opt definitions waiting for the migration
        S->>N: "Kontrola plateb po splatnosti neproběhla": names them, asks for "Převést do šablon"
    end
    S->>Sh: read "Opakované položky", "Pohledávky a závazky"
    loop each alerted receivable template that is overdue
        S->>N: alert (tenant, period, due date, days, row)
        S->>Sh: write the period to the template's "Upozorněno za období"
        alt the template's "E-mail dlužníka" is an e-mail address
            S->>G: create draft reminder (never sent)
            S->>N: notice with a link to the draft, or that it could not be made
        end
    end
    opt an item could not be checked
        S->>N: "Kontrola plateb po splatnosti proběhla jen zčásti": names it and the error
    end
```

The tenant's address comes from the template's column "E-mail dlužníka"; an empty or malformed one makes no draft, and the owner's alert names the sheet and column to fix ("v listu „Opakované položky“ ve sloupci „E-mail dlužníka“…"). For a partly paid receivable, the alert and the draft name what remains instead of the full amount. Partly paid or not, a period is alerted once: the period is written right after the alert, before the draft, so a failing Gmail does not repeat the alert every day. A draft that could not be made is not tried again; the owner is told to write to the tenant. An error in one item does not keep the others from being checked. Definitions left in "Upozornění" are not checked; the owner is told every day until they are migrated, and migrated templates are checked meanwhile. Without "Opakované položky", without any alert column, or without an alerted template, nothing is checked. If some alert columns exist but not all, or another sheet or column is missing, the owner is told why the check could not run. The alerted period is written as text: Sheets would turn "2026-04" into a date, the period would never match again, and the owner would be alerted every day. Code: [`apps-script/overdue-alerts.js`](../apps-script/overdue-alerts.js), texts in [`messages.ts`](../packages/rules/src/messages.ts).

### SCN-PUSH: Push notifications instead of or besides e-mail

Configured in Script Properties (`NOTIFY_CHANNELS`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, …). Pushes are Telegram messages from the owner's bot and by default contain no tenant names or amounts. Without a token or chat ID, or when a push fails, the owner gets an e-mail instead. Why Telegram and not ntfy, or a push to the app: [push notifications](push-notifications.md#why-telegram). `findTelegramChatId` finds the chat ID during setup. `sendTestNotification` checks the setup without an overdue payment. Step by step: [push notifications](push-notifications.md).
