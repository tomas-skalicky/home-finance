import { TEMPLATE_HEADER_ROW } from "../packages/rules/src/templates";
import { dateSerial } from "../app/src/demo/demoSpreadsheet";
import { expect, test, type Page, rowAction, rowActions } from "./fixtures";

const PROPERTY = "Týkající se těchto nemovitostí";
const TEMPLATES_HEADER = [
  "Aktivní",
  "Pohledávka / Závazek",
  "Typ pohledávky / závazku",
  "Odběratel / Dodavatel",
  PROPERTY,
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
  "Upozornit",
  "E-mail dlužníka",
  "Tolerance (dny)",
  "Upozorněno za období",
];
const rentTemplate = (tenant: string, amount: number, dueDay: number) => [
  "ano",
  "Pohledávka",
  "Nájemné",
  tenant,
  "",
  "Krátkodobá",
  amount,
  "ano",
  "měsíčně",
  dueDay,
  "",
  "Příjem",
  "PD",
  "Nájemné",
];
const energyTemplate = ["ano", "Závazek", "Energie", "Energie Demo s.r.o.", "", "Krátkodobý", "", "ne", "měsíčně", 10, "", "Výdaj", "VD", "Opravy a údržba"];

// A form field by its exact label, inside the given form.
const field = (page: Page, form: string, label: string) =>
  page
    .locator("form.add-row")
    .filter({ has: page.getByRole("heading", { name: form }) })
    .locator("label")
    .filter({ has: page.locator("span", { hasText: new RegExp(`^${label.replace(/[/()]/g, "\\$&")}$`) }) })
    .locator("select, input");
const sheetRow = (page: Page, rowNumber: number) =>
  page.locator("table.sheet tbody tr").filter({ has: page.locator("td:first-child", { hasText: new RegExp(`^${rowNumber}$`) }) });
const selectionBar = (page: Page) => page.getByRole("region", { name: "Výběr" });
const templateRows = (page: Page) => page.locator("table.templates tbody tr");
const templateRow = (page: Page, counterparty: string) => templateRows(page).filter({ has: page.locator("strong", { hasText: counterparty }) });

async function open(page: Page, app: { ready(): Promise<void> }, link: string) {
  await app.ready();
  await page.getByRole("navigation").getByRole("link", { name: link }).click();
}

// covers: SCN-TEMPLATE-SAVE
test("saves a receivable as a template, with the repetition and the income side guessed", async ({ page, app, sheets, demoId }) => {
  await page.clock.setFixedTime(new Date("2026-05-03T10:00:00+02:00"));
  await open(page, app, "Pohledávky a závazky");
  // Row 14: Nájemce A's April rent, one of four monthly rents of 15 000 due on the 15th.
  await rowAction(sheetRow(page, 14), "Uložit jako šablonu");
  const form = "Nová šablona";
  await expect(field(page, form, "Odběratel / Dodavatel")).toHaveValue("Nájemce A (demo)");
  await expect(field(page, form, "Částka")).toHaveValue("15000");
  await expect(page.getByRole("checkbox", { name: "Pevná částka (denní úloha ji zapíše sama)" })).toBeChecked();
  await expect(field(page, form, "Opakování")).toHaveValue("monthly");
  await expect(field(page, form, "Den splatnosti")).toHaveValue("15");
  await expect(field(page, form, "Druh dokladu")).toHaveValue("Příjem");
  await expect(field(page, form, "Daňový / Nedaňový")).toHaveValue("PD");
  await expect(field(page, form, "Popis transakce")).toHaveValue("Nájemné");
  await expect(field(page, form, "Název šablony")).toHaveValue("Nájemce A (demo) || Krátkodobá");
  // The row has no note: each recorded row names its month.
  await expect(field(page, form, "Poznámka")).toHaveValue("Za YYYY-MM");

  await page.getByRole("button", { name: "Uložit", exact: true }).click();
  await expect(page.getByText("Šablona pro Nájemce A (demo) byla uložena do listu „Opakované položky“.")).toBeVisible();
  expect(sheets.row(demoId, "Opakované položky", 1)).toEqual(TEMPLATE_HEADER_ROW);
  const rent = rentTemplate("Nájemce A (demo)", 15000, 15);
  expect(sheets.row(demoId, "Opakované položky", 2)).toEqual([
    ...rent.slice(0, 10),
    "měsíce, za nějž se platí",
    ...rent.slice(10),
    "Za YYYY-MM",
    "Nájemce A (demo) || Krátkodobá",
  ]);

  // The same item again: no second template.
  await rowAction(sheetRow(page, 9), "Uložit jako šablonu");
  await expect(page.getByText("Šablona pro Nájemce A (demo) (Nájemné) už v listu „Opakované položky“ je.")).toBeVisible();

  // A liability: an expense, the amount not fixed after a single occurrence.
  await rowAction(sheetRow(page, 18), "Uložit jako šablonu");
  await expect(field(page, form, "Druh dokladu")).toHaveValue("Výdaj");
  await expect(field(page, form, "Daňový / Nedaňový")).toHaveValue("VN");
  await expect(field(page, form, "Popis transakce")).toHaveValue("Vrácení kauce");
  await expect(page.getByRole("checkbox", { name: "Pevná částka (denní úloha ji zapíše sama)" })).not.toBeChecked();
  await field(page, form, "Částka").fill("");
  await page.getByRole("checkbox", { name: "Pevná částka (denní úloha ji zapíše sama)" }).check();
  await page.getByRole("button", { name: "Uložit", exact: true }).click();
  await expect(page.getByText("Pevná částka potřebuje částku.")).toBeVisible();
});

