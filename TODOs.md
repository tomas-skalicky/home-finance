# TODOs

Ordered by added value, highest first. Checked against `main` on 2026-12-07 (after PR 19).

1. **Bank statement import** (business logic): for example, the Fio bank API or a CSV export. Incoming payments would be matched by variable symbol and amount, and receivables marked as paid automatically. This removes the main cause of false overdue alerts: payments that arrived but weren't marked.
2. **"Zopakovat" on a row** (business logic, the first step towards the templates for recurring items, ADR-0013): a button on each row of "Příjmy a výdaje" and "Pohledávky a závazky" opens the add form prefilled from that row. Every date column moves one month ahead ("Datum vzniku", "Splatnost", "Datum"); the paid column and "Číslo dokladu" are cleared; formula cells are skipped as in editing. Check the amount, "Uložit": a recurring receivable or liability in two clicks. It copies whatever columns the row has, so it needs no new sheet and no knowledge of the owner's layout.
3. **Annual tax overview per property** (business logic): totals of taxable and non-taxable income and expenses. It could also compare your actual expenses with the 30 % flat-rate deduction for rental income and show which is better.
4. **Document numbering, and the cross-check with your personal accounting workbook** (business logic): both still wait for your answers. The README lists them as not built.
5. **Privacy policy** (project): Google needs it before the sign-in can leave "Testing".
6. **Reminders** (business logic): returning deposits, contract ends, and rent increases.
7. **Signed APK releases built by CI from version tags** (automation), with versions and changelog generated from commit messages. Needs keystore management for signed release builds.
8. **Receipts** (business logic): link scanned receipts in Drive to their rows, in case of a tax audit.
9. **Instant fake-Google mode with hot reload** (`npm run dev:fake`, development speed). Today the fakes from the end-to-end tests only run as a production build: `npm run build:e2e -w app`, then `npm run preview:e2e -w app` (port 5174).
10. **Component tests for the forms** (development speed): faster than full end-to-end tests. Vitest covers only pure modules so far (pagination, i18n, demo spreadsheet); there is no `@vue/test-utils`.
11. **Accessibility checks (axe) in the end-to-end tests, and code coverage shown in each CI run** (automation).
12. **More security scanning** (automation): CodeQL code scanning, Dependabot alerts as a second opinion (alerts and Dependabot security updates are off; the `security-audit` workflow runs npm audit twice a day), and an OpenSSF Scorecard.
13. **Release versioning and a changelog** (project): the app is still at 0.0.0. Goes together with item 8.
14. **A real app icon** (project): the APK still uses Capacitor's default, and the web app has only `favicon.svg`.
15. **README badges and screenshots** (project), for the portfolio.
16. **SECURITY.md and CONTRIBUTING.md** (project): how to report vulnerabilities and how to contribute.
17. **A nightly live smoke test with a dedicated test Google account** (automation).
18. **Apps Script deployed by CI with clasp** (automation). Weigh this against ADR-0001, since it means storing credentials in GitHub.
19. **Issue and PR templates, and a CODEOWNERS file** (project): of little use while you are the only contributor.
20. **A dev container** (developer experience).
