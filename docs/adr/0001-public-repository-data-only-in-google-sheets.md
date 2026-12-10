# ADR-0001: Public repository, data only in Google Sheets

- **Status:** Accepted
- **Date:** 2026-12-02
- **Amended by:** [ADR-0003](0003-github-pages-and-google-sign-in-without-server.md): section 2, the spreadsheets are chosen only in Google Picker; pasting an ID is no longer possible with the `drive.file` scope. [ADR-0022](0022-due-date-exceptions-and-remembered-filters.md): section 1, the list filters are kept in the device's local storage (a filter may hold a value of a record, but no row)

## Context

The application helps keep tax records for rented properties (Czech now, Slovak later). The records live in Google Sheets, together with a personal accounting workbook that is used for cross-checks.

- The data is highly personal: tenant names, property addresses, amounts, bank details.
- The source code is public from the first commit. The repository doubles as a portfolio piece that shows hands-on work.
- The owner also edits the sheets directly, without the application.

## Decision

### 1. Google Sheets are the only data store

The application and the Apps Script code keep no copy of any record: no database, no cache on disk, no browser storage of records. Every screen reads the current data from the sheets, and every save writes straight to them.

### 2. No identifier of a real document is in the repository

No spreadsheet IDs, no Apps Script Script IDs, no Drive folder IDs, in any file or in any commit.

- **App:** the user selects the spreadsheets on first start in Google Picker. The IDs are stored only in that device's local settings.
- **Apps Script:** the IDs are stored in Script Properties, not in the code.
- **clasp:** `.clasp.json` contains the Script ID, so it is ignored by Git. A committed `.clasp.json.example` shows its shape.

### 3. No personal data is in the repository

No tenant names, addresses, account numbers or amounts from real records. Tests, fixtures and the demo use made-up data.

### 4. Enforcement before every commit and on every push

The pre-commit and commit-message hooks (local) and CI (GitHub) block a commit or push that contains:

| Check | Catches | Runs in |
|---|---|---|
| **Generic patterns** | Strings shaped like Google document IDs (mixed-case `[A-Za-z0-9_-]` tokens of 33+ characters starting with `1`) and common secret formats (via gitleaks) | pre-commit and CI |
| **Local denylist** | Every exact string listed in `.denylist`, a file that exists only on the owner's computer and is ignored by Git. It holds the real IDs and personal strings no pattern can recognise, such as tenant surnames, street names and account numbers. | pre-commit only, because CI cannot see the file |

Known safe strings that match a generic pattern (for example the ID of the public demo spreadsheet) are listed in a committed allowlist.

### 5. Commits use the GitHub noreply email address

The author's personal email address does not appear in the public history.

- **Local commits:** the pre-commit hook enforces the noreply address.
- **Commits created on GitHub:** without email privacy, a squash merge or merge commit made on GitHub takes the account's *primary* email as author, bypassing the local check. This happened once (2026-12-02) with a squash merge, and the repository was recreated to remove it. Therefore:
  - The GitHub account has **"Keep my email addresses private"** and **"Block command line pushes that expose my email"** turned on, so commits GitHub creates use the noreply address.
  - Pull requests are merged with a **merge commit** (preferred) or **"Rebase and merge"**. A merge commit keeps the branch commits unchanged and records which commits came in together. Squash merging is turned off in the repository settings.
  - The pre-push hook and CI check every commit's author, committer and co-author emails (`check-secrets.mjs --commits`).

### 6. A demo spreadsheet with made-up data

Anyone can try the application against a demo spreadsheet without access to real data.

## Consequences

- ✅ The repository can be public from day one.
- ✅ There is one source of truth. Direct edits in the sheets are always visible to the application.
- ✅ No personal data is stored on a lost or stolen device beyond the document IDs, and those grant no access without the owner's Google sign-in.
- ❌ The application needs a network connection. This is accepted: the application is online only.
- ❌ Each new device or browser needs a one-time setup of the document IDs.
- ❌ The generic ID pattern can produce false positives. These are handled with the allowlist.
- ❌ Anything pushed by mistake must be treated as public forever: rewriting history does not remove copies others already fetched. That is why the checks block **before** the commit, not after.

## Alternatives considered

| Alternative | Why it was rejected |
|---|---|
| Private repository, made public later | The portfolio needs to be public now. A history that ever contained personal data would need rewriting before going public. |
| IDs in a committed config file | Puts the IDs into the public history. |
| Local database or offline cache in the app | Duplicates the data, conflicts with direct edits in the sheets, and puts personal data on the device. |
| CI also checks the denylist, stored as a GitHub secret | Stores the real IDs and personal strings at GitHub. The local pre-commit check covers it without that. |
