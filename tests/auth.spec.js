import fs from "node:fs";
import { test, expect } from "@playwright/test";
import { trackErrors, loginViaUi, registerViaUi } from "./helpers.js";

test.describe("Вход, регистрация и личный кабинет", () => {
  test("вход: валидация, показ пароля, «Запомнить меня» и редирект в кабинет", async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto("/login.html");

    const form = page.locator("#login-form");
    const status = form.locator("[data-form-status]");

    // Пустая отправка
    await form.locator('button[type="submit"]').click();
    await expect(page.locator("#login-email-error")).toHaveText("Введите email.");
    await expect(page.locator("#login-password-error")).toHaveText("Введите пароль.");
    await expect(status).toContainText("Проверьте выделенные поля");

    // Ошибки формата
    await page.locator("#login-email").fill("не-email");
    await page.locator("#login-password").fill("123");
    await form.locator('button[type="submit"]').click();
    await expect(page.locator("#login-email-error")).toContainText("Похоже, в email опечатка");
    await expect(page.locator("#login-password-error")).toContainText("не короче 8 символов");

    // Показ/скрытие пароля
    const password = page.locator("#login-password");
    const toggle = form.locator("[data-toggle-password]");
    await toggle.click();
    await expect(password).toHaveAttribute("type", "text");
    await expect(toggle).toHaveAttribute("aria-pressed", "true");
    await expect(toggle).toHaveAttribute("aria-label", "Скрыть пароль");
    await toggle.click();
    await expect(password).toHaveAttribute("type", "password");
    await expect(toggle).toHaveAttribute("aria-pressed", "false");

    // Вход без «Запомнить меня» — сессия только в sessionStorage
    await page.locator("#login-email").fill("alex.petrov@example.com");
    await page.locator("#login-password").fill("DemoPass123");

    // Редирект в кабинет происходит сразу после отправки, без паузы
    const startedAt = Date.now();
    await form.locator('button[type="submit"]').click();
    await page.waitForURL("**/dashboard.html");
    expect(Date.now() - startedAt).toBeLessThan(2500);
    await expect(page.locator('[data-dashboard="account"]')).toBeVisible();
    await expect(page.locator("header [data-user-name]")).toHaveText("Alex Petrov");
    await expect(page.locator("header [data-user-avatar]")).toHaveText("AP");

    const sessionState = await page.evaluate(() => ({
      local: localStorage.getItem("devsite-user"),
      session: sessionStorage.getItem("devsite-user")
    }));
    expect(sessionState.local).toBeNull();
    expect(JSON.parse(sessionState.session)).toEqual({ name: "Alex Petrov", email: "alex.petrov@example.com" });
    expect(sessionState.session).not.toContain("DemoPass123");

    // Выход из шапки и вход с «Запомнить меня» — уже localStorage
    await page.locator("header [data-logout]").click();
    await expect(page.locator('[data-dashboard="guest"]')).toBeVisible();
    await expect(page.locator("header [data-auth='guest']")).toBeVisible();

    await page.goto("/login.html");
    await page.locator("#login-email").fill("alex.petrov@example.com");
    await page.locator("#login-password").fill("DemoPass123");
    await page.locator("#login-remember").check();
    await page.locator('#login-form button[type="submit"]').click();
    await page.waitForURL("**/dashboard.html");

    const localState = await page.evaluate(() => ({
      local: localStorage.getItem("devsite-user"),
      session: sessionStorage.getItem("devsite-user"),
      dump: JSON.stringify(localStorage) + JSON.stringify(sessionStorage)
    }));
    expect(JSON.parse(localState.local)).toEqual({ name: "Alex Petrov", email: "alex.petrov@example.com" });
    expect(localState.session).toBeNull();
    expect(localState.dump).not.toContain("DemoPass123");

    expect(errors).toEqual([]);
  });

  test("регистрация: валидация, надёжность пароля и редирект в кабинет", async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto("/register.html");

    const form = page.locator("#register-form");
    const status = form.locator("[data-form-status]");
    const strength = form.locator("[data-strength]");
    const strengthLabel = form.locator("[data-strength-label]");

    // Пустая отправка
    await form.locator('button[type="submit"]').click();
    await expect(page.locator("#register-name-error")).toHaveText("Введите имя.");
    await expect(page.locator("#register-email-error")).toHaveText("Введите email.");
    await expect(page.locator("#register-password-error")).toHaveText("Придумайте пароль.");
    await expect(page.locator("#register-confirm-error")).toHaveText("Повторите пароль.");
    await expect(page.locator("#register-agree-error")).toHaveText("Нужно согласие на обработку данных.");

    await page.locator("#register-name").fill("Анна Тестова");
    await page.locator("#register-email").fill("Anna.Test@Example.com");

    // Короткий пароль
    await page.locator("#register-password").fill("short");
    await page.locator("#register-confirm").focus();
    await expect(page.locator("#register-password-error")).toContainText("не короче 8 символов");

    // Надёжный пароль обновляет индикатор
    await page.locator("#register-password").fill("DemoPass123");
    await expect(strength).toHaveAttribute("data-score", "3");
    await expect(strengthLabel).toHaveText("Хороший пароль");
    await expect(page.locator("#register-password-error")).toHaveText("");

    // Несовпадение паролей
    await page.locator("#register-confirm").fill("OtherPass123");
    await page.locator("#register-confirm").blur();
    await expect(page.locator("#register-confirm-error")).toHaveText("Пароли не совпадают.");

    // Исправляем — ошибка уходит сразу при вводе
    await page.locator("#register-confirm").fill("DemoPass123");
    await expect(page.locator("#register-confirm-error")).toHaveText("");
    await page.locator("#register-agree").check();
    await expect(page.locator("#register-agree-error")).toHaveText("");

    // После регистрации кабинет открывается сразу, без искусственной задержки
    const startedAt = Date.now();
    await form.locator('button[type="submit"]').click();
    await page.waitForURL("**/dashboard.html", { timeout: 5000 });
    expect(Date.now() - startedAt).toBeLessThan(2500);
    await expect(page.locator('[data-dashboard="account"]')).toBeVisible();
    await expect(page.locator("header [data-user-name]")).toHaveText("Анна Тестова");
    await expect(page.locator("header [data-user-avatar]")).toHaveText("АТ");
    await expect(page.locator("#dashboard-title")).toContainText("Анна Тестова");
    await expect(page.locator(".dashboard-hero__email")).toContainText("anna.test@example.com");

    const storage = await page.evaluate(() => ({
      user: localStorage.getItem("devsite-user"),
      users: localStorage.getItem("devsite-users"),
      dump: JSON.stringify(localStorage) + JSON.stringify(sessionStorage)
    }));
    expect(JSON.parse(storage.user)).toEqual({ name: "Анна Тестова", email: "anna.test@example.com" });
    expect(JSON.parse(storage.users)).toEqual({ "anna.test@example.com": "Анна Тестова" });
    expect(storage.dump).not.toContain("DemoPass123");

    // На главной имя подставляется в формы отзыва и обратной связи
    await page.goto("/index.html");
    await expect(page.locator("header [data-user-name]")).toHaveText("Анна Тестова");
    await expect(page.locator("#review-name")).toHaveValue("Анна Тестова");
    await expect(page.locator("#feedback-name")).toHaveValue("Анна Тестова");
    await expect(page.locator("#feedback-email")).toHaveValue("anna.test@example.com");

    expect(errors).toEqual([]);
  });

  test("кабинет: настройки профиля отдельно, демо-смена пароля, проекты и выход", async ({ page }) => {
    const errors = trackErrors(page);
    await registerViaUi(page, { name: "Алекс Тестов", email: "alex.test@example.com" });

    await expect(page.locator("#dashboard-title")).toContainText("Алекс Тестов");
    await expect(page.locator(".dashboard-hero__avatar")).toHaveText("АТ");

    // --- Настройки профиля — отдельная вкладка кабинета ---
    await page.locator('.account-tabs__link[href="settings.html"]').click();
    await expect(page).toHaveURL(/settings\.html$/);
    await expect(page.locator("#settings-title")).toHaveText("Настройки профиля");
    await expect(page.locator('.account-tabs__link[href="settings.html"]')).toHaveAttribute("aria-current", "page");
    await expect(page.locator('.account-tabs__link[href="dashboard.html"]')).not.toHaveAttribute("aria-current", "page");

    // --- Профиль: редактирование имени ---
    const profileForm = page.locator("#profile-form");
    const profileStatus = profileForm.locator("[data-profile-status]");
    const profileName = page.locator("#profile-name");

    await expect(profileName).toHaveValue("Алекс Тестов");

    // Слишком короткое имя
    await profileName.fill("А");
    await profileName.blur();
    await expect(page.locator("#profile-name-error")).toContainText("не короче 2 символов");
    await profileName.fill("Мария Новая");
    await profileForm.locator('button[type="submit"]').click();
    await expect(profileStatus).toContainText("Имя сохранено");
    await expect(page.locator("header [data-user-name]")).toHaveText("Мария Новая");
    await expect(page.locator("header [data-user-avatar]")).toHaveText("МН");
    await expect(page.locator(".dashboard-hero__email [data-dashboard-name]")).toHaveText("Мария Новая");

    const profileStorage = await page.evaluate(() => ({
      user: JSON.parse(localStorage.getItem("devsite-user")),
      users: JSON.parse(localStorage.getItem("devsite-users"))
    }));
    expect(profileStorage.user).toEqual({ name: "Мария Новая", email: "alex.test@example.com" });
    expect(profileStorage.users["alex.test@example.com"]).toBe("Мария Новая");

    // --- Смена пароля: только демо-валидация, ничего не сохраняется ---
    const passwordForm = page.locator("#password-form");
    const passwordStatus = passwordForm.locator("[data-password-status]");
    const current = page.locator("#password-current");
    const next = page.locator("#password-new");
    const confirm = page.locator("#password-confirm");
    const strength = passwordForm.locator("[data-strength]");
    const strengthLabel = passwordForm.locator("[data-strength-label]");

    await current.fill("OldPass123");
    await next.fill("NewPass456!");
    await expect(strength).toHaveAttribute("data-score", "4");
    await expect(strengthLabel).toHaveText("Надёжный пароль");
    await confirm.fill("Different1!");
    await passwordForm.locator('button[type="submit"]').click();
    await expect(page.locator("#password-confirm-error")).toHaveText("Пароли не совпадают.");
    await expect(passwordStatus).toContainText("Проверьте выделенные поля");

    await confirm.fill("NewPass456!");
    await passwordForm.locator('button[type="submit"]').click();
    await expect(passwordStatus).toContainText("Пароль обновлён (демо)");
    await expect(passwordStatus).toContainText("нигде не сохраняется");
    await expect(current).toHaveValue("");
    await expect(next).toHaveValue("");
    await expect(confirm).toHaveValue("");
    await expect(strength).toHaveAttribute("data-score", "0");
    await expect(strengthLabel).toHaveText("Минимум 8 символов, буквы и цифры");

    const afterPassword = await page.evaluate(() => JSON.stringify(localStorage) + JSON.stringify(sessionStorage));
    expect(afterPassword).not.toContain("OldPass123");
    expect(afterPassword).not.toContain("NewPass456");

    // --- Из настроек можно вернуться в профиль по вкладке ---
    await page.locator('.account-tabs__link[href="dashboard.html"]').click();
    await expect(page).toHaveURL(/dashboard\.html$/);
    await expect(page.locator('[data-dashboard="account"]')).toBeVisible();
    await expect(page.locator('.account-tabs__link[href="dashboard.html"]')).toHaveAttribute("aria-current", "page");
    await expect(page.locator("#dashboard-title")).toContainText("Мария Новая");
    await expect(page.locator(".dashboard-hero__avatar")).toHaveText("МН");

    // --- Сохранённые проекты ---
    const count = page.locator("[data-saved-count]");
    const empty = page.locator("[data-saved-empty]");
    const devui = page.locator('[data-save-project="devui"]');
    const analytics = page.locator('[data-save-project="analytics"]');

    await expect(count).toHaveText("Сохранено: 0 из 6");
    await expect(empty).toBeVisible();

    await devui.click();
    await expect(devui).toHaveAttribute("aria-pressed", "true");
    await expect(devui.locator("[data-save-label]")).toHaveText("Сохранено");
    await expect(page.locator('.saved-project[data-project-id="devui"]')).toHaveClass(/is-saved/);
    await expect(count).toHaveText("Сохранено: 1 из 6");
    await expect(empty).toBeHidden();

    await analytics.click();
    await expect(analytics).toHaveAttribute("aria-pressed", "true");
    await expect(count).toHaveText("Сохранено: 2 из 6");

    // Новый проект из добавленных тоже сохраняется
    const onboarding = page.locator('[data-save-project="onboarding"]');
    await expect(page.locator("[data-save-project]")).toHaveCount(6);
    await onboarding.click();
    await expect(onboarding).toHaveAttribute("aria-pressed", "true");
    await expect(count).toHaveText("Сохранено: 3 из 6");

    const savedMap = await page.evaluate(() => JSON.parse(localStorage.getItem("devsite-saved-projects")));
    expect(savedMap).toEqual({ "alex.test@example.com": ["devui", "analytics", "onboarding"] });

    // Выбор сохраняется после перезагрузки
    await page.reload();
    await expect(page.locator('[data-dashboard="account"]')).toBeVisible();
    await expect(page.locator('[data-save-project="devui"]')).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator('[data-save-project="analytics"]')).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator('[data-save-project="onboarding"]')).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator('[data-save-project="e2e"]')).toHaveAttribute("aria-pressed", "false");
    await expect(page.locator("[data-saved-count]")).toHaveText("Сохранено: 3 из 6");

    // Снимаем отметку
    await page.locator('[data-save-project="devui"]').click();
    await expect(page.locator('[data-save-project="devui"]')).toHaveAttribute("aria-pressed", "false");
    await expect(page.locator('[data-save-project="devui"] [data-save-label]')).toHaveText("Сохранить");
    await expect(page.locator("[data-saved-count]")).toHaveText("Сохранено: 2 из 6");
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem("devsite-saved-projects")))).toEqual({
      "alex.test@example.com": ["analytics", "onboarding"]
    });

    // Имя сохранилось после перезагрузки
    await expect(page.locator("header [data-user-name]")).toHaveText("Мария Новая");

    // --- Выход из кабинета ---
    await page.locator("[data-dashboard-logout]").click();
    await expect(page.locator('[data-dashboard="guest"]')).toBeVisible();
    await expect(page.locator('[data-dashboard="account"]')).toBeHidden();
    await expect(page.locator('[data-dashboard="guest"] h1')).toHaveText("Вы пока не вошли");
    await expect(page.locator("header [data-auth='guest']")).toBeVisible();

    const afterLogout = await page.evaluate(() => ({
      local: localStorage.getItem("devsite-user"),
      session: sessionStorage.getItem("devsite-user")
    }));
    expect(afterLogout.local).toBeNull();
    expect(afterLogout.session).toBeNull();

    // Гостю доступны ссылки на вход и регистрацию
    await expect(page.locator('[data-dashboard="guest"] a[href="login.html"]')).toBeVisible();
    await expect(page.locator('[data-dashboard="guest"] a[href="register.html"]')).toBeVisible();

    expect(errors).toEqual([]);
  });

  test("гость в кабинете видит приглашение войти", async ({ page }) => {
    await page.goto("/dashboard.html");

    await expect(page.locator('[data-dashboard="guest"]')).toBeVisible();
    await expect(page.locator('[data-dashboard="account"]')).toBeHidden();
    await expect(page.locator('[data-dashboard="guest"] h1')).toHaveText("Вы пока не вошли");

    await page.locator('[data-dashboard="guest"] a[href="login.html"]').click();
    await expect(page).toHaveURL(/login\.html$/);
    await expect(page.locator("#login-form")).toBeVisible();
  });

  test("после входа в шапке показывается имя, а гость его не видит", async ({ page }) => {
    await page.goto("/index.html");
    await expect(page.locator("header [data-auth='guest']")).toBeVisible();
    await expect(page.locator("header [data-auth='user']")).toBeHidden();

    await loginViaUi(page, { email: "demo.user@example.com", remember: true });
    await page.goto("/index.html");

    await expect(page.locator("header [data-auth='user']")).toBeVisible();
    await expect(page.locator("header [data-auth='guest']")).toBeHidden();
    await expect(page.locator("header [data-user-name]")).toHaveText("Demo User");
    await expect(page.locator("header [data-user-avatar]")).toHaveText("DU");
  });

  test("из шапки можно вернуться в кабинет, а из настроек — в профиль", async ({ page }) => {
    const errors = trackErrors(page);
    await registerViaUi(page, { name: "Навигация Тест", email: "nav.test@example.com" });

    // Чип пользователя в шапке ведёт в личный кабинет с любой страницы
    await page.goto("/index.html");
    const chip = page.locator("header a.header__user");
    await expect(chip).toHaveAttribute("href", "dashboard.html");
    await expect(chip).toHaveAttribute("aria-label", /Навигация Тест/);
    await chip.click();
    await expect(page).toHaveURL(/dashboard\.html$/);
    await expect(page.locator('[data-dashboard="account"]')).toBeVisible();
    await expect(page.locator("#dashboard-title")).toContainText("Навигация Тест");

    // Из профиля — в настройки по вкладке
    await page.locator('.account-tabs__link[href="settings.html"]').click();
    await expect(page).toHaveURL(/settings\.html$/);
    await expect(page.locator("#settings-title")).toHaveText("Настройки профиля");
    await expect(page.locator("#profile-name")).toHaveValue("Навигация Тест");

    // Из настроек — обратно в профиль: по вкладке и по кнопке «Вернуться в профиль»
    await page.locator('.account-tabs__link[href="dashboard.html"]').click();
    await expect(page).toHaveURL(/dashboard\.html$/);
    await expect(page.locator('[data-dashboard="account"]')).toBeVisible();
    await page.locator('.account-tabs__link[href="settings.html"]').click();
    await page.locator(".dashboard-hero__action").click();
    await expect(page).toHaveURL(/dashboard\.html$/);
    await expect(page.locator("#dashboard-title")).toContainText("Навигация Тест");

    // Камера на аватаре в профиле ведёт прямо к полю загрузки фото в настройках
    await page.locator(".dashboard-hero__avatar-btn").click();
    await expect(page).toHaveURL(/settings\.html#avatar$/);
    await expect(page.locator("#avatar")).toBeVisible();

    // Гость в настройках видит приглашение войти
    await page.locator("header [data-logout]").click();
    await expect(page.locator('[data-dashboard="guest"]')).toBeVisible();
    await expect(page.locator('[data-dashboard="guest"] h1')).toHaveText("Вы пока не вошли");
    await expect(page.locator('[data-dashboard="guest"] a[href="login.html"]')).toBeVisible();

    expect(errors).toEqual([]);
  });

  test("настройки: экспорт данных в JSON и полное удаление аккаунта", async ({ page }) => {
    const errors = trackErrors(page);
    await registerViaUi(page, { name: "Экспорт Тест", email: "export.test@example.com" });

    // Сохраняем проект и публикуем отзыв, чтобы экспортировать всё сразу
    await page.locator('[data-save-project="devui"]').click();
    await expect(page.locator('[data-save-project="devui"]')).toHaveAttribute("aria-pressed", "true");
    await page.goto("/index.html");
    await page.locator('label[for="review-rating-5"]').click();
    await page.locator("#review-text").fill("Отзыв для проверки экспорта и удаления аккаунта.");
    await page.locator('#review-form button[type="submit"]').click();
    await expect(page.locator("[data-review-status]")).toContainText("Спасибо!");

    await page.goto("/settings.html");
    const dataStatus = page.locator("[data-data-status]");
    const exportBtn = page.locator("[data-export-data]");
    const deleteBtn = page.locator("[data-delete-account]");

    // Экспорт: скачивается JSON с профилем, активностью, проектами и отзывами
    const [download] = await Promise.all([page.waitForEvent("download"), exportBtn.click()]);
    expect(download.suggestedFilename()).toBe("devsite-export.test-example.com.json");
    const filePath = await download.path();
    const payload = JSON.parse(fs.readFileSync(filePath, "utf8"));

    expect(payload.profile).toEqual({ name: "Экспорт Тест", email: "export.test@example.com" });
    expect(payload.savedProjects).toEqual(["devui"]);
    expect(payload.activity.logins).toBe(1);
    expect(payload.activity.events.some((event) => event.type === "save")).toBe(true);
    expect(payload.activity.events.some((event) => event.type === "review")).toBe(true);
    expect(payload.reviews).toHaveLength(1);
    expect(payload.reviews[0].text).toBe("Отзыв для проверки экспорта и удаления аккаунта.");
    await expect(dataStatus).toContainText("Файл с данными сформирован");

    // Удаление: подтверждаем — данные по email исчезают, происходит выход
    page.once("dialog", (dialog) => dialog.accept());
    await deleteBtn.click();
    await page.waitForURL(/index\.html$/);

    await expect(page.locator("header [data-auth='guest']")).toBeVisible();
    const leftover = await page.evaluate(() => {
      const dump = {};
      for (const key of [
        "devsite-user",
        "devsite-users",
        "devsite-avatars",
        "devsite-activity",
        "devsite-saved-projects",
        "devsite-reviews"
      ]) {
        dump[key] = localStorage.getItem(key);
      }
      dump.session = sessionStorage.getItem("devsite-user");
      return dump;
    });

    expect(leftover.session).toBeNull();
    expect(leftover["devsite-user"]).toBeNull();
    expect(JSON.parse(leftover["devsite-users"] || "{}")).not.toHaveProperty("export.test@example.com");
    expect(JSON.parse(leftover["devsite-avatars"] || "{}")).not.toHaveProperty("export.test@example.com");
    expect(JSON.parse(leftover["devsite-activity"] || "{}")).not.toHaveProperty("export.test@example.com");
    expect(JSON.parse(leftover["devsite-saved-projects"] || "{}")).not.toHaveProperty("export.test@example.com");
    expect(JSON.parse(leftover["devsite-reviews"] || "[]")).toEqual([]);

    // Если войти этим email снова, это будет уже чистый аккаунт без старых данных
    await page.goto("/login.html");
    await page.locator("#login-email").fill("export.test@example.com");
    await page.locator("#login-password").fill("DemoPass123");
    await page.locator('#login-form button[type="submit"]').click();
    await page.waitForURL("**/dashboard.html");
    await expect(page.locator('[data-dashboard="account"]')).toBeVisible();
    await expect(page.locator('[data-stat="saved"]')).toHaveText("0");
    await expect(page.locator('[data-stat="reviews"]')).toHaveText("0");
    await expect(page.locator("[data-saved-count]")).toHaveText("Сохранено: 0 из 6");

    expect(errors).toEqual([]);
  });
});
