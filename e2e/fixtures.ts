// Shared test setup: a fresh fake Google per test, and helpers for the steps most tests share.
import { test as base, expect, type Locator, type Page } from "@playwright/test";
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

// Opens the menu at the end of a record (SCN-ROW-MENU) and returns it; `scope` is the record (a table
// row, a card) or anything with one menu button in it.
export async function openRowMenu(scope: Locator | Page): Promise<Locator> {
  const page = "page" in scope ? scope.page() : scope;
  await scope.getByRole("button", { name: /^Akce|^Akcie/ }).click();
  const menu = page.getByRole("menu");
  await expect(menu).toBeVisible();
  return menu;
}

// Runs an operation from a record's menu.
export async function rowAction(scope: Locator | Page, name: string | RegExp): Promise<void> {
  const menu = await openRowMenu(scope);
  await menu.getByRole("menuitem", { name, exact: typeof name === "string" }).click();
}

// The operations a record's menu offers, the menu closed again afterwards.
export async function rowActions(scope: Locator | Page): Promise<string[]> {
  const menu = await openRowMenu(scope);
  const names = await menu.getByRole("menuitem").allInnerTexts();
  await menu.press("Escape");
  await expect(menu).toBeHidden();
  return names.map((name) => name.trim());
}

export { expect, type Locator, type Page };
