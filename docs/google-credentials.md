# Google credentials

Where the **project number**, **client ID**, **client secret** and **API key** of the Google Cloud project are used, step by step. The decision behind this is [ADR-0003](adr/0003-github-pages-and-google-sign-in-without-server.md).

> **Status:** the web flow for reading (steps 1–5 and 12–17) is implemented in [`app/src/google/`](../app/src/google/) and verified with a real sign-in. The page's connection test runs it. Writing (steps 18–19) and Android (steps 6–11) are still planned.

In this document, `<user>` is the GitHub account that owns the repository, in lower case. The web app runs at `https://<user>.github.io/home-finance/`.

## Summary

| Value | Public? | Where it is used | Steps |
|---|---|---|---|
| **Client ID** (web) | Yes | Sign-in and every new access token | 2, 6, and again when the token expires |
| **Client ID** (Android) | Yes | Not in code: Google recognises the APK by package name + SHA-1 | 6–11 (implicitly) |
| **API key** | Yes, restricted | Google Picker | 12 |
| **Project number** | Yes | Google Picker (`setAppId`) | 12 |
| **Client secret** | **No** | Nowhere in this application | none |

The Sheets API calls (steps 16–19) send only the access token. The token already identifies the client ID and the project.

## Sequence diagram

```mermaid
sequenceDiagram
    autonumber
    actor You
    participant App as App (github.io or APK)
    participant Google as Google sign-in
    participant Picker as Google Picker
    participant Sheets as Sheets API

    Note over App: Built with client ID, API key<br/>and project number in the JS bundle

    You->>App: Open the app
    alt Web: Google Identity Services
        App->>Google: initTokenClient + requestAccessToken<br/>uses CLIENT ID, scope drive.file
        Google->>You: Consent screen
        You->>Google: Approve
        Google-->>App: access_token, about 1 hour
    else Android: Credential Manager
        App->>Google: getCredential<br/>uses WEB CLIENT ID as serverClientId
        Google-->>App: ID token
        App->>Google: authorize, scope drive.file
        Google->>You: Consent sheet
        You->>Google: Approve
        Google-->>App: access_token
    end
    opt First start on this device
        App->>Picker: PickerBuilder.build()<br/>uses API KEY and PROJECT NUMBER + access_token
        Picker->>You: Your spreadsheets
        You->>Picker: Select a spreadsheet
        Picker-->>App: spreadsheet ID
        Note over App: ID saved in local settings only
    end
    App->>Sheets: GET values/range<br/>Authorization: Bearer access_token
    Sheets-->>App: values
    App->>Sheets: values batchUpdate<br/>Authorization: Bearer access_token
    Sheets-->>App: updated range
    Note over App,Google: Token expired: the app repeats step 2 (web) or step 8 (Android)<br/>and Google returns a new token without the consent screen
```

## Steps in detail

