import { expect, test } from "./fixtures";

// covers: SCN-ERRORS
test("tries a read again, so a short outage goes unnoticed", async ({ page, app, sheets }) => {
  await app.ready();
  const refused = sheets.fail(({ method, path }) => method === "GET" && path.includes("'Příjmy a výdaje'!A3"), { times: 2 });
  await page.getByRole("navigation").getByRole("link", { name: "Příjmy a výdaje" }).click();
  await expect(page.getByText("6 řádků")).toBeVisible();
  await expect(page.getByRole("alert")).toHaveCount(0);
  expect(refused.failed()).toBe(2);
});

// covers: SCN-ERRORS, SCN-ADD-ROW
test("never repeats a write, and says in Czech what to do", async ({ page, app, sheets, demoId }) => {
  await app.ready();
  sheets.addSheet(demoId, "Poznámky", [
    ["Datum", "Text"],
    ["1. 1. 2026", "první"],
  ]);
  await page.getByRole("navigation").getByRole("link", { name: "Další listy" }).click();
  await page.getByRole("combobox", { name: "List", exact: true }).selectOption("Poznámky");
  await page.getByRole("button", { name: "Přidat řádek" }).click();
  await page.locator("form.add-row").getByLabel("Text").fill("druhá");
  const refused = sheets.fail(({ method, path }) => method === "POST" && path.endsWith(":append"));
  await page.getByRole("button", { name: "Uložit", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("není jisté, jestli se změna zapsala");
  expect(refused.failed()).toBe(1);
  await expect(page.getByText("Refused by the test")).toBeHidden();
  await page.getByText("Podrobnosti").click();
  await expect(page.getByText("Sheets API 503: Refused by the test")).toBeVisible();
});
