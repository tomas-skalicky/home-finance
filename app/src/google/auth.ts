// Sign-in on the web with Google Identity Services, token model (see ADR-0003).
// The access token is kept in memory only. There is no refresh token and no client secret.
import { loadScript } from "./loadScript";

const GIS_SCRIPT = "https://accounts.google.com/gsi/client";

// The app can open only files the user selects in Google Picker.
export const DRIVE_FILE_SCOPE = "https://www.googleapis.com/auth/drive.file";

export type AccessToken = {
  value: string;
  expiresAt: Date;
};

// Load early: browsers block the sign-in popup if it opens too long after the click.
export function preloadSignIn(): Promise<void> {
  return loadScript(GIS_SCRIPT);
}

// prompt "consent" always shows the consent screen; "" shows it only when needed.
export async function requestAccessToken(clientId: string, prompt: "" | "consent" = ""): Promise<AccessToken> {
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

export function revokeAccessToken(token: AccessToken): Promise<void> {
  return new Promise((resolve) => google.accounts.oauth2.revoke(token.value, () => resolve()));
}
