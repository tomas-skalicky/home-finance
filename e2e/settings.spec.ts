import { expect, test } from "./fixtures";

// covers: SCN-SIGNIN-WEB
test("starts on Settings and asks to sign in before showing data", async ({ page, app }) => {
  await app.goto();
  await expect(page.getByRole("heading", { name: "Účet Google" })).toBeVisible();
  await page.getByRole("navigation").getByRole("link", { name: "Příjmy a výdaje" }).click();
  await expect(page.getByText("Nejdřív se v Nastavení přihlaste a vyberte tabulku.")).toBeVisible();
});

// covers: SCN-SIGNIN-WEB, SCN-PICK-WEB
test("signs in and picks a spreadsheet with the token, API key and project number", async ({ page, app, demoId }) => {
  await app.goto();
  await app.signIn();
  await app.pickSpreadsheet(demoId, "Demo");
  const calls = await page.evaluate(() => (window as unknown as { __e2ePickerCalls: unknown[] }).__e2ePickerCalls);
  expect(calls).toEqual([{ token: "e2e-token", key: "e2e-api-key", appId: "123456789012" }]);
});

// covers: SCN-PICK-WEB
test("keeps the selected spreadsheet when the Picker is closed", async ({ page, app }) => {
  await app.ready();
  await app.fake({ pick: "cancel" });
  await page.getByRole("button", { name: "Vybrat tabulku" }).click();
  await expect(page.getByText("Vybraná tabulka: Demo")).toBeVisible();
  await expect(page.getByRole("alert")).toHaveCount(0);
});

// covers: SCN-SIGNIN-WEB
test("reports a closed sign-in window", async ({ page, app }) => {
  await app.goto();
  await app.fake({ signIn: "popup_closed" });
  await page.getByRole("button", { name: "Přihlásit se přes Google" }).click();
  await expect(page.getByRole("alert")).toHaveText("Okno přihlášení se zavřelo dřív, než se přihlášení dokončilo. Zkuste to znovu.");
});

// covers: SCN-DEMO
test("creates the demo spreadsheet and selects it", async ({ page, app, sheets }) => {
  await app.goto();
  await app.signIn();
  await page.getByRole("button", { name: "Vytvořit demo tabulku" }).click();
  await expect(page.getByText("Vybraná tabulka: Domácí finance – demo (vymyšlená data)")).toBeVisible();
  const created = [...sheets.spreadsheets.values()].at(-1)!;
  expect(created.sheets.map((s) => s.title)).toEqual(["Příjmy a výdaje", "Pohledávky a závazky", "Zásoby a majetek", "Seznamy"]);
  expect(created.namedRanges.size).toBe(16);
});

// covers: SCN-LANGUAGE
test("switches to Slovak and remembers it", async ({ page, app }) => {
  await app.goto();
  await page.getByLabel("Slovenčina").check();
  await expect(page.getByRole("navigation").getByRole("link", { name: "Príjmy a výdavky" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: "Nastavenia Google" })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "sk");
  await expect(page).toHaveTitle("Nastavenia – Domáce financie");
});
