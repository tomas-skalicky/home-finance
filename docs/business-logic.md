# Business logic

What home-finance does for the owner, scenario by scenario. Each scenario has an ID (`SCN-…`); tests that cover it say so in a `// covers:` comment, and the [test matrix](test-matrix.md) is generated from that. Sheet names, headers and named ranges are defined once in [`packages/rules/src/sheets.ts`](../packages/rules/src/sheets.ts).

```mermaid
flowchart LR
    subgraph access[Access]
        SI[Sign in] --> PK[Choose spreadsheet]
    end
    subgraph records[Records: Příjmy a výdaje, Pohledávky a závazky]
        LS[List and search] --> VD[Validation results]
        LS --> AD[Add] & ED[Edit] & DL[Delete]
    end
    subgraph alerts[Overdue receivables]
        PR[Propose: at least one per tenant] --> SV[Confirm and save]
        AA[Add with every field] --> SV
        SV --> MG[Edit every field, switch off, delete]
        SV --> CK[Daily check] --> NT[E-mail or push + draft to tenant]
    end
    access --> records & alerts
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

"Vytvořit demo tabulku" creates a spreadsheet with made-up data in the owner's Drive and selects it ([ADR-0001](adr/0001-public-repository-data-only-in-google-sheets.md)). It has every sheet, header and named range the rules use, "Seznamy" with tenants' e-mails in column K, and monthly rents (one unpaid) for trying the alerts. Code: [`demo/demoSpreadsheet.ts`](../app/src/demo/demoSpreadsheet.ts).

### SCN-LANGUAGE: Switch language

Czech or Slovak; the choice is remembered on the device. Both languages must have the same texts, which a test checks. Code: [`i18n/`](../app/src/i18n/).

### SCN-SESSION-EXPIRED: Expired sign-in

When Google rejects the token (HTTP 401), the app signs the owner out and says why, on whichever screen it happened.

## Records

### SCN-LIST: Browse and search a sheet

"Příjmy a výdaje" and "Pohledávky a závazky" are shown from their header row down, every column the sheet has, read fresh each time. Search matches any cell, ignoring case. Code: [`views/SheetListView.vue`](../app/src/views/SheetListView.vue).

### SCN-SHEET-STRUCTURE: Missing sheet or column

Columns are found by header text, not by letter, so columns can be moved or added. If a required sheet or header is missing, the app names it instead of guessing. Code: [`columns.ts`](../packages/rules/src/columns.ts).

### SCN-VALIDATE-DATA: Validation results

Every row is checked against the same rules the dropdowns enforce. Each list shows a summary ("Kontrola dat"), marks faulty rows with the reasons, and can show only those rows. Code: [`validation.ts`](../packages/rules/src/validation.ts).

| Problem | Example |
|---|---|
| A value its column does not allow, given the values before it | "VD" chosen, but the document type is "Příjem" |
| A missing choice | Tax category chosen, transaction type empty |
| A dependent value without the value it depends on | Tax category filled in, document type empty |
| Receivables: a due date that is not a date | "zítra" |
| Receivables: an amount that is not a number | "hodně" |

### SCN-ADD-ROW: Add a row

The first dropdown offers what the sheet's own validation allows. Each dependent dropdown stays locked until the one before it is chosen, then offers its named range; changing an earlier choice clears the later ones. Every offered dropdown is required. Values are written as if typed into the sheet, so dates and numbers are recognised. Rows written through the API do not trigger Apps Script, so the app sets the dependent dropdowns on the new row itself.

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

### SCN-DELETE-ROW: Delete a row

"Smazat" asks for confirmation, checks that the row still holds what was shown, then deletes the sheet row; the rows below move up. Undo is possible only through the spreadsheet's version history.

### SCN-ONEDIT: Dependent dropdowns when editing the sheet

When the owner edits the spreadsheet directly, Apps Script keeps the chain consistent: changing a type column clears the dependent cells and gives them the right list (the transaction type is blocked until a tax category is chosen). Only single-cell edits below the header row of the two sheets count. Code: [`apps-script/`](../apps-script/), using the same rules as the app.

## Overdue receivables

See [ADR-0006](adr/0006-overdue-receivable-alerts.md) and [ADR-0008](adr/0008-push-notifications-via-telegram-bot.md).

### SCN-ALERT-PROPOSE: Propose alerts for recurring receivables

The "Upozornění" view analyses "Pohledávky a závazky" in the browser:

```mermaid
flowchart TD
    rows[Receivables with a due date] --> group[Group by tenant and type]
    group --> enough{At least 3 periods?}
    enough -->|no| skip[No proposal]
    enough -->|yes| regular{One per month, quarter or year?<br/>one gap tolerated}
    regular -->|no| skip
    regular -->|yes| propose["Proposal: amount and due day<br/>(most frequent of the last 6), due month,<br/>5 days' grace, evidence, confidence"]
