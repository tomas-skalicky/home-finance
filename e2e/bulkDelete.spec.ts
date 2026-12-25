import { expect, test, type Page } from "./fixtures";

const INCOME = "Příjmy a výdaje";
const row = (page: Page, rowNumber: number) =>
  page.locator("table.sheet tbody tr").filter({ has: page.locator("td:first-child", { hasText: new RegExp(`^${rowNumber}$`) }) });
const selectionBar = (page: Page) => page.getByRole("region", { name: "Výběr" });
const documentNumbers = (sheets: { row(id: string, title: string, n: number): unknown[] }, id: string, first: number, last: number) =>
  Array.from({ length: last - first + 1 }, (_, i) => sheets.row(id, INCOME, first + i)[1]);

async function openIncome(page: Page, app: { ready(): Promise<void> }) {
  await app.ready();
  await page.getByRole("navigation").getByRole("link", { name: INCOME }).click();
  await expect(page.getByText("6 řádků")).toBeVisible();
}

// covers: SCN-BULK-DELETE
test("deletes the selected rows at once, only after confirmation", async ({ page, app, sheets, demoId }) => {
  await openIncome(page, app);
  await expect(selectionBar(page)).toHaveCount(0);
  await row(page, 5).getByRole("checkbox", { name: "Vybrat řádek 5" }).check();
  await page.getByRole("checkbox", { name: "Vybrat řádek 7" }).check();
  await expect(selectionBar(page)).toContainText("Vybráno: 2");

  await selectionBar(page).getByRole("button", { name: "Smazat vybrané (2)" }).click();
  const dialog = page.getByRole("alertdialog");
  await expect(dialog).toContainText("Smazat vybrané řádky (2)?");
  await expect(dialog.locator("li")).toHaveText([/^5: .*V-2026-001/, /^7: .*P-2026-003/]);
  await dialog.getByRole("button", { name: "Zrušit" }).click();
  await expect(dialog).toHaveCount(0);
  expect(documentNumbers(sheets, demoId, 4, 9)).toEqual(["P-2026-001", "V-2026-001", "P-2026-002", "P-2026-003", "V-2026-002", "Z-2026-001"]);

  await selectionBar(page).getByRole("button", { name: "Smazat vybrané (2)" }).click();
  await dialog.getByRole("button", { name: "Smazat", exact: true }).click();
  await expect(page.getByText("Smazané řádky: 5, 7.")).toBeVisible();
  await expect(page.getByText("4 řádky")).toBeVisible();
  expect(documentNumbers(sheets, demoId, 4, 7)).toEqual(["P-2026-001", "P-2026-002", "V-2026-002", "Z-2026-001"]);
  // Loaded again, nothing is selected: the row numbers name other rows now.
  await expect(selectionBar(page)).toHaveCount(0);
  await expect(page.getByRole("checkbox", { name: "Vybrat řádek 5" })).not.toBeChecked();
});

// covers: SCN-BULK-DELETE
test("selects a page, lets hidden rows go and deletes nothing when a selected row changed meanwhile", async ({ page, app, sheets, demoId }) => {
  await openIncome(page, app);
  await page.getByRole("checkbox", { name: "Vybrat řádky na stránce" }).check();
  await expect(selectionBar(page)).toContainText("Vybráno: 6");
  // Rows the search hides leave the selection.
  await page.getByLabel("Hledat").fill("Byt B");
  await expect(selectionBar(page)).toContainText("Vybráno: 2");
  await expect(page.getByRole("checkbox", { name: "Vybrat řádky na stránce" })).toBeChecked();

  await selectionBar(page).getByRole("button", { name: "Smazat vybrané (2)" }).click();
  sheets.setCell(demoId, INCOME, 7, 8, "cizí změna");
  await page.getByRole("alertdialog").getByRole("button", { name: "Smazat", exact: true }).click();
  await expect(page.getByRole("alert")).toHaveText("Nic nebylo smazáno: v tabulce se mezitím změnily vybrané řádky (7). Seznam je načtený znovu.");
  expect(documentNumbers(sheets, demoId, 4, 9)).toEqual(["P-2026-001", "V-2026-001", "P-2026-002", "P-2026-003", "V-2026-002", "Z-2026-001"]);
});

// The header of "Opakované položky", as the app writes it.
const TEMPLATES_HEADER = [
  "Aktivní",
  "Pohledávka / Závazek",
  "Typ pohledávky / závazku",
  "Odběratel / Dodavatel",
  "Týkající se těchto nemovitostí",
  "Druh pohledávky / závazku",
  "Částka",
  "Pevná částka",
  "Opakování",
  "Den splatnosti",
  "Měsíc splatnosti",
  "Druh dokladu",
  "Daňový / Nedaňový",
  "Popis transakce",
  "Poznámka",
];
const rent = (tenant: string, dueDay: number) => [
  "ano",
  "Pohledávka",
  "Nájemné",
  tenant,
  "",
  "Krátkodobá",
  10000,
  "ano",
  "měsíčně",
  dueDay,
  "",
  "Příjem",
  "PD",
  "Nájemné",
];

