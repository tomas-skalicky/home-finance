import { expect, test, type Page, rowActions } from "./fixtures";

const row = (page: Page, rowNumber: number) =>
  page.locator("table.sheet tbody tr").filter({ has: page.locator("td:first-child", { hasText: new RegExp(`^${rowNumber}$`) }) });

// covers: SCN-ROW-MENU
test("keeps the operations on a row in a menu at its end, usable by keyboard", async ({ page, app }) => {
  await app.ready();
  await page.getByRole("navigation").getByRole("link", { name: "Pohledávky a závazky" }).click();
  // No operation is shown in the row itself, only its menu button.
  await expect(row(page, 14).getByRole("button")).toHaveCount(1);
  expect(await rowActions(row(page, 14))).toEqual(["Upravit", "Zopakovat", "Uhrazeno", "Uložit jako šablonu", "Smazat"]);

  const trigger = page.getByRole("button", { name: "Akce řádku 14" });
  await expect(trigger).toHaveAttribute("aria-haspopup", "menu");
  await trigger.focus();
  await page.keyboard.press("Enter");
  const menu = page.getByRole("menu", { name: "Akce řádku 14" });
  await expect(menu).toBeVisible();
  await expect(trigger).toHaveAttribute("aria-expanded", "true");
  await expect(menu.getByRole("menuitem", { name: "Upravit" })).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(menu.getByRole("menuitem", { name: "Zopakovat" })).toBeFocused();
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("ArrowUp");
  await expect(menu.getByRole("menuitem", { name: "Smazat" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
  await expect(trigger).toBeFocused();
  await expect(trigger).toHaveAttribute("aria-expanded", "false");

  // A click elsewhere closes it; choosing an operation runs it and closes it.
  await trigger.click();
  await page.getByRole("heading", { name: "Pohledávky a závazky" }).click();
  await expect(menu).toHaveCount(0);
  await trigger.click();
  await menu.getByRole("menuitem", { name: "Upravit" }).click();
  await expect(menu).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Úprava řádku 14" })).toBeVisible();
});
