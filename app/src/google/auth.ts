// Sign-in: Google Identity Services (token model) on the web, the native plugin in the Android
// app (see ADR-0003). The access token is kept in memory only. There is no refresh token and no
// client secret.
import { Capacitor } from "@capacitor/core";
import { loadScript } from "./loadScript";

const GIS_SCRIPT = "https://accounts.google.com/gsi/client";

// The app can open only files the user selects in Google Picker.
export const DRIVE_FILE_SCOPE = "https://www.googleapis.com/auth/drive.file";

export type AccessToken = {
  value: string;
  expiresAt: Date;
};

const isNative = Capacitor.isNativePlatform();

// Load early: browsers block the sign-in popup if it opens too long after the click.
export function preloadSignIn(): Promise<void> {
  return isNative ? Promise.resolve() : loadScript(GIS_SCRIPT);
}

// prompt "consent" always shows the consent screen; "" shows it only when needed.
export async function requestAccessToken(clientId: string, prompt: "" | "consent" = ""): Promise<AccessToken> {
  if (isNative) {
    // Loaded only in the app, so the web bundle does not carry the plugin's web code path.
    const { requestNativeAccessToken } = await import("./authNative");
    return requestNativeAccessToken(clientId, DRIVE_FILE_SCOPE);
  }
  await loadScript(GIS_SCRIPT);
  return new Promise<AccessToken>((resolve, reject) => {
    const client = google.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope: DRIVE_FILE_SCOPE,
      callback: (response) => {
        if (response.error) {
          reject(new Error(response.error_description || response.error));
        } else if (!google.accounts.oauth2.hasGrantedAllScopes(response, DRIVE_FILE_SCOPE)) {
          reject(new Error("Access to files selected in the app (drive.file) was not granted"));
        } else {
          resolve({
            value: response.access_token,
            expiresAt: new Date(Date.now() + Number(response.expires_in) * 1000),
          });
        }
      },
      error_callback: (error) => {
        const messages = {
          popup_closed: "The Google sign-in window was closed",
          popup_failed_to_open: "The browser blocked the Google sign-in window",
          unknown: error.message,
        };
        reject(new Error(messages[error.type] || error.message));
      },
    });
    client.requestAccessToken({ prompt });
  });
}

export async function revokeAccessToken(token: AccessToken): Promise<void> {
  if (isNative) {
    const { signOutNative } = await import("./authNative");
    return signOutNative();
  }
  return new Promise((resolve) => google.accounts.oauth2.revoke(token.value, () => resolve()));
}

// Redirect sign-in for the "pick for the app" page in the phone's browser (see ADR-0005). A browser
// tab opened by an app cannot keep track of a sign-in popup, so this page sends the browser to
// Google, which returns to the page with the token in the URL fragment. The fragment never reaches
// any server. The redirect URI must be listed on the web OAuth client.
export function redirectSignInUrl(clientId: string, redirectUri: string, state: string): string {
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.search = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "token",
    scope: DRIVE_FILE_SCOPE,
    include_granted_scopes: "true",
    state,
  }).toString();
  return url.toString();
}

export type RedirectResult = { state: string | null } & ({ token: AccessToken } | { error: string });

// Reads Google's answer from the URL fragment once, then removes it from the address bar so the
// token does not stay in the visible URL or in the history entry.
export function takeRedirectResult(): RedirectResult | null {
  const params = new URLSearchParams(location.hash.slice(1));
  if (!params.has("access_token") && !params.has("error")) return null;
  history.replaceState(null, "", location.pathname + location.search);
  const state = params.get("state");
  const error = params.get("error");
  if (error) return { state, error };
  const scopes = (params.get("scope") ?? "").split(" ");
  if (!scopes.includes(DRIVE_FILE_SCOPE)) {
    return { state, error: "Access to files selected in the app (drive.file) was not granted" };
  }
  return {
    state,
    token: {
      value: params.get("access_token") ?? "",
      expiresAt: new Date(Date.now() + Number(params.get("expires_in") ?? 3600) * 1000),
    },
  };
}
