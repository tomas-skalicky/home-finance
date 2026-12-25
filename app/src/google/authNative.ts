// Sign-in in the Android app: Credential Manager plus Google's AuthorizationClient, through the
// SocialLogin plugin (see ADR-0003). Google blocks OAuth popups inside the app's web view, so the
// web sign-in cannot be used there. Google recognises the APK by its package name and the SHA-1
// of its signing key; the only value the code passes is the web client ID.
import { SocialLogin } from "@capgo/capacitor-social-login";
import { AppError } from "../errors";
import type { AccessToken } from "./auth";

// Google access tokens last an hour. The plugin does not always report the expiry, so assume a
// little less to be safe.
const ASSUMED_LIFETIME_MS = 55 * 60 * 1000;

let initialized: Promise<void> | null = null;

export async function requestNativeAccessToken(webClientId: string, scope: string): Promise<AccessToken> {
  initialized ??= SocialLogin.initialize({ google: { webClientId, mode: "online" } });
  try {
    await initialized;
  } catch (e) {
    initialized = null;
    throw e;
  }
  const { result } = await SocialLogin.login({ provider: "google", options: { scopes: [scope] } }).catch((e: unknown) => {
    throw new AppError("signInFailed", e instanceof Error ? e.message : String(e));
  });
  if (result.responseType !== "online" || !result.accessToken?.token) {
    throw new AppError("signInFailed", "Google sign-in returned no access token");
  }
  const reportedExpiry = result.accessToken.expires ? new Date(result.accessToken.expires) : null;
  return {
    value: result.accessToken.token,
    expiresAt: reportedExpiry && !Number.isNaN(reportedExpiry.getTime()) ? reportedExpiry : new Date(Date.now() + ASSUMED_LIFETIME_MS),
  };
}

export async function signOutNative(): Promise<void> {
  await SocialLogin.logout({ provider: "google" });
}
