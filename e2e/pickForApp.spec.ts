import { expect, test } from "./fixtures";

// The page the Android app opens in the phone's browser (ADR-0005).
const STATE = "validStateValue1234567";

// covers: SCN-PICK-ANDROID
test("signs in by redirect, picks and hands the file back to the app", async ({ page, app, demoId }) => {
  await app.fake({ pick: { id: demoId, name: "Demo" } });
  let signInUrl: URL | null = null;
  // Google's sign-in page: answers like Google, by redirecting back with the token in the fragment.
  await page.context().route("https://accounts.google.com/o/oauth2/v2/auth**", (route) => {
    signInUrl = new URL(route.request().url());
    const back = `${signInUrl.searchParams.get("redirect_uri")}#access_token=e2e-token&token_type=Bearer&expires_in=3599&scope=${encodeURIComponent(signInUrl.searchParams.get("scope")!)}&state=${signInUrl.searchParams.get("state")}`;
    return route.fulfill({ status: 302, headers: { location: back } });
  });
  // The hand-over to the app uses a scheme the test browser does not know; ignore that navigation.
  page.on("dialog", (dialog) => void dialog.dismiss());

  await page.goto(`./?pickForApp=1&state=${STATE}`);
  await expect(page.getByRole("heading", { name: "Výběr tabulky pro aplikaci" })).toBeVisible();
  await page.getByRole("button", { name: "Přihlásit se přes Google" }).click();

  const back = page.getByRole("link", { name: "Vrátit se do aplikace" });
  await expect(back).toBeVisible();
  expect(signInUrl!.searchParams.get("redirect_uri")).toBe("http://localhost:5174/home-finance/");
  expect(signInUrl!.searchParams.get("state")).toBe(STATE);
  expect(signInUrl!.searchParams.get("scope")).toBe("https://www.googleapis.com/auth/drive.file");
  await expect(back).toHaveAttribute("href", `io.github.tomasskalicky.homefinance://picked?id=${demoId}&name=Demo&state=${STATE}`);
  // The token does not stay in the address bar.
  expect(page.url()).not.toContain("access_token");
});

// covers: SCN-PICK-ANDROID
test("rejects a link without a valid state", async ({ page, app }) => {
  await app.goto();
  await page.goto("./?pickForApp=1&state=bad");
  await expect(page.getByRole("alert")).toHaveText("Chyba: odkaz je neplatný. Spusťte výběr znovu z aplikace v telefonu.");
});
