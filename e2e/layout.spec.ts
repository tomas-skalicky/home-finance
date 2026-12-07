import { expect, test, type Page } from "./fixtures";

// The page itself never scrolls sideways (wide tables scroll inside their own box). On a phone a
// sideways overflow makes the layout jump and taps miss.
async function expectNoSidewaysOverflow(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
}

test("no page overflows the screen sideways, also with a form open", async ({ page, app, sheets, demoId }) => {
  sheets.addSheet(demoId, "Nájemní smlouvy", [
    ["Nemovitost", "Od", "Nájemné", "Stav"],
    ["Byt A (demo) s dlouhým názvem, který se nevejde na šířku telefonu", "1. 1. 2025", 15000, "platná"],
  ]);
  // A list whose name is wider than a phone: a select is as wide as its longest option.
  const namedRanges = sheets.spreadsheets.get(demoId)!.namedRanges;
  const someList = [...namedRanges.values()].find((range) => range.sheet === "Seznamy")!;
  namedRanges.set("seznam_s_velmi_dlouhym_nazvem_ktery_se_nevejde_na_sirku_telefonu", { ...someList });
  await app.ready();
  await expectNoSidewaysOverflow(page);
  const nav = page.getByRole("navigation");

  await nav.getByRole("link", { name: "Příjmy a výdaje" }).click();
  await expect(page.locator("table.sheet")).toBeVisible();
  await expectNoSidewaysOverflow(page);
  await page.getByRole("button", { name: "Přidat řádek" }).click();
  await expect(page.getByRole("heading", { name: "Nový řádek" })).toBeVisible();
  await expectNoSidewaysOverflow(page);

  await nav.getByRole("link", { name: "Pohledávky a závazky" }).click();
  await expect(page.locator(".pager")).toBeVisible();
  await expectNoSidewaysOverflow(page);

  await nav.getByRole("link", { name: "Upozornění" }).click();
  await expect(page.getByRole("heading", { name: "Návrhy", exact: true })).toBeVisible();
  await expectNoSidewaysOverflow(page);
  await page.getByRole("button", { name: "Přidat upozornění" }).click();
  await expect(page.getByRole("heading", { name: "Nové upozornění" })).toBeVisible();
  await expectNoSidewaysOverflow(page);

  await nav.getByRole("link", { name: "Daňový přehled" }).click();
  await expect(page.getByRole("table", { name: "Součty za rok 2026 podle nemovitostí" })).toBeVisible();
  await expectNoSidewaysOverflow(page);

  await nav.getByRole("link", { name: "Seznamy" }).click();
  // The tax overview has several tables: wait until the page has changed before looking for one.
  await expect(page.getByRole("heading", { name: "Seznamy", level: 2 })).toBeVisible();
  await expect(page.locator("table.sheet")).toBeVisible();
  await expectNoSidewaysOverflow(page);

  await nav.getByRole("link", { name: "Další listy" }).click();
  await expect(page.locator("table.sheet")).toBeVisible();
  await expectNoSidewaysOverflow(page);
});
