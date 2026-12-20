import { expect, test } from "./fixtures";

// A row's colour: its hue, saturation and whether it is deep (propertyColours.ts).
const colourOf = (row: import("@playwright/test").Locator) =>
  row.evaluate((el) => {
    const style = (el as HTMLElement).style;
    const hue = style.getPropertyValue("--property-hue");
    return hue && `${hue} ${style.getPropertyValue("--property-sat")}${el.classList.contains("property-deep") ? " deep" : ""}`;
  });

// The mean of the red, green and blue of a row's text colour, 0 to 255.
const textLightness = (row: import("@playwright/test").Locator) =>
  row.evaluate((el) => {
    const [r = 0, g = 0, b = 0] = (getComputedStyle(el).color.match(/\d+/g) ?? []).map(Number);
    return (r + g + b) / 3;
  });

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
  const colourA = await colourOf(bytA.first());
  const colourB = await colourOf(bytB.first());
  expect(colourA).not.toBe("");
  expect(colourB).not.toBe("");
  expect(colourA).not.toBe(colourB);
  for (const row of await bytA.all()) expect(await colourOf(row)).toBe(colourA);
  // Byt B (demo) gets a deep colour (forest green), with light text in light mode; Byt A (demo) a light
  // one (gray), with dark text.
  await expect(bytB.first()).toHaveClass(/property-deep/);
  await expect(bytA.first()).not.toHaveClass(/property-deep/);
  expect(await textLightness(bytB.first())).toBeGreaterThan(200);
  expect(await textLightness(bytA.first())).toBeLessThan(60);

  await app.goto("pohledavky-zavazky");
  await page.getByLabel("Na stránku").selectOption("100");
  const receivables = page.getByRole("table").locator("tbody tr");
  const withProperty = receivables.filter({ hasText: "Byt A (demo)" });
  await expect(withProperty).toHaveCount(1);
  expect(await colourOf(withProperty)).toBe(colourA);
  // A row without a property has no colour.
  await expect(receivables.filter({ hasNotText: "Byt A (demo)" }).first()).not.toHaveClass(/property/);
});

// covers: SCN-PROPERTY-COLOUR, SCN-OTHER-SHEETS
test("colours the rows of another sheet whose header is below a title, as Zásoby a majetek", async ({ page, app }) => {
  await app.ready();
  await app.goto("prijmy-vydaje");
  await page.getByLabel("Na stránku").selectOption("100");
  const colourB = await colourOf(page.getByRole("table").locator("tbody tr").filter({ hasText: "Byt B (demo)" }).first());

  await page.getByRole("navigation").getByRole("link", { name: "Další listy" }).click();
  await expect(page.getByLabel("List")).toHaveValue("Zásoby a majetek");
  // The title "Zásoby a majetek (demo)" is in row 1, the header in row 2.
  await expect(page.getByLabel("Řádek záhlaví")).toHaveValue("2");
  await expect(page.locator("table.sheet thead th")).toHaveText(["#", "Datum", "Název", "Druh", "Nemovitost", "Peněžní suma", "Poznámka", "Akce"]);
  const rows = page.locator("table.sheet tbody tr");
  await expect(rows).toHaveCount(3);
  for (const row of await rows.all()) {
    await expect(row).toHaveClass(/property/);
    expect(await colourOf(row)).toBe(colourB);
  }
});

// covers: SCN-PROPERTY-COLOUR, SCN-OTHER-SHEETS
test("colours the rows of another sheet by a column of property names without a property header", async ({ page, app, sheets, demoId }) => {
  // As "Zásoby a majetek" of the owner, which names the property in "Název".
  sheets.setCell(demoId, "Zásoby a majetek", 2, 4, "Umístění");
  await app.ready();
  await app.goto("prijmy-vydaje");
  await page.getByLabel("Na stránku").selectOption("100");
  const colourB = await colourOf(page.getByRole("table").locator("tbody tr").filter({ hasText: "Byt B (demo)" }).first());

  await page.getByRole("navigation").getByRole("link", { name: "Další listy" }).click();
  await expect(page.locator("table.sheet thead th").nth(4)).toHaveText("Umístění");
  const rows = page.locator("table.sheet tbody tr");
  await expect(rows).toHaveCount(3);
  for (const row of await rows.all()) {
    await expect(row).toHaveClass(/property/);
    expect(await colourOf(row)).toBe(colourB);
  }
});
