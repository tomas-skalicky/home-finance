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

// covers: SCN-LIST, SCN-PAGINATION
test("lists receivables and payables, the last page of 10 rows first", async ({ page, app }) => {
  await app.ready();
  await page.getByRole("navigation").getByRole("link", { name: "Pohledávky a závazky" }).click();
  await expect(page.getByText("12 řádků")).toBeVisible();
  const rows = page.locator("table.sheet tbody tr");
  const firstCells = rows.locator("td:first-child");
  const pager = page.getByRole("group", { name: "Stránky řádků" });
  // The newest rows: sheet rows 9–18 of 7–18.
  await expect(pager).toContainText("Stránka 2 z 2 (3–12 z 12)");
  await expect(firstCells).toHaveText(["9", "10", "11", "12", "13", "14", "15", "16", "17", "18"]);
  await expect(pager.getByRole("button", { name: "Další stránka" })).toBeDisabled();

  await pager.getByRole("button", { name: "Předchozí stránka" }).click();
  await expect(pager).toContainText("Stránka 1 z 2 (1–2 z 12)");
  await expect(firstCells).toHaveText(["7", "8"]);

  await pager.getByLabel("Na stránku").selectOption("20");
  await expect(pager).toContainText("Stránka 1 z 1 (1–12 z 12)");
  await expect(rows).toHaveCount(12);
  await expect(pager.getByLabel("Na stránku").locator("option")).toHaveText(["10", "20", "50", "100"]);
});

// covers: SCN-PAGINATION
test("searches across all pages and shows the newest matches first", async ({ page, app }) => {
  await app.ready();
  await page.getByRole("navigation").getByRole("link", { name: "Pohledávky a závazky" }).click();
  await page.getByPlaceholder("Hledat v řádcích").fill("nájemné");
  await expect(page.getByText("Zobrazeno 9 z 12")).toBeVisible();
  // Row 7 is on the first page of the whole list, but a match on the only page of the search.
  await expect(page.locator("table.sheet tbody tr td:first-child")).toHaveText(["7", "8", "9", "10", "11", "12", "14", "15", "17"]);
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
  await expect(page.getByRole("button", { name: "Přihlásit se znovu" })).toBeVisible();
  await page.getByRole("navigation").getByRole("link", { name: "Nastavení" }).click();
  await expect(page.getByRole("button", { name: "Přihlásit se přes Google" })).toBeVisible();
});

// covers: SCN-SESSION-EXPIRED
test("loads the list after signing in again on the same page", async ({ page, app, sheets }) => {
  await app.ready();
  sheets.expired = true;
  await page.getByRole("navigation").getByRole("link", { name: "Příjmy a výdaje" }).click();
  await expect(page.getByRole("alert")).toBeVisible();
  sheets.expired = false;
  await page.getByRole("button", { name: "Přihlásit se znovu" }).click();
  await expect(page.getByText("6 řádků")).toBeVisible();
  await expect(page.getByRole("alert")).toHaveCount(0);
});
