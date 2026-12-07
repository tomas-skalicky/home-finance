import { expect, test, type Page } from "./fixtures";

const items = (page: Page) => page.locator("table.sheet tbody tr td:nth-child(2)");
const item = (page: Page, value: string) =>
  page.locator("table.sheet tbody tr").filter({ has: page.locator("td:nth-child(2)", { hasText: new RegExp(`^${value}$`) }) });

async function openLists(page: Page, app: { ready(): Promise<void> }, list: string) {
  await app.ready();
  await page.getByRole("navigation").getByRole("link", { name: "Seznamy" }).click();
  await page.getByRole("combobox", { name: /^Seznam/ }).selectOption(list);
}

// covers: SCN-LISTS-EDIT, SCN-LISTS-SORTED
test("adds, renames and deletes items of a dropdown list, changing only its named range", async ({ page, app, sheets, demoId }) => {
  await openLists(page, app, "bereich__typy_pohladavok");
  await expect(items(page)).toHaveText(["Nájemné", "Služby", "Vyúčtování"]);
  const otherList = sheets.namedRangeValues(demoId, "bereich__typy_zavazkov");

  // Add: the range grows by one cell; the next list's cells in other columns stay. The list is
  // written back in alphabetical order.
  await page.getByLabel("Nová položka").fill("služby");
  await page.getByRole("button", { name: "Přidat položku" }).click();
  await expect(page.getByText("Položka „služby“ už v seznamu je.")).toBeVisible();
  await page.getByLabel("Nová položka").fill("Kauce");
  await page.getByRole("button", { name: "Přidat položku" }).click();
  await expect(page.getByText("Položka „Kauce“ byla přidána.")).toBeVisible();
  await expect(items(page)).toHaveText(["Kauce", "Nájemné", "Služby", "Vyúčtování"]);
  expect(sheets.namedRangeValues(demoId, "bereich__typy_pohladavok")).toEqual(["Kauce", "Nájemné", "Služby", "Vyúčtování"]);
  expect(sheets.namedRangeValues(demoId, "bereich__typy_zavazkov")).toEqual(otherList);

  // Rename: the item moves to its place in the order.
  await item(page, "Služby").getByRole("button", { name: "Přejmenovat" }).click();
  await page.getByLabel("Přejmenovat").fill("Energie a služby");
  await page.locator("form.rename").getByRole("button", { name: "Uložit", exact: true }).click();
  await expect(page.getByText("Položka „Služby“ je nyní „Energie a služby“.")).toBeVisible();
  await expect(items(page)).toHaveText(["Energie a služby", "Kauce", "Nájemné", "Vyúčtování"]);
  expect(sheets.namedRangeValues(demoId, "bereich__typy_pohladavok")).toEqual(["Energie a služby", "Kauce", "Nájemné", "Vyúčtování"]);

  // Delete: the cells below move up and the range shrinks.
  await item(page, "Vyúčtování").getByRole("button", { name: "Smazat" }).click();
  await expect(page.getByText(/Smazat položku „Vyúčtování“\?/)).toBeVisible();
  await page.getByRole("alertdialog").getByRole("button", { name: "Smazat" }).click();
  await expect(page.getByText("Položka „Vyúčtování“ byla smazána.")).toBeVisible();
  await expect(items(page)).toHaveText(["Energie a služby", "Kauce", "Nájemné"]);
  expect(sheets.namedRangeValues(demoId, "bereich__typy_pohladavok")).toEqual(["Energie a služby", "Kauce", "Nájemné"]);
  expect(sheets.namedRangeValues(demoId, "bereich__typy_zavazkov")).toEqual(otherList);
});

// covers: SCN-LISTS-EDIT
test("offers an added list item in the dropdowns of the records", async ({ page, app }) => {
  await openLists(page, app, "bereich__odberatelia");
  await page.getByLabel("Nová položka").fill("Nájemce E (demo)");
  await page.getByRole("button", { name: "Přidat položku" }).click();
  await expect(page.getByText("Položka „Nájemce E (demo)“ byla přidána.")).toBeVisible();

  await page.getByRole("navigation").getByRole("link", { name: "Pohledávky a závazky" }).click();
  await page.getByRole("button", { name: "Přidat řádek" }).click();
  const form = page.locator("form.add-row");
  await form
    .locator("label")
    .filter({ hasText: /^Pohledávka \/ Závazek/ })
    .locator("select")
    .selectOption("Pohledávka");
  await expect(
    form
      .locator("label")
      .filter({ hasText: /^Odběratel \/ Dodavatel/ })
      .locator("option"),
  ).toContainText(["Nájemce E (demo)"]);
});

