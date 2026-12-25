# Architecture

The parts of home-finance, where each runs, and how they talk to each other. The reasons behind each choice are in the [ADRs](adr/README.md).

## System context

The owner keeps the tax records in Google Sheets. The app and Apps Script both work on that spreadsheet; neither keeps a copy of any record ([ADR-0001](adr/0001-public-repository-data-only-in-google-sheets.md)). There is no server of our own ([ADR-0003](adr/0003-github-pages-and-google-sign-in-without-server.md)).

```mermaid
flowchart LR
    owner([Owner])
    tenant([Tenant])

    subgraph devices[Owner's devices]
        web["Web app<br/>(browser, GitHub Pages)"]
        apk["Android app<br/>(Capacitor APK)"]
        browser["Phone browser<br/>(picks spreadsheets for the app)"]
        tgapp[Telegram app]
    end

    subgraph google[Google]
        identity[Google sign-in]
        picker[Google Picker]
        sheets[(Spreadsheet<br/>Google Sheets)]
        script["Apps Script<br/>(bound to the spreadsheet)"]
        gmail[Gmail]
    end

    telegram[Telegram Bot API]

    owner --> web & apk
    owner -->|edits directly| sheets
    web & apk -->|token for drive.file| identity
    web & browser --> picker
    apk -->|opens| browser
    browser -->|spreadsheet ID| apk
    web & apk -->|Sheets API| sheets
    sheets -->|onEdit| script
    script -->|daily check| sheets
    script -->|alerts, draft notices| gmail
    script -->|push, optional| telegram --> tgapp
    gmail -->|owner sends the draft| tenant
```

## Building blocks

The repository is one npm workspace. The rules shared by the app and Apps Script exist once, in `packages/rules` ([ADR-0002](adr/0002-react-typescript-capacitor.md)).

```mermaid
flowchart TB
    subgraph repo[Repository]
        rules["packages/rules<br/>pure TypeScript: sheets, columns,<br/>dropdown chains, validation,<br/>recurrence, overdue, alert input,<br/>recurring-item templates and their alerts,<br/>annual tax overview, list items, message texts"]
        app["app/<br/>Vue 3 + TypeScript, Vite<br/>views, session, Google calls"]
        android["app/android/<br/>Capacitor project"]
        bundle["apps-script/generated-rules.js<br/>(esbuild bundle, global HomeFinanceRules)"]
        gas["apps-script/*.js<br/>onEdit handlers, daily overdue check,<br/>daily recording of fixed amounts, notifier"]
        e2e["e2e/<br/>Playwright + fake Google"]
        harness["test/apps-script/<br/>Apps Script in a sandbox with fake services"]
    end
    rules -->|imported| app
    rules -->|npm run build:apps-script| bundle --> gas
    app -->|vite build --mode android, cap sync| android
    app -.tested by.-> e2e
    app -.component tests.-> app
    gas -.tested by.-> harness
    rules -.unit tests.-> rules
```

