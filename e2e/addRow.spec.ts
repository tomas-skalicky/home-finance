import { expect, rowAction, test } from "./fixtures";
import { setsDropdowns } from "./fakes/fakeSheets";

// A form field by its exact label (option texts must not match).
const field = (page: import("@playwright/test").Page, label: string) =>
  page
    .locator(".add-row label")
    .filter({ has: page.locator("span", { hasText: new RegExp(`^${label.replace(/[/()]/g, "\\$&")}$`) }) })
    .locator("select, input");

// covers: SCN-ADD-ROW
test("adds an expense through the whole dropdown chain", async ({ page, app, sheets, demoId }) => {
  await app.ready();
  await page.getByRole("navigation").getByRole("link", { name: "Příjmy a výdaje" }).click();
  await page.getByRole("button", { name: "Přidat řádek" }).click();

  await expect(field(page, "Daňový / Nedaňový")).toBeDisabled();
  await expect(field(page, "Popis transakce")).toBeDisabled();
  await expect(field(page, "Druh dokladu").locator("option")).toHaveText(["Vyberte…", "Příjem", "Výdaj", "Závěrkový"]);

  await field(page, "Druh dokladu").selectOption("Výdaj");
  await expect(field(page, "Daňový / Nedaňový").locator("option")).toHaveText(["Vyberte…", "VD", "VN"]);
  await expect(field(page, "Popis transakce")).toBeDisabled();
  await field(page, "Daňový / Nedaňový").selectOption("VD");
  await field(page, "Popis transakce").selectOption("Poplatek správci");
  await field(page, "Datum").fill("15. 3. 2026");
  await field(page, "Číslo dokladu").fill("V-2026-003");
  await field(page, "Nemovitost").fill("Byt B (demo)");
  await field(page, "Částka").fill("1 200,50");
  await page.getByRole("button", { name: "Uložit", exact: true }).click();

  await expect(page.getByText("Řádek 10 byl uložen.")).toBeVisible();
  await expect(page.getByText("7 řádků")).toBeVisible();
  expect(sheets.row(demoId, "Příjmy a výdaje", 10)).toEqual([46096, "V-2026-003", "Výdaj", "VD", "Poplatek správci", "Byt B (demo)", 1200.5]);
  // Rows written through the API do not run Apps Script, so the app sets the dropdowns itself.
  expect(sheets.validation(demoId, "Příjmy a výdaje", "D10")).toBe("ONE_OF_RANGE =bereich__danovy_alebo_nedanovy_vydaj");
  expect(sheets.validation(demoId, "Příjmy a výdaje", "E10")).toBe("ONE_OF_RANGE =bereich__druhy_danovych_vydavkov");
});

// covers: SCN-ADD-ROW
test("changing the document type resets the dependent choices", async ({ page, app }) => {
  await app.ready();
  await page.getByRole("navigation").getByRole("link", { name: "Příjmy a výdaje" }).click();
  await page.getByRole("button", { name: "Přidat řádek" }).click();
  await field(page, "Druh dokladu").selectOption("Výdaj");
  await field(page, "Daňový / Nedaňový").selectOption("VD");
  await field(page, "Popis transakce").selectOption("Opravy a údržba");
  await field(page, "Druh dokladu").selectOption("Příjem");
  await expect(field(page, "Daňový / Nedaňový").locator("option")).toHaveText(["Vyberte…", "PD", "PN"]);
  await expect(field(page, "Daňový / Nedaňový")).toHaveValue("");
  await expect(field(page, "Popis transakce")).toBeDisabled();
});

// covers: SCN-ADD-ROW
test("refuses to save without the required choices", async ({ page, app, sheets, demoId }) => {
  await app.ready();
  await page.getByRole("navigation").getByRole("link", { name: "Pohledávky a závazky" }).click();
  await page.getByRole("button", { name: "Přidat řádek" }).click();
  await page.getByRole("button", { name: "Uložit", exact: true }).click();
  await expect(page.locator(".add-row small.error")).toHaveText(["Vyberte hodnotu."]);

  await field(page, "Pohledávka / Závazek").selectOption("Závazek");
  await expect(field(page, "Odběratel / Dodavatel").locator("option")).toHaveText(["Vyberte…", "Energie Demo s.r.o.", "Nájemce D (demo)", "Správa Demo a.s."]);
  await page.getByRole("button", { name: "Uložit", exact: true }).click();
  await expect(page.locator(".add-row small.error")).toHaveCount(3);
  // The demo's receivables end at row 18, so nothing was written below them.
  expect(sheets.row(demoId, "Pohledávky a závazky", 19)).toEqual([]);

  await page.getByRole("button", { name: "Zrušit" }).click();
  await expect(page.locator(".add-row")).toHaveCount(0);
});

