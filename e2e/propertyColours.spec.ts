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
