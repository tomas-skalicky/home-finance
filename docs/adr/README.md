# Architecture Decision Records

| # | Decision | Status |
|---|---|---|
| [0001](0001-public-repository-data-only-in-google-sheets.md) | Public repository, data only in Google Sheets | Accepted; pasting IDs amended by 0003, filters on the device by 0022 |
| [0002](0002-react-typescript-capacitor.md) | React + TypeScript + Capacitor for the application | Accepted; React superseded by 0004 |
| [0003](0003-github-pages-and-google-sign-in-without-server.md) | GitHub Pages hosting and Google sign-in without a server | Accepted; Android picking amended by 0005 |
| [0004](0004-vue-instead-of-react.md) | Vue instead of React | Accepted |
| [0005](0005-android-picks-spreadsheets-in-the-browser.md) | The Android app picks spreadsheets in the phone's browser | Accepted |
| [0006](0006-overdue-receivable-alerts.md) | Alerts for overdue receivables | Accepted; notification channel amended by 0007 and 0008, tenants' addresses and proposals by 0010, rejected proposals by 0012, recorded receivables by 0013, alerts on templates by 0014 |
| [0007](0007-push-notifications-via-ntfy.md) | Push notifications through ntfy | Superseded by 0008 |
| [0008](0008-push-notifications-via-telegram-bot.md) | Push notifications through a Telegram bot | Accepted |
| [0009](0009-exact-version-pins.md) | Exact version pins for dependencies and Node.js | Accepted |
| [0010](0010-tenant-emails-in-alert-definitions.md) | Tenants' e-mail addresses in the alert definitions | Accepted; amended by 0013 and 0014 (the address is a template column), column renamed by 0021 |
| [0011](0011-linting-and-formatting.md) | Linting with ESLint, formatting with Prettier | Accepted |
| [0012](0012-rejected-alert-proposals.md) | Rejected alert proposals in the alert definitions sheet | Accepted; amended by 0014 ("Upozornění" keeps only rejections) |
| [0013](0013-templates-for-recurring-items.md) | Templates for recurring receivables and liabilities | Accepted; section 6 carried out by 0014, item identity amended by 0015, template form by 0020, template values and payment form by 0023 |
| [0014](0014-overdue-alert-as-a-template-flag.md) | The overdue alert is a flag on the template of a recurring receivable | Accepted; item identity amended by 0015, address column by 0021, empty grace days by 0025 |
| [0015](0015-properties-in-the-item-identity.md) | The properties an item concerns are part of its identity | Accepted; template form amended by 0020 (select boxes) |
| [0016](0016-annual-tax-overview.md) | The annual tax overview is computed in the app, from "Příjmy a výdaje" | Accepted; amount columns amended by 0017, depreciation from "Zásoby a majetek" added by 0018 |
| [0017](0017-tax-overview-split-amount-columns.md) | The tax overview reads income and expense amounts from their own column groups | Accepted; depreciation on another sheet amended by 0018, place of the group labels by 0019 |
| [0018](0018-tax-overview-depreciation-from-assets.md) | The tax overview also counts the depreciation of "Zásoby a majetek" | Accepted |
| [0019](0019-tax-overview-group-labels-in-any-row-above-the-header.md) | The tax overview finds the group labels in any row above the header row | Accepted |
| [0020](0020-sorted-lists-and-template-select-boxes.md) | Lists in "Seznamy" are kept sorted; the template form chooses from them | Accepted |
| [0021](0021-record-columns-and-debtor-email.md) | Lists show the columns of the records only; "E-mail dlužníka" | Accepted |
| [0022](0022-due-date-exceptions-and-remembered-filters.md) | Due date exceptions in a sheet; list filters remembered on the device | Accepted; date filter periods added by 0024 |
| [0023](0023-template-values-and-payment-form.md) | Templates carry the document values; the payment form is derived from the item | Accepted; placeholders amended by 0025 |
| [0024](0024-a-colour-per-property.md) | A colour per property, from all property texts; date filter periods | Accepted |
| [0025](0025-template-placeholders-and-no-default-grace.md) | YYYY as the year placeholder, the note's month as a placeholder, no default grace days | Accepted; year of the document number amended by 0026 |
| [0026](0026-document-number-year-of-entry.md) | The year in a template's document number is the year the row arose | Accepted |
| [0027](0027-row-menu-and-deleting-selected-records.md) | A record's operations in a menu; selected records deleted at once, all or nothing | Accepted |