```

**Every tenant gets at least one proposal**: tenants from the named range of tenants (and anyone with receivables) who have neither a saved definition nor a recurring series get a starting point, marked "návrh k doplnění". It takes the type, amount and due day from the tenant's latest receivable, or, without any, the first receivable type and due day 15 with no amount. Due date, amount and paid columns are found by header text; the owner can pick others. Each proposal shows whether the tenant has an e-mail address in "Seznamy", column K, and can be opened in the full form.

### SCN-ALERT-SAVE: Save alert definitions

The owner edits and confirms proposals; they are checked (due day 1–31, due month 1–12, grace 0–60, amount a number) and saved as rows of the sheet "Upozornění", which is created if needed. For each saved definition the app shows what the daily check would do today.

### SCN-ALERT-ADD: Add an alert definition

"Přidat upozornění" opens a form with every field of the "Upozornění" row: active, tenant, receivable type (offered from the spreadsheet's lists, free text allowed), amount, repetition, due day, due month (quarterly and yearly), grace days, "Upozorněno za období" and a note. The values are checked (numbers in range, the period written as `2026-04`, `2026-Q2` or `2026` to match the repetition) and a second definition for the same tenant and type is refused. Definitions are written as stored values, so Sheets cannot turn a period like "2026-04" into a date. Code: [`components/AlertForm.vue`](../app/src/components/AlertForm.vue).

### SCN-ALERT-EDIT: Edit an alert definition

"Upravit" on a saved definition opens the same form, prefilled; every field can be changed, including "Upozorněno za období" (clear it to be alerted again for that period). The row is rewritten column by column, so the owner may reorder the sheet's columns, and only if it still holds the same definition.

### SCN-ALERT-MANAGE: Switch off or delete an alert

A saved definition can be switched off and on, or deleted after confirmation; only if its row is still the same definition.

### SCN-OVERDUE-CHECK: Decide whether a receivable is overdue

```mermaid
flowchart TD
    start[Active definition, today] --> latest[Latest period whose deadline<br/>= due date + grace days has passed]
    latest --> none{Such a period?}
    none -->|no| nd[Not due]
    none -->|yes| alerted{Already alerted<br/>for this period?}
    alerted -->|yes| skip[Nothing]
    alerted -->|no| rec{Tenant's receivable of this type<br/>with a due date in the period}
    rec -->|all paid| ok[Paid]
    rec -->|unpaid, or none recorded| od[Overdue]
```

Looking at the latest passed deadline, not just the current month, means a deadline that falls into the next month (due on the 28th, 5 days' grace) is not missed. A payment date or "ano" in the paid column counts as paid. Code: [`alerts.ts`](../packages/rules/src/alerts.ts).

### SCN-OVERDUE-NOTIFY: Daily overdue notifications and draft to the tenant

```mermaid
sequenceDiagram
    participant T as Daily trigger ~07:00
    participant S as Apps Script
    participant Sh as Spreadsheet
    participant N as Owner's channel (e-mail or push)
    participant G as Gmail
    T->>S: checkOverdueReceivables
    S->>Sh: read "Upozornění", "Pohledávky a závazky", "Seznamy"
    loop each active definition that is overdue
        S->>N: alert (tenant, period, due date, days, row)
        alt tenant has an e-mail in "Seznamy" K
            S->>G: create draft reminder (never sent)
            S->>N: notice with a link to the draft
        end
        S->>Sh: write the period to "Upozorněno za období"
    end
```

If a sheet or column is missing, the owner is told why the check could not run. The alerted period is written as text: Sheets would turn "2026-04" into a date, the period would never match again, and the owner would be alerted every day. Code: [`apps-script/overdue-alerts.js`](../apps-script/overdue-alerts.js), texts in [`messages.ts`](../packages/rules/src/messages.ts).

### SCN-PUSH: Push notifications instead of or besides e-mail

Configured in Script Properties (`NOTIFY_CHANNELS`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, …). Pushes are Telegram messages from the owner's bot and by default contain no tenant names or amounts. Without a token or chat ID, or when a push fails, the owner gets an e-mail instead ([ADR-0008](adr/0008-push-notifications-via-telegram-bot.md)). `findTelegramChatId` finds the chat ID during setup. `sendTestNotification` checks the setup without an overdue payment. Step by step: [push notifications](push-notifications.md).
