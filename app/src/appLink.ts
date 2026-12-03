// Hand-over of a spreadsheet picked in the phone's browser back to the Android app (see ADR-0005).
// Google Picker cannot run inside the app's web view, so the app opens the web app in the browser
// with a one-time state value; the web app returns the picked file through a link that only this
// app handles.
import type { PickedFile } from "./google/picker";

// The app ID, so the scheme cannot clash with other apps by accident.
export const APP_LINK_SCHEME = "io.github.tomasskalicky.homefinance";
const PICKED_HOST = "picked";

// Query parameters of the web app's "pick for the app" mode.
export const PICK_FOR_APP_PARAM = "pickForApp";
export const STATE_PARAM = "state";

const STATE_PATTERN = /^[A-Za-z0-9_-]{16,64}$/;
// Google Drive file IDs: letters, digits, "-" and "_".
const FILE_ID_PATTERN = /^[A-Za-z0-9_-]{20,100}$/;

export type PickedLink = PickedFile & { state: string };

export function isValidState(state: string | null): state is string {
  return state !== null && STATE_PATTERN.test(state);
}

export function newState(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

export function buildPickedLink(file: PickedFile, state: string): string {
  const query = new URLSearchParams({ id: file.id, name: file.name, state });
  return `${APP_LINK_SCHEME}://${PICKED_HOST}?${query}`;
}

// Returns null for anything that is not a well-formed link of ours.
export function parsePickedLink(url: string): PickedLink | null {
  const prefix = `${APP_LINK_SCHEME}://${PICKED_HOST}?`;
  if (!url.startsWith(prefix)) return null;
  const query = new URLSearchParams(url.slice(prefix.length));
  const id = query.get("id");
  const state = query.get(STATE_PARAM);
  if (!id || !FILE_ID_PATTERN.test(id) || !isValidState(state)) return null;
  return { id, name: (query.get("name") ?? "").slice(0, 200), state };
}

export function pickForAppUrl(webAppUrl: string, state: string): string {
  const url = new URL(webAppUrl);
  url.searchParams.set(PICK_FOR_APP_PARAM, "1");
  url.searchParams.set(STATE_PARAM, state);
  return url.toString();
}
