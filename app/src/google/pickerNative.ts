// Android: select a spreadsheet in the phone's browser (see ADR-0005). Google Picker needs a
// Google login session in the browser, which the app's web view never has, so the app opens the
// web app in a browser tab and waits for the link it sends back.
import { App } from "@capacitor/app";
import { Browser } from "@capacitor/browser";
import { isValidState, newState, parsePickedLink, pickForAppUrl } from "../appLink";
import type { PickedFile } from "./picker";

const STATE_KEY = "home-finance.pickState";
// The user has this long to finish picking in the browser.
const STATE_LIFETIME_MS = 15 * 60 * 1000;

type SavedState = { value: string; createdAt: number };

export async function openPickerInBrowser(webAppUrl: string): Promise<void> {
  const state = newState();
  // Kept in storage, not memory: Android may stop the app while the browser is in front.
  localStorage.setItem(STATE_KEY, JSON.stringify({ value: state, createdAt: Date.now() } satisfies SavedState));
  await Browser.open({ url: pickForAppUrl(webAppUrl, state) });
}

function takeSavedState(): string | null {
  try {
    const raw = localStorage.getItem(STATE_KEY);
    localStorage.removeItem(STATE_KEY);
    if (!raw) return null;
    const saved = JSON.parse(raw) as SavedState;
    if (!isValidState(saved.value) || Date.now() - saved.createdAt > STATE_LIFETIME_MS) return null;
    return saved.value;
  } catch {
    return null;
  }
}

// Accepts only a link that answers the request this app made, and only once.
function acceptLink(url: string): PickedFile | null {
  const link = parsePickedLink(url);
  if (!link) return null;
  const expected = takeSavedState();
  if (!expected || expected !== link.state) return null;
  return { id: link.id, name: link.name };
}

export type PickedListener = (file: PickedFile) => void;

// Calls the listener when the browser returns a picked spreadsheet, also when that link
// started the app. Returns a function that stops listening.
export async function listenForPickedSpreadsheet(listener: PickedListener): Promise<() => void> {
  const launch = await App.getLaunchUrl();
  if (launch?.url) {
    const file = acceptLink(launch.url);
    if (file) listener(file);
  }
  const handle = await App.addListener("appUrlOpen", ({ url }) => {
    const file = acceptLink(url);
    if (!file) return;
    // Android keeps the browser tab behind the app; closing it is best effort.
    Browser.close().catch(() => {});
    listener(file);
  });
  return () => void handle.remove();
}