// covers: SCN-SESSION-EXPIRED, SCN-ADD-ROW
test("keeps a filled-in form when the sign-in expires, and saves it once after signing in again", async ({ page, app, sheets, demoId }) => {
  await app.ready();
  await page.getByRole("navigation").getByRole("link", { name: "Příjmy a výdaje" }).click();
  await page.getByRole("button", { name: "Přidat řádek" }).click();
  await field(page, "Druh dokladu").selectOption("Výdaj");
  await field(page, "Daňový / Nedaňový").selectOption("VD");
  await field(page, "Popis transakce").selectOption("Poplatek správci");
  await field(page, "Datum").fill("15. 3. 2026");
  await field(page, "Číslo dokladu").fill("V-2026-003");
  await field(page, "Nemovitost").fill("Byt B (demo)");
  await field(page, "Částka").fill("1 200,50");

  sheets.expired = true;
  await page.getByRole("button", { name: "Uložit", exact: true }).click();
  await expect(page.getByRole("alert")).toHaveText("Platnost přihlášení vypršela. Přihlaste se znovu.");
  await expect(field(page, "Číslo dokladu")).toHaveValue("V-2026-003");

  sheets.expired = false;
  await page.getByRole("button", { name: "Přihlásit se znovu" }).click();
  await expect(page.getByRole("alert")).toHaveCount(0);
  await expect(field(page, "Popis transakce")).toHaveValue("Poplatek správci");
  await page.getByRole("button", { name: "Uložit", exact: true }).click();
  await expect(page.getByText("Řádek 10 byl uložen.")).toBeVisible();
  await expect(page.getByText("7 řádků")).toBeVisible();
  expect(sheets.row(demoId, "Příjmy a výdaje", 10)).toEqual([46096, "V-2026-003", "Výdaj", "VD", "Poplatek správci", "Byt B (demo)", 1200.5]);
});

// covers: SCN-SESSION-EXPIRED, SCN-ADD-ROW
test("reads the choices of a dropdown again when the sign-in expired while changing it", async ({ page, app, sheets }) => {
  await app.ready();
  await page.getByRole("navigation").getByRole("link", { name: "Příjmy a výdaje" }).click();
  await page.getByRole("button", { name: "Přidat řádek" }).click();
  await field(page, "Druh dokladu").selectOption("Výdaj");
  await field(page, "Daňový / Nedaňový").selectOption("VD");
  sheets.expired = true;
  await field(page, "Druh dokladu").selectOption("Příjem");
  await expect(page.getByRole("alert")).toBeVisible();
  sheets.expired = false;
  await page.getByRole("button", { name: "Přihlásit se znovu" }).click();
  await expect(field(page, "Daňový / Nedaňový").locator("option")).toHaveText(["Vyberte…", "PD", "PN"]);
  await expect(field(page, "Daňový / Nedaňový")).toHaveValue("");
});

// covers: SCN-ADD-ROW, SCN-EDIT-ROW
test("counts a row as saved when only its dropdowns could not be set", async ({ page, app, sheets, demoId }) => {
  await app.ready();
  await page.getByRole("navigation").getByRole("link", { name: "Příjmy a výdaje" }).click();
  await page.getByRole("button", { name: "Přidat řádek" }).click();
  await field(page, "Druh dokladu").selectOption("Výdaj");
  await field(page, "Daňový / Nedaňový").selectOption("VD");
  await field(page, "Popis transakce").selectOption("Poplatek správci");
  await field(page, "Datum").fill("15. 3. 2026");
  await field(page, "Číslo dokladu").fill("V-2026-003");
  await field(page, "Nemovitost").fill("Byt B (demo)");
  await field(page, "Částka").fill("1 200,50");
  const refused = sheets.fail(setsDropdowns, { status: 429 });
  await page.getByRole("button", { name: "Uložit", exact: true }).click();

  await expect(page.getByText("Řádek 10 byl uložen.")).toBeVisible();
  await expect(page.getByRole("alert")).toHaveText(
    "Rozbalovací pole řádku 10 v listu „Příjmy a výdaje“ se nepodařilo nastavit. Řádek je uložený, nepřidávejte ho znovu; pole doplníte přes „Upravit“ a „Uložit“.",
  );
  // No form is left to add the row a second time.
  await expect(page.locator("form.add-row")).toHaveCount(0);
  await expect(page.getByText("7 řádků")).toBeVisible();
  expect(sheets.row(demoId, "Příjmy a výdaje", 10)).toEqual([46096, "V-2026-003", "Výdaj", "VD", "Poplatek správci", "Byt B (demo)", 1200.5]);

  // Editing sets the dropdowns.
  refused.stop();
  await rowAction(page.getByRole("row").filter({ hasText: "V-2026-003" }), "Upravit");
  await expect(field(page, "Číslo dokladu")).toHaveValue("V-2026-003");
  await page.getByRole("button", { name: "Uložit", exact: true }).click();
  await expect(page.locator("form.add-row")).toHaveCount(0);
  await expect(page.getByRole("alert")).toHaveCount(0);
  await expect.poll(() => sheets.validation(demoId, "Příjmy a výdaje", "E10")).toBe("ONE_OF_RANGE =bereich__druhy_danovych_vydavkov");
});
