// The signed-in Google session and the selected spreadsheet, shared by all views.
// The access token lives in memory only (ADR-0003); the spreadsheet ID and name are the only
// things kept on the device (ADR-0001).
import { Capacitor } from "@capacitor/core";
import { computed, ref } from "vue";
import { getGoogleConfig } from "./config";
import { type AccessToken, preloadSignIn, requestAccessToken, revokeAccessToken } from "./google/auth";
import { type PickedFile, pickSpreadsheet, preloadPicker } from "./google/picker";
import { SheetsApiError } from "./google/sheets";
import { loadSavedSpreadsheet, saveSpreadsheet } from "./settings";

// An error to show: a message key, or a technical message shown inside "common.error".
export type SessionError = { key: string; params?: Record<string, string> };

const config = getGoogleConfig();
// Google Picker needs the browser's Google session, which the Android app's web view lacks,
// so the app picks in the phone's browser instead (see ADR-0005).
const isNative = Capacitor.isNativePlatform();
const webAppUrl = import.meta.env.VITE_WEB_APP_URL?.trim() || null;

const token = ref<AccessToken | null>(null);
const spreadsheet = ref<PickedFile | null>(loadSavedSpreadsheet());
const busy = ref(false);
const error = ref<SessionError | null>(null);
// Increases whenever the spreadsheet changes, so views know to reload.
const spreadsheetVersion = ref(0);

const ready = computed(() => token.value !== null && spreadsheet.value !== null);

function setSpreadsheet(file: PickedFile) {
  spreadsheet.value = file;
  saveSpreadsheet(file);
  spreadsheetVersion.value++;
}

function toError(e: unknown): SessionError {
  if (e instanceof SheetsApiError && e.status === 401) {
    token.value = null;
    return { key: "errors.sessionExpired" };
  }
  return { key: "common.error", params: { message: e instanceof Error ? e.message : String(e) } };
}

// Runs an action with the shared busy flag and error handling.
async function run(action: () => Promise<void>): Promise<void> {
  busy.value = true;
  error.value = null;
  try {
    await action();
  } catch (e) {
    error.value = toError(e);
  } finally {
    busy.value = false;
  }
}

// Calls Google with the current token. A 401 signs the user out with a clear message.
async function withToken<T>(call: (accessToken: string) => Promise<T>): Promise<T> {
  if (!token.value) throw new Error("Not signed in");
  try {
    return await call(token.value.value);
  } catch (e) {
    if (e instanceof SheetsApiError && e.status === 401) token.value = null;
    throw e;
  }
}

function signIn() {
  if (!config) return;
  return run(async () => {
    token.value = await requestAccessToken(config.clientId);
  });
}

function signOut() {
  const current = token.value;
  token.value = null;
  if (current) return run(() => revokeAccessToken(current));
}

function pick() {
  if (!config || !token.value) return;
  const accessToken = token.value.value;
  return run(async () => {
    if (isNative) {
      if (!webAppUrl) throw new Error("VITE_WEB_APP_URL is not set, so the browser cannot be opened");
      const { openPickerInBrowser } = await import("./google/pickerNative");
      await openPickerInBrowser(webAppUrl);
      return;
    }
    const picked = await pickSpreadsheet({ accessToken, apiKey: config.apiKey, projectNumber: config.projectNumber });
    if (picked) setSpreadsheet(picked);
  });
}

// Creates the demo spreadsheet with made-up data in the user's Drive and selects it (ADR-0001).
function createDemo() {
  if (!token.value) return;
  return run(async () => {
    const { demoSpreadsheetBody, demoSetupRequests } = await import("./demo/demoSpreadsheet");
    const { createSpreadsheet, batchUpdate } = await import("./google/sheets");
    const created = await withToken((t) => createSpreadsheet(t, demoSpreadsheetBody()));
    await withToken((t) => batchUpdate(t, created.spreadsheetId, demoSetupRequests()));
    setSpreadsheet({ id: created.spreadsheetId, name: created.properties.title });
  });
}

let started = false;

// Call once at start-up.
export async function startSession(): Promise<void> {
  if (started || !config) return;
  started = true;
  if (isNative) {
    const { listenForPickedSpreadsheet } = await import("./google/pickerNative");
    await listenForPickedSpreadsheet(setSpreadsheet);
    return;
  }
  // Errors surface again when the user clicks, so they can be ignored here.
  preloadSignIn().catch(() => {});
  preloadPicker().catch(() => {});
}

export function useSession() {
  return {
    config,
    isNative,
    token,
    spreadsheet,
    spreadsheetVersion,
    busy,
    error,
    ready,
    run,
    withToken,
    signIn,
    signOut,
    pick,
    createDemo,
  };
}
