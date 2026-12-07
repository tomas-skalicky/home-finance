import { expect, test } from "./fixtures";

// covers: SCN-LIST-COLUMNS
test("empty columns and what stands right of the table are not shown", async ({ page, app, sheets, demoId }) => {
  // Row 3 is the header row of "Příjmy a výdaje": a column left empty, a spacer, then a global check.
  const width = sheets.row(demoId, "Příjmy a výdaje", 3).length;
  sheets.setCell(demoId, "Příjmy a výdaje", 3, width + 1, "Prázdný sloupec");
  sheets.setCell(demoId, "Příjmy a výdaje", 3, width + 3, "Kontrola řazení");
  sheets.setCell(demoId, "Příjmy a výdaje", 4, width + 3, "OK");
  await app.ready();
  await app.goto("prijmy-vydaje");
  const table = page.getByRole("table");
  await expect(table.getByRole("columnheader", { name: "Datum" })).toBeVisible();
  await expect(table.getByRole("columnheader", { name: "Prázdný sloupec" })).toHaveCount(0);
  await expect(table.getByRole("columnheader", { name: "Kontrola řazení" })).toHaveCount(0);
});

// covers: SCN-COLUMN-FILTER
test("a list of the Seznamy page is filtered by choosing an item", async ({ page, app }) => {
  await app.ready();
  await page.goto("./#/seznamy");
  const rows = page.getByRole("table").locator("tbody tr");
  await expect(rows.first()).toBeVisible();
  await page.getByRole("button", { name: "Filtry sloupců" }).click();
  const item = page.getByRole("combobox", { name: "Položka" });
  await item.click();
  const options = page.getByRole("listbox").getByRole("option");
  const wanted = (await options.first().textContent())!.trim();
  await item.fill(wanted.toUpperCase());
  await options.filter({ hasText: wanted }).first().click();
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText(wanted);
  await page.getByRole("button", { name: "Zrušit filtry" }).click();
  await expect(item).toHaveValue("");
});
