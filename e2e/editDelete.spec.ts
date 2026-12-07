import { TEMPLATE_HEADER_ROW } from "@home-finance/rules";
import { expect, test, type Page } from "./fixtures";

const field = (page: Page, label: string) =>
  page
    .locator(".add-row label")
    .filter({ has: page.locator("span", { hasText: new RegExp(`^${label.replace(/[/()]/g, "\\$&")}$`) }) })
    .locator("select, input");
const row = (page: Page, rowNumber: number) =>
  page.locator("table.sheet tbody tr").filter({ has: page.locator("td:first-child", { hasText: new RegExp(`^${rowNumber}$`) }) });

// covers: SCN-VALIDATE-DATA
test("shows that the demo data follows the rules, and reports a faulty row", async ({ page, app, sheets, demoId }) => {
  await app.ready();
  await page.getByRole("navigation").getByRole("link", { name: "Příjmy a výdaje" }).click();
  const summary = page.getByRole("region", { name: "Kontrola dat" });
  await expect(summary).toHaveText("Kontrola dat: všechny řádky odpovídají pravidlům.");

  // Row 5: an expense with an income tax category.
  sheets.spreadsheets
    .get(demoId)!
    .sheets.find((s) => s.title === "Příjmy a výdaje")!
    .cells.set("5,4", { value: "PD" });
  await page.getByRole("button", { name: "Načíst znovu" }).click();
  await expect(summary).toContainText("1 řádek s chybou");
  await expect(row(page, 5)).toHaveClass(/invalid/);
  // Both the tax category and, under PD, the transaction type are now wrong.
  await page.getByLabel("Jen řádky s chybou").check();
  // Both the tax category and, under PD, the transaction type are now wrong.
  await expect(page.locator("ul.issues li")).toHaveText([
    "Řádek 5: Daňový / Nedaňový: „PD“ není povolená hodnota (povoleno: VD, VN).",
    "Řádek 5: Popis transakce: „Opravy a údržba“ není povolená hodnota (povoleno: Nájemné, Smluvní pokuta, Zálohy na služby).",
  ]);
  await expect(page.locator("table.sheet tbody tr")).toHaveCount(1);
  await expect(page.getByText("Zobrazeno 1 z 6")).toBeVisible();
});

// covers: SCN-VALIDATE-DATA
test("checks due dates and amounts of receivables", async ({ page, app, sheets, demoId }) => {
  const sheet = sheets.spreadsheets.get(demoId)!.sheets.find((s) => s.title === "Pohledávky a závazky")!;
  sheet.cells.set("7,7", { value: "zítra" });
  await app.ready();
  await page.getByRole("navigation").getByRole("link", { name: "Pohledávky a závazky" }).click();
  await expect(page.getByText("1 řádek s chybou")).toBeVisible();
  // Row 7 is on the first page; "Jen řádky s chybou" brings it to the only page.
  await expect(row(page, 7)).toHaveCount(0);
  await page.getByLabel("Jen řádky s chybou").check();
  await expect(page.locator("ul.issues li")).toHaveText(["Řádek 7: Splatnost: „zítra“ není datum."]);
});

// covers: SCN-EDIT-ROW
test("edits a row: the chain is prefilled, only changed cells are written, dropdowns are set again", async ({ page, app, sheets, demoId }) => {
  await app.ready();
  await page.getByRole("navigation").getByRole("link", { name: "Příjmy a výdaje" }).click();
  await row(page, 5).getByRole("button", { name: "Upravit" }).click();
  await expect(page.getByRole("heading", { name: "Úprava řádku 5" })).toBeVisible();
  await expect(field(page, "Druh dokladu")).toHaveValue("Výdaj");
  await expect(field(page, "Daňový / Nedaňový")).toHaveValue("VD");
  await expect(field(page, "Popis transakce")).toHaveValue("Opravy a údržba");

  await field(page, "Popis transakce").selectOption("Poplatek správci");
  await field(page, "Poznámka").fill("upraveno");
  await page.getByRole("button", { name: "Uložit", exact: true }).click();
  await expect(page.getByText("Řádek 5 byl uložen.")).toBeVisible();
  expect(sheets.row(demoId, "Příjmy a výdaje", 5)).toEqual([46034, "V-2026-001", "Výdaj", "VD", "Poplatek správci", "Byt A (demo)", 2400, "upraveno"]);
  expect(sheets.validation(demoId, "Příjmy a výdaje", "E5")).toBe("ONE_OF_RANGE =bereich__druhy_danovych_vydavkov");
});

