import { expect, test } from "./fixtures";

// covers: SCN-LIST
test("lists income and expenses with search", async ({ page, app }) => {
  await app.ready();
  await page.getByRole("navigation").getByRole("link", { name: "Příjmy a výdaje" }).click();
  await expect(page.getByText("6 řádků")).toBeVisible();
  const table = page.locator("table.sheet");
  await expect(table.locator("thead th")).toHaveText([
    "#",
    "Datum",
    "Číslo dokladu",
    "Druh dokladu",
    "Daňový / Nedaňový",
    "Popis transakce",
    "Nemovitost",
    "Částka",
    "Poznámka",
    "Kontrola",
    "Akce",
  ]);
  await expect(table.locator("tbody tr").first()).toContainText(["5. 1. 2026"]);
  await expect(table.locator("tbody tr").first()).toContainText("15 000,00");
  await page.getByPlaceholder("Hledat v řádcích").fill("nájemné");
  await expect(page.getByText("Zobrazeno 2 z 6")).toBeVisible();
  await expect(table.locator("tbody tr")).toHaveCount(2);
  await page.getByPlaceholder("Hledat v řádcích").fill("nic takového");
  await expect(page.getByText("Hledání neodpovídá žádný řádek.")).toBeVisible();
});

// covers: SCN-LIST
test("lists receivables and payables", async ({ page, app }) => {
  await app.ready();
  await page.getByRole("navigation").getByRole("link", { name: "Pohledávky a závazky" }).click();
  await expect(page.getByText("11 řádků")).toBeVisible();
  await expect(page.locator("table.sheet tbody tr")).toHaveCount(11);
});

// covers: SCN-SHEET-STRUCTURE
test("names a missing column", async ({ page, app, sheets, demoId }) => {
  const sheet = sheets.spreadsheets.get(demoId)!.sheets.find((s) => s.title === "Příjmy a výdaje")!;
  sheet.cells.delete("3,5");
  await app.ready();
  await page.getByRole("navigation").getByRole("link", { name: "Příjmy a výdaje" }).click();
  await expect(page.getByRole("alert")).toHaveText("V listu „Příjmy a výdaje“ chybí sloupce: Popis transakce.");
});

// covers: SCN-SHEET-STRUCTURE
test("names a missing sheet", async ({ page, app, sheets, demoId }) => {
  const spreadsheet = sheets.spreadsheets.get(demoId)!;
  spreadsheet.sheets = spreadsheet.sheets.filter((s) => s.title !== "Pohledávky a závazky");
  await app.ready();
  await page.getByRole("navigation").getByRole("link", { name: "Pohledávky a závazky" }).click();
  await expect(page.getByRole("alert")).toHaveText("Tabulka nemá list „Pohledávky a závazky“.");
});

// covers: SCN-SESSION-EXPIRED
test("asks to sign in again when the token expired", async ({ page, app, sheets }) => {
  await app.ready();
  sheets.expired = true;
  await page.getByRole("navigation").getByRole("link", { name: "Příjmy a výdaje" }).click();
  await expect(page.getByRole("alert")).toHaveText("Platnost přihlášení vypršela. Přihlaste se znovu.");
  await page.getByRole("navigation").getByRole("link", { name: "Nastavení" }).click();
  await expect(page.getByRole("button", { name: "Přihlásit se přes Google" })).toBeVisible();
});