// covers: SCN-TEMPLATE-SAVE, SCN-TEMPLATE-VALUES, SCN-ALERT-TEMPLATE
test("takes the note and number from the row as placeholders, the payment side and account from its payment", async ({ page, app, sheets, demoId }) => {
  await page.clock.setFixedTime(new Date("2026-05-03T10:00:00+02:00"));
  for (const title of ["Pohledávky a závazky", "Příjmy a výdaje"]) sheets.removeSheet(demoId, title);
  sheets.addSheet(demoId, "Pohledávky a závazky", [
    [],
    [],
    [],
    [],
    [],
    [
      "Interní číslo dokladu",
      "Pohledávka / Závazek",
      "Typ pohledávky / závazku",
      "Odběratel / Dodavatel",
      "Druh pohledávky / závazku",
      "Částka",
      "Splatnost",
      "Poznámka",
    ],
    ["ABC-SPR-2026-004", "Pohledávka", "Nájemné", "Nájemce A (demo)", "Krátkodobá", 500, dateSerial("2026-04-15"), "Za 2026-04, garáž"],
  ]);
  sheets.addSheet(demoId, "Příjmy a výdaje", [
    [],
    [],
    ["Datum", "Interní číslo dokladu", "Druh dokladu", "Daňový / Nedaňový", "Popis transakce", "Banka / Interní doklad / Pokladna"],
    [dateSerial("2026-04-15"), "ABC-SPR-2026-004", "Příjem", "PN", "Nájemné", "Banka Demo"],
  ]);
  await open(page, app, "Pohledávky a závazky");
  await rowAction(sheetRow(page, 7), "Uložit jako šablonu");
  const form = "Nová šablona";
  await expect(field(page, form, "Název šablony")).toHaveValue("Nájemce A (demo) || Krátkodobá");
  // The row's month and year become placeholders.
  await expect(field(page, form, "Poznámka")).toHaveValue("Za YYYY-MM, garáž");
  await expect(field(page, form, "Interní číslo dokladu")).toHaveValue("ABC-SPR-YYYY-NNN");
  await expect(page.getByText("Např. CIO-SPR-YYYY-NNN: YYYY je rok vzniku, NNN další neobsazené číslo.")).toBeVisible();
  await expect(field(page, form, "Druh dokladu")).toHaveValue("Příjem");
  await expect(field(page, form, "Daňový / Nedaňový")).toHaveValue("PN");
  await expect(field(page, form, "Popis transakce")).toHaveValue("Nájemné");
  await expect(field(page, form, "Banka / Interní doklad / Pokladna")).toHaveValue("Banka Demo");
  // An alert turned on for the new template has no grace days unless the owner gives some.
  await page.getByRole("checkbox", { name: "Upozornit, když platba nepřijde" }).check();
  await expect(field(page, form, "Tolerance (dny)")).toHaveValue("0");

  await page.getByRole("button", { name: "Uložit", exact: true }).click();
  await expect(page.getByText("Šablona pro Nájemce A (demo) byla uložena do listu „Opakované položky“.")).toBeVisible();
  const saved = sheets.row(demoId, "Opakované položky", 2);
  const at = (header: string) => saved[TEMPLATE_HEADER_ROW.indexOf(header)];
  expect(["Poznámka", "Interní číslo dokladu", "Upozornit", "Tolerance (dny)"].map(at)).toEqual(["Za YYYY-MM, garáž", "ABC-SPR-YYYY-NNN", "ano", 0]);
});

// covers: SCN-TEMPLATE-SAVE, SCN-ITEM-IDENTITY
test("tells two flats of one tenant apart by the column Týkající se těchto nemovitostí", async ({ page, app, sheets, demoId }) => {
  await page.clock.setFixedTime(new Date("2026-05-03T10:00:00+02:00"));
  // Nájemce A's rents: January to March for Byt A (rows 7, 9, 11), April for Byt B (row 14).
  const items = "Pohledávky a závazky";
  sheets.setValues(demoId, items, "I6", [[PROPERTY]]);
  for (const row of [7, 9, 11]) sheets.setValues(demoId, items, `I${row}`, [["Byt A (demo)"]]);
  sheets.setValues(demoId, items, "I14", [["Byt B (demo)"]]);
  await open(page, app, items);
  const form = "Nová šablona";

  await rowAction(sheetRow(page, 9), "Uložit jako šablonu");
  await expect(field(page, form, PROPERTY)).toHaveValue("Byt A (demo)");
  await page.getByRole("button", { name: "Uložit", exact: true }).click();
  await expect(page.getByText("Šablona pro Nájemce A (demo) byla uložena do listu „Opakované položky“.")).toBeVisible();
  // A new sheet has the column after the counterparty.
  const header = sheets.row(demoId, "Opakované položky", 1);
  expect(header.slice(3, 5)).toEqual(["Odběratel / Dodavatel", PROPERTY]);
  expect(sheets.row(demoId, "Opakované položky", 2)[4]).toBe("Byt A (demo)");

  // Another flat: another item, so a template can be made.
  await rowAction(sheetRow(page, 14), "Uložit jako šablonu");
  await expect(field(page, form, PROPERTY)).toHaveValue("Byt B (demo)");
  await page.getByRole("button", { name: "Zrušit" }).click();

  // The same flat again: no second template.
  await rowAction(sheetRow(page, 11), "Uložit jako šablonu");
  await expect(page.getByText("Šablona pro Nájemce A (demo) (Nájemné, Byt A (demo)) už v listu „Opakované položky“ je.")).toBeVisible();
});

