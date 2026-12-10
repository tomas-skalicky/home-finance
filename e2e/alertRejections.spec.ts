import { expect, test, type Page, rowAction } from "./fixtures";

// 25 April 2026, as in alerts.spec.ts. The demo proposes alerts for tenants A, B and C.
test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-04-25T10:00:00+02:00"));
});

const proposal = (page: Page, tenant: string) => page.locator(".add-row").filter({ hasText: tenant });
const rejectedSection = (page: Page) => page.locator("section[aria-labelledby=alert-rejected]");

async function openAlerts(page: Page, app: { ready(): Promise<void> }) {
  await app.ready();
  await page.getByRole("navigation").getByRole("link", { name: "Upozornění" }).click();
  await expect(page.getByRole("heading", { name: "Návrhy", exact: true })).toBeVisible();
}

// covers: SCN-ALERT-REJECT
test("rejects a proposal, keeps it rejected after a reload and restores it", async ({ page, app, sheets, demoId }) => {
  await openAlerts(page, app);
  await expect(rejectedSection(page)).toContainText("Žádné zamítnuté návrhy.");
  await expect(page.locator(".add-row")).toHaveCount(3);

  await rowAction(proposal(page, "Nájemce C (demo)"), "Zamítnout návrh pro Nájemce C (demo) (Nájemné)");
  await expect(page.getByText("Návrh pro Nájemce C (demo) (Nájemné) byl zamítnut a už se nebude navrhovat.")).toBeVisible();
  await expect(proposal(page, "Nájemce C (demo)")).toHaveCount(0);
  await expect(page.locator(".add-row")).toHaveCount(2);
  const rejected = rejectedSection(page).locator(".cards li");
  await expect(rejected).toHaveCount(1);
  await expect(rejected).toContainText("Nájemce C (demo)");
  await expect(rejected).toContainText("Nájemné");

  // Stored in "Upozornění" (created with the columns "Stav" and "Týkající se těchto nemovitostí"),
  // switched off, so the daily check skips it.
  expect(sheets.row(demoId, "Upozornění", 1).slice(-2)).toEqual(["Stav", "Týkající se těchto nemovitostí"]);
  const row = sheets.row(demoId, "Upozornění", 2);
  expect(row.slice(0, 2)).toEqual(["ne", "Nájemce C (demo)"]);
  expect(row.at(-1)).toBe("zamítnuto");
  // Not an approved definition.
  await expect(page.locator("section[aria-labelledby=alert-saved]")).toContainText("Zatím žádná uložená upozornění.");

  // Read back from the spreadsheet, as another device would: still rejected, still not proposed.
  await page.getByRole("button", { name: "Načíst znovu" }).click();
  await expect(page.getByText("Návrh pro Nájemce C (demo) (Nájemné) byl zamítnut a už se nebude navrhovat.")).toHaveCount(0);
  await expect(rejectedSection(page).locator(".cards li")).toHaveCount(1);
  await expect(page.locator(".add-row")).toHaveCount(2);

  await rowAction(rejectedSection(page), "Obnovit");
  await expect(page.getByText("Návrh pro Nájemce C (demo) (Nájemné) je zpět mezi návrhy.")).toBeVisible();
  await expect(proposal(page, "Nájemce C (demo)")).toBeVisible();
  await expect(rejectedSection(page)).toContainText("Žádné zamítnuté návrhy.");
  expect(sheets.row(demoId, "Upozornění", 2)).toEqual([]);
});

// covers: SCN-ALERT-REJECT
test("never proposes an item that is approved or rejected, and refuses to add a rejected one by hand", async ({ page, app }) => {
  await openAlerts(page, app);
  await proposal(page, "Nájemce A (demo)").getByRole("checkbox").check();
  await page.getByRole("button", { name: "Uložit vybrané (1)" }).click();
  await expect(page.getByText("Uloženo: 1")).toBeVisible();
  await rowAction(proposal(page, "Nájemce B (demo)"), "Zamítnout návrh pro Nájemce B (demo) (Nájemné)");
  await expect(page.getByText("Návrh pro Nájemce B (demo) (Nájemné) byl zamítnut a už se nebude navrhovat.")).toBeVisible();

  // A is approved, B rejected: only C is still pending, once.
  await expect(page.locator(".add-row")).toHaveCount(1);
  await expect(proposal(page, "Nájemce C (demo)")).toHaveCount(1);
  await expect(page.locator("section[aria-labelledby=alert-saved] .cards li")).toHaveCount(1);
  await expect(rejectedSection(page).locator(".cards li")).toHaveCount(1);

  await page.getByRole("button", { name: "Přidat upozornění" }).click();
  const form = page.locator("form.add-row").filter({ has: page.getByRole("heading", { name: "Nové upozornění" }) });
  await form.getByLabel("Odběratel (nájemce)").fill("Nájemce B (demo)");
  await form.getByLabel("Typ pohledávky").fill("Nájemné");
  await form.getByRole("button", { name: "Uložit" }).click();
  await expect(form.locator("small.error")).toHaveText("Návrh pro Nájemce B (demo) (Nájemné) je zamítnutý. Obnovte ho v části „Zamítnuté návrhy“.");
});

// covers: SCN-ALERT-REJECT, SCN-ALERT-MIGRATE
test("adds the column Stav to an alerts sheet made before it existed when a proposal is rejected", async ({ page, app, sheets, demoId }) => {
  const spreadsheet = sheets.spreadsheets.get(demoId)!;
  sheets.batchUpdate(spreadsheet, [{ addSheet: { properties: { title: "Upozornění" } } }]);
  const older = [
    "Aktivní",
    "Odběratel",
    "E-mail dlužníka",
    "Typ pohledávky",
    "Částka",
    "Opakování",
    "Den splatnosti",
    "Měsíc splatnosti",
    "Tolerance (dny)",
    "Upozorněno za období",
    "Poznámka",
  ];
  sheets.write(spreadsheet, "'Upozornění'!A1", [older, ["ano", "Nájemce A (demo)", "", "Nájemné", 15000, "měsíčně", 15, "", 5, "", ""]], false);
  await openAlerts(page, app);
  // Without "Stav" every row is a definition from before alerts moved onto templates (SCN-ALERT-MIGRATE), waiting for the migration.
  await expect(page.locator("section[aria-labelledby=alert-legacy] li")).toHaveText(["Nájemce A (demo) (Nájemné)"]);
  await expect(page.locator("section[aria-labelledby=alert-saved] .cards li")).toHaveCount(0);
  await expect(page.getByRole("alert")).toHaveCount(0);

  await rowAction(proposal(page, "Nájemce B (demo)"), "Zamítnout návrh pro Nájemce B (demo) (Nájemné)");
  await expect(rejectedSection(page).locator(".cards li")).toContainText("Nájemce B (demo)");
  expect(sheets.row(demoId, "Upozornění", 1)).toEqual([...older, "Stav"]);
  expect(sheets.row(demoId, "Upozornění", 2).slice(0, 2)).toEqual(["ano", "Nájemce A (demo)"]);
  const rejected = sheets.row(demoId, "Upozornění", 3);
  expect(rejected.slice(0, 2)).toEqual(["ne", "Nájemce B (demo)"]);
  expect(rejected[older.length]).toBe("zamítnuto");
  await expect(page.locator("section[aria-labelledby=alert-legacy] li")).toHaveCount(1);
});
