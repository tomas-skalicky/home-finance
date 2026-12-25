import { TEMPLATE_HEADER_ROW } from "@home-finance/rules";
import { expect, test, type Page, rowAction } from "./fixtures";

// 25 April 2026, as in alerts.spec.ts.
test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-04-25T10:00:00+02:00"));
});

const form = (page: Page) => page.locator("form.add-row").filter({ has: page.getByRole("heading", { name: /Nové upozornění|Úprava upozornění/ }) });
const field = (page: Page, label: string) =>
  form(page)
    .locator("label")
    .filter({ has: page.locator("span", { hasText: new RegExp(`^${label.replace(/[()]/g, "\\$&")}$`) }) })
    .locator("input, select");

async function openAlerts(page: Page, app: { ready(): Promise<void> }) {
  await app.ready();
  await page.getByRole("navigation").getByRole("link", { name: "Upozornění" }).click();
  await expect(page.getByRole("heading", { name: "Návrhy", exact: true })).toBeVisible();
}

// covers: SCN-ALERT-ADD
test("adds an alert with every field, checking the values first", async ({ page, app, sheets, demoId }) => {
  await openAlerts(page, app);
  await page.getByRole("button", { name: "Přidat upozornění" }).click();
  await expect(form(page).getByRole("heading")).toHaveText("Nové upozornění");

  await field(page, "Odběratel (nájemce)").fill("Nájemce C (demo)");
  await field(page, "E-mail dlužníka").fill("najemce.c(at)example.com");
  await field(page, "Typ pohledávky").fill("Služby");
  await field(page, "Částka").fill("1 500,50");
  await field(page, "Opakování").selectOption("quarterly");
  await field(page, "Den splatnosti").fill("10");
  await field(page, "Měsíc splatnosti (1–12)").fill("13");
  await field(page, "Tolerance (dny)").fill("7");
  await field(page, "Upozorněno za období").fill("2026-04");
  await field(page, "Poznámka").fill("čtvrtletní služby");
  await form(page).getByRole("button", { name: "Uložit", exact: true }).click();
  await expect(form(page).locator("small.error")).toHaveText([
    "Zadejte e-mailovou adresu, například najemce@example.com, nebo pole nechte prázdné.",
    "Zadejte celé číslo od 1 do 12.",
    "Zadejte období jako 2026-Q2, nebo pole nechte prázdné.",
  ]);

  await field(page, "E-mail dlužníka").fill("najemce.c@example.com");
  await field(page, "Měsíc splatnosti (1–12)").fill("1");
  await field(page, "Upozorněno za období").fill("2026-Q1");
  await form(page).getByRole("checkbox").uncheck();
  await form(page).getByRole("button", { name: "Uložit", exact: true }).click();
  await expect(page.getByText("Upozornění pro Nájemce C (demo) bylo přidáno.")).toBeVisible();
  // C has no template for "Služby": one is created (SCN-ALERT-ADD), with the alert switched off as
  // entered. Stored as given: the period stays text, the amount a number.
  expect(sheets.row(demoId, "Opakované položky", 1)).toEqual(TEMPLATE_HEADER_ROW);
  expect(sheets.row(demoId, "Opakované položky", 2)).toEqual([
    "ano",
    "Pohledávka",
    "Služby",
    "Nájemce C (demo)",
    "",
    "",
    1500.5,
    "ne",
    "čtvrtletně",
    10,
    "měsíce, za nějž se platí",
    1,
    "Příjem",
    "",
    "",
    "čtvrtletní služby",
    ...Array<string>(6).fill(""),
    "ne",
    "najemce.c@example.com",
    7,
    "2026-Q1",
  ]);
  const card = page.locator(".cards li").filter({ hasText: "Nájemce C (demo)" });
  await expect(card).toContainText("vypnuto");
  await expect(card).toContainText("E-mail dlužníka: najemce.c@example.com");
});

// covers: SCN-ALERT-ADD
test("refuses a second alert for the same tenant and type", async ({ page, app }) => {
  await openAlerts(page, app);
  await page.locator(".add-row").filter({ hasText: "Nájemce A (demo)" }).getByRole("checkbox").check();
  await page.getByRole("button", { name: "Uložit vybrané (1)" }).click();
  await expect(page.getByText("Uloženo: 1")).toBeVisible();

  await page.getByRole("button", { name: "Přidat upozornění" }).click();
  await field(page, "Odběratel (nájemce)").fill("Nájemce A (demo)");
  await field(page, "Typ pohledávky").fill("Nájemné");
  await form(page).getByRole("button", { name: "Uložit", exact: true }).click();
  await expect(form(page).locator("small.error")).toHaveText(["Upozornění pro Nájemce A (demo) (Nájemné) už existuje."]);
  await form(page).getByRole("button", { name: "Zrušit" }).click();
  await expect(form(page)).toHaveCount(0);
});