| # | From → to | Data sent | What happens |
|---|---|---|---|
| 1 | You → App | `https://<user>.github.io/home-finance/` or the APK | The browser loads the static bundle from GitHub Pages, with the three public values in it. On Android, Capacitor runs the same bundle from inside the APK. |
| **Web** | | | |
| 2 | App → Google | **client ID**, scope `drive.file`, page origin | Google looks up the client ID and checks that the page origin is one of its authorized JavaScript origins. Otherwise sign-in fails with an origin mismatch. |
| 3 | Google → You | App name, requested scope | The consent screen of the same Cloud project. While it is in "Testing", only listed test users can sign in. |
| 4 | You → Google | Your account and consent | You allow access to files that you select in this app. |
| 5 | Google → App | `access_token`, `expires_in`, `scope` | Token model: no refresh token and no client secret. The token is kept in memory only. |
| **Android** | | | |
| 6 | App → Google | `GetGoogleIdOption(serverClientId = web client ID)` | The **web client ID** names the project. Google matches the **Android client** by the APK's package name and SHA-1 signature, so that client ID never appears in code. |
| 7 | Google → App | ID token, audience = web client ID | Says who you are. It grants no data access. |
| 8 | App → Google | `AuthorizationRequest(scope = drive.file)` | Asks for data access. The app is identified by package name and signature again. |
| 9 | Google → You | Requested scope | Native consent sheet. |
| 10 | You → Google | Consent | Same as step 4. |
| 11 | Google → App | `access_token` | From here on, Android and the web behave the same. |
| **Selecting a spreadsheet** | | | |
| 12 | App → Picker | `setDeveloperKey(`**API key**`)`, `setAppId(`**project number**`)`, `setOAuthToken(access_token)`, view `SPREADSHEETS` | The API key identifies the project for quota and is checked against the allowed referrers. The project number links the selected file to this project, which is what lets `drive.file` reach it. |
| 13 | Picker → You | Your spreadsheets in Drive | Picker shows the files. |
| 14 | You → Picker | Selected spreadsheet | Selecting grants this app access to this one file. |
| 15 | Picker → App | `{ id, name, url }` | The ID is saved only in this device's local settings ([ADR-0001](adr/0001-public-repository-data-only-in-google-sheets.md)). |
| **Data** | | | |
| 16 | App → Sheets | `GET /v4/spreadsheets/{id}/values/{range}`, `Authorization: Bearer access_token` | Only the token is sent. No API key is needed. |
| 17 | Sheets → App | `values[][]` | The app renders the rows and does not cache them. |
| 18 | App → Sheets | `POST /v4/spreadsheets/{id}/values:batchUpdate`, bearer token, new values | Writes go straight to the sheet. |
| 19 | Sheets → App | Updated range | Done. |
| **Token expiry** | | | |
| | App → Google | Web: **client ID** with `prompt: ""`. Android: `authorize` again | After about an hour, the app fetches a new token. No consent screen appears because consent was already given. |

## Where the client secret would be used (not here)

- **A server** exchanges an authorization code for a refresh token: `POST https://oauth2.googleapis.com/token` with `code`, `client_id` and `client_secret`. GitHub Pages has no server, so this never happens.
- **Local tooling** with your own OAuth client, for example `clasp run` with a `creds.json`. It stays on your computer.

Google creates a client secret for every "Web application" client, even if it is never used. Leave it in the Cloud console. It must never go into the repository, a GitHub variable or secret, or the JS bundle. `scripts/check-secrets.mjs` blocks strings that look like client secrets.

The project number is also used outside the app: you enter it to link the Apps Script project to this Cloud project (Apps Script → Project settings → Google Cloud Platform project).

## Setup checklist

### Google Cloud console

1. **Create a project.** Its number is shown on the project dashboard.
2. **Enable APIs:** Google Sheets API and Google Picker API.
3. **OAuth consent screen:** user type External, publishing status "Testing", add yourself as a test user, scope `.../auth/drive.file`.
4. **OAuth client "Web application":**
   - Authorized JavaScript origins: `https://<user>.github.io` and `http://localhost:5173`.
   - No redirect URIs: the token model uses a popup.
   - Copy the client ID. Leave the client secret where it is.
5. **API key:**
   - Application restriction: HTTP referrers `https://<user>.github.io/home-finance/*` and `http://localhost:5173/*`.
   - API restriction: Google Picker API.
6. **OAuth client "Android"** (later, when the APK exists): package name and SHA-1 of the debug key and of the release key, one client each.

### GitHub

1. **Settings → Pages:** Source "GitHub Actions".
2. **Settings → Secrets and variables → Actions → Variables:** `VITE_GOOGLE_CLIENT_ID`, `VITE_GOOGLE_API_KEY` and `VITE_GOOGLE_PROJECT_NUMBER`. These are variables, not secrets: their values become public in the deployed JS anyway.

### Local development

Copy `app/.env.example` to `app/.env` and fill in the same three values. Git ignores `.env`. Then run `npm run dev` and open `http://localhost:5173/home-finance/`. The dev server refuses to start on any other port, because only `http://localhost:5173` is an authorized origin.
