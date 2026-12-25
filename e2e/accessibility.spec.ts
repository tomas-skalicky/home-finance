import AxeBuilder from "@axe-core/playwright";
import { TEMPLATE_HEADER_ROW } from "../packages/rules/src/templates";
import { expect, test, type Page, openRowMenu, rowAction } from "./fixtures";

// The rules of WCAG 2.1, levels A and AA, that axe can check by itself: names, roles, contrast, … One
// line per element found, so a failure says what to fix.
async function expectAccessible(page: Page, where: string) {
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  const found = violations.flatMap((v) =>
    v.nodes.map((node) => `${v.id}: ${node.target.join(" ")} (${(node.failureSummary ?? "").split("\n").slice(1).join(";").trim()})`),
  );
  expect.soft(found, where).toEqual([]);
}

const template: Record<string, string | number> = {
  Aktivní: "ano",
  "Pohledávka / Závazek": "Pohledávka",
  "Typ pohledávky / závazku": "Nájemné",
  "Odběratel / Dodavatel": "Nájemce B (demo)",
  "Druh pohledávky / závazku": "Krátkodobá",
  "Pevná částka": "ne",
  Opakování: "měsíčně",
  "Den splatnosti": 10,
  "Druh dokladu": "Příjem",
  Upozornit: "ano",
};

for (const colorScheme of ["light", "dark"] as const) {
  // covers: SCN-ACCESSIBLE
  test(`every page is accessible, ${colorScheme}`, async ({ page, app, sheets, demoId }) => {
    test.slow();
    // Without motion: a page fading in has too little contrast for a moment.
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    await page.clock.setFixedTime(new Date("2026-06-15T10:00:00+02:00"));
    sheets.addSheet(demoId, "Opakované položky", [TEMPLATE_HEADER_ROW, TEMPLATE_HEADER_ROW.map((header) => template[header] ?? "")]);
    // A faulty row.
    sheets.setValues(demoId, "Příjmy a výdaje", "D5", [["PD"]]);
    const open = async (name: string) => {
      await page.getByRole("navigation").getByRole("link", { name, exact: true }).click();
      await expect(page.getByRole("heading", { name, exact: true, level: 2 })).toBeVisible();
      await expect(page.getByText("Pracuji…")).toHaveCount(0);
    };

    await app.goto();
    await expectAccessible(page, "Nastavení, signed out");
    await app.ready();
    await expectAccessible(page, "Nastavení");

    await open("Přehled");
    await expect(page.getByRole("heading", { name: "K zapsání" })).toBeVisible();
    await expectAccessible(page, "Přehled");

    await open("Příjmy a výdaje");
    await page.getByRole("checkbox", { name: "Jen řádky s chybou" }).check();
    await expectAccessible(page, "Příjmy a výdaje, faulty rows");
    await page.getByRole("button", { name: "Přidat řádek" }).click();
    await expect(page.locator("form.add-row select").first()).toBeVisible();
    await expectAccessible(page, "Příjmy a výdaje, form");

    await open("Pohledávky a závazky");
    const row = page.locator("table.sheet tbody tr").last();
    const menu = await openRowMenu(row);
    await expectAccessible(page, "Pohledávky a závazky, menu");
    await menu.press("Escape");
    await rowAction(row, "Smazat");
    await expect(page.getByRole("alertdialog")).toBeVisible();
    await expectAccessible(page, "Pohledávky a závazky, confirmation");
    await page.getByRole("alertdialog").getByRole("button", { name: "Zrušit" }).click();

    await open("Opakované položky");
    await expectAccessible(page, "Opakované položky");
    await page.getByRole("button", { name: "Přidat šablonu" }).click();
    await expectAccessible(page, "Opakované položky, form");

    await open("Upozornění");
    await expect(page.getByRole("heading", { name: "Návrhy", exact: true })).toBeVisible();
    await expectAccessible(page, "Upozornění");

    for (const name of ["Daňový přehled", "Seznamy", "Další listy"]) {
      await open(name);
      await expect(page.locator("table").first()).toBeVisible();
      await expectAccessible(page, name);
    }
  });
}
