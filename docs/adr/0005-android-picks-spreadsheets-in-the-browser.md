# ADR-0005: The Android app picks spreadsheets in the phone's browser

- **Status:** Accepted
- **Date:** 2026-12-02
- **Amends:** [ADR-0003](0003-github-pages-and-google-sign-in-without-server.md), section 3, for Android

## Context

ADR-0003 limits the app to the `drive.file` scope, so a spreadsheet can only be opened after the user selects it in Google Picker. ADR-0003 named it an open risk whether Picker works inside the Capacitor web view. Tested on a real phone (OnePlus 8, Android 13, Android System WebView 158):

- **Sign-in works.** Credential Manager returns an access token for `drive.file`.
- **The API key is accepted** once `https://localhost` (the app's origin) is among its allowed referrers.
- **Picker still cannot be used.** It shows "Sign in to your Google account": besides the access token, it needs a Google login session in the browser itself. The web view has none, its "Sign in" button opens the phone's browser, and Google blocks sign-in inside web views anyway.

Also tested: a spreadsheet picked through the **web** OAuth client can be read with the **Android** client's token. `drive.file` access belongs to the Cloud project, not to one OAuth client.

## Decision

On Android, **Vybrat tabulku** (choose a spreadsheet) opens the web app in the phone's browser, which has the user's Google session, and the browser hands the result back to the app.

1. The app creates a random one-time **state** value. It saves it in local storage for 15 minutes, because Android may stop the app while the browser is in front. Then it opens `<web app>?pickForApp=1&state=…` in a browser tab (`@capacitor/browser`, Custom Tabs).
2. The web app sees `pickForApp` and shows only the "pick for the app" page.
3. The page signs in by **redirect**, not by popup: a browser tab started by an app cannot keep track of a sign-in popup. Google returns to the page with the token in the URL fragment, which reaches no server. The page then removes the token from the address bar. The state value travels through Google's `state` parameter.
4. Google Picker opens. After the user picks a file, the page opens `io.github.tomasskalicky.homefinance://picked?id=…&name=…&state=…`.
5. The app is registered for that link (intent filter in `AndroidManifest.xml`, `@capacitor/app`). It accepts the link only if the ID has the shape of a Drive file ID and the state matches the saved one. The state works once only.
6. The app saves the spreadsheet ID and name on the device (as ADR-0001 allows) and reads the spreadsheet with its own token.

The browser keeps no record of the picked file. The access token obtained there stays in that page's memory.

### Configuration

- **`VITE_WEB_APP_URL`** (Android build only): the web app to open. Release builds use `https://<user>.github.io/home-finance/`. To test against the dev server, use `http://localhost:5173/home-finance/` together with `adb reverse tcp:5173 tcp:5173`.
- **Web OAuth client, authorized redirect URIs:** `https://<user>.github.io/home-finance/` and `http://localhost:5173/home-finance/`. Google compares them exactly, including the path and the trailing slash.

## Consequences

- ✅ Google Picker and `drive.file` work on Android too. ADR-0003's scope stays unchanged.
- ✅ No new permission, API or server.
- ❌ Picking a spreadsheet on the phone takes a round trip through the browser, with a second sign-in there.
- ❌ Browsers with strict cookie isolation (such as Firefox) ask once whether `docs.google.com` may use its cookies on the page. Picker needs that.
- ❌ The return link uses a custom scheme, which another installed app could also register. Such an app could receive a spreadsheet's ID and name, but not access it: that still needs the user's Google sign-in for this Cloud project. The state check stops a link the app did not ask for.
- ❌ The flow only works where the browser can reach the web app, so the phone needs internet. That is already required (ADR-0001).

## Alternatives considered

| Alternative | Why it was rejected |
|---|---|
| Google Picker inside the web view | Does not work: Picker needs a Google session in the browser, and Google blocks sign-in in web views. |
| List the files the app can already access (Drive API `files.list` with `drive.file`) | New files would always have to be picked on the web first. It also needs the Drive API. |
| Scope `spreadsheets` on Android, with pasted IDs | Access to every spreadsheet in Drive, and a sensitive scope. Rejected in ADR-0003. |
| Android App Links (verified `https` links) instead of a custom scheme | Need `assetlinks.json` at the root of `<user>.github.io`, which is a separate repository. Worth it if the return link ever carries more than an ID and a name. |
