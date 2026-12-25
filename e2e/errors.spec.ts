import { expect, test, type Page } from "./fixtures";

// Answers the given number of requests matching `matches` with an error, then lets the fake Google answer.
async function fail(page: Page, times: number, status: number, matches: (method: string, path: string) => boolean) {
  let failed = 0;
  await page.context().route("https://sheets.googleapis.com/**", (route) => {
    const request = route.request();
    if (failed >= times || !matches(request.method(), decodeURIComponent(new URL(request.url()).pathname))) return route.fallback();
    failed++;
    return route.fulfill({ status, contentType: "application/json", body: JSON.stringify({ error: { message: "Technical text" } }) });
  });
  return () => failed;
}

// covers: SCN-ERRORS
test("tries a read again, so a short outage goes unnoticed", async ({ page, app }) => {
  await app.ready();
  const failed = await fail(page, 2, 503, (method, path) => method === "GET" && path.includes("'Příjmy a výdaje'!A3"));
  await page.getByRole("navigation").getByRole("link", { name: "Příjmy a výdaje" }).click();
  await expect(page.getByText("6 řádků")).toBeVisible();
  await expect(page.getByRole("alert")).toHaveCount(0);
  expect(failed()).toBe(2);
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
  const failed = await fail(page, 99, 503, (method, path) => method === "POST" && path.endsWith(":append"));
  await page.getByRole("button", { name: "Uložit", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("není jisté, jestli se změna zapsala");
  expect(failed()).toBe(1);
  await expect(page.getByText("Technical text")).toBeHidden();
  await page.getByText("Podrobnosti").click();
  await expect(page.getByText("Sheets API 503: Technical text")).toBeVisible();
});
