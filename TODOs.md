Read those three sessions and gather TODOs.

Your 6 questions, repeated

1. Business logic you'd benefit from most

selection of sheet still fails
Bank statement import: for example, the Fio bank API or a CSV export. Incoming payments would be matched by variable symbol and amount, and receivables marked as paid automatically. This removes the main cause of false overdue alerts: payments that arrived but weren't marked.
Automatic monthly receivables: create the rows from the saved alert definitions, so a "not recorded" receivable can't happen.
Annual tax overview per property: totals of taxable and non-taxable income and expenses. It could also compare your actual expenses with the 30 % flat-rate deduction for rental income and show which is better.
Reminders: returning deposits, contract ends, and rent increases.
Receipts: link scanned receipts in Drive to their rows, in case of a tax audit.
The two items still waiting for your answers: document numbering, and the cross-check with your personal accounting workbook.

2. Speeding up development

A local "fake Google" mode (npm run dev:fake), reusing the fakes from the end-to-end tests: no sign-in and no real data, so changes can be tried instantly.
Component tests for the forms, faster than full end-to-end tests.
Smaller pull requests, merged automatically once their checks pass.

3. Developer experience

Linting and formatting: ESLint and Prettier are missing entirely, and are the biggest gap. They'd run on staged files at commit.
Editor setup: .editorconfig, .nvmrc pinning Node 22, recommended VS Code extensions, and a dev container.

4. More from automation

Branch protection on main, requiring the checks to pass before merging.
More security scanning: CodeQL code scanning, Dependabot alerts as a second opinion, and an OpenSSF Scorecard.
Signed APK releases built by CI from version tags, with versions and changelog generated from commit messages.
Apps Script deployed by CI with clasp. Weigh this against ADR-0001, since it means storing credentials in GitHub.
A nightly live smoke test with a dedicated test Google account.
Accessibility checks (axe) in the end-to-end tests, and code coverage shown in each CI run.

5. Fewer burned tokens

A CLAUDE.md with the project's conventions, commands and pointers into the docs, so each session doesn't have to rediscover them.
One session per pull request, instead of one very long chat like this one.
The fake-Google mode, instead of browser and phone checks driven by screenshots, which are expensive.
Quieter test output: npm run verify with compact test reporters.

6. What's missing compared to established projects

A LICENSE file (important for a public portfolio repository).
SECURITY.md (how to report vulnerabilities) and CONTRIBUTING.md.
Issue and PR templates, and a CODEOWNERS file.
Release versioning (the app is at 0.0.0) and a changelog.
README badges and screenshots, for the portfolio.
A real app icon: the APK uses Capacitor's default.
A privacy policy, which Google needs before the sign-in can leave "Testing".
Keystore management for signed release builds.
