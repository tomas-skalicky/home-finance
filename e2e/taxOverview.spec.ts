import { expect, test, type Page } from "./fixtures";

const INCOME = "Příjmy a výdaje";
const ASSETS = "Zásoby a majetek";

const overviewTable = (page: Page, year: number) => page.getByRole("table", { name: `Součty za rok ${year} podle nemovitostí` });
const comparisonTable = (page: Page) => page.getByRole("table", { name: "Skutečné výdaje, nebo paušál?" });
const depreciationTable = (page: Page, year: number) => page.getByRole("table", { name: `Odpisy za rok ${year} podle listů` });
const cells = (page: Page, table: ReturnType<typeof overviewTable>, first: string) =>
  table
    .getByRole("row")
    .filter({ has: page.getByRole("cell", { name: first, exact: true }) })
    .getByRole("cell");

async function openOverview(page: Page) {
  await page.getByRole("navigation").getByRole("link", { name: "Daňový přehled" }).click();
  await expect(page.getByRole("heading", { name: "Daňový přehled" })).toBeVisible();
}

// covers: SCN-TAX-OVERVIEW, SCN-TAX-FLAT-RATE, SCN-TAX-DEPRECIATION
test("sums the demo year per property and prefers the actual expenses", async ({ page, app }) => {
  await app.ready();
  await openOverview(page);
  await expect(page.getByRole("combobox", { name: "Rok" })).toHaveValue("2026");

  const table = overviewTable(page, 2026);
  // Columns: property, PD, PN, VD, VDZ, VN, PD − VD − VDZ.
  await expect(cells(page, table, "Byt A (demo)")).toHaveText(["Byt A (demo)", "30 000,00", "0,00", "2 400,00", "42 000,00", "0,00", "-14 400,00"]);
  // Byt B's depreciation is on "Zásoby a majetek": 12 000 that counts, 4 000 that cannot be claimed.
  await expect(cells(page, table, "Byt B (demo)")).toHaveText(["Byt B (demo)", "0,00", "30 000,00", "3 600,00", "12 000,00", "4 000,00", "-15 600,00"]);
  await expect(cells(page, table, "Celkem")).toHaveText(["Celkem", "30 000,00", "30 000,00", "6 000,00", "54 000,00", "4 000,00", "-30 000,00"]);

  // Where the depreciation comes from. Columns: property, VDZ of "Příjmy a výdaje", "Odpisy", the rest.
  const depreciation = depreciationTable(page, 2026);
  await expect(cells(page, depreciation, "Byt A (demo)")).toHaveText(["Byt A (demo)", "42 000,00", "0,00", "0,00"]);
  await expect(cells(page, depreciation, "Byt B (demo)")).toHaveText(["Byt B (demo)", "0,00", "12 000,00", "4 000,00"]);

  // Depreciation counts only with the actual expenses: 60 000 against 30 % of 30 000.
  const comparison = comparisonTable(page);
  await expect(cells(page, comparison, "Výdaje")).toHaveText(["Výdaje", "60 000,00", "9 000,00"]);
  await expect(cells(page, comparison, "Základ daně")).toHaveText(["Základ daně", "-30 000,00", "21 000,00"]);
  await expect(page.getByText("Výhodnější jsou skutečné výdaje: základ daně je o 51 000,00 Kč nižší.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Nezapočtené řádky" })).toHaveCount(0);
});

