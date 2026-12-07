import { expect, test, type Page } from "./fixtures";

const row = (page: Page, rowNumber: number) =>
  page.locator("table.sheet tbody tr").filter({ has: page.locator("td:first-child", { hasText: new RegExp(`^${rowNumber}$`) }) });
const field = (page: Page, label: string) =>
  page
    .locator(".add-row label")
    .filter({ has: page.locator("span", { hasText: new RegExp(`^${label.replace(/[/()]/g, "\\$&")}$`) }) })
    .locator("select, input");

// "Příjmy a výdaje" with a check column ("Stav dokladu", column I) and a column without a header (J).
function addCheckAndHelperColumns(sheets: import("./fakes/fakeSheets").FakeSheets, demoId: string) {
  const sheet = sheets.spreadsheets.get(demoId)!.sheets.find((s) => s.title === "Příjmy a výdaje")!;
  sheet.cells.set("3,9", { value: "Stav dokladu" });
  for (let r = 4; r <= 9; r++) {
    sheet.cells.set(`${r},9`, { value: "OK" });
    sheet.cells.set(`${r},10`, { value: `pomocná ${r}` });
  }
}

// covers: SCN-ADD-ROW
test("the row form lists only the columns of the entry", async ({ page, app, sheets, demoId }) => {
  addCheckAndHelperColumns(sheets, demoId);
  await app.ready();
  await page.getByRole("navigation").getByRole("link", { name: "Příjmy a výdaje" }).click();
  const labels = page.locator(".add-row label > span:first-child");
  const entry = ["Datum", "Číslo dokladu", "Druh dokladu", "Daňový / Nedaňový", "Popis transakce", "Nemovitost", "Částka", "Poznámka"];

  // Editing: the hidden columns are neither shown nor written.
  await row(page, 6).getByRole("button", { name: "Upravit" }).click();
  await expect(labels).toHaveText(entry);
  await field(page, "Poznámka").fill("únor, upraveno");
  await page.getByRole("button", { name: "Uložit" }).click();
  await expect(page.getByText("Řádek 6 byl uložen.")).toBeVisible();
  expect(sheets.row(demoId, "Příjmy a výdaje", 6).slice(7)).toEqual(["únor, upraveno", "OK", "pomocná 6"]);

  // Repeating: the new row leaves them empty instead of copying "OK".
  await row(page, 6).getByRole("button", { name: "Zopakovat" }).click();
  await expect(labels).toHaveText(entry);
  await page.getByRole("button", { name: "Uložit" }).click();
  await expect(page.getByText("Řádek 10 byl uložen.")).toBeVisible();
  expect(sheets.row(demoId, "Příjmy a výdaje", 10).slice(7)).toEqual(["únor, upraveno"]);
});

// covers: SCN-ADD-ROW
test("the row form sizes each field by its column's values", async ({ page, app }) => {
  await app.ready();
  await page.getByRole("navigation").getByRole("link", { name: "Příjmy a výdaje" }).click();
  await row(page, 6).getByRole("button", { name: "Upravit" }).click();
  const width = async (label: string) => (await field(page, label).boundingBox())!.width;
  const [date, code, note] = [await width("Datum"), await width("Daňový / Nedaňový"), await width("Poznámka")];
  expect(code).toBeLessThan(note);
  expect(date).toBeLessThan(note);
});
