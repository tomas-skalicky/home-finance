# ADR-0003: GitHub Pages hosting and Google sign-in without a server

- **Status:** Accepted
- **Date:** 2026-12-02
- **Amends:** [ADR-0001](0001-public-repository-data-only-in-google-sheets.md), section 2 (no more pasting of spreadsheet IDs)
- **Amended by:** [ADR-0005](0005-android-picks-spreadsheets-in-the-browser.md): on Android, Google Picker runs in the phone's browser

## Context

[ADR-0002](0002-react-typescript-capacitor.md) builds the application as a static web app, which Capacitor also packages as an APK. The web version needs a host, and both versions need to sign in to Google, pick spreadsheets and call the Sheets API.

- There is one user, and the application must cost nothing to run.
- The repository is public, and no real identifiers may be committed ([ADR-0001](0001-public-repository-data-only-in-google-sheets.md)).
- Google gives a Cloud project four values: a **project number**, an OAuth **client ID** with its **client secret**, and an **API key**. They differ in what they are for and in whether they must stay secret.

## Decision

### 1. The web app is hosted on GitHub Pages

- A GitHub Actions workflow builds the app with Vite and deploys it to Pages on every push to `main`.
- The URL is `https://<user>.github.io/home-finance/`. Here `<user>` is the GitHub account that owns the repository, in lower case. Vite's `base` is `/home-finance/`.

### 2. The application is a public OAuth client, with no server

- **Web:** Google Identity Services, token model.
- **Android:** a Capacitor plugin for Credential Manager (sign-in) and the Identity `AuthorizationClient` (data access). Google blocks OAuth inside web views (see ADR-0002).
- The access token lives in memory only and expires after about an hour. Then the app asks Google for a new one. There is no refresh token.

### 3. The only data scope is `drive.file`

The app can open only the spreadsheets that you selected in Google Picker inside this app. It cannot see any other file in your Drive.

As a result, spreadsheet IDs can no longer be pasted, because a pasted ID grants no access under `drive.file`. Google Picker is the only way to select a spreadsheet. This replaces "Google Drive picker, or pasting the ID" in ADR-0001.

### 4. How each Google value is used and kept

| Value | Comes from | Used for | Secret? | Kept in |
|---|---|---|---|---|
| **Project number** | The Cloud project | `setAppId` in Google Picker: links picked files to this project, so `drive.file` covers them | No | GitHub Actions variable → JS bundle |
| **Client ID** (web) | OAuth client "Web application" | Web sign-in (`initTokenClient`). On Android, sent as `serverClientId` | No | GitHub Actions variable → JS bundle |
| **Client ID** (Android) | OAuth client "Android": package name + SHA-1 of the signing key | Nothing in code. Google recognises the APK by its package name and signature | No | Cloud console only |
| **API key** | Cloud console credentials | `setDeveloperKey` in Google Picker | No, but restricted | GitHub Actions variable → JS bundle |
| **Client secret** | OAuth client "Web application" | Nothing: it is only for servers exchanging an authorization code, and there is no server | **Yes** | Cloud console only |

- The three public values reach the build as `VITE_GOOGLE_PROJECT_NUMBER`, `VITE_GOOGLE_CLIENT_ID` and `VITE_GOOGLE_API_KEY`. They come from repository variables in CI and from `app/.env` locally (ignored by Git, names listed in `app/.env.example`).
- They end up readable in the deployed JS anyway. They are kept out of the repository because of ADR-0001, because the secret scanner blocks API keys, and so that a fork uses its own Cloud project.
- The client secret is never placed in the repository, in GitHub variables or secrets, or in the bundle. A secret shipped in a static site is not secret.

### 5. Restrictions protect the public values

- **OAuth client, authorized JavaScript origins:** `https://<user>.github.io` (an origin has no path) and `http://localhost:5173` for development.
- **API key:** application restriction to the HTTP referrers `https://<user>.github.io/*`, `http://localhost:5173/*` and `https://localhost/*` (the Android app), and API restriction to the Google Picker API.
  - The entries name origins only, without a path. Browsers send Google Picker only the page's origin as the referrer (default policy `strict-origin-when-cross-origin`), so an entry such as `https://<user>.github.io/home-finance/*` never matches and Picker reports the key as invalid.
  - `https://<user>.github.io/*` also allows the owner's other GitHub Pages sites. Only the owner can publish there.
- **Consent screen:** user type External, publishing status "Testing", with the owner as the only test user.

[Google credentials](../google-credentials.md) has the sequence diagram, every step in detail, and the setup checklist.

## Consequences

- ✅ No server, no hosting cost, and no secret to protect at run time.
- ✅ `drive.file` is a non-sensitive scope: no Google verification is needed, and the app cannot read other files in Drive.
- ✅ Hosting, CI and the code live in one place on GitHub.
- ❌ Spreadsheet IDs cannot be pasted. On each new device or browser, you select the spreadsheets again in Google Picker. Access you already granted carries over.
- ❌ The token lasts about an hour. Getting a new one can briefly show a Google popup.
- ❌ Google Picker does not work inside the Capacitor web view: it needs a Google session in the browser. Tested on 2026-12-02; on Android the app picks in the phone's browser instead ([ADR-0005](0005-android-picks-spreadsheets-in-the-browser.md)).
- ❌ The client ID, API key and project number are visible in the deployed JS. A referrer can be faked outside a browser, so someone could spend the API key's Picker quota. They would get no access to data: that always needs your Google sign-in.

## Alternatives considered

| Alternative | Why it was rejected |
|---|---|
| Netlify, Cloudflare Pages, Firebase Hosting | An extra account and service with no benefit for a static single-user app. |
| A small backend: authorization code flow with refresh tokens | Needs a server that holds the client secret and the tokens: cost, operations, and a place where data and credentials could leak. |
| Scope `spreadsheets` instead of `drive.file` | Pasting IDs would work and Google Picker would not be needed, but the app could read and write every spreadsheet in Drive, and it is a sensitive scope. |
| Apps Script web app as the host | Rejected in ADR-0002: browser only and a limited UI. |