// covers: SCN-LISTS-EDIT
test("keeps the last item of a list and refuses a change when the list changed meanwhile", async ({ page, app, sheets, demoId }) => {
  await openLists(page, app, "bereich__danovy_zavierkovy");
  await expect(items(page)).toHaveText(["VDZ"]);
  await item(page, "VDZ").getByRole("button", { name: "Smazat" }).click();
  await expect(page.getByRole("alert")).toHaveText("Seznam musí mít aspoň jednu položku.");
  await expect(page.getByRole("alertdialog")).toHaveCount(0);

  await page.getByRole("combobox", { name: /^Seznam/ }).selectOption("bereich__druhy_pohladavok");
  await expect(items(page)).toHaveText(["Dlouhodobá", "Krátkodobá"]);
  // Someone edits the list in the sheet.
  const range = sheets.spreadsheets.get(demoId)!.namedRanges.get("bereich__druhy_pohladavok")!;
  sheets.spreadsheets
    .get(demoId)!
    .sheets.find((s) => s.title === "Seznamy")!
    .cells.set(`${range.r1},${range.c1}`, { value: "Jiná" });
  await page.getByLabel("Nová položka").fill("Střednědobá");
  await page.getByRole("button", { name: "Přidat položku" }).click();
  await expect(page.getByRole("alert")).toHaveText("Seznam se mezitím změnil. Nic nebylo změněno; načtěte znovu.");
  expect(sheets.namedRangeValues(demoId, "bereich__druhy_pohladavok")).toEqual(["Jiná", "Krátkodobá"]);
});

// covers: SCN-LISTS-EDIT, SCN-PAGINATION
test("pages a long list, the last page of 10 items first", async ({ page, app, sheets, demoId }) => {
  const spreadsheet = sheets.spreadsheets.get(demoId)!;
  const range = spreadsheet.namedRanges.get("bereich__dodavatelia")!;
  const lists = spreadsheet.sheets.find((s) => s.title === "Seznamy")!;
  for (let i = 1; i <= 12; i++) lists.cells.set(`${range.r2 + i},${range.c1}`, { value: `Dodavatel ${i}` });
  spreadsheet.namedRanges.set("bereich__dodavatelia", { ...range, r2: range.r2 + 12 });

  await openLists(page, app, "bereich__dodavatelia");
  await expect(page.getByText("15 položek")).toBeVisible();
  const pager = page.getByRole("group", { name: "Stránky seznamu" });
  await expect(pager).toContainText("Stránka 2 z 2 (6–15 z 15)");
  await expect(items(page)).toHaveCount(10);
  await expect(items(page).last()).toHaveText("Dodavatel 12");
  await pager.getByRole("button", { name: "První stránka" }).click();
  await expect(items(page)).toHaveText(["Energie Demo s.r.o.", "Nájemce D (demo)", "Správa Demo a.s.", "Dodavatel 1", "Dodavatel 2"]);
});

// covers: SCN-LISTS-SORTED
test("sorts a list typed unsorted into the sheet when an item is added", async ({ page, app, sheets, demoId }) => {
  const spreadsheet = sheets.spreadsheets.get(demoId)!;
  const range = spreadsheet.namedRanges.get("bereich__dodavatelia")!;
  const lists = spreadsheet.sheets.find((s) => s.title === "Seznamy")!;
  // Typed at the end of the list, with an empty cell left inside the range.
  for (const [i, value] of ["Dodavatel 10", "Dodavatel 2", ""].entries()) lists.cells.set(`${range.r2 + 1 + i},${range.c1}`, { value });
  spreadsheet.namedRanges.set("bereich__dodavatelia", { ...range, r2: range.r2 + 3 });

  await openLists(page, app, "bereich__dodavatelia");
  await page.getByLabel("Nová položka").fill("Čistírna Demo");
  await page.getByRole("button", { name: "Přidat položku" }).click();
  await expect(page.getByText("Položka „Čistírna Demo“ byla přidána.")).toBeVisible();
  await expect(items(page)).toHaveText(["Čistírna Demo", "Dodavatel 2", "Dodavatel 10", "Energie Demo s.r.o.", "Nájemce D (demo)", "Správa Demo a.s."]);
  // The empty cell took the item: the range did not grow.
  expect(spreadsheet.namedRanges.get("bereich__dodavatelia")!.r2).toBe(range.r2 + 3);
});

// covers: SCN-LISTS-SORTED
test("only shows a list computed by formulas, so they are not replaced by text", async ({ page, app, sheets, demoId }) => {
  const range = sheets.spreadsheets.get(demoId)!.namedRanges.get("bereich__druhy_pohladavok")!;
  const cell = `${String.fromCharCode(64 + range.c1)}${range.r1}`;
  sheets.setFormula(demoId, "Seznamy", cell, '=CONCAT("Dlouho"; "dobá")', "Dlouhodobá");

  await openLists(page, app, "bereich__druhy_pohladavok");
  await expect(items(page)).toHaveText(["Dlouhodobá", "Krátkodobá"]);
  await expect(page.getByText("Tento seznam počítají vzorce v listu „Seznamy“. Upravte ho tam, aplikace by vzorce přepsala textem.")).toBeVisible();
  await expect(page.getByLabel("Nová položka")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Přejmenovat" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Smazat" })).toHaveCount(0);
});

