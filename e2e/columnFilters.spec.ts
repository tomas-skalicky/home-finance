import { expect, test } from "./fixtures";

// covers: SCN-LIST-COLUMNS
test("empty columns and what stands right of the table are not shown", async ({ page, app, sheets, demoId }) => {
  // Row 3 is the header row of "Příjmy a výdaje": a column left empty, a spacer, then a global check.
  const width = sheets.row(demoId, "Příjmy a výdaje", 3).length;
  sheets.setCell(demoId, "Příjmy a výdaje", 3, width + 1, "Prázdný sloupec");
  sheets.setCell(demoId, "Příjmy a výdaje", 3, width + 3, "Kontrola řazení");
  sheets.setCell(demoId, "Příjmy a výdaje", 4, width + 3, "OK");
  await app.ready();
  await app.goto("prijmy-vydaje");
  const table = page.getByRole("table");
  await expect(table.getByRole("columnheader", { name: "Datum" })).toBeVisible();
  await expect(table.getByRole("columnheader", { name: "Prázdný sloupec" })).toHaveCount(0);
  await expect(table.getByRole("columnheader", { name: "Kontrola řazení" })).toHaveCount(0);
});

// covers: SCN-COLUMN-FILTER
test("a list of the Seznamy page is filtered by choosing an item", async ({ page, app }) => {
  await app.ready();
  await page.goto("./#/seznamy");
  const rows = page.getByRole("table").locator("tbody tr");
  await expect(rows.first()).toBeVisible();
  await page.getByLabel("Přidat filtr").selectOption("Položka");
  const item = page.getByRole("combobox", { name: "Položka" });
  await item.click();
  const options = page.getByRole("listbox").getByRole("option");
  const wanted = (await options.first().textContent())!.trim();
  await item.fill(wanted.toUpperCase());
  await options.filter({ hasText: wanted }).first().click();
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText(wanted);
  await page.getByRole("button", { name: "Zrušit filtr Položka" }).click();
  await expect(rows.nth(1)).toBeVisible();
});

// covers: SCN-COLUMN-FILTER
test("filters are chips, removed one by one and remembered after a reload", async ({ page, app }) => {
  await app.ready();
  await app.goto("prijmy-vydaje");
  const chips = page.getByRole("list", { name: "Použité filtry" }).getByRole("listitem");
  const add = page.getByLabel("Přidat filtr");
  await add.selectOption("Druh dokladu");
  await page.getByRole("combobox", { name: "Druh dokladu" }).click();
  await page.getByRole("listbox").getByRole("option", { name: "Výdaj" }).click();
  await add.selectOption("Daňový / Nedaňový");
  await page.getByRole("combobox", { name: "Daňový / Nedaňový" }).click();
  await page.getByRole("listbox").getByRole("option", { name: "VD", exact: true }).click();
  await expect(chips).toHaveCount(2);

  await page.reload();
  // The sign-in is not kept across a reload; the filters are.
  await app.signIn();
  await app.goto("prijmy-vydaje");
  await expect(chips).toHaveText([/Druh dokladu: Výdaj/, /Daňový \/ Nedaňový: VD/]);
  await page.getByRole("button", { name: "Zrušit filtr Druh dokladu" }).click();
  await expect(chips).toHaveText([/Daňový \/ Nedaňový: VD/]);
});

// covers: SCN-COLUMN-FILTER
test("a due date column is matched exactly by a text or by a range of dates", async ({ page, app, sheets, demoId }) => {
  sheets.setCell(demoId, "Pohledávky a závazky", 7, 7, "suma");
  await app.ready();
  await app.goto("pohledavky-zavazky");
  await page.getByLabel("Přidat filtr").selectOption("Splatnost");
  await page.getByLabel("Způsob filtrování").selectOption("Přesně");
  await page.getByLabel("Nebo textová hodnota").selectOption("suma");
  await expect(page.getByRole("table").locator("tbody tr")).toHaveCount(1);
  await page.getByLabel("Způsob filtrování").selectOption("Rozmezí");
  await expect(page.getByRole("list", { name: "Použité filtry" })).toHaveCount(0);
});

// covers: SCN-DATE-PERIOD
test("a date column is filtered by a period counted back from today, also after a reload", async ({ page, app }) => {
  await page.clock.setFixedTime(new Date("2026-02-20T10:00:00+01:00"));
  await app.ready();
  await app.goto("prijmy-vydaje");
  const rows = page.getByRole("table").locator("tbody tr");
  const chips = page.getByRole("list", { name: "Použité filtry" }).getByRole("listitem");
  await page.getByLabel("Přidat filtr").selectOption("Datum");
  const mode = page.getByLabel("Způsob filtrování");
  // The demo rows are dated 5. 1., 12. 1., 5. 2., 20. 2., 1. 3. and 31. 12. 2026.
  await mode.selectOption("Dnes");
  await expect(rows).toHaveCount(1);
  await expect(page.getByLabel("Od")).toHaveCount(0);
  await mode.selectOption("Posledních 7 kalendářních dní");
  await expect(rows).toHaveCount(1);
  await mode.selectOption("Tento a předchozí kalendářní měsíc");
  await expect(rows).toHaveCount(4);
  await mode.selectOption("Tento kalendářní měsíc");
  await expect(rows).toHaveCount(2);
  await expect(chips).toHaveText([/Datum: tento kalendářní měsíc/]);

  // A month later the same remembered filter shows that month.
  await page.clock.setFixedTime(new Date("2026-03-02T10:00:00+01:00"));
  await page.reload();
  await app.signIn();
  await app.goto("prijmy-vydaje");
  await expect(chips).toHaveText([/Datum: tento kalendářní měsíc/]);
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText("V-2026-002");
});

// covers: SCN-DUE-EXCEPTION
test("a due date that is not a date can be approved for its document", async ({ page, app, sheets, demoId }) => {
  const column = sheets.row(demoId, "Pohledávky a závazky", 6).length + 1;
  sheets.setCell(demoId, "Pohledávky a závazky", 6, column, "Interní číslo dokladu");
  sheets.setCell(demoId, "Pohledávky a závazky", 7, column, "DEMO-001");
  sheets.setCell(demoId, "Pohledávky a závazky", 7, 7, "-");
  await app.ready();
  await app.goto("pohledavky-zavazky");
  await page.getByLabel("Jen řádky s chybou").check();
  await page.getByRole("button", { name: "Schválit výjimku" }).click();
  await expect(page.getByText("Kontrola dat: všechny řádky odpovídají pravidlům.")).toBeVisible();
  expect(sheets.row(demoId, "Výjimky splatnosti", 2)).toEqual(["DEMO-001", "-"]);
});
