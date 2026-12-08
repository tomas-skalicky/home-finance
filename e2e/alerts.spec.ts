import { TEMPLATE_HEADER_ROW } from "@home-finance/rules";
import { expect, test } from "./fixtures";

// 25 April 2026: tenant A's April rent (due 15th, 5 days' grace) is unpaid; tenant B's is paid.
test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-04-25T10:00:00+02:00"));
});

const proposal = (page: import("@playwright/test").Page, tenant: string) => page.locator(".add-row").filter({ hasText: tenant });

// covers: SCN-ALERT-PROPOSE
test("proposes the recurring rents with evidence, never the owner's liabilities", async ({ page, app }) => {
  await app.ready();
  await page.getByRole("navigation").getByRole("link", { name: "Upozornění" }).click();
  await expect(page.getByRole("heading", { name: "Návrhy", exact: true })).toBeVisible();

  const a = proposal(page, "Nájemce A (demo)");
  await expect(a).toContainText("4× splatnost od 15. 1. 2026 do 15. 4. 2026, z toho nezaplaceno: 1.");
  // No saved definition for the tenant yet, so no e-mail address to offer.
  await expect(a.getByLabel("E-mail dlužníka")).toHaveValue("");
  await expect(a.getByLabel("Den splatnosti")).toHaveValue("15");
  await expect(a.getByLabel("Částka")).toHaveValue("15000");
  await expect(proposal(page, "Nájemce B (demo)").getByLabel("Den splatnosti")).toHaveValue("10");
  // At least one proposal per tenant with receivables: C has a single receivable, so it gets a
  // starting point. D is a tenant too, but the owner only owes D a deposit (a liability): no proposal.
  await expect(page.locator(".add-row")).toHaveCount(3);
  await expect(proposal(page, "Nájemce D (demo)")).toHaveCount(0);
  await expect(proposal(page, "Energie Demo s.r.o.")).toHaveCount(0);
  const c = proposal(page, "Nájemce C (demo)");
  await expect(c).toContainText("návrh k doplnění");
  await expect(c).toContainText("Jen 1× splatnost (poslední 5. 4. 2026), z toho nezaplaceno: 0.");
  await expect(c.getByLabel("Den splatnosti")).toHaveValue("5");
});

