import { expect, test } from "./fixtures";

// 25 April 2026: tenant A's April rent (due 15th, 5 days' grace) is unpaid; tenant B's is paid.
test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-04-25T10:00:00+02:00"));
});

const proposal = (page: import("@playwright/test").Page, tenant: string) => page.locator(".add-row").filter({ hasText: tenant });

// covers: SCN-ALERT-PROPOSE
test("proposes the recurring rents with evidence and e-mail", async ({ page, app }) => {
  await app.ready();
  await page.getByRole("navigation").getByRole("link", { name: "Upozornění" }).click();
  await expect(page.getByRole("heading", { name: "Návrhy" })).toBeVisible();

  const a = proposal(page, "Nájemce A (demo)");
  await expect(a).toContainText("4× splatnost od 15. 1. 2026 do 15. 4. 2026, z toho nezaplaceno: 1.");
  await expect(a).toContainText("E-mail nájemce: najemce.a@example.com");
  await expect(a.getByLabel("Den splatnosti")).toHaveValue("15");
  await expect(a.getByLabel("Částka")).toHaveValue("15000");
  await expect(proposal(page, "Nájemce B (demo)").getByLabel("Den splatnosti")).toHaveValue("10");
  // At least one proposal per tenant: C has a single receivable, so it gets a starting point.
  await expect(page.locator(".add-row")).toHaveCount(3);
  const c = proposal(page, "Nájemce C (demo)");
  await expect(c).toContainText("(návrh k doplnění)");
  await expect(c).toContainText("Jen 1× splatnost (poslední 5. 4. 2026), z toho nezaplaceno: 0.");
  await expect(c.getByLabel("Den splatnosti")).toHaveValue("5");
});

// covers: SCN-ALERT-SAVE, SCN-OVERDUE-CHECK
test("saves confirmed proposals and shows today's status", async ({ page, app, sheets, demoId }) => {
  await app.ready();
  await page.getByRole("navigation").getByRole("link", { name: "Upozornění" }).click();
  await proposal(page, "Nájemce A (demo)").getByRole("checkbox").check();
  await proposal(page, "Nájemce B (demo)").getByRole("checkbox").check();
  await proposal(page, "Nájemce B (demo)").getByLabel("Tolerance (dny)").fill("3");
  await page.getByRole("button", { name: "Uložit vybrané (2)" }).click();

  await expect(page.getByText("Uloženo: 2")).toBeVisible();
  expect(sheets.row(demoId, "Upozornění", 1)).toEqual([
    "Aktivní",
    "Odběratel",
    "Typ pohledávky",
    "Částka",
    "Opakování",
    "Den splatnosti",
    "Měsíc splatnosti",
    "Tolerance (dny)",
    "Upozorněno za období",
    "Poznámka",
  ]);
  expect(sheets.row(demoId, "Upozornění", 2)).toEqual(["ano", "Nájemce A (demo)", "Nájemné", 15000, "měsíčně", 15, "", 5]);
  expect(sheets.row(demoId, "Upozornění", 3)).toEqual(["ano", "Nájemce B (demo)", "Nájemné", 12000, "měsíčně", 10, "", 3]);

  const saved = page.locator(".cards li");
  await expect(saved.filter({ hasText: "Nájemce A (demo)" })).toContainText("2026-04: 10 dní po splatnosti 15. 4. 2026. Apps Script by dnes upozornil.");
  await expect(saved.filter({ hasText: "Nájemce B (demo)" })).toContainText("2026-04: zaplaceno.");
  // Only tenant C is left without a saved definition.
  await expect(page.locator(".add-row")).toHaveCount(1);
  await expect(proposal(page, "Nájemce C (demo)")).toBeVisible();
});

// covers: SCN-ALERT-SAVE
test("checks the entered numbers before saving", async ({ page, app, sheets, demoId }) => {
  await app.ready();
  await page.getByRole("navigation").getByRole("link", { name: "Upozornění" }).click();
  const a = proposal(page, "Nájemce A (demo)");
  await a.getByRole("checkbox").check();
  await a.getByLabel("Den splatnosti").fill("40");
  await a.getByLabel("Částka").fill("hodně");
  await page.getByRole("button", { name: "Uložit vybrané (1)" }).click();
  await expect(a.locator("small.error")).toHaveText(["Zadejte částku, například 15000 nebo 15 000,50.", "Zadejte celé číslo od 1 do 31."]);
  expect(sheets.spreadsheets.get(demoId)!.sheets.map((s) => s.title)).not.toContain("Upozornění");
});

// covers: SCN-ALERT-PROPOSE
test("lets the user pick the paid column when detection is wrong", async ({ page, app }) => {
  await app.ready();
  await page.getByRole("navigation").getByRole("link", { name: "Upozornění" }).click();
  await page
    .locator("section[aria-labelledby=alert-columns] label")
    .filter({ has: page.locator("span", { hasText: /^Uhrazeno$/ }) })
    .locator("select")
    .selectOption({ label: "nenalezeno" });
  await expect(proposal(page, "Nájemce B (demo)")).toContainText("z toho nezaplaceno: 4.");
});
