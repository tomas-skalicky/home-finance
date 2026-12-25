// Google Picker: the only way to select a spreadsheet under the drive.file scope (see ADR-0003).
// The API key and the project number are used here and nowhere else.
import { AppError } from "../errors";
import { loadScript } from "./loadScript";

const GAPI_SCRIPT = "https://apis.google.com/js/api.js";

export type PickedFile = {
  id: string;
  name: string;
};

export type PickerOptions = {
  accessToken: string;
  apiKey: string;
  projectNumber: string;
};

let pickerLoaded: Promise<void> | null = null;

export function preloadPicker(): Promise<void> {
  pickerLoaded ??= loadScript(GAPI_SCRIPT).then(
    () =>
      new Promise<void>((resolve, reject) =>
        gapi.load("picker", {
          callback: () => resolve(),
          onerror: () => reject(new AppError("pickerFailed", "Google Picker could not be loaded")),
        }),
      ),
  );
  pickerLoaded.catch(() => (pickerLoaded = null));
  return pickerLoaded;
}

// Resolves with the selected spreadsheet, or null when the user closes the Picker.
export async function pickSpreadsheet(options: PickerOptions): Promise<PickedFile | null> {
  await preloadPicker();
  return new Promise<PickedFile | null>((resolve, reject) => {
    const view = new google.picker.DocsView(google.picker.ViewId.SPREADSHEETS).setMode(google.picker.DocsViewMode.LIST);
    const picker = new google.picker.PickerBuilder()
      .addView(view)
      .setOAuthToken(options.accessToken)
      .setDeveloperKey(options.apiKey)
      // Links the selected file to this Cloud project, which is what lets drive.file reach it.
      .setAppId(options.projectNumber)
      .setLocale("cs")
      .setCallback((data) => {
        const action = data[google.picker.Response.ACTION];
        if (action === google.picker.Action.PICKED) {
          const doc = data[google.picker.Response.DOCUMENTS]?.[0];
          if (!doc) {
            reject(new AppError("pickerFailed", "Google Picker returned no file"));
            return;
          }
          resolve({ id: doc[google.picker.Document.ID], name: doc[google.picker.Document.NAME] ?? "" });
        } else if (action === google.picker.Action.CANCEL) {
          resolve(null);
        } else if (action === google.picker.Action.ERROR) {
          reject(new AppError("pickerFailed", "Google Picker reported an error"));
        }
        // Other actions, such as "loaded", need no handling.
      })
      .build();
    picker.setVisible(true);
  });
}