// covers: SCN-ALERT-SAVE, SCN-OVERDUE-CHECK
test("saves confirmed proposals and shows today's status", async ({ page, app, sheets, demoId }) => {
  await app.ready();
  await page.getByRole("navigation").getByRole("link", { name: "Upozornění" }).click();
  await proposal(page, "Nájemce A (demo)").getByRole("checkbox").check();
  await proposal(page, "Nájemce B (demo)").getByRole("checkbox").check();
  await proposal(page, "Nájemce A (demo)").getByLabel("E-mail dlužníka").fill("najemce.a@example.com");
  await proposal(page, "Nájemce B (demo)").getByLabel("Tolerance (dny)").fill("3");
  await page.getByRole("button", { name: "Uložit vybrané (2)" }).click();

  await expect(page.getByText("Uloženo: 2")).toBeVisible();
  // Each confirmed proposal creates the item's template with the alert on (ADR-0014): the payment
  // side guessed, "Pevná částka" "ne", so the daily job does not start writing rows.
  expect(sheets.row(demoId, "Opakované položky", 1)).toEqual(TEMPLATE_HEADER_ROW);
  const rent = ["Pohledávka", "Nájemné"];
  const income = ["Příjem", "PD", "Nájemné", ""];
  expect(sheets.row(demoId, "Opakované položky", 2)).toEqual([
    "ano",
    ...rent,
    "Nájemce A (demo)",
    "",
    "Krátkodobá",
    15000,
    "ne",
    "měsíčně",
    15,
    "měsíce, za nějž se platí",
    "",
    ...income,
    ...Array<string>(6).fill(""),
    "ano",
    "najemce.a@example.com",
    5,
  ]);
  expect(sheets.row(demoId, "Opakované položky", 3)).toEqual([
    "ano",
    ...rent,
    "Nájemce B (demo)",
    "",
    "Krátkodobá",
    12000,
    "ne",
    "měsíčně",
    10,
    "měsíce, za nějž se platí",
    "",
    ...income,
    ...Array<string>(6).fill(""),
    "ano",
    "",
    3,
  ]);
  expect(sheets.spreadsheets.get(demoId)!.sheets.map((s) => s.title)).not.toContain("Upozornění");

  const saved = page.locator(".cards li");
  await expect(saved.filter({ hasText: "Nájemce A (demo)" })).toContainText("2026-04: 10 dní po splatnosti 15. 4. 2026. Apps Script by dnes upozornil.");
  await expect(saved.filter({ hasText: "Nájemce A (demo)" })).toContainText("E-mail dlužníka: najemce.a@example.com");
  await expect(saved.filter({ hasText: "Nájemce B (demo)" })).toContainText("2026-04: zaplaceno.");
  await expect(saved.filter({ hasText: "Nájemce B (demo)" })).toContainText("E-mail dlužníka chybí. Koncept e-mailu dlužníkovi se nevytvoří.");
  // Only tenant C is left without a saved alert.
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
  await a.getByLabel("E-mail dlužníka").fill("najemce A");
  await page.getByRole("button", { name: "Uložit vybrané (1)" }).click();
  await expect(a.locator("small.error")).toHaveText([
    "Zadejte e-mailovou adresu, například najemce@example.com, nebo pole nechte prázdné.",
    "Zadejte částku, například 15000 nebo 15 000,50.",
    "Zadejte celé číslo od 1 do 31.",
  ]);
  expect(sheets.spreadsheets.get(demoId)!.sheets.map((s) => s.title)).not.toContain("Opakované položky");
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

// covers: SCN-ALERT-PROPOSE
test("offers a tenant's saved e-mail address in further proposals for that tenant", async ({ page, app, sheets, demoId }) => {
  // Tenant A also pays for services every month.
  const sheet = sheets.spreadsheets.get(demoId)!.sheets.find((s) => s.title === "Pohledávky a závazky")!;
  ["2026-01", "2026-02", "2026-03"].forEach((month, i) => {
    const row = 19 + i;
    ["Pohledávka", "Služby", "Nájemce A (demo)", "Krátkodobá"].forEach((value, c) => sheet.cells.set(`${row},${c + 2}`, { value }));
    sheet.cells.set(`${row},6`, { value: 2000 });
    sheet.cells.set(`${row},7`, { value: `20. ${Number(month.slice(5))}. 2026` });
  });
  await app.ready();
  await page.getByRole("navigation").getByRole("link", { name: "Upozornění" }).click();
  const rent = page.locator(".add-row").filter({ hasText: "Nájemce A (demo) · Nájemné" });
  await rent.getByRole("checkbox").check();
  await rent.getByLabel("E-mail dlužníka").fill("najemce.a@example.com");
  await page.getByRole("button", { name: "Uložit vybrané (1)" }).click();
  await expect(page.getByText("Uloženo: 1")).toBeVisible();
  await expect(page.locator(".add-row").filter({ hasText: "Nájemce A (demo) · Služby" }).getByLabel("E-mail dlužníka")).toHaveValue("najemce.a@example.com");
});

// covers: SCN-ALERT-SAVE, SCN-ALERT-MIGRATE
test("adds the e-mail column to an alerts sheet made before it existed, so its definitions can be migrated", async ({ page, app, sheets, demoId }) => {
  const spreadsheet = sheets.spreadsheets.get(demoId)!;
  sheets.batchUpdate(spreadsheet, [{ addSheet: { properties: { title: "Upozornění" } } }]);
  const older = [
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
  ];
  sheets.write(spreadsheet, "'Upozornění'!A1", [older, ["ano", "Nájemce A (demo)", "Nájemné", 15000, "měsíčně", 15, "", 5, "", ""]], false);
  await app.ready();
  await page.getByRole("navigation").getByRole("link", { name: "Upozornění" }).click();
  await expect(page.getByRole("alert")).toHaveText("List „Upozornění“ nemá sloupce: E-mail dlužníka.");

  await page.getByRole("button", { name: "Doplnit chybějící sloupce" }).click();
  await expect(page.getByText("Sloupce byly doplněny na konec záhlaví listu „Upozornění“.")).toBeVisible();
  expect(sheets.row(demoId, "Upozornění", 1)).toEqual([...older, "E-mail dlužníka"]);
  // Now readable: the definition waits for the migration.
  await expect(page.locator("section[aria-labelledby=alert-legacy]")).toContainText("Nájemce A (demo) (Nájemné)");
  await expect(page.getByRole("button", { name: "Převést do šablon (1)" })).toBeEnabled();
});
