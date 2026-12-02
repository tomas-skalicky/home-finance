// Replaces every Google endpoint the app uses with fakes, and blocks all other external requests,
// so a test can never reach real Google or anyone else.
import type { Page } from "@playwright/test";
import { FakeSheets, TEST_TOKEN } from "./fakeSheets";

// What the fake sign-in and Picker do; tests change it through window.__e2e.
export type FakeGoogleOptions = {
  signIn?: "ok" | "popup_closed" | "popup_failed_to_open";
  pick?: { id: string; name: string } | "cancel";
};

// Google Identity Services: the token client answers with the test token.
const GIS_SCRIPT = `
window.google = window.google || {};
window.google.accounts = {
  oauth2: {
    initTokenClient(config) {
      return {
        requestAccessToken() {
          const mode = (window.__e2e || {}).signIn || "ok";
          setTimeout(() => {
            if (mode === "ok") config.callback({ access_token: "${TEST_TOKEN}", expires_in: "3599", scope: config.scope, token_type: "Bearer" });
            else if (config.error_callback) config.error_callback({ type: mode, message: mode });
          }, 10);
        },
      };
    },
    hasGrantedAllScopes(response, scope) { return (response.scope || "").split(" ").includes(scope); },
    revoke(token, done) { if (done) done(); },
  },
};`;

// gapi.load("picker") defines a Google Picker that answers with window.__e2e.pick.
const GAPI_SCRIPT = `
window.gapi = {
  load(name, config) {
    const callback = typeof config === "function" ? config : config.callback;
    window.google = window.google || {};
    class DocsView { setMode() { return this; } }
    class PickerBuilder {
      constructor() { this.s = {}; }
      addView() { return this; }
      setOAuthToken(t) { this.s.token = t; return this; }
      setDeveloperKey(k) { this.s.key = k; return this; }
      setAppId(a) { this.s.appId = a; return this; }
      setLocale() { return this; }
      setCallback(cb) { this.s.callback = cb; return this; }
      build() {
        const s = this.s;
        return {
          setVisible(visible) {
            if (!visible) return;
            window.__e2ePickerCalls = (window.__e2ePickerCalls || []).concat([{ token: s.token, key: s.key, appId: s.appId }]);
            const pick = (window.__e2e || {}).pick;
            setTimeout(() => {
              s.callback({ action: "loaded" });
              if (!pick || pick === "cancel") s.callback({ action: "cancel" });
              else s.callback({ action: "picked", docs: [{ id: pick.id, name: pick.name }] });
            }, 10);
          },
        };
      }
    }
    window.google.picker = {
      Response: { ACTION: "action", DOCUMENTS: "docs" },
      Action: { PICKED: "picked", CANCEL: "cancel", ERROR: "error", LOADED: "loaded" },
      Document: { ID: "id", NAME: "name", URL: "url" },
      ViewId: { SPREADSHEETS: "spreadsheets" },
      DocsViewMode: { LIST: "list" },
      DocsView,
      PickerBuilder,
    };
    setTimeout(callback, 0);
  },
};`;

const currentOptions = new WeakMap<Page, FakeGoogleOptions>();

async function applyOnEveryPage(page: Page, options: FakeGoogleOptions) {
  currentOptions.set(page, options);
  // Init scripts run on every navigation, in order, so the latest options win.
  await page.addInitScript((next) => {
    (window as unknown as { __e2e: FakeGoogleOptions }).__e2e = next;
  }, options);
}

export async function installFakeGoogle(page: Page, sheets: FakeSheets, options: FakeGoogleOptions = {}) {
  await applyOnEveryPage(page, options);
  // Registered first so the specific routes below take precedence (Playwright checks the last one first).
  await page.context().route(/^https?:\/\/(?!localhost[:/])/, (route) => route.abort("blockedbyclient"));
  await page.context().route("https://accounts.google.com/gsi/client", (route) =>
    route.fulfill({ contentType: "text/javascript", body: GIS_SCRIPT }),
  );
  await page.context().route("https://apis.google.com/js/api.js", (route) => route.fulfill({ contentType: "text/javascript", body: GAPI_SCRIPT }));
  await page.context().route("https://sheets.googleapis.com/**", (route) => sheets.handle(route));
}

// Changes the fake's behaviour during a test, for the current page and later navigations.
export async function setFakeGoogle(page: Page, options: FakeGoogleOptions) {
  const merged = { ...currentOptions.get(page), ...options };
  await applyOnEveryPage(page, merged);
  await page.evaluate((next) => {
    (window as unknown as { __e2e: FakeGoogleOptions }).__e2e = next;
  }, merged);
}
