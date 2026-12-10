import { expect, test } from "./fixtures";

const hueOf = (row: import("@playwright/test").Locator) => row.evaluate((el) => (el as HTMLElement).style.getPropertyValue("--property-hue"));

// covers: SCN-PROPERTY-COLOUR
test("a property has one colour of its own in every list", async ({ page, app, sheets, demoId }) => {
  // "Pohledávky a závazky" of the demo has no property column: one is added, with Byt A on row 7.
  const column = sheets.row(demoId, "Pohledávky a závazky", 6).length + 1;
  sheets.setCell(demoId, "Pohledávky a závazky", 6, column, "Týkající se těchto nemovitostí");
  sheets.setCell(demoId, "Pohledávky a závazky", 7, column, "Byt A (demo)");
  await app.ready();

  await app.goto("prijmy-vydaje");
  await page.getByLabel("Na stránku").selectOption("100");
  const rows = page.getByRole("table").locator("tbody tr");
  const bytA = rows.filter({ hasText: "Byt A (demo)" });
  const bytB = rows.filter({ hasText: "Byt B (demo)" });
  await expect(bytA.first()).toHaveClass(/property/);
  const hueA = await hueOf(bytA.first());
  const hueB = await hueOf(bytB.first());
  expect(hueA).not.toBe("");
  expect(hueB).not.toBe("");
  expect(hueA).not.toBe(hueB);
  for (const row of await bytA.all()) expect(await hueOf(row)).toBe(hueA);

  await app.goto("pohledavky-zavazky");
  await page.getByLabel("Na stránku").selectOption("100");
  const receivables = page.getByRole("table").locator("tbody tr");
  const withProperty = receivables.filter({ hasText: "Byt A (demo)" });
  await expect(withProperty).toHaveCount(1);
  expect(await hueOf(withProperty)).toBe(hueA);
  // A row without a property has no colour.
  await expect(receivables.filter({ hasNotText: "Byt A (demo)" }).first()).not.toHaveClass(/property/);
});

// covers: SCN-PROPERTY-COLOUR, SCN-OTHER-SHEETS
test("colours the rows of another sheet whose header is below a title, as Zásoby a majetek", async ({ page, app }) => {
  await app.ready();
  await app.goto("prijmy-vydaje");
  await page.getByLabel("Na stránku").selectOption("100");
  const hueB = await hueOf(page.getByRole("table").locator("tbody tr").filter({ hasText: "Byt B (demo)" }).first());

  await page.getByRole("navigation").getByRole("link", { name: "Další listy" }).click();
  await expect(page.getByLabel("List")).toHaveValue("Zásoby a majetek");
  // The title "Zásoby a majetek (demo)" is in row 1, the header in row 2.
  await expect(page.getByLabel("Řádek záhlaví")).toHaveValue("2");
  await expect(page.locator("table.sheet thead th")).toHaveText(["#", "Datum", "Název", "Druh", "Nemovitost", "Peněžní suma", "Poznámka", "Akce"]);
  const rows = page.locator("table.sheet tbody tr");
  await expect(rows).toHaveCount(3);
  for (const row of await rows.all()) {
    await expect(row).toHaveClass(/property/);
    expect(await hueOf(row)).toBe(hueB);
  }
});

// covers: SCN-PROPERTY-COLOUR, SCN-OTHER-SHEETS
test("colours the rows of another sheet by a column of property names without a property header", async ({ page, app, sheets, demoId }) => {
  // As "Zásoby a majetek" of the owner, which names the property in "Název".
  sheets.setCell(demoId, "Zásoby a majetek", 2, 4, "Umístění");
  await app.ready();
  await app.goto("prijmy-vydaje");
  await page.getByLabel("Na stránku").selectOption("100");
  const hueB = await hueOf(page.getByRole("table").locator("tbody tr").filter({ hasText: "Byt B (demo)" }).first());

  await page.getByRole("navigation").getByRole("link", { name: "Další listy" }).click();
  await expect(page.locator("table.sheet thead th").nth(4)).toHaveText("Umístění");
  const rows = page.locator("table.sheet tbody tr");
  await expect(rows).toHaveCount(3);
  for (const row of await rows.all()) {
    await expect(row).toHaveClass(/property/);
    expect(await hueOf(row)).toBe(hueB);
  }
});