// covers: SCN-BULK-DELETE
test("deletes selected templates at once", async ({ page, app, sheets, demoId }) => {
  sheets.addSheet(demoId, "Opakované položky", [TEMPLATES_HEADER, rent("Nájemce A (demo)", 15), rent("Nájemce B (demo)", 10), rent("Nájemce C (demo)", 5)]);
  await app.ready();
  await page.getByRole("navigation").getByRole("link", { name: "Opakované položky" }).click();
  await page.getByRole("checkbox", { name: "Vybrat šablonu Nájemce A (demo) || Krátkodobá" }).check();
  await page.getByRole("checkbox", { name: "Vybrat šablonu Nájemce C (demo) || Krátkodobá" }).check();
  await selectionBar(page).getByRole("button", { name: "Smazat vybrané (2)" }).click();
  const dialog = page.getByRole("alertdialog");
  await expect(dialog).toContainText("Smazat vybrané šablony (2)? Zapsané řádky zůstanou.");
  await dialog.getByRole("button", { name: "Smazat", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "Smazané šablony:" })).toContainText("Nájemce A (demo) || Krátkodobá");
  await expect(page.locator("table.templates tbody tr strong")).toHaveText(["Nájemce B (demo) || Krátkodobá"]);
  expect(sheets.row(demoId, "Opakované položky", 2)[3]).toBe("Nájemce B (demo)");
  expect(sheets.row(demoId, "Opakované položky", 3)).toEqual([]);
});

// covers: SCN-BULK-DELETE
test("deletes no template when the row of a selected one changed meanwhile", async ({ page, app, sheets, demoId }) => {
  sheets.addSheet(demoId, "Opakované položky", [TEMPLATES_HEADER, rent("Nájemce A (demo)", 15), rent("Nájemce B (demo)", 10), rent("Nájemce C (demo)", 5)]);
  await app.ready();
  await page.getByRole("navigation").getByRole("link", { name: "Opakované položky" }).click();
  await page.getByRole("checkbox", { name: "Vybrat šablonu Nájemce A (demo) || Krátkodobá" }).check();
  await page.getByRole("checkbox", { name: "Vybrat šablonu Nájemce C (demo) || Krátkodobá" }).check();
  await selectionBar(page).getByRole("button", { name: "Smazat vybrané (2)" }).click();
  sheets.setCell(demoId, "Opakované položky", 4, 4, "Nájemce D (demo)");
  await page.getByRole("alertdialog").getByRole("button", { name: "Smazat", exact: true }).click();
  await expect(page.locator("table.templates tbody tr strong").filter({ hasText: "Nájemce D (demo)" })).toHaveCount(1);
  await expect(page.getByRole("alert")).toHaveText("Řádek šablony se mezitím změnil. Nic nebylo změněno; seznam je načtený znovu.");
  await expect(page.getByRole("status")).toHaveCount(0);
  await expect(page.getByRole("alertdialog")).toHaveCount(0);
  expect([2, 3, 4].map((n) => sheets.row(demoId, "Opakované položky", n)[3])).toEqual(["Nájemce A (demo)", "Nájemce B (demo)", "Nájemce D (demo)"]);
});

// covers: SCN-BULK-DELETE, SCN-LISTS-EDIT
test("deletes selected list items at once and keeps one", async ({ page, app, sheets, demoId }) => {
  await app.ready();
  await page.getByRole("navigation").getByRole("link", { name: "Seznamy" }).click();
  await page.getByRole("combobox", { name: /^Seznam/ }).selectOption("bereich__typy_pohladavok");
  const otherList = sheets.namedRangeValues(demoId, "bereich__typy_zavazkov");
  await page.getByRole("checkbox", { name: "Vybrat položku Služby" }).check();
  await page.getByRole("checkbox", { name: "Vybrat položku Vyúčtování" }).check();
  await selectionBar(page).getByRole("button", { name: "Smazat vybrané (2)" }).click();
  await expect(page.getByRole("alertdialog").locator("li")).toHaveText(["Služby", "Vyúčtování"]);
  await page.getByRole("alertdialog").getByRole("button", { name: "Smazat", exact: true }).click();
  await expect(page.getByText("Smazané položky: „Služby“, „Vyúčtování“.")).toBeVisible();
  expect(sheets.namedRangeValues(demoId, "bereich__typy_pohladavok")).toEqual(["Nájemné"]);
  expect(sheets.namedRangeValues(demoId, "bereich__typy_zavazkov")).toEqual(otherList);

  // The last item stays.
  await page.getByRole("checkbox", { name: "Vybrat položky na stránce" }).check();
  await selectionBar(page).getByRole("button", { name: "Smazat vybrané (1)" }).click();
  await expect(page.getByRole("alert")).toHaveText("Seznam musí mít aspoň jednu položku.");
  await expect(page.getByRole("alertdialog")).toHaveCount(0);
});