| Where | What lives there |
|---|---|
| [`packages/rules/src/`](../packages/rules/src/) | Sheet definitions ([`sheets.ts`](../packages/rules/src/sheets.ts)), finding columns by header ([`columns.ts`](../packages/rules/src/columns.ts)), dependent dropdowns ([`dependentFields.ts`](../packages/rules/src/dependentFields.ts)), row validation ([`validation.ts`](../packages/rules/src/validation.ts)), dates and amounts ([`dates.ts`](../packages/rules/src/dates.ts)), recurrence, overdue and alert input checks ([`alerts.ts`](../packages/rules/src/alerts.ts)), what needs attention ([`overview.ts`](../packages/rules/src/overview.ts)), list items ([`lists.ts`](../packages/rules/src/lists.ts)), repeating a row a month later ([`repeat.ts`](../packages/rules/src/repeat.ts)), the annual tax overview ([`taxOverview.ts`](../packages/rules/src/taxOverview.ts)), templates of recurring items, their order, the rows they write and their overdue alerts ([`templates.ts`](../packages/rules/src/templates.ts)), e-mail and push texts ([`messages.ts`](../packages/rules/src/messages.ts)) |
| [`app/src/session.ts`](../app/src/session.ts) | Sign-in state, selected spreadsheet, shared busy and error handling |
| [`app/src/google/`](../app/src/google/) | Sign-in (web and Android), Google Picker (web and Android), Sheets API calls, and what every place that writes rows shares ([`rows.ts`](../app/src/google/rows.ts)) |
| [`app/src/views/`](../app/src/views/) | The overview, and one page per sheet: the record lists with validation (also for any other sheet), the templates of "Opakované položky", the dropdown lists of "Seznamy", the alerts, the annual tax overview; settings |
| [`app/src/components/`](../app/src/components/) | The row form (add, edit, repeat and a payment's row), the template form, the alert form, the proposed alerts, the page controls, a record's menu, the bar of selected records, the confirmation of a deletion, the "pick for the app" page |
| [`app/src/records/`](../app/src/records/) | What is done with the records of a list: the payment of a receivable or liability, and deleting one or several |
| [`app/src/pagination.ts`](../app/src/pagination.ts) | Pages of every list: 10, 20, 50 or 100 rows, the last (newest) page first |
| [`app/src/selection.ts`](../app/src/selection.ts) | Records selected for deleting at once, let go when a filter hides them |
| [`app/src/templates/`](../app/src/templates/) | Reading and writing "Opakované položky" and the rows "Zapsat" adds |
| [`app/src/demo/`](../app/src/demo/) | The demo spreadsheet with made-up data |
| [`app/src/i18n/`](../app/src/i18n/) | Czech and Slovak texts |
| [`apps-script/`](../apps-script/) | onEdit router and handlers, daily overdue check with the notifier, daily recording of recurring items, `appsscript.json` with the scopes |
| [`scripts/`](../scripts/) | Secret scan, Apps Script bundle, dependency policy and automation, test matrix, `verify.sh` |
| [`.github/workflows/`](../.github/workflows/) | See [workflows](workflows.md) |

## Where things run and how they get there

```mermaid
flowchart LR
    dev[Developer] -->|git push / PR| gh[GitHub]
    gh -->|Pages workflow on main| pages[GitHub Pages<br/>web app]
    dev -->|npm run build:android<br/>gradlew assembleDebug| apkfile[APK] -->|adb install| phone[Android phone]
    dev -->|npm run build:apps-script<br/>clasp push| gas[Apps Script<br/>in the spreadsheet]
    gas -->|installDailyOverdueCheck| trigger[Daily trigger ~07:00]
    gas -->|installDailyRecurringItems| trigger2[Daily trigger ~06:00]
```

- **Web:** GitHub Actions builds and deploys every change on `main` ([workflows](workflows.md)).
- **Android:** built and installed by hand for now ([manual testing](manual-testing.md#android)).
- **Apps Script:** pushed by hand with clasp; the daily triggers are installed once.

## Pages and sheets

Every sheet of the spreadsheet can be read, added to, edited and deleted from in the app; each list shows the last page of 10 rows first, with 10, 20, 50 or 100 rows per page. The operations on a record are in a menu at its end, and selected records can be deleted at once.

| Page | Sheet | How it is edited |
|---|---|---|
| Přehled | "Příjmy a výdaje", "Pohledávky a závazky", "Opakované položky" (read only) | Not edited: receivables waiting for payment, items to record and the number of faulty rows, with links |
| Příjmy a výdaje, Pohledávky a závazky | The records | Rows, with the dependent dropdowns and the rule check; "Zopakovat" repeats a row a month later; on receivables and liabilities "Uhrazeno" writes the payment into "Příjmy a výdaje" and "Uložit jako šablonu" makes a template |
| Opakované položky | "Opakované položky" | Templates of recurring items, ordered by the next expected entry (not paged); "Zapsat" and "Zapsat vybrané" write their rows into "Pohledávky a závazky"; a receivable's template may carry its overdue alert |
| Upozornění | "Opakované položky" (alert columns), "Upozornění" | The alerts on receivable templates, with proposals and the daily check's status; rejected proposals and the migration of old definitions in "Upozornění" |
| Daňový přehled | "Příjmy a výdaje", "Zásoby a majetek" if present (read only) | Not edited: one year's totals per property and tax category, depreciation from both sheets, and the actual expenses compared with the 30 % flat rate |
| Seznamy | "Seznamy" | Items of each named range (`bereich__…`), kept in alphabetical order; only that range's cells change |
| Další listy | Any other sheet | Rows from a header row guessed from the top rows (a title above the table is passed over) or picked by the owner, with the sheet's own dropdowns, without rules |

## Data and state

| Data | Where it lives | Notes |
|---|---|---|
| All records | The spreadsheet | Read fresh on every screen; never cached |
| Templates of recurring items | Sheet "Opakované položky" in the same spreadsheet | Created by the app, read by the daily recording ([Recurring items](business-logic.md#recurring-items)) |
| Overdue alerts | Sheet "Opakované položky", columns "Upozornit", "E-mail dlužníka", "Tolerance (dny)", "Upozorněno za období" | A flag on a receivable's template; written by the app, read by the daily check, so a recurring item is described once ([SCN-ALERT-TEMPLATE](business-logic.md#scn-alert-template-the-alert-as-a-flag-on-a-receivables-template)) |
| Tenants' e-mail addresses | Sheet "Opakované položky", column "E-mail dlužníka" | One per receivable template ([SCN-ALERT-TEMPLATE](business-logic.md#scn-alert-template-the-alert-as-a-flag-on-a-receivables-template)) |
| Rejected alert proposals | Sheet "Upozornění", rows with "Stav" "zamítnuto" | Created by the app when the first proposal is rejected, so a rejection holds on every device ([SCN-ALERT-REJECT](business-logic.md#scn-alert-reject-reject-a-proposal-and-list-the-rejected-ones)) |
| Old alert definitions | Sheet "Upozornění", rows without "Stav" "zamítnuto" | Only in spreadsheets from before alerts moved onto templates; reported by the daily check until "Převést do šablon" moves them ([SCN-ALERT-MIGRATE](business-logic.md#scn-alert-migrate-move-the-old-alert-definitions-onto-templates)) |
| Dropdown lists | Sheet "Seznamy", one named range (`bereich__…`) per list | Edited by the app through the named ranges |
| Access token | App memory only | About 1 hour; no refresh token ([ADR-0003](adr/0003-github-pages-and-google-sign-in-without-server.md)) |
| Values typed into an open form | App memory only | Kept when the sign-in expires ([SCN-SESSION-EXPIRED](business-logic.md#scn-session-expired-expired-sign-in)) |
| Selected spreadsheet (ID, name), language | The device's local storage | |
| List filters, per spreadsheet and list | The device's local storage | May hold a value of a record that the owner typed or chose (e.g. a counterparty), never a row: the one exception to "no browser storage of records" of [ADR-0001](adr/0001-public-repository-data-only-in-google-sheets.md). Not shared between devices, nor in Android's backup (`allowBackup` is off) ([SCN-COLUMN-FILTER](business-logic.md#scn-column-filter-filter-by-columns)) |
| Telegram bot token and chat ID | Apps Script Script Properties | Never in the repository ([push notifications](push-notifications.md#why-telegram)) |
| Client ID, API key, project number | Build-time variables | Public by design ([Google credentials](google-credentials.md)) |

## Key decisions

| Decision | ADR |
|---|---|
| Public repository; data only in Google Sheets | [0001](adr/0001-public-repository-data-only-in-google-sheets.md) |
| TypeScript, Vite, Capacitor, shared rules | [0002](adr/0002-react-typescript-capacitor.md) |
| GitHub Pages, sign-in without a server, `drive.file` | [0003](adr/0003-github-pages-and-google-sign-in-without-server.md) |
| Vue instead of React | [0004](adr/0004-vue-instead-of-react.md) |
| Android picks spreadsheets in the phone's browser | [0005](adr/0005-android-picks-spreadsheets-in-the-browser.md) |
