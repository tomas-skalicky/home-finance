import { expect, test, type Page, rowAction } from "./fixtures";

const row = (page: Page, rowNumber: number) =>
  page.locator("table.sheet tbody tr").filter({ has: page.locator("td:first-child", { hasText: new RegExp(`^${rowNumber}$`) }) });

async function openReceivables(page: Page, app: { ready(): Promise<void> }) {
  await app.ready();
  await page.getByRole("navigation").getByRole("link", { name: "Pohledávky a závazky" }).click();
  await expect(page.getByText("12 řádků")).toBeVisible();
}

// covers: SCN-CONFIRM, SCN-DELETE-ROW
test("asks in the middle of the window, with the focus on cancelling, and gives the focus back", async ({ page, app }) => {
  await openReceivables(page, app);
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await rowAction(row(page, 18), "Smazat");
  const dialog = page.getByRole("alertdialog");
  await expect(dialog.getByText(/Smazat řádek 18\?/)).toBeInViewport();
  await expect(dialog.getByRole("button", { name: "Smazat" })).toBeInViewport();
  await expect(dialog.getByRole("button", { name: "Zrušit" })).toBeFocused();

  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Akce řádku 18" })).toBeFocused();
  await expect(page.getByText("12 řádků")).toBeVisible();
});

// covers: SCN-CONFIRM, SCN-SESSION-EXPIRED
test("shows an expired sign-in in the dialog, and deletes after signing in there", async ({ page, app, sheets }) => {
  await openReceivables(page, app);
  await rowAction(row(page, 18), "Smazat");
  const dialog = page.getByRole("alertdialog");
  sheets.expired = true;
  await dialog.getByRole("button", { name: "Smazat" }).click();
  await expect(dialog.getByRole("alert")).toHaveText("Platnost přihlášení vypršela. Přihlaste se znovu.");
  sheets.expired = false;
  await dialog.getByRole("button", { name: "Přihlásit se znovu" }).click();
  await expect(dialog.getByRole("alert")).toHaveCount(0);
  await dialog.getByRole("button", { name: "Smazat" }).click();
  await expect(page.getByText("Řádek 18 byl smazán.")).toBeVisible();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByText("11 řádků")).toBeVisible();
});

// covers: SCN-FORM-IN-VIEW, SCN-EDIT-ROW, SCN-TEMPLATE-SAVE
test("scrolls to the form of a row further down and puts the cursor in its first field", async ({ page, app }) => {
  await openReceivables(page, app);
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await rowAction(row(page, 18), "Upravit");
  await expect(page.getByRole("heading", { name: "Úprava řádku 18" })).toBeInViewport();
  await expect(page.locator("form.add-row").getByLabel("Datum vzniku")).toBeFocused();
  await page.getByRole("button", { name: "Zrušit", exact: true }).click();

  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await rowAction(row(page, 18), "Uložit jako šablonu");
  await expect(page.getByRole("heading", { name: "Nová šablona" })).toBeInViewport();
  await expect(page.locator("form.add-row").getByLabel("Název šablony")).toBeFocused();
});