// covers: SCN-ALERT-ADD, SCN-ALERT-PROPOSE
test("opens a proposal in the form, prefilled", async ({ page, app }) => {
  await openAlerts(page, app);
  await rowAction(page.locator(".add-row").filter({ hasText: "Nájemce C (demo)" }), "Otevřít ve formuláři");
  await expect(field(page, "Odběratel (nájemce)")).toHaveValue("Nájemce C (demo)");
  await expect(field(page, "Typ pohledávky")).toHaveValue("Nájemné");
  await expect(field(page, "Částka")).toHaveValue("9000");
  await expect(field(page, "Den splatnosti")).toHaveValue("5");
});

// covers: SCN-ALERT-EDIT
test("edits every field of a saved alert", async ({ page, app, sheets, demoId }) => {
  await openAlerts(page, app);
  await page.locator(".add-row").filter({ hasText: "Nájemce A (demo)" }).getByRole("checkbox").check();
  await page.getByRole("button", { name: "Uložit vybrané (1)" }).click();
  const card = page.locator(".cards li").filter({ hasText: "Nájemce A (demo)" });
  await expect(card).toContainText("2026-04: 10 dní po splatnosti");

  // The form opens above the lists, so the page scrolls up to it and the cursor goes to its first text field.
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await rowAction(card, "Upravit");
  await expect(form(page).getByRole("heading")).toHaveText("Úprava upozornění: Nájemce A (demo)");
  await expect(form(page).getByRole("heading")).toBeInViewport();
  await expect(field(page, "Odběratel (nájemce)")).toBeFocused();
  await expect(field(page, "Den splatnosti")).toHaveValue("15");
  await field(page, "Částka").fill("16000");
  await field(page, "E-mail dlužníka").fill("novy.najemce@example.com");
  await field(page, "Tolerance (dny)").fill("12");
  await field(page, "Upozorněno za období").fill("2026-03");
  await field(page, "Poznámka").fill("nová nájemní smlouva");
  await form(page).getByRole("button", { name: "Uložit", exact: true }).click();

  await expect(page.getByText("Upozornění pro Nájemce A (demo) bylo uloženo.")).toBeVisible();
  // The template's row: the amount and note are the template's, the rest the alert's.
  const row = sheets.row(demoId, "Opakované položky", 2);
  const at = (header: string) => row[(TEMPLATE_HEADER_ROW as readonly string[]).indexOf(header)];
  expect(["Částka", "Poznámka", "Upozornit", "E-mail dlužníka", "Tolerance (dny)", "Upozorněno za období"].map(at)).toEqual([
    16000,
    "nová nájemní smlouva",
    "ano",
    "novy.najemce@example.com",
    12,
    "2026-03",
  ]);
  expect(sheets.row(demoId, "Opakované položky", 3)).toEqual([]);
  // 12 days' grace: on 25 April the April deadline is still ahead, so March is checked, and the
  // edited "Upozorněno za období" says March was already alerted.
  await expect(card).toContainText("2026-03: upozornění už bylo odesláno.");
  await expect(card).toContainText("nová nájemní smlouva");
});

// covers: SCN-SESSION-EXPIRED, SCN-ALERT-ADD
test("keeps the alert form when the sign-in expires", async ({ page, app, sheets }) => {
  await openAlerts(page, app);
  await page.getByRole("button", { name: "Přidat upozornění" }).click();
  await field(page, "Odběratel (nájemce)").fill("Nájemce C (demo)");
  await field(page, "Typ pohledávky").fill("Služby");
  sheets.expired = true;
  await form(page).getByRole("button", { name: "Uložit", exact: true }).click();
  await expect(page.getByRole("alert")).toHaveText("Platnost přihlášení vypršela. Přihlaste se znovu.");
  sheets.expired = false;
  await page.getByRole("button", { name: "Přihlásit se znovu" }).click();
  await expect(page.getByRole("alert")).toHaveCount(0);
  await expect(field(page, "Odběratel (nájemce)")).toHaveValue("Nájemce C (demo)");
  await form(page).getByRole("button", { name: "Uložit", exact: true }).click();
  await expect(page.getByText("Upozornění pro Nájemce C (demo) bylo přidáno.")).toBeVisible();
  await expect(form(page)).toHaveCount(0);
});
