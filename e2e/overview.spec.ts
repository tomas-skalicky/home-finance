import { TEMPLATE_HEADER_ROW } from "../packages/rules/src/templates";
import { expect, test, type Page } from "./fixtures";

const section = (page: Page, name: string) => page.getByRole("region", { name });
const template = (values: Record<string, string | number>) => TEMPLATE_HEADER_ROW.map((header) => values[header] ?? "");

// covers: SCN-OVERVIEW
test("shows receivables to be paid, items to record and faulty rows, with links to their pages", async ({ page, app, sheets, demoId }) => {
  await page.clock.setFixedTime(new Date("2026-06-15T10:00:00+02:00"));
  // The rent of Nájemce B is watched, but May and June are not in the sheet.
  const rent = {
    Aktivní: "ano",
    "Pohledávka / Závazek": "Pohledávka",
    "Typ pohledávky / závazku": "Nájemné",
    "Odběratel / Dodavatel": "Nájemce B (demo)",
    "Druh pohledávky / závazku": "Krátkodobá",
    Částka: 12000,
    "Pevná částka": "ne",
    Opakování: "měsíčně",
    "Den splatnosti": 10,
    "Druh dokladu": "Příjem",
    Upozornit: "ano",
    "Tolerance (dny)": 0,
  };
  sheets.addSheet(demoId, "Opakované položky", [TEMPLATE_HEADER_ROW, template(rent)]);
  // An income code on an expense.
  sheets.setValues(demoId, "Příjmy a výdaje", "D5", [["PD"]]);
  await app.ready();
  await page.getByRole("navigation").getByRole("link", { name: "Přehled", exact: true }).click();

  const waiting = section(page, "Pohledávky čekající na úhradu").getByRole("listitem");
  await expect(waiting).toHaveCount(3);
  // The oldest first.
  await expect(waiting.nth(0)).toContainText("Nájemce A (demo)");
  await expect(waiting.nth(0)).toContainText("61 dní po splatnosti");
  await expect(waiting.nth(1)).toContainText("Vyúčtování · splatnost 31. 5. 2026");
  await expect(waiting.nth(2)).toContainText("za 2026-06 není zapsaná, 5 dní po splatnosti");

  await expect(section(page, "K zapsání").getByRole("listitem")).toContainText("splatnost 10. 6. 2026 (2026-06)");
  const faulty = section(page, "Kontrola dat");
  await expect(faulty.getByText("1 řádek s chybou")).toBeVisible();
  await expect(faulty.getByText("všechny řádky odpovídají pravidlům.")).toBeVisible();

  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  await faulty.getByRole("link", { name: "Příjmy a výdaje" }).click();
  await expect(page.getByRole("heading", { name: "Příjmy a výdaje", level: 2 })).toBeVisible();
});

// covers: SCN-OVERVIEW
test("says when nothing needs attention, and works without templates", async ({ page, app }) => {
  await page.clock.setFixedTime(new Date("2026-04-15T10:00:00+02:00"));
  await app.ready();
  await page.getByRole("navigation").getByRole("link", { name: "Přehled", exact: true }).click();
  await expect(page.getByText("Žádná pohledávka není po splatnosti ani uhrazená jen zčásti.")).toBeVisible();
  await expect(page.getByText("Žádná opakovaná položka teď nečeká na zapsání.")).toBeVisible();
});

// covers: SCN-OVERVIEW, SCN-SIGNIN-WEB
test("goes on to the overview after signing in when the app was opened without a page", async ({ page, app, demoId }) => {
  await app.fake({ pick: { id: demoId, name: "Demo" } });
  await page.goto("./");
  await page.getByRole("button", { name: "Přihlásit se přes Google" }).click();
  await page.getByRole("button", { name: "Vybrat tabulku" }).click();
  await expect(page.getByRole("heading", { name: "Přehled", exact: true, level: 2 })).toBeVisible();

  // Next time the spreadsheet is known: signing in is enough.
  await page.goto("about:blank");
  await page.goto("./");
  await page.getByRole("button", { name: "Přihlásit se přes Google" }).click();
  await expect(page.getByRole("heading", { name: "Pohledávky čekající na úhradu" })).toBeVisible();
});