// covers: SCN-TAX-OVERVIEW, SCN-TAX-FLAT-RATE
test("switches the year, prefers the flat rate and names rows it cannot count", async ({ page, app, sheets, demoId }) => {
  sheets.write(
    sheets.spreadsheets.get(demoId)!,
    `'${INCOME}'!A10`,
    [
      ["5. 6. 2025", "P-2025-001", "Příjem", "PD", "Nájemné", "Byt A (demo)", 200000, ""],
      ["1. 7. 2025", "V-2025-001", "Výdaj", "VD", "Opravy a údržba", "Byt A (demo)", 10000, ""],
      ["", "P-2025-002", "Příjem", "PD", "Nájemné", "Byt B (demo)", 100, "bez data"],
      ["1. 8. 2025", "V-2025-002", "Výdaj", "", "", "Byt A (demo)", 50, "bez daňového údaje"],
    ],
    true,
  );
  await app.ready();
  await openOverview(page);
  await expect(page.getByText("Řádek 12: chybí datum.")).toBeVisible();
  await expect(page.getByText("Řádek 13:")).toHaveCount(0);

  await page.getByRole("combobox", { name: "Rok" }).selectOption("2025");
  await expect(cells(page, overviewTable(page, 2025), "Byt A (demo)")).toHaveText([
    "Byt A (demo)",
    "200 000,00",
    "0,00",
    "10 000,00",
    "0,00",
    "0,00",
    "190 000,00",
  ]);
  await expect(cells(page, comparisonTable(page), "Základ daně")).toHaveText(["Základ daně", "190 000,00", "140 000,00"]);
  await expect(page.getByText("Výhodnější je paušál 30 %: základ daně je o 50 000,00 Kč nižší.")).toBeVisible();
  await expect(page.getByText("Řádek 12: chybí datum.")).toBeVisible();
  await expect(page.getByText("Řádek 13: chybí údaj „Daňový / Nedaňový“, nebo je neplatný.")).toBeVisible();
});

// covers: SCN-TAX-OVERVIEW
test("names the columns the overview cannot find", async ({ page, app, sheets, demoId }) => {
  // Rename the amount column: without it nothing can be summed.
  sheets.write(sheets.spreadsheets.get(demoId)!, `'${INCOME}'!G3`, [["Poznámka 2"]], false);
  await app.ready();
  await openOverview(page);
  await expect(page.getByRole("alert")).toHaveText("List „Příjmy a výdaje“ nemá tyto sloupce: Částka.");
});

// covers: SCN-TAX-OVERVIEW, SCN-TAX-FLAT-RATE
test("reads income and expenses, depreciation too, from separate amount groups", async ({ page, app, sheets, demoId }) => {
  // The amounts split under the merged labels "Příjem" and "Výdaj", expenses negative, as on the
  // owner's sheet: the labels in row 1 next to a tax base and a check, the sums of the groups in row
  // 2, the header in row 3 (SCN-TAX-OVERVIEW).
  const amounts = ["Zdanitelná částka", "Nezdanitelná částka", "Dohromady"];
  const row = (date: string, number: string, code: string, property: string, income: unknown[], expense: unknown[]) => [
    date,
    number,
    "",
    code,
    "Banka",
    "",
    "",
    property,
    ...income,
    ...expense,
  ];
  const none = ["", "", ""];
  sheets.write(
    sheets.spreadsheets.get(demoId)!,
    `'${INCOME}'!A1`,
    [
      ["Základ daně", -14400, "", "", "", "", "", "", "Příjem", "", "", "Výdaj", "", "", "", "Kontrola"],
      ["", "", "", "", "", "", "", "", 30000, 30000, 60000, -48000, -1000, -49000, "", "V pořádku"],
      [
        "Datum",
        "Interní číslo dokladu",
        "Druh dokladu",
        "Daňový / Nedaňový",
        "Banka / Interní doklad / Pokladna",
        "Popis transakce",
        "Poznámka",
        "Týkající se těchto nemovitostí",
        ...amounts,
        ...amounts,
      ],
      row("5. 1. 2026", "P-1", "PD", "Byt A (demo)", [15000, "", 15000], none),
      row("5. 2. 2026", "P-2", "PD", "Byt A (demo)", [15000, "", 15000], none),
      row("20. 2. 2026", "P-3", "PN", "Byt B (demo)", ["", 30000, 30000], none),
      row("12. 1. 2026", "V-1", "VD", "Byt A (demo)", none, [-2400, "", -2400]),
      row("1. 3. 2026", "V-2", "VD", "Byt B (demo)", none, [-3600, "", -3600]),
      row("1. 4. 2026", "V-3", "VN", "Byt B (demo)", none, ["", -1000, -1000]),
      row("31. 12. 2026", "Z-1", "VDZ", "Byt A (demo)", none, [-42000, "", -42000]),
    ],
    true,
  );
  await app.ready();
  await openOverview(page);

  const table = overviewTable(page, 2026);
  await expect(cells(page, table, "Byt A (demo)")).toHaveText(["Byt A (demo)", "30 000,00", "0,00", "2 400,00", "42 000,00", "0,00", "-14 400,00"]);
  // With the demo's depreciation of Byt B from "Zásoby a majetek".
  await expect(cells(page, table, "Byt B (demo)")).toHaveText(["Byt B (demo)", "0,00", "30 000,00", "3 600,00", "12 000,00", "5 000,00", "-15 600,00"]);
  await expect(cells(page, comparisonTable(page), "Výdaje")).toHaveText(["Výdaje", "60 000,00", "9 000,00"]);
  await expect(page.getByRole("heading", { name: "Nezapočtené řádky" })).toHaveCount(0);
});

