# home-finance

An Android and web app for keeping tax records of rented properties (Czech, later Slovak) **alongside Google Sheets**. The sheets stay the only data store: the app reads and writes them directly and keeps no copy of any record.

> **Status:** early setup. The app is a skeleton that GitHub Pages deploys from `main`. It can sign in to Google, select a spreadsheet in Google Picker and read it; there are no real screens yet.

## Contents

| Path | What it is |
|---|---|
| [`app/`](app/) | The web app: Vue + TypeScript, built with Vite (see [ADR-0002](docs/adr/0002-react-typescript-capacitor.md) and [ADR-0004](docs/adr/0004-vue-instead-of-react.md)) |
| [`.github/workflows/pages.yml`](.github/workflows/pages.yml) | Builds the app on every pull request and deploys it to GitHub Pages from `main` (see [ADR-0003](docs/adr/0003-github-pages-and-google-sign-in-without-server.md)) |
| [`apps-script/`](apps-script/) | Apps Script bound to the tax-records spreadsheet: keeps dependent dropdowns consistent when a row's type changes |
| [`docs/adr/`](docs/adr/) | Architecture Decision Records |
| [`docs/google-credentials.md`](docs/google-credentials.md) | Where the Google client ID, client secret, API key and project number are used: sequence diagram and setup checklist |
| [`scripts/check-secrets.mjs`](scripts/check-secrets.mjs) | Blocks commits that contain real document IDs, secrets or personal data |

## Decisions

- [ADR-0001](docs/adr/0001-public-repository-data-only-in-google-sheets.md): public repository, data only in Google Sheets
- [ADR-0002](docs/adr/0002-react-typescript-capacitor.md): React + TypeScript + Capacitor (React superseded by ADR-0004)
- [ADR-0003](docs/adr/0003-github-pages-and-google-sign-in-without-server.md): GitHub Pages hosting and Google sign-in without a server
- [ADR-0004](docs/adr/0004-vue-instead-of-react.md): Vue instead of React

## Setup after cloning

1. **Turn on the commit checks:**

   ```bash
   git config core.hooksPath .githooks
   ```

2. **Create `.denylist`** in the repository root, with one real ID or personal string per line: spreadsheet IDs, the Apps Script Script ID, tenant names, street names, email addresses, account numbers. Matching ignores case and diacritics. Git ignores the file, and the pre-commit hook refuses to run without it.

3. **Use a GitHub noreply email address** for commits in this repository. The pre-commit hook enforces it, and the pre-push hook and CI check the whole history. Merge pull requests with a **merge commit** (preferred) or **"Rebase and merge"**; squash merging is turned off (see [ADR-0001](docs/adr/0001-public-repository-data-only-in-google-sheets.md)).

4. **Run the app locally** (Node.js 22.12 or newer):

   ```bash
   npm install
   cp app/.env.example app/.env
   npm run dev
   ```

   Then open `http://localhost:5173/home-finance/`. Fill in `app/.env` as described in [Google credentials](docs/google-credentials.md).

5. **Apps Script (optional):** install [clasp](https://github.com/google/clasp), copy `.clasp.json.example` to `.clasp.json` and fill in your Script ID. `.clasp.json` is ignored by Git.

## Privacy

See [ADR-0001](docs/adr/0001-public-repository-data-only-in-google-sheets.md). In short: no document IDs and no personal data in any file or commit. Pre-commit, commit-message and pre-push hooks check every commit; GitHub Actions repeats the generic checks, checks every commit's email addresses and runs gitleaks over the full history.