// covers: SCN-TEMPLATE-ORDER, SCN-TEMPLATE-RECORD
test("lists templates by the next expected entry and records them", async ({ page, app, sheets, demoId }) => {
  await page.clock.setFixedTime(new Date("2026-05-12T10:00:00+02:00"));
  sheets.addSheet(demoId, "Opakované položky", [
    TEMPLATES_HEADER,
    rentTemplate("Nájemce A (demo)", 15000, 15),
    rentTemplate("Nájemce B (demo)", 12000, 10),
    rentTemplate("Nájemce C (demo)", 9000, 5),
    energyTemplate,
  ]);
  await open(page, app, "Opakované položky");
  // Energy came 21 days before its due date (expected 19 April for 10 May), the rents on the 1st:
  // C (due 5 May), B (10 May), A (15 May). All are late this month.
  await expect(templateRows(page).locator("strong")).toHaveText([
    "Energie Demo s.r.o. || Krátkodobý",
    "Nájemce C (demo) || Krátkodobá",
    "Nájemce B (demo) || Krátkodobá",
    "Nájemce A (demo) || Krátkodobá",
  ]);
  await expect(templateRow(page, "Nájemce B (demo)")).toContainText("1. 5. 2026");
  await expect(templateRow(page, "Nájemce B (demo)")).toContainText("splatnost 10. 5. 2026 (2026-05)");
  await expect(templateRow(page, "Energie Demo s.r.o.")).toContainText("proměnlivá");

  await rowAction(templateRow(page, "Nájemce B (demo)"), "Zapsat Nájemce B (demo) za 2026-05");
  await expect(page.getByRole("status").filter({ hasText: "Zapsána 1 položka: Nájemce B (demo) (Nájemné) za 2026-05 (řádek 19)" })).toBeVisible();
  expect(sheets.row(demoId, "Pohledávky a závazky", 19)).toEqual([
    dateSerial("2026-05-01"),
    "Pohledávka",
    "Nájemné",
    "Nájemce B (demo)",
    "Krátkodobá",
    12000,
    dateSerial("2026-05-10"),
  ]);
  // Dates typed as DD.MM.YYYY, so the sheet shows them so, not as "2026-05-10".
  const shown = sheets.shownRow(demoId, "Pohledávky a závazky", 19);
  expect([shown[0], shown[6]]).toEqual(["01.05.2026", "10.05.2026"]);
  expect(sheets.validation(demoId, "Pohledávky a závazky", "D19")).toBe("ONE_OF_RANGE =bereich__odberatelia");
  // Recorded: B is next expected in June, so it moves to the end.
  await expect(templateRows(page).locator("strong")).toHaveText([
    "Energie Demo s.r.o. || Krátkodobý",
    "Nájemce C (demo) || Krátkodobá",
    "Nájemce A (demo) || Krátkodobá",
    "Nájemce B (demo) || Krátkodobá",
  ]);
  await expect(templateRow(page, "Nájemce B (demo)")).toContainText("zapsáno za toto období");

  // Energy has no amount: "Zapsat vybrané" writes the other selected templates and names it.
  await rowAction(templateRow(page, "Energie Demo s.r.o."), "Zapsat Energie Demo s.r.o. za 2026-05");
  await expect(page.getByRole("alert")).toHaveText("Zadejte částku pro Energie Demo s.r.o..");
  for (const name of ["Energie Demo s.r.o. || Krátkodobý", "Nájemce C (demo) || Krátkodobá", "Nájemce A (demo) || Krátkodobá"])
    await page.getByRole("checkbox", { name: `Vybrat šablonu ${name}` }).check();
  await selectionBar(page).getByRole("button", { name: "Zapsat vybrané (3)" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Zapsány 2 položky:" })).toBeVisible();
  await expect(page.getByRole("alert")).toHaveText("Bez částky, nezapsáno: Energie Demo s.r.o.. Doplňte částku a klikněte na „Zapsat“.");
  // The list was loaded again, so the selection is gone.
  await expect(selectionBar(page)).toHaveCount(0);
  expect(sheets.row(demoId, "Pohledávky a závazky", 20).slice(3, 7)).toEqual(["Nájemce C (demo)", "Krátkodobá", 9000, dateSerial("2026-05-05")]);
  expect(sheets.row(demoId, "Pohledávky a závazky", 21).slice(3, 7)).toEqual(["Nájemce A (demo)", "Krátkodobá", 15000, dateSerial("2026-05-15")]);

  await page.getByRole("textbox", { name: "Částka pro Energie Demo s.r.o." }).fill("1 950");
  await rowAction(templateRow(page, "Energie Demo s.r.o."), "Zapsat Energie Demo s.r.o. za 2026-05");
  await expect(page.getByRole("status").filter({ hasText: "Energie Demo s.r.o. (Energie) za 2026-05 (řádek 22)" })).toBeVisible();
  expect(sheets.row(demoId, "Pohledávky a závazky", 22)).toEqual([
    dateSerial("2026-04-19"),
    "Závazek",
    "Energie",
    "Energie Demo s.r.o.",
    "Krátkodobý",
    1950,
    dateSerial("2026-05-10"),
  ]);

  // A selected template already recorded this month gets its next period.
  await page.getByRole("checkbox", { name: "Vybrat šablonu Nájemce B (demo) || Krátkodobá" }).check();
  await selectionBar(page).getByRole("button", { name: "Zapsat vybrané (1)" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Zapsána 1 položka: Nájemce B (demo) (Nájemné) za 2026-06 (řádek 23)" })).toBeVisible();
  expect(sheets.row(demoId, "Pohledávky a závazky", 23).slice(3, 7)).toEqual(["Nájemce B (demo)", "Krátkodobá", 12000, dateSerial("2026-06-10")]);
});

// covers: SCN-TEMPLATE-RECORD
test("does not count switched-off templates in Zapsat vybrané", async ({ page, app, sheets, demoId }) => {
  const off = rentTemplate("Nájemce D (demo)", 8000, 20);
  off[0] = "ne";
  sheets.addSheet(demoId, "Opakované položky", [TEMPLATES_HEADER, rentTemplate("Nájemce A (demo)", 15000, 15), off]);
  await open(page, app, "Opakované položky");
  await page.getByRole("checkbox", { name: "Vybrat všechny šablony" }).check();
  await expect(selectionBar(page)).toContainText("Vybráno: 2");
  await expect(selectionBar(page).getByRole("button", { name: "Zapsat vybrané (1)" })).toBeEnabled();
  await page.getByRole("checkbox", { name: "Vybrat šablonu Nájemce A (demo) || Krátkodobá" }).uncheck();
  await expect(selectionBar(page).getByRole("button", { name: "Zapsat vybrané (0)" })).toBeDisabled();
});

// covers: SCN-TEMPLATE-SAVE, SCN-TEMPLATE-ORDER
test("edits, switches off and deletes a template", async ({ page, app, sheets, demoId }) => {
  await page.clock.setFixedTime(new Date("2026-05-12T10:00:00+02:00"));
  sheets.addSheet(demoId, "Opakované položky", [TEMPLATES_HEADER, rentTemplate("Nájemce A (demo)", 15000, 15), rentTemplate("Nájemce B (demo)", 12000, 10)]);
  await open(page, app, "Opakované položky");
  await expect(templateRows(page).locator("strong")).toHaveText(["Nájemce B (demo) || Krátkodobá", "Nájemce A (demo) || Krátkodobá"]);

  await rowAction(templateRow(page, "Nájemce B (demo)"), "Upravit");
  const form = "Úprava šablony: Nájemce B (demo)";
  await page.getByRole("checkbox", { name: "Aktivní", exact: true }).uncheck();
  await field(page, form, "Částka").fill("12 500");
  await page.getByRole("button", { name: "Uložit", exact: true }).click();
  await expect(page.getByText("Šablona pro Nájemce B (demo) byla uložena.")).toBeVisible();
  expect(sheets.row(demoId, "Opakované položky", 3).slice(0, 8)).toEqual(["ne", "Pohledávka", "Nájemné", "Nájemce B (demo)", "", "Krátkodobá", 12500, "ano"]);
  await expect(templateRows(page).locator("strong")).toHaveText(["Nájemce A (demo) || Krátkodobá", "Nájemce B (demo) || Krátkodobá"]);
  await expect(templateRow(page, "Nájemce B (demo)")).toContainText("vypnuto");
  expect(await rowActions(templateRow(page, "Nájemce B (demo)"))).toEqual(["Upravit", "Smazat"]);

  await rowAction(templateRow(page, "Nájemce A (demo)"), "Smazat");
  await page.getByRole("alertdialog").getByRole("button", { name: "Smazat" }).click();
  await expect(page.getByText("Šablona pro Nájemce A (demo) byla smazána.")).toBeVisible();
  await expect(templateRows(page)).toHaveCount(1);
  expect(sheets.row(demoId, "Opakované položky", 2)[3]).toBe("Nájemce B (demo)");
});

// covers: SCN-TEMPLATE-SAVE, SCN-TEMPLATE-ORDER
test("neither edits nor deletes a template whose row changed meanwhile, and says so", async ({ page, app, sheets, demoId }) => {
  await page.clock.setFixedTime(new Date("2026-05-12T10:00:00+02:00"));
  sheets.addSheet(demoId, "Opakované položky", [TEMPLATES_HEADER, rentTemplate("Nájemce A (demo)", 15000, 15)]);
  await open(page, app, "Opakované položky");
  const moved = "Řádek šablony se mezitím změnil. Nic nebylo změněno; seznam je načtený znovu.";

  await rowAction(templateRow(page, "Nájemce A (demo)"), "Upravit");
  await field(page, "Úprava šablony: Nájemce A (demo)", "Částka").fill("16 000");
  sheets.setCell(demoId, "Opakované položky", 2, 4, "Nájemce B (demo)");
  await page.getByRole("button", { name: "Uložit", exact: true }).click();
  // The list is loaded again, and the message stays after it.
  await expect(templateRows(page).locator("strong")).toHaveText(["Nájemce B (demo) || Krátkodobá"]);
  await expect(page.getByRole("alert")).toHaveText(moved);
  await expect(page.getByRole("status")).toHaveCount(0);
  await expect(page.locator("form.add-row")).toHaveCount(0);
  expect(sheets.row(demoId, "Opakované položky", 2).slice(3, 7)).toEqual(["Nájemce B (demo)", "", "Krátkodobá", 15000]);

  // A success message from before does not stay beside the conflict either.
  await rowAction(templateRow(page, "Nájemce B (demo)"), "Upravit");
  await page.getByRole("button", { name: "Uložit", exact: true }).click();
  await expect(page.getByRole("status")).toHaveText("Šablona pro Nájemce B (demo) byla uložena.");
  await expect(page.getByRole("alert")).toHaveCount(0);
  await rowAction(templateRow(page, "Nájemce B (demo)"), "Smazat");
  sheets.setCell(demoId, "Opakované položky", 2, 4, "Nájemce C (demo)");
  await page.getByRole("alertdialog").getByRole("button", { name: "Smazat" }).click();
  await expect(templateRows(page).locator("strong")).toHaveText(["Nájemce C (demo) || Krátkodobá"]);
  await expect(page.getByRole("alert")).toHaveText(moved);
  await expect(page.getByRole("status")).toHaveCount(0);
  await expect(page.getByRole("alertdialog")).toHaveCount(0);
  expect(sheets.row(demoId, "Opakované položky", 2)[3]).toBe("Nájemce C (demo)");
});

// covers: SCN-TEMPLATE-SAVE
test("chooses the item, due day and tax category from select boxes", async ({ page, app, sheets, demoId }) => {
  await page.clock.setFixedTime(new Date("2026-05-12T10:00:00+02:00"));
  sheets.setValues(demoId, "Pohledávky a závazky", "I6", [[PROPERTY]]);
  sheets.setValues(demoId, "Pohledávky a závazky", "I7", [["Byt A (demo)"]]);
  // A template whose tenant is no longer in the list.
  sheets.addSheet(demoId, "Opakované položky", [TEMPLATES_HEADER, rentTemplate("Nájemce Z (dřívější)", 9000, 20)]);
  await open(page, app, "Opakované položky");
  const options = (form: string, label: string) => field(page, form, label).locator("option");

  await page.getByRole("button", { name: "Přidat šablonu" }).click();
  const form = "Nová šablona";
  await expect(options(form, "Typ pohledávky / závazku")).toHaveText(["Vyberte…", "Nájemné", "Služby", "Vyúčtování"]);
  await expect(options(form, "Odběratel / Dodavatel")).toHaveText(["Vyberte…", "Nájemce A (demo)", "Nájemce B (demo)", "Nájemce C (demo)", "Nájemce D (demo)"]);
  await expect(options(form, PROPERTY)).toHaveText(["Vyberte…", "Byt A (demo)"]);
  await expect(options(form, "Druh pohledávky / závazku")).toHaveText(["Vyberte…", "Dlouhodobá", "Krátkodobá"]);
  await expect(options(form, "Den splatnosti")).toHaveText(["Vyberte…", ...Array.from({ length: 31 }, (_, i) => String(i + 1))]);
  await expect(options(form, "Daňový / Nedaňový")).toHaveText(["Vyberte…", "PD", "PN"]);

  // The lists follow the item type and the document type.
  await field(page, form, "Pohledávka / Závazek").selectOption("Závazek");
  await expect(options(form, "Typ pohledávky / závazku")).toHaveText(["Vyberte…", "Energie", "Opravy", "Správa domu", "Vrácení kauce"]);
  await expect(options(form, "Odběratel / Dodavatel")).toHaveText(["Vyberte…", "Energie Demo s.r.o.", "Nájemce D (demo)", "Správa Demo a.s."]);
  await field(page, form, "Druh dokladu").selectOption("Výdaj");
  await expect(options(form, "Daňový / Nedaňový")).toHaveText(["Vyberte…", "VD", "VN"]);

  await field(page, form, "Typ pohledávky / závazku").selectOption("Opravy");
  await field(page, form, "Odběratel / Dodavatel").selectOption("Správa Demo a.s.");
  await field(page, form, PROPERTY).selectOption("Byt A (demo)");
  await field(page, form, "Druh pohledávky / závazku").selectOption("Krátkodobý");
  await field(page, form, "Den splatnosti").selectOption("28");
  await field(page, form, "Daňový / Nedaňový").selectOption("VD");
  await page.getByRole("button", { name: "Uložit", exact: true }).click();
  await expect(page.getByText("Šablona pro Správa Demo a.s. byla uložena.")).toBeVisible();
  const saved = sheets.row(demoId, "Opakované položky", 3);
  expect([saved[1], saved[2], saved[3], saved[4], saved[5], saved[9], saved[11], saved[12]]).toEqual([
    "Závazek",
    "Opravy",
    "Správa Demo a.s.",
    "Byt A (demo)",
    "Krátkodobý",
    28,
    "Výdaj",
    "VD",
  ]);

  // A saved value missing from the list stays chosen, marked, and is saved unchanged.
  await rowAction(templateRow(page, "Nájemce Z (dřívější)"), "Upravit");
  const edit = "Úprava šablony: Nájemce Z (dřívější)";
  await expect(field(page, edit, "Odběratel / Dodavatel")).toHaveValue("Nájemce Z (dřívější)");
  await expect(field(page, edit, "Odběratel / Dodavatel").locator("option:checked")).toHaveText("Nájemce Z (dřívější) (není v seznamu)");
  await expect(field(page, edit, "Den splatnosti")).toHaveValue("20");
  await page.getByRole("button", { name: "Uložit", exact: true }).click();
  await expect(page.getByText("Šablona pro Nájemce Z (dřívější) byla uložena.")).toBeVisible();
  expect(sheets.row(demoId, "Opakované položky", 2)[3]).toBe("Nájemce Z (dřívější)");
});

// covers: SCN-TEMPLATE-ORDER
test("explains how to make the first template", async ({ page, app }) => {
  await open(page, app, "Opakované položky");
  await expect(page.getByText("Zatím žádné šablony.", { exact: false })).toBeVisible();
  await expect(page.getByRole("button", { name: /Zapsat vybrané/ })).toHaveCount(0);
});

// covers: SCN-TEMPLATE-PAID
test("marks a receivable as paid and writes the income row", async ({ page, app, sheets, demoId }) => {
  await page.clock.setFixedTime(new Date("2026-05-03T10:00:00+02:00"));
  await open(page, app, "Pohledávky a závazky");
  // Paid rows offer no "Uhrazeno".
  expect(await rowActions(sheetRow(page, 15))).not.toContain("Uhrazeno");
  // Row 14: Nájemce A's April rent, unpaid. No template: the income side is guessed.
  await rowAction(sheetRow(page, 14), "Uhrazeno");
  const form = "Úhrada řádku 14";
  await expect(page.getByRole("heading", { name: form })).toBeVisible();
  await expect(field(page, form, "Datum")).toHaveValue("03.05.2026");
  await expect(field(page, form, "Druh dokladu")).toHaveValue("Příjem");
  await expect(field(page, form, "Daňový / Nedaňový")).toHaveValue("PD");
  await expect(field(page, form, "Popis transakce")).toHaveValue("Nájemné");
  await expect(field(page, form, "Částka")).toHaveValue("15000");
  await expect(field(page, form, "Poznámka")).toHaveValue("");

  await field(page, form, "Datum").fill("2. 5. 2026");
  await field(page, form, "Nemovitost").fill("Byt A (demo)");
  await page.getByRole("button", { name: "Uložit", exact: true }).click();
  await expect(page.getByText("Úhrada je zapsaná v „Příjmy a výdaje“ (řádek 10); řádek 14 je uhrazený (2. 5. 2026).")).toBeVisible();
  expect(sheets.row(demoId, "Příjmy a výdaje", 10)).toEqual([dateSerial("2026-05-02"), "", "Příjem", "PD", "Nájemné", "Byt A (demo)", 15000]);
  expect(sheets.row(demoId, "Pohledávky a závazky", 14).at(-1)).toBe(dateSerial("2026-05-02"));
  expect(await rowActions(sheetRow(page, 14))).not.toContain("Uhrazeno");
});

// covers: SCN-TEMPLATE-PAID, SCN-PAY-FORM, SCN-OVERDUE-CHECK
test("takes the payment of a receivable in two parts", async ({ page, app, sheets, demoId }) => {
  await page.clock.setFixedTime(new Date("2026-05-03T10:00:00+02:00"));
  // The demo lacks the columns of a payment in parts. Row 15, marked paid by hand, has only a shortfall.
  sheets.setValues(demoId, "Pohledávky a závazky", "I6", [["Částka inkasa / úhrady", "Nedoplatek pohledávky / závazku"]]);
  sheets.setValues(demoId, "Pohledávky a závazky", "J15", [[12000]]);
  sheets.addSheet(demoId, "Opakované položky", [TEMPLATES_HEADER, [...rentTemplate("Nájemce A (demo)", 15000, 15), "", "ano", "", 0, ""]]);
  await open(page, app, "Pohledávky a závazky");
  expect(await rowActions(sheetRow(page, 15))).not.toContain("Uhrazeno");

  const form = "Úhrada řádku 14";
  await rowAction(sheetRow(page, 14), "Uhrazeno");
  await expect(field(page, form, "Částka")).toHaveValue("15000");
  await field(page, form, "Částka").fill("5000");
  await page.getByRole("button", { name: "Uložit", exact: true }).click();
  await expect(page.getByText("Částečná úhrada je zapsaná v „Příjmy a výdaje“ (řádek 10, 03.05.2026); na řádku 14 zbývá uhradit 10 000,00 Kč.")).toBeVisible();
  expect(sheets.row(demoId, "Pohledávky a závazky", 14).slice(7)).toEqual([dateSerial("2026-05-03"), 5000, 10000]);

  // The daily check would still alert.
  await page.getByRole("navigation").getByRole("link", { name: "Upozornění" }).click();
  await expect(page.locator(".cards li").filter({ hasText: "Nájemce A (demo)" })).toContainText(
    "2026-04: 18 dní po splatnosti 15. 4. 2026, zbývá uhradit 10 000,00 Kč.",
  );

  // The second payment is prefilled with the rest and settles the row.
  await page.getByRole("navigation").getByRole("link", { name: "Pohledávky a závazky" }).click();
  await rowAction(sheetRow(page, 14), "Uhrazeno");
  await expect(field(page, form, "Částka")).toHaveValue("10000");
  await page.getByRole("button", { name: "Uložit", exact: true }).click();
  await expect(page.getByText("Úhrada je zapsaná v „Příjmy a výdaje“ (řádek 11); řádek 14 je uhrazený (03.05.2026).")).toBeVisible();
  expect(sheets.row(demoId, "Pohledávky a závazky", 14).slice(7)).toEqual([dateSerial("2026-05-03"), 15000, 0]);
  expect([10, 11].map((row) => sheets.row(demoId, "Příjmy a výdaje", row)[6])).toEqual([5000, 10000]);
  expect(await rowActions(sheetRow(page, 14))).not.toContain("Uhrazeno");
});

// covers: SCN-TEMPLATE-PAID
test("takes the income side of a payment from the item's template", async ({ page, app, sheets, demoId }) => {
  await page.clock.setFixedTime(new Date("2026-05-03T10:00:00+02:00"));
  sheets.addSheet(demoId, "Opakované položky", [
    TEMPLATES_HEADER,
    ["ano", "Pohledávka", "Vyúčtování", "Nájemce B (demo)", "", "Krátkodobá", 2200, "ne", "ročně", 31, 5, "Příjem", "PD", "Zálohy na služby"],
  ]);
  await open(page, app, "Pohledávky a závazky");
  // Row 16: Nájemce B's "Vyúčtování", unpaid.
  await rowAction(sheetRow(page, 16), "Uhrazeno");
  await expect(field(page, "Úhrada řádku 16", "Popis transakce")).toHaveValue("Zálohy na služby");
  await page.getByRole("button", { name: "Zrušit" }).click();
  expect(sheets.row(demoId, "Příjmy a výdaje", 10)).toEqual([]);
  expect(sheets.row(demoId, "Pohledávky a závazky", 16).at(-1)).toBe("ne");
});

// covers: SCN-TEMPLATE-PAID
test("offers neither payment nor template on income and expenses", async ({ page, app }) => {
  await open(page, app, "Příjmy a výdaje");
  expect(await rowActions(sheetRow(page, 4))).toEqual(["Upravit", "Zopakovat", "Smazat"]);
});

// covers: SCN-TEMPLATE-VALUES, SCN-PAY-FORM
test("gives a recorded item the template's values, books its payment by the tax category and fills the amount paid", async ({ page, app, sheets, demoId }) => {
  await page.clock.setFixedTime(new Date("2026-05-03T10:00:00+02:00"));
  for (const title of ["Pohledávky a závazky", "Příjmy a výdaje"]) sheets.removeSheet(demoId, title);
  const items = ["Datum evidence", "Interní číslo dokladu", "Vystavil", "Pohledávka / Závazek", "Typ pohledávky / závazku", "Datum splatnosti"];
  sheets.addSheet(demoId, "Pohledávky a závazky", [
    [],
    [],
    [],
    [],
    [],
    [
      ...items,
      "Odběratel / Dodavatel",
      "Druh pohledávky / závazku",
      "Poznámka",
      "Částka",
      "Datum úhrady",
      "Částka inkasa / úhrady",
      "Nedoplatek pohledávky / závazku",
    ],
  ]);
  const amounts = ["Zdanitelná částka", "Nezdanitelná částka", "Dohromady"];
  sheets.addSheet(demoId, "Příjmy a výdaje", [
    [],
    [],
    ["Datum", "Interní číslo dokladu", "Druh dokladu", "Daňový / Nedaňový", "Popis transakce", "Poznámka", ...amounts, ...amounts],
  ]);
  sheets.addSheet(demoId, "Opakované položky", [
    TEMPLATE_HEADER_ROW,
    // A number pattern with RRRR, as templates saved before YYYY have it, still works.
    // prettier-ignore
    ["ano", "Pohledávka", "Nájemné", "Nájemce A (demo)", "", "Krátkodobá", 500, "ne", "měsíčně", 15, "", "", "Příjem", "PN", "Nájemné", "Za YYYY-MM",
      "", "ABC-RRRR-NNN", "já", "nepřiřazeno", "123", "", "", "", "", ""],
  ]);
  await open(page, app, "Opakované položky");
  await rowAction(templateRow(page, "Nájemce A (demo)"), /^Zapsat Nájemce A/);
  await expect(page.getByText(/Zapsána 1 položka/)).toBeVisible();
  expect(sheets.row(demoId, "Pohledávky a závazky", 7).slice(1, 3)).toEqual(["ABC-2026-001", "já"]);

  await page.getByRole("navigation").getByRole("link", { name: "Pohledávky a závazky" }).click();
  await rowAction(sheetRow(page, 7), "Uhrazeno");
  const form = "Úhrada řádku 7";
  await expect(field(page, form, "Poznámka")).toHaveValue("Za 2026-05");
  await expect(field(page, form, "Nezdanitelná částka")).toHaveValue("500");
  await expect(field(page, form, "Zdanitelná částka")).toHaveCount(0);
  await expect(field(page, form, "Dohromady")).toHaveCount(0);
  await expect(field(page, form, "Interní číslo dokladu")).toHaveCount(0);
  await page.getByRole("button", { name: "Uložit", exact: true }).click();
  await expect(page.getByText(/Úhrada je zapsaná/)).toBeVisible();
  const paid = sheets.row(demoId, "Příjmy a výdaje", 4);
  expect([paid[1], paid[7], paid[8]]).toEqual(["ABC-2026-001", 500, 500]);
  // The item gets the date, the amount paid and no shortfall.
  expect(sheets.row(demoId, "Pohledávky a závazky", 7).slice(9)).toEqual([500, dateSerial("2026-05-03"), 500, 0]);
});

// covers: SCN-TEMPLATE-PAID, SCN-ADD-ROW
test("marks the receivable as paid also when the dropdowns of the income row could not be set", async ({ page, app, sheets, demoId }) => {
  await page.clock.setFixedTime(new Date("2026-05-03T10:00:00+02:00"));
  await open(page, app, "Pohledávky a závazky");
  await rowAction(sheetRow(page, 14), "Uhrazeno");
  await expect(field(page, "Úhrada řádku 14", "Částka")).toHaveValue("15000");
  sheets.dropdownsFail = true;
  await page.getByRole("button", { name: "Uložit", exact: true }).click();
  await expect(page.getByText("řádek 14 je uhrazený (03.05.2026).")).toBeVisible();
  await expect(page.getByRole("alert")).toContainText("Rozbalovací pole řádku 10 v listu „Příjmy a výdaje“ se nepodařilo nastavit.");
  await expect(page.locator("form.add-row")).toHaveCount(0);
  expect(sheets.row(demoId, "Příjmy a výdaje", 10).at(-1)).toBe(15000);
  expect(sheets.row(demoId, "Příjmy a výdaje", 11)).toEqual([]);
});

// covers: SCN-TEMPLATE-PAID
test("says that the payment is written when the receivable changed meanwhile", async ({ page, app, sheets, demoId }) => {
  await page.clock.setFixedTime(new Date("2026-05-03T10:00:00+02:00"));
  await open(page, app, "Pohledávky a závazky");
  await rowAction(sheetRow(page, 14), "Uhrazeno");
  await expect(field(page, "Úhrada řádku 14", "Částka")).toHaveValue("15000");
  sheets.setValues(demoId, "Pohledávky a závazky", "D14", [["Jiný nájemce (demo)"]]);
  await page.getByRole("button", { name: "Uložit", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("Úhrada je zapsaná v „Příjmy a výdaje“ (řádek 10), ale řádek 14 se mezitím změnil.");
  await expect(sheetRow(page, 14)).toContainText("Jiný nájemce (demo)");
});

// covers: SCN-TEMPLATE-PAID, SCN-PAY-FORM
test("says not to enter the payment again when its receivable could not be marked", async ({ page, app, sheets, demoId }) => {
  await page.clock.setFixedTime(new Date("2026-05-03T10:00:00+02:00"));
  await open(page, app, "Pohledávky a závazky");
  await rowAction(sheetRow(page, 14), "Uhrazeno");
  await expect(field(page, "Úhrada řádku 14", "Částka")).toHaveValue("15000");
  // Reading the receivable's row again fails, after the income row is written.
  await page.context().route(
    (url) => decodeURIComponent(url.pathname).includes("!A14:ZZ14"),
    (route) => route.fulfill({ status: 429, contentType: "application/json", body: JSON.stringify({ error: { message: "Quota exceeded" } }) }),
  );
  await page.getByRole("button", { name: "Uložit", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Úhrada je zapsaná" })).toContainText(
    "(řádek 10), ale k řádku 14 se ji nepodařilo doplnit. Nezapisujte ji znovu, doplňte ji k řádku ručně.",
  );
  expect(sheets.row(demoId, "Příjmy a výdaje", 10).at(-1)).toBe(15000);
  // Loading the list again does not hide it.
  await page.getByRole("button", { name: "Načíst znovu" }).click();
  await expect(page.getByText("12 řádků")).toBeVisible();
  await expect(page.getByRole("alert")).toHaveCount(1);
});
