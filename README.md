# home-finance

An Android and web app for keeping tax records of rented properties (Czech, later Slovak) **alongside Google Sheets**. The sheets stay the only data store: the app reads and writes them directly and keeps no copy of any record.

> **Status:** early. The app (web on GitHub Pages, and a debug APK for Android) signs in to Google, selects or creates a demo spreadsheet, lists "Příjmy a výdaje" and "Pohledávky a závazky", adds rows with the same dependent dropdowns as the Apps Script, proposes alerts for recurring receivables, and sums each year per property with the comparison of actual expenses and the 30 % flat rate. Apps Script checks them daily and e-mails overdue payments, with a draft reminder to the tenant. UI in Czech and Slovak. Cross-checks with the personal accounting workbook and document numbering are not built yet.

Documentation: **[docs/](docs/README.md)** (architecture, business logic, test matrix, manual testing, workflows).

## Contents

| Path | What it is |
|---|---|
| [`app/`](app/) | The web app: Vue + TypeScript, built with Vite (see [ADR-0002](docs/adr/0002-react-typescript-capacitor.md) and [ADR-0004](docs/adr/0004-vue-instead-of-react.md)) |
| [`.github/workflows/pages.yml`](.github/workflows/pages.yml) | Builds the app on every pull request and deploys it to GitHub Pages from `main` (see [ADR-0003](docs/adr/0003-github-pages-and-google-sign-in-without-server.md)) |
| [`packages/rules/`](packages/rules/) | Rules shared by the app and Apps Script: sheet definitions, columns found by header text, dependent dropdowns. Pure TypeScript with unit tests |
| [`apps-script/`](apps-script/) | Apps Script bound to the tax-records spreadsheet: keeps dependent dropdowns consistent when a row's type changes. `generated-rules.js` is built from `packages/rules` |
| [`test/apps-script/`](test/apps-script/) | Tests that run the Apps Script files against fake Apps Script services |
| [`e2e/`](e2e/) | Playwright end-to-end tests of the web app against a fake Google (no real account) |
| [`docs/adr/`](docs/adr/) | Architecture Decision Records |
| [`docs/google-credentials.md`](docs/google-credentials.md) | Where the Google client ID, client secret, API key and project number are used: sequence diagram, setup checklist and troubleshooting |
| [`scripts/check-secrets.mjs`](scripts/check-secrets.mjs) | Blocks commits that contain real document IDs, secrets or personal data |
| [`scripts/check-staged.mjs`](scripts/check-staged.mjs) | Blocks commits whose staged files Prettier would reformat or ESLint reports |

## Decisions

- [ADR-0001](docs/adr/0001-public-repository-data-only-in-google-sheets.md): public repository, data only in Google Sheets
- [ADR-0002](docs/adr/0002-react-typescript-capacitor.md): React + TypeScript + Capacitor (React superseded by ADR-0004)
- [ADR-0003](docs/adr/0003-github-pages-and-google-sign-in-without-server.md): GitHub Pages hosting and Google sign-in without a server
- [ADR-0004](docs/adr/0004-vue-instead-of-react.md): Vue instead of React
- [ADR-0005](docs/adr/0005-android-picks-spreadsheets-in-the-browser.md): the Android app picks spreadsheets in the phone's browser
- [ADR-0006](docs/adr/0006-overdue-receivable-alerts.md): alerts for overdue receivables
- [ADR-0007](docs/adr/0007-push-notifications-via-ntfy.md): push notifications through ntfy (superseded by ADR-0008)
- [ADR-0008](docs/adr/0008-push-notifications-via-telegram-bot.md): push notifications through a Telegram bot
- [ADR-0011](docs/adr/0011-linting-and-formatting.md): linting with ESLint, formatting with Prettier
- [ADR-0014](docs/adr/0014-overdue-alert-as-a-template-flag.md): the overdue alert is a flag on the template of a recurring receivable
- [ADR-0016](docs/adr/0016-annual-tax-overview.md): the annual tax overview is computed in the app, from "Příjmy a výdaje"

