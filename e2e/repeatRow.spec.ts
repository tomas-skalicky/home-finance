import { expect, test, type Page } from "./fixtures";

// A form field by its exact label (option texts must not match).
const field = (page: Page, label: string) =>
  page
    .locator(".add-row label")
    .filter({ has: page.locator("span", { hasText: new RegExp(`^${label.replace(/[/()]/g, "\\$&")}$`) }) })
    .locator("select, input");
const row = (page: Page, rowNumber: number) =>
  page.locator("table.sheet tbody tr").filter({ has: page.locator("td:first-child", { hasText: new RegExp(`^${rowNumber}$`) }) });

// covers: SCN-REPEAT-ROW
test("repeats a receivable a month later in two clicks", async ({ page, app, sheets, demoId }) => {
  await app.ready();
  await page.getByRole("navigation").getByRole("link", { name: "Pohledávky a závazky" }).click();
  // Row 15: Nájemce B's April rent, paid.
  await row(page, 15).getByRole("button", { name: "Zopakovat" }).click();
  await expect(page.getByRole("heading", { name: "Nový řádek podle řádku 15" })).toBeVisible();
  await expect(field(page, "Datum vzniku")).toHaveValue("1. 5. 2026");
  await expect(field(page, "Pohledávka / Závazek")).toHaveValue("Pohledávka");
  await expect(field(page, "Typ pohledávky / závazku")).toHaveValue("Nájemné");
  await expect(field(page, "Odběratel / Dodavatel")).toHaveValue("Nájemce B (demo)");
  await expect(field(page, "Druh pohledávky / závazku")).toHaveValue("Krátkodobá");
  await expect(field(page, "Částka")).toHaveValue("12\u00a0000,00");
  await expect(field(page, "Splatnost")).toHaveValue("10. 5. 2026");
  await expect(field(page, "Uhrazeno")).toHaveValue("");

  await page.getByRole("button", { name: "Uložit", exact: true }).click();
  await expect(page.getByText("Řádek 19 byl uložen.")).toBeVisible();
  expect(sheets.row(demoId, "Pohledávky a závazky", 19)).toEqual([46143, "Pohledávka", "Nájemné", "Nájemce B (demo)", "Krátkodobá", 12000, 46152]);
  // The source row is untouched, and the new row gets the dependent dropdowns like any added row.
  expect(sheets.row(demoId, "Pohledávky a závazky", 15).at(-1)).toBe("ano");
  expect(sheets.validation(demoId, "Pohledávky a závazky", "D19")).toBe("ONE_OF_RANGE =bereich__odberatelia");
});

// covers: SCN-REPEAT-ROW
test("repeats an income row without its document number and formula cells", async ({ page, app, sheets, demoId }) => {
  sheets.setFormula(demoId, "Příjmy a výdaje", "G6", "=10000+5000", 15000);
  await app.ready();
  await page.getByRole("navigation").getByRole("link", { name: "Příjmy a výdaje" }).click();
  // Row 6: February's rent, P-2026-002.
  await row(page, 6).getByRole("button", { name: "Zopakovat" }).click();
  await expect(field(page, "Datum")).toHaveValue("5. 3. 2026");
  await expect(field(page, "Číslo dokladu")).toHaveValue("");
  await expect(field(page, "Druh dokladu")).toHaveValue("Příjem");
  await expect(field(page, "Daňový / Nedaňový")).toHaveValue("PD");
  await expect(field(page, "Popis transakce")).toHaveValue("Nájemné");
  await expect(field(page, "Částka")).toHaveValue("");

  await field(page, "Číslo dokladu").fill("P-2026-004");
  await field(page, "Částka").fill("15 500");
  await field(page, "Poznámka").fill("březen");
  await page.getByRole("button", { name: "Uložit", exact: true }).click();
  await expect(page.getByText("Řádek 10 byl uložen.")).toBeVisible();
  expect(sheets.row(demoId, "Příjmy a výdaje", 10)).toEqual([46086, "P-2026-004", "Příjem", "PD", "Nájemné", "Byt A (demo)", 15500, "březen"]);
});

// covers: SCN-REPEAT-ROW
test("offers no repeat on a sheet without rules of its own", async ({ page, app, sheets, demoId }) => {
  sheets.addSheet(demoId, "Nájemní smlouvy", [
    ["Nemovitost", "Smlouva od"],
    ["Byt A (demo)", "1. 1. 2025"],
  ]);
  await app.ready();
  await page.getByRole("navigation").getByRole("link", { name: "Další listy" }).click();
  await page.getByLabel("List").selectOption("Nájemní smlouvy");
  await expect(row(page, 2).getByRole("button", { name: "Upravit" })).toBeVisible();
  await expect(row(page, 2).getByRole("button", { name: "Zopakovat" })).toHaveCount(0);
});
