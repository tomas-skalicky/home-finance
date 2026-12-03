// End-to-end tests of the web app against a fake Google (see e2e/fakes). No real account is used.
import { defineConfig, devices } from "@playwright/test";

const PORT = 5174;

export default defineConfig({
  testDir: ".",
  testMatch: "*.spec.ts",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: `http://localhost:${PORT}/home-finance/`,
    locale: "cs-CZ",
    timezoneId: "Europe/Prague",
    trace: "retain-on-failure",
  },
  projects: [
    // Locally the installed Google Chrome; in CI the Chromium that Playwright installs.
    { name: "desktop", use: { ...devices["Desktop Chrome"], channel: process.env.CI ? undefined : "chrome" } },
    { name: "phone", use: { ...devices["Pixel 7"], channel: process.env.CI ? undefined : "chrome" } },
  ],
  webServer: {
    // The production build, as GitHub Pages serves it, with the fake values below baked in.
    command: "npm run build:e2e -w app && npm run preview:e2e -w app",
    cwd: "..",
    url: `http://localhost:${PORT}/home-finance/`,
    reuseExistingServer: !process.env.CI,
    // Made-up values: every Google endpoint is faked.
    env: {
      VITE_GOOGLE_CLIENT_ID: "e2e-client.apps.googleusercontent.com",
      VITE_GOOGLE_API_KEY: "e2e-api-key",
      VITE_GOOGLE_PROJECT_NUMBER: "123456789012",
      VITE_WEB_APP_URL: "",
    },
  },
});
