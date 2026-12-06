// Shared test setup: a fresh fake Google per test, and helpers for the steps most tests share.
import { test as base, expect, type Page } from "@playwright/test";
import { demoSetupRequests, demoSpreadsheetBody } from "../app/src/demo/demoSpreadsheet";
import { type FakeGoogleOptions, installFakeGoogle, setFakeGoogle } from "./fakes/fakeGoogle";
import { FakeSheets } from "./fakes/fakeSheets";

type Fixtures = { sheets: FakeSheets; demoId: string; app: AppActions };

export type AppActions = {
  goto(view?: "prijmy-vydaje" | "pohledavky-zavazky" | "upozorneni" | "nastaveni"): Promise<void>;
  signIn(): Promise<void>;
  pickSpreadsheet(id: string, name: string): Promise<void>;
  // Signs in and selects the demo spreadsheet.
  ready(): Promise<void>;
  fake(options: FakeGoogleOptions): Promise<void>;
};

export const test = base.extend<Fixtures>({
  sheets: async ({}, use) => {
    await use(new FakeSheets());
  },
  // A demo spreadsheet, built exactly as the app builds it.
  demoId: async ({ sheets }, use) => {
    const spreadsheet = sheets.create(demoSpreadsheetBody());
    sheets.batchUpdate(spreadsheet, demoSetupRequests());
    await use(spreadsheet.id);
  },
  app: async ({ page, sheets, demoId }, use) => {
    await installFakeGoogle(page, sheets);
    const actions: AppActions = {
      async goto(view = "nastaveni") {
        await page.goto(`./#/${view}`);
      },
      async signIn() {
        await page
          .getByRole("navigation")
          .getByRole("link", { name: /Nastavení|Nastavenia/ })
          .click();
        await page.getByRole("button", { name: /Přihlásit se přes Google|Prihlásiť sa cez Google/ }).click();
        await expect(page.getByText(/Přihlášeno|Prihlásené/)).toBeVisible();
      },
      async pickSpreadsheet(id, name) {
        await setFakeGoogle(page, { pick: { id, name } });
        await page.getByRole("button", { name: /Vybrat tabulku|Vybrať tabuľku/ }).click();
        await expect(page.getByText(new RegExp(`Vybraná tabu[lľ]ka: ${name}`))).toBeVisible();
      },
      async ready() {
        await actions.goto();
        await actions.signIn();
        await actions.pickSpreadsheet(demoId, "Demo");
      },
      fake: (options) => setFakeGoogle(page, options),
    };
    await use(actions);
  },
});

export { expect, type Page };
