// The overdue alert as a flag on the template of a recurring receivable (SCN-ALERT-TEMPLATE).
import { PROPERTY_HEADER, TEMPLATE_HEADER_ROW } from "@home-finance/rules";
import { expect, test, type Page, rowAction } from "./fixtures";

// 25 April 2026, as in alerts.spec.ts: tenant A's April rent is unpaid, B's paid.
test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-04-25T10:00:00+02:00"));
});

// "Opakované položky" before properties were part of an item, without the property column; as #25
// made it, also without the alert columns.
// Without the columns of SCN-TEMPLATE-VALUES either ("Interní číslo dokladu" and the others).
const EXTRA = [
  "Den splatnosti je dnem",
  "Interní číslo dokladu",
  "Vystavil",
  "Externí číslo dokladu",
  "Variabilní symbol",
  "Banka / Interní doklad / Pokladna",
  "Název",
];
const NO_PROPERTY_HEADER = TEMPLATE_HEADER_ROW.filter((h) => h !== PROPERTY_HEADER && !EXTRA.includes(h));
const OLD_TEMPLATES_HEADER = NO_PROPERTY_HEADER.slice(0, 14);
// A row of rentTemplate for a sheet with the property column, without properties.
const withProperty = <T>(row: T[]): (T | string)[] => [...row.slice(0, 4), "", ...row.slice(4)];
const rentTemplate = (tenant: string, amount: number, dueDay: number) => [
  "ano",
  "Pohledávka",
  "Nájemné",
  tenant,
  "Krátkodobá",
  amount,
  "ano",
  "měsíčně",
  dueDay,
  "",
  "Příjem",
  "PD",
  "Nájemné",
  "",
];
const ALERTS_HEADER = [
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
  "Stav",
];

const proposal = (page: Page, tenant: string) => page.locator(".add-row").filter({ hasText: tenant });
const savedAlerts = (page: Page) => page.locator("section[aria-labelledby=alert-saved] .cards li");
const cell = (row: unknown[], header: string) => row[(TEMPLATE_HEADER_ROW as readonly string[]).indexOf(header)];
const oldCell = (row: unknown[], header: string) => row[NO_PROPERTY_HEADER.indexOf(header)];
const templateField = (page: Page, label: string) =>
  page
    .locator("form.add-row")
    .locator("label")
    .filter({ has: page.locator("span", { hasText: new RegExp(`^${label.replace(/[/()]/g, "\\$&")}$`) }) })
    .locator("select, input");

async function open(page: Page, app: { ready(): Promise<void> }, link: string) {
  await app.ready();
  await page.getByRole("navigation").getByRole("link", { name: link }).click();
}