// covers: SCN-EDIT-ROW
test("keeps formula cells read-only and unchanged", async ({ page, app, sheets, demoId }) => {
  sheets.setFormula(demoId, "Příjmy a výdaje", "G4", "=10000+5000", 15000);
  await app.ready();
  await page.getByRole("navigation").getByRole("link", { name: "Příjmy a výdaje" }).click();
  await row(page, 4).getByRole("button", { name: "Upravit" }).click();
  await expect(field(page, "Částka")).toBeDisabled();
  await expect(page.getByText("Vzorec: hodnotu počítá tabulka, aplikace ji nemění.")).toBeVisible();
  await field(page, "Poznámka").fill("leden, upraveno");
  await page.getByRole("button", { name: "Uložit", exact: true }).click();
  await expect(page.getByText("Řádek 4 byl uložen.")).toBeVisible();
  const spreadsheet = sheets.spreadsheets.get(demoId)!;
  expect(sheets.read(spreadsheet, "'Příjmy a výdaje'!G4", false, true).values).toEqual([["=10000+5000"]]);
});

// covers: SCN-EDIT-ROW
test("refuses to save when the row changed meanwhile", async ({ page, app, sheets, demoId }) => {
  await app.ready();
  await page.getByRole("navigation").getByRole("link", { name: "Příjmy a výdaje" }).click();
  await row(page, 6).getByRole("button", { name: "Upravit" }).click();
  await field(page, "Poznámka").fill("moje změna");
  // Someone else changes the row in the sheet.
  sheets.spreadsheets
    .get(demoId)!
    .sheets.find((s) => s.title === "Příjmy a výdaje")!
    .cells.set("6,8", { value: "cizí změna" });
  await page.getByRole("button", { name: "Uložit", exact: true }).click();
  await expect(page.getByRole("alert")).toHaveText(/Řádek 6 se mezitím změnil/);
  expect(sheets.row(demoId, "Příjmy a výdaje", 6).at(-1)).toBe("cizí změna");
});

// covers: SCN-DELETE-ROW
test("deletes a row only after confirmation", async ({ page, app, sheets, demoId }) => {
  await app.ready();
  await page.getByRole("navigation").getByRole("link", { name: "Příjmy a výdaje" }).click();
  await row(page, 5).getByRole("button", { name: "Smazat" }).click();
  await expect(page.getByText(/Smazat řádek 5\?/)).toBeVisible();
  await page.getByRole("alertdialog").getByRole("button", { name: "Zrušit" }).click();
  await expect(page.getByText("6 řádků")).toBeVisible();

  await row(page, 5).getByRole("button", { name: "Smazat" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Smazat" }).click();
  await expect(page.getByText("Řádek 5 byl smazán.")).toBeVisible();
  await expect(page.getByText("5 řádků")).toBeVisible();
  // The rows below moved up: the former row 6 is row 5 now.
  expect(sheets.row(demoId, "Příjmy a výdaje", 5)[1]).toBe("P-2026-002");
});

// covers: SCN-ALERT-MANAGE
test("switches an alert off and deletes another", async ({ page, app, sheets, demoId }) => {
  await page.clock.setFixedTime(new Date("2026-04-25T10:00:00+02:00"));
  await app.ready();
  await page.getByRole("navigation").getByRole("link", { name: "Upozornění" }).click();
  for (const tenant of ["Nájemce A (demo)", "Nájemce B (demo)"]) {
    await page.locator(".add-row").filter({ hasText: tenant }).getByRole("checkbox").check();
  }
  await page.getByRole("button", { name: "Uložit vybrané (2)" }).click();
  await expect(page.getByText("Uloženo: 2")).toBeVisible();

  const a = page.locator(".cards li").filter({ hasText: "Nájemce A (demo)" });
  await a.getByRole("button", { name: "Vypnout" }).click();
  await expect(page.getByText("Upozornění pro Nájemce A (demo) je vypnuté.")).toBeVisible();
  await expect(a).toContainText("vypnuto");
  // The alert is a flag on the receivable's template (ADR-0014).
  const upozornit = (row: number) => sheets.row(demoId, "Opakované položky", row)[(TEMPLATE_HEADER_ROW as readonly string[]).indexOf("Upozornit")] ?? "";
  expect(upozornit(2)).toBe("ne");

  const b = page.locator(".cards li").filter({ hasText: "Nájemce B (demo)" });
  await b.getByRole("button", { name: "Smazat" }).click();
  await b.getByRole("alertdialog").getByRole("button", { name: "Smazat" }).click();
  await expect(page.getByText("Upozornění pro Nájemce B (demo) bylo smazáno.")).toBeVisible();
  await expect(page.locator(".cards li")).toHaveCount(1);
  // The template stays, without an alert decision.
  expect(sheets.row(demoId, "Opakované položky", 3)[3]).toBe("Nájemce B (demo)");
  expect(upozornit(3)).toBe("");
});