## Setup after cloning

1. **Turn on the commit checks** (secret scan, and Prettier and ESLint on the staged files), and let `git blame` skip the formatting-only commits listed in `.git-blame-ignore-revs`:

   ```bash
   git config core.hooksPath .githooks
   ```

   ```bash
   git config blame.ignoreRevsFile .git-blame-ignore-revs
   ```

2. **Create `.denylist`** in the repository root, with one real ID or personal string per line: spreadsheet IDs, the Apps Script Script ID, tenant names, street names, email addresses, account numbers. Matching ignores case and diacritics. Git ignores the file, and the pre-commit hook refuses to run without it.

3. **Use a GitHub noreply email address** for commits in this repository. The pre-commit hook enforces it, and the pre-push hook and CI check the whole history. Merge pull requests with a **merge commit** (preferred) or **"Rebase and merge"**; squash merging is turned off (see [ADR-0001](docs/adr/0001-public-repository-data-only-in-google-sheets.md)).

4. **Run the app locally** with exactly the Node.js version in [`.nvmrc`](.nvmrc); `npm install` refuses any other ([ADR-0009](docs/adr/0009-exact-version-pins.md)). With nvm:

   ```bash
   nvm install
   npm install
   cp app/.env.example app/.env
   npm run dev
   ```

   Then open `http://localhost:5173/home-finance/`. Fill in `app/.env` as described in [Google credentials](docs/google-credentials.md).

   **Editor:** `.editorconfig` sets UTF-8, LF, two spaces and 160 characters for any editor. In VS Code, install the recommended extensions when asked (Vue, ESLint, Prettier, EditorConfig; listed in `.vscode/extensions.json`). `.vscode/settings.json` formats with Prettier on save. See [ADR-0011](docs/adr/0011-linting-and-formatting.md).

5. **Android app (optional)** needs JDK 21 and the Android SDK (platform 36). Set `JAVA_HOME` and `ANDROID_HOME`, and set `VITE_WEB_APP_URL` in `app/.env` (see [ADR-0005](docs/adr/0005-android-picks-spreadsheets-in-the-browser.md)). Then:

   ```bash
   npm run build:android
   cd app/android && ./gradlew assembleDebug
   adb install -r app/build/outputs/apk/debug/app-debug.apk
   ```

   To test against the dev server on this computer, set `VITE_WEB_APP_URL=http://localhost:5173/home-finance/`, run `npm run dev`, and forward the port to the phone:

   ```bash
   adb reverse tcp:5173 tcp:5173
   ```

   The Google setup for Android (OAuth client with the signing key's SHA-1, API key referrer `https://localhost/*`) is in [Google credentials](docs/google-credentials.md).

6. **Apps Script (optional):** install [clasp](https://github.com/google/clasp), copy `.clasp.json.example` to `.clasp.json` and fill in your Script ID. `.clasp.json` is ignored by Git. After changing `packages/rules`, rebuild the bundle Apps Script uses, then push:

   ```bash
   npm run build:apps-script
   ```

   ```bash
   clasp push
   ```

   Then, once, in the Apps Script editor: run `installDailyOverdueCheck` and allow the access it asks for. It creates the daily check of overdue receivables ([ADR-0006](docs/adr/0006-overdue-receivable-alerts.md)).

7. **Checks:** `npm run format:check`, `npm run lint`, `npm run typecheck` and `npm test` (`npm run format` fixes the formatting; [ADR-0011](docs/adr/0011-linting-and-formatting.md)). End-to-end tests: `npm run e2e`. Locally they use the installed Google Chrome; otherwise run `npx playwright install chromium` first. CI runs all of them and fails if `apps-script/generated-rules.js` is out of date.

## Privacy

See [ADR-0001](docs/adr/0001-public-repository-data-only-in-google-sheets.md). In short: no document IDs and no personal data in any file or commit. Pre-commit, commit-message and pre-push hooks check every commit; GitHub Actions repeats the generic checks, checks every commit's email addresses and runs gitleaks over the full history.

## License

[MIT](LICENSE)