// covers: SCN-ALERT-MIGRATE
test("moves the definitions of the old Upozornění onto templates, keeping the rejected proposals", async ({ page, app, sheets, demoId }) => {
  sheets.addSheet(demoId, "Opakované položky", [OLD_TEMPLATES_HEADER, rentTemplate("Nájemce B (demo)", 12500, 10)]);
  sheets.addSheet(demoId, "Upozornění", [
    ALERTS_HEADER,
    ["ano", "Nájemce A (demo)", "najemce.a@example.com", "Nájemné", 15000, "měsíčně", 15, "", 8, "2026-04", "", ""],
    ["ne", "Nájemce C (demo)", "", "Nájemné", 9000, "měsíčně", 5, "", 5, "", "", "zamítnuto"],
    ["ano", "Nájemce B (demo)", "najemce.b@example.com", "Nájemné", 12000, "měsíčně", 10, "", 5, "", "", ""],
  ]);
  await open(page, app, "Upozornění");
  const legacy = page.locator("section[aria-labelledby=alert-legacy]");
  await expect(legacy.locator("li")).toHaveText(["Nájemce A (demo) (Nájemné)", "Nájemce B (demo) (Nájemné)"]);
  // Waiting items are neither saved alerts nor proposals.
  await expect(savedAlerts(page)).toHaveCount(0);
  await expect(page.locator(".add-row")).toHaveCount(0);

  await page.getByRole("button", { name: "Převést do šablon (2)" }).click();
  await expect(page.getByText("Převedeno do šablon: 2.")).toBeVisible();
  await expect(page.getByRole("list", { name: "Výsledek převodu" }).locator("li")).toHaveText([
    "Nájemce A (demo) (Nájemné): vytvořena nová šablona. Zkontrolujte v „Opakované položky“ druh pohledávky a úhradu.",
    "Nájemce B (demo) (Nájemné): upozornění zapsáno do šablony; šablona měla jiné hodnoty (částka), ty zůstaly.",
  ]);
  await expect(legacy).toHaveCount(0);

  // The alert columns are added at the end of the older header row; no property column is needed.
  expect(sheets.row(demoId, "Opakované položky", 1)).toEqual(NO_PROPERTY_HEADER);
  const b = sheets.row(demoId, "Opakované položky", 2);
  expect([oldCell(b, "Částka"), oldCell(b, "Pevná částka"), oldCell(b, "Upozornit"), oldCell(b, "E-mail dlužníka"), oldCell(b, "Tolerance (dny)")]).toEqual([
    12500,
    "ano",
    "ano",
    "najemce.b@example.com",
    5,
  ]);
  const a = sheets.row(demoId, "Opakované položky", 3);
  expect([
    oldCell(a, "Odběratel / Dodavatel"),
    oldCell(a, "Pevná částka"),
    oldCell(a, "Upozornit"),
    oldCell(a, "Tolerance (dny)"),
    oldCell(a, "Upozorněno za období"),
  ]).toEqual(["Nájemce A (demo)", "ne", "ano", 8, "2026-04"]);
  // Only the rejected proposal is left in "Upozornění".
  expect(sheets.row(demoId, "Upozornění", 2).slice(0, 2)).toEqual(["ne", "Nájemce C (demo)"]);
  expect(sheets.row(demoId, "Upozornění", 3)).toEqual([]);

  await expect(savedAlerts(page).locator("strong")).toHaveText(["Nájemce A (demo)", "Nájemce B (demo)"]);
  await expect(savedAlerts(page).filter({ hasText: "Nájemce A (demo)" })).toContainText("2026-04: upozornění už bylo odesláno.");
  await expect(page.locator("section[aria-labelledby=alert-rejected] .cards li")).toContainText("Nájemce C (demo)");
  await expect(page.locator(".add-row")).toHaveCount(0);
});

// covers: SCN-ALERT-TEMPLATE, SCN-ALERT-PROPOSE
test("turns the alert on in the template form, only for a receivable", async ({ page, app, sheets, demoId }) => {
  sheets.addSheet(demoId, "Opakované položky", [TEMPLATE_HEADER_ROW, withProperty(rentTemplate("Nájemce A (demo)", 15000, 15))]);
  await open(page, app, "Upozornění");
  // A receivable template without a decision is proposed with its own values, pre-selected.
  const a = proposal(page, "Nájemce A (demo)");
  await expect(a).toContainText("ze šablony");
  await expect(a.getByRole("checkbox")).toBeChecked();

  await page.getByRole("navigation").getByRole("link", { name: "Opakované položky" }).click();
  await rowAction(page.locator("table.templates tbody tr"), "Upravit");
  await expect(page.getByRole("heading", { name: "Upozornění na platbu po splatnosti" })).toBeVisible();
  await page.getByRole("checkbox", { name: "Upozornit, když platba nepřijde" }).check();
  // An empty "Tolerance (dny)" is none.
  await expect(templateField(page, "Tolerance (dny)")).toHaveValue("0");
  await templateField(page, "E-mail dlužníka").fill("najemce.a(at)example.com");
  await templateField(page, "Tolerance (dny)").fill("3");
  await page.getByRole("button", { name: "Uložit", exact: true }).click();
  await expect(page.getByText("Zadejte e-mailovou adresu, například najemce@example.com, nebo pole nechte prázdné.")).toBeVisible();
  await templateField(page, "E-mail dlužníka").fill("najemce.a@example.com");
  await page.getByRole("button", { name: "Uložit", exact: true }).click();
  await expect(page.getByText("Šablona pro Nájemce A (demo) byla uložena.")).toBeVisible();
  await expect(page.locator("table.templates tbody tr")).toContainText("upozornění zapnuto");
  const row = sheets.row(demoId, "Opakované položky", 2);
  expect([cell(row, "Upozornit"), cell(row, "E-mail dlužníka"), cell(row, "Tolerance (dny)")]).toEqual(["ano", "najemce.a@example.com", 3]);

  // A liability's template has no alert part.
  await page.getByRole("button", { name: "Přidat šablonu" }).click();
  await templateField(page, "Pohledávka / Závazek").selectOption("Závazek");
  await expect(page.getByRole("heading", { name: "Upozornění na platbu po splatnosti" })).toHaveCount(0);
  await page.getByRole("button", { name: "Zrušit" }).click();

  await page.getByRole("navigation").getByRole("link", { name: "Upozornění" }).click();
  await expect(savedAlerts(page).filter({ hasText: "Nájemce A (demo)" })).toContainText("2026-04: 10 dní po splatnosti 15. 4. 2026.");
  await expect(proposal(page, "Nájemce A (demo)")).toHaveCount(0);
});

