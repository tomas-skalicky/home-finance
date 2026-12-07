# TODOs

Ordered by added value, highest first. Checked against `main` on 2026-12-07 (after PR 27: templates of recurring items with the overdue alert as their flag, ADR-0013 and ADR-0014).

1. **Bank statement import** (business logic): for example, the Fio bank API or a CSV export. Incoming payments would be matched by variable symbol and amount, and receivables marked as paid automatically. This removes the main cause of false overdue alerts: payments that arrived but weren't marked. The income row can take its document type, tax category and transaction type from the item's template, as "Uhrazeno" does (ADR-0013).
2. **Annual tax overview per property** (business logic): totals of taxable and non-taxable income and expenses. It could also compare your actual expenses with the 30 % flat-rate deduction for rental income and show which is better.
3. **Document numbering, and the cross-check with your personal accounting workbook** (business logic): both still wait for your answers. The README lists them as not built.
4. **Privacy policy** (project): Google needs it before the sign-in can leave "Testing".
5. **Reminders** (business logic): returning deposits, contract ends, and rent increases.
6. **Signed APK releases built by CI from version tags** (automation), with versions and changelog generated from commit messages. Needs keystore management for signed release builds.
7. **Receipts** (business logic): link scanned receipts in Drive to their rows, in case of a tax audit.
8. **Instant fake-Google mode with hot reload** (`npm run dev:fake`, development speed). Today the fakes from the end-to-end tests only run as a production build: `npm run build:e2e -w app`, then `npm run preview:e2e -w app` (port 5174).
9. **Component tests for the forms** (development speed): faster than full end-to-end tests. Vitest covers only pure modules so far (pagination, i18n, demo spreadsheet); there is no `@vue/test-utils`.
10. **Accessibility checks (axe) in the end-to-end tests, and code coverage shown in each CI run** (automation).
11. **More security scanning** (automation): CodeQL code scanning, Dependabot alerts as a second opinion (alerts and Dependabot security updates are off; the `security-audit` workflow runs npm audit twice a day), and an OpenSSF Scorecard.
12. **Release versioning and a changelog** (project): the app is still at 0.0.0. Goes together with item 6.
13. **A real app icon** (project): the APK still uses Capacitor's default, and the web app has only `favicon.svg`.
14. **README badges and screenshots** (project), for the portfolio.
15. **SECURITY.md and CONTRIBUTING.md** (project): how to report vulnerabilities and how to contribute.
16. **A nightly live smoke test with a dedicated test Google account** (automation).
17. **Apps Script deployed by CI with clasp** (automation). Weigh this against ADR-0001, since it means storing credentials in GitHub.
18. **Issue and PR templates, and a CODEOWNERS file** (project): of little use while you are the only contributor.
19. **A dev container** (developer experience).
