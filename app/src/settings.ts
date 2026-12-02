// Device-local settings. Only the spreadsheet ID and name are kept, never any record (see ADR-0001).
import type { PickedFile } from "./google/picker";

const SPREADSHEET_KEY = "home-finance.spreadsheet";

export function loadSavedSpreadsheet(): PickedFile | null {
  try {
    const raw = localStorage.getItem(SPREADSHEET_KEY);
    if (!raw) return null;
    const value = JSON.parse(raw) as Partial<PickedFile>;
    return typeof value.id === "string" ? { id: value.id, name: value.name ?? "" } : null;
  } catch {
    return null;
  }
}

export function saveSpreadsheet(file: PickedFile): void {
  try {
    localStorage.setItem(SPREADSHEET_KEY, JSON.stringify(file));
  } catch {
    // Storage can be unavailable (private window, blocked site data). The app still works for this visit.
  }
}