// covers: SCN-ALERT-MANAGE
test("switches an alert off and deletes it, keeping the template", async ({ page, app, sheets, demoId }) => {
  await open(page, app, "Upozornění");
  await proposal(page, "Nájemce A (demo)").getByRole("checkbox").check();
  await page.getByRole("button", { name: "Uložit vybrané (1)" }).click();
  const card = savedAlerts(page).filter({ hasText: "Nájemce A (demo)" });

  await rowAction(card, "Vypnout");
  await expect(page.getByText("Upozornění pro Nájemce A (demo) je vypnuté.")).toBeVisible();
  await expect(card).toContainText("vypnuto");
  expect(cell(sheets.row(demoId, "Opakované položky", 2), "Upozornit")).toBe("ne");

  await rowAction(card, "Smazat");
  await expect(page.getByRole("alertdialog")).toContainText("Šablona v „Opakované položky“ zůstane");
  await page.getByRole("alertdialog").getByRole("button", { name: "Smazat" }).click();
  await expect(page.getByText("Upozornění pro Nájemce A (demo) bylo smazáno.")).toBeVisible();
  await expect(savedAlerts(page)).toHaveCount(0);
  const row = sheets.row(demoId, "Opakované položky", 2);
  expect([cell(row, "Odběratel / Dodavatel"), cell(row, "Upozornit") ?? ""]).toEqual(["Nájemce A (demo)", ""]);
  // Undecided again: proposed from its template.
  await expect(proposal(page, "Nájemce A (demo)")).toContainText("ze šablony");
});

