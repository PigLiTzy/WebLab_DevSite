/* Общие помощники smoke-тестов Playwright. */
import { expect } from "@playwright/test";

// Собирает ошибки консоли и необработанные исключения страницы.
export function trackErrors(page) {
  const errors = [];

  page.on("pageerror", (error) => {
    errors.push(`исключение: ${error.message}`);
  });

  page.on("console", (message) => {
    if (message.type() === "error") errors.push(`консоль: ${message.text()}`);
  });

  return errors;
}

export async function loginViaUi(page, { email, password = "DemoPass123", remember = true }) {
  await page.goto("/login.html");
  await page.locator("#login-email").fill(email);
  await page.locator("#login-password").fill(password);

  if (remember) {
    await page.locator("#login-remember").check();
  }

  await page.locator('#login-form button[type="submit"]').click();
  await expect(page.locator("[data-form-status]")).toContainText("Открываем личный кабинет");
  await page.waitForURL("**/dashboard.html");
  await expect(page.locator('[data-dashboard="account"]')).toBeVisible();
}

export async function registerViaUi(page, { name, email, password = "DemoPass123" }) {
  await page.goto("/register.html");
  await page.locator("#register-name").fill(name);
  await page.locator("#register-email").fill(email);
  await page.locator("#register-password").fill(password);
  await page.locator("#register-confirm").fill(password);
  await page.locator("#register-agree").check();
  await page.locator('#register-form button[type="submit"]').click();
  await expect(page.locator("[data-form-status]")).toContainText("Аккаунт создан");
  await page.waitForURL("**/dashboard.html");
  await expect(page.locator('[data-dashboard="account"]')).toBeVisible();
}
