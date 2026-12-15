import { defineConfig, devices } from "@playwright/test";

/* Smoke-тесты DevSite.
   Сайт статический, поэтому Playwright сам поднимает мини-сервер scripts/serve.mjs
   на 127.0.0.1:4173 (или переиспользует уже запущенный `npm start`).
   В CI ставится браузер Chromium, локально можно указать канал:
   PowerShell: $env:PW_CHANNEL = "chrome"; npx playwright test */
const channel = process.env.PW_CHANNEL || undefined;

export default defineConfig({
  testDir: "./tests",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: "http://127.0.0.1:4173",
    locale: "ru-RU",
    timezoneId: "Europe/Moscow",
    trace: "retain-on-failure",
    screenshot: "only-on-failure"
  },
  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        ...(channel ? { channel } : {})
      }
    }
  ],
  webServer: {
    command: "node scripts/serve.mjs",
    url: "http://127.0.0.1:4173/index.html",
    reuseExistingServer: !process.env.CI,
    timeout: 30_000
  }
});