// covers: SCN-TAX-DEPRECIATION
test("counts depreciation recorded on both sheets twice and shows both sources", async ({ page, app, sheets, demoId }) => {
  // Byt A's 42 000 is a VDZ row of "Příjmy a výdaje"; write it to "Zásoby a majetek" too, and a row without a date.
  sheets.write(
    sheets.spreadsheets.get(demoId)!,
    `'${ASSETS}'!A6`,
    [
      ["31. 12. 2026", "Kotel (demo)", "Odpisy", "Byt A (demo)", -42000, "zapsáno i v Příjmech a výdajích"],
      ["", "Kotel (demo)", "Odpisy", "Byt A (demo)", -100, "bez data"],
    ],
    true,
  );
  await app.ready();
  await openOverview(page);

  await expect(cells(page, overviewTable(page, 2026), "Byt A (demo)")).toHaveText([
    "Byt A (demo)",
    "30 000,00",
    "0,00",
    "2 400,00",
    "84 000,00",
    "0,00",
    "-56 400,00",
  ]);
  await expect(cells(page, depreciationTable(page, 2026), "Byt A (demo)")).toHaveText(["Byt A (demo)", "42 000,00", "42 000,00", "0,00"]);
  await expect(cells(page, depreciationTable(page, 2026), "Celkem")).toHaveText(["Celkem", "42 000,00", "54 000,00", "4 000,00"]);
  await expect(page.getByText("Zásoby a majetek, řádek 7: odpis bez data.")).toBeVisible();
});

// covers: SCN-TAX-DEPRECIATION
test("works from Příjmy a výdaje alone without Zásoby a majetek or its columns", async ({ page, app, sheets, demoId }) => {
  // Rename "Druh": the depreciation cannot be told from other rows.
  sheets.write(sheets.spreadsheets.get(demoId)!, `'${ASSETS}'!C2`, [["Typ"]], false);
  await app.ready();
  await openOverview(page);
  await expect(
    page.getByText("List „Zásoby a majetek“ nemá tyto sloupce: Druh. Odpisy z něj nejsou započteny; přehled počítá jen z listu „Příjmy a výdaje“."),
  ).toBeVisible();
  await expect(cells(page, overviewTable(page, 2026), "Celkem")).toHaveText([
    "Celkem",
    "30 000,00",
    "30 000,00",
    "6 000,00",
    "42 000,00",
    "0,00",
    "-18 000,00",
  ]);
  await expect(depreciationTable(page, 2026)).toHaveCount(0);

  // Without the sheet.
  sheets.removeSheet(demoId, ASSETS);
  await page.getByRole("button", { name: "Načíst znovu" }).click();
  await expect(page.getByText("Tabulka nemá list „Zásoby a majetek“; přehled počítá jen z listu „Příjmy a výdaje“.")).toBeVisible();
  await expect(cells(page, overviewTable(page, 2026), "Celkem")).toHaveText([
    "Celkem",
    "30 000,00",
    "30 000,00",
    "6 000,00",
    "42 000,00",
    "0,00",
    "-18 000,00",
  ]);
});