// covers: SCN-ALERT-MANAGE, SCN-ALERT-EDIT
test("changes no alert when the row of its template changed meanwhile, and says so", async ({ page, app, sheets, demoId }) => {
  const header = [...NO_PROPERTY_HEADER.slice(0, 4), PROPERTY_HEADER, ...NO_PROPERTY_HEADER.slice(4)];
  const alerted = [...withProperty(rentTemplate("Nájemce A (demo)", 15000, 15)), "ano", "najemce.a@example.com", 5];
  sheets.addSheet(demoId, "Opakované položky", [header, alerted]);
  await open(page, app, "Upozornění");
  // Another item takes the row; afterwards the list is loaded again, the message stays, nothing is written.
  const changeRow = (tenant: string) => sheets.setCell(demoId, "Opakované položky", 2, 4, tenant);
  const expectMoved = async (tenant: string) => {
    await expect(savedAlerts(page).locator("strong")).toHaveText([tenant]);
    await expect(page.getByRole("alert")).toHaveText("Řádek šablony se mezitím změnil. Nic nebylo změněno; seznam je načtený znovu.");
    await expect(page.getByRole("status")).toHaveCount(0);
    const row = sheets.row(demoId, "Opakované položky", 2);
    expect(["Odběratel / Dodavatel", "Částka", "Upozornit"].map((h) => row[header.indexOf(h)])).toEqual([tenant, 15000, "ano"]);
  };

  await expect(savedAlerts(page).locator("strong")).toHaveText(["Nájemce A (demo)"]);
  changeRow("Nájemce X (demo)");
  await rowAction(savedAlerts(page), "Vypnout");
  await expectMoved("Nájemce X (demo)");

  await rowAction(savedAlerts(page), "Smazat");
  changeRow("Nájemce Y (demo)");
  await page.getByRole("alertdialog").getByRole("button", { name: "Smazat" }).click();
  await expectMoved("Nájemce Y (demo)");
  // The confirmation does not stay open for the item that took the row.
  await expect(page.getByRole("alertdialog")).toHaveCount(0);

  await rowAction(savedAlerts(page), "Upravit");
  await templateField(page, "Částka").fill("16000");
  changeRow("Nájemce Z (demo)");
  await page.getByRole("button", { name: "Uložit", exact: true }).click();
  await expectMoved("Nájemce Z (demo)");
  await expect(page.getByRole("heading", { name: /^Úprava upozornění/ })).toHaveCount(0);
});

// covers: SCN-ALERT-SAVE
test("stops saving proposals at a template whose row changed meanwhile, and says how many were saved", async ({ page, app, sheets, demoId }) => {
  sheets.addSheet(demoId, "Opakované položky", [
    TEMPLATE_HEADER_ROW,
    withProperty(rentTemplate("Nájemce A (demo)", 15000, 15)),
    withProperty(rentTemplate("Nájemce B (demo)", 12000, 10)),
  ]);
  await open(page, app, "Upozornění");
  const tenantAndAlert = (rowNumber: number) => {
    const row = sheets.row(demoId, "Opakované položky", rowNumber);
    return [cell(row, "Odběratel / Dodavatel"), cell(row, "Upozornit") ?? ""];
  };

  // The first of the two changed: nothing is saved, and the list is loaded again.
  await expect(proposal(page, "Nájemce A (demo)")).toContainText("ze šablony");
  sheets.setCell(demoId, "Opakované položky", 2, 4, "Nájemce X (demo)");
  await page.getByRole("button", { name: "Uložit vybrané (2)" }).click();
  await expect(proposal(page, "Nájemce X (demo)")).toContainText("ze šablony");
  await expect(page.getByRole("alert")).toHaveText("Řádek šablony pro Nájemce A (demo) se mezitím změnil. Uložená upozornění: 0 z 2; seznam je načtený znovu.");
  await expect(page.getByRole("status")).toHaveCount(0);
  await expect(savedAlerts(page)).toHaveCount(0);
  expect([2, 3].map(tenantAndAlert)).toEqual([
    ["Nájemce X (demo)", ""],
    ["Nájemce B (demo)", ""],
  ]);

  // The second of the two changed (B comes before X): the first stays saved.
  sheets.setCell(demoId, "Opakované položky", 2, 4, "Nájemce Y (demo)");
  await page.getByRole("button", { name: "Uložit vybrané (2)" }).click();
  await expect(proposal(page, "Nájemce Y (demo)")).toContainText("ze šablony");
  await expect(page.getByRole("alert")).toHaveText("Řádek šablony pro Nájemce X (demo) se mezitím změnil. Uložená upozornění: 1 z 2; seznam je načtený znovu.");
  await expect(page.getByRole("status")).toHaveCount(0);
  await expect(savedAlerts(page).locator("strong")).toHaveText(["Nájemce B (demo)"]);
  expect([2, 3].map(tenantAndAlert)).toEqual([
    ["Nájemce Y (demo)", ""],
    ["Nájemce B (demo)", "ano"],
  ]);
});