const OTHER_HEADER = ["Nemovitost", "Smlouva od", "Nájemné", "Stav"];

// covers: SCN-OTHER-SHEETS
test("lists, adds, edits and deletes rows of a sheet without a page of its own", async ({ page, app, sheets, demoId }) => {
  const sheet = sheets.addSheet(demoId, "Nájemní smlouvy", [
    OTHER_HEADER,
    ["Byt A (demo)", "1. 1. 2025", 15000, "platná"],
    ["Byt B (demo)", "1. 2. 2026", 12000, "platná"],
  ]);
  // The sheet's own dropdown on the status column.
  sheet.validations.set("2,4", { condition: { type: "ONE_OF_LIST", values: [{ userEnteredValue: "platná" }, { userEnteredValue: "ukončená" }] } });

  await app.ready();
  await page.getByRole("navigation").getByRole("link", { name: "Další listy" }).click();
  // The pages with their own rules are not offered here; "Zásoby a majetek", only read by the tax overview, is.
  await expect(page.getByLabel("List").locator("option")).toHaveText(["Zásoby a majetek", "Nájemní smlouvy"]);
  await page.getByLabel("List").selectOption("Nájemní smlouvy");
  await expect(page.getByRole("heading", { name: "Nájemní smlouvy" })).toBeVisible();
  await expect(page.getByText("2 řádky")).toBeVisible();
  await expect(page.locator("table.sheet thead th")).toHaveText(["#", ...OTHER_HEADER, "Akce"]);

  // Add: the status offers the sheet's own list.
  await page.getByRole("button", { name: "Přidat řádek" }).click();
  const form = page.locator("form.add-row");
  const field = (label: string) =>
    form
      .locator("label")
      .filter({ has: page.locator("span", { hasText: new RegExp(`^${label}$`) }) })
      .locator("input, select");
  await field("Nemovitost").fill("Byt C (demo)");
  await field("Smlouva od").fill("1. 4. 2026");
  await field("Nájemné").fill("9000");
  await expect(field("Stav").locator("option")).toHaveText(["Vyberte…", "platná", "ukončená"]);
  await field("Stav").selectOption("platná");
  await form.getByRole("button", { name: "Uložit", exact: true }).click();
  await expect(page.getByText("Řádek 4 byl uložen.")).toBeVisible();
  expect(sheets.row(demoId, "Nájemní smlouvy", 4)).toEqual(["Byt C (demo)", 46113, 9000, "platná"]);

  // Edit.
  const row = (n: number) => page.locator("table.sheet tbody tr").filter({ has: page.locator("td:first-child", { hasText: new RegExp(`^${n}$`) }) });
  await row(2).getByRole("button", { name: "Upravit" }).click();
  await field("Stav").selectOption("ukončená");
  await form.getByRole("button", { name: "Uložit", exact: true }).click();
  await expect(page.getByText("Řádek 2 byl uložen.")).toBeVisible();
  expect(sheets.row(demoId, "Nájemní smlouvy", 2).at(-1)).toBe("ukončená");

  // Delete.
  await row(2).getByRole("button", { name: "Smazat" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Smazat" }).click();
  await expect(page.getByText("Řádek 2 byl smazán.")).toBeVisible();
  expect(sheets.row(demoId, "Nájemní smlouvy", 2)[0]).toBe("Byt B (demo)");
});

// covers: SCN-OTHER-SHEETS
test("reads another sheet from the header row the owner picks", async ({ page, app, sheets, demoId }) => {
  sheets.addSheet(demoId, "Přehled", [["Přehled za rok (demo)"], [], OTHER_HEADER, ["Byt A (demo)", "1. 1. 2025", 15000, "platná"]]);
  await app.ready();
  await page.getByRole("navigation").getByRole("link", { name: "Další listy" }).click();
  await page.getByLabel("List").selectOption("Přehled");
  await page.getByLabel("Řádek záhlaví").fill("0");
  await expect(page.getByText("Zadejte číslo řádku od 1.")).toBeVisible();
  await page.getByLabel("Řádek záhlaví").fill("3");
  await expect(page.locator("table.sheet thead th")).toHaveText(["#", ...OTHER_HEADER, "Akce"]);
  await expect(page.locator("table.sheet tbody tr td:first-child")).toHaveText(["4"]);
});

// covers: SCN-OTHER-SHEETS
test("says when there is no other sheet", async ({ page, app, sheets, demoId }) => {
  // The demo's "Zásoby a majetek" has no page of its own (only the tax overview reads it).
  sheets.removeSheet(demoId, "Zásoby a majetek");
  await app.ready();
  await page.getByRole("navigation").getByRole("link", { name: "Další listy" }).click();
  await expect(page.getByText("Tabulka nemá žádné další listy.")).toBeVisible();
});
