import { test, expect } from "@playwright/test";
import { trackErrors, registerViaUi } from "./helpers.js";

// Крошечный PNG 1×1 — проверяем, что настройки сами обрежут и сожмут его в квадрат 192×192
const PNG_1X1 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

test.describe("Кабинет: фото профиля и статистика активности", () => {
  test("фото профиля: загрузка, сжатие, сохранение в шапке и удаление", async ({ page }) => {
    const errors = trackErrors(page);
    await registerViaUi(page, { name: "Иван Фото", email: "photo.test@example.com" });

    const headerAvatar = page.locator("header [data-user-avatar]");

    // В профиле-обзоре аватар только показывается, а редактирование — на вкладке «Настройки»
    await expect(page.locator(".dashboard-hero__avatar")).toHaveText("ИФ");
    await expect(page.locator(".dashboard-hero__avatar")).not.toHaveClass(/is-photo/);
    await expect(page.locator("#profile-form")).toHaveCount(0);
    await expect(page.locator(".dashboard-hero__avatar-btn")).toHaveAttribute("href", "settings.html#avatar");

    await page.locator('.account-tabs__link[href="settings.html"]').click();
    await expect(page).toHaveURL(/settings\.html$/);
    await expect(page.locator("#settings-title")).toHaveText("Настройки профиля");

    const heroAvatar = page.locator(".dashboard-hero__avatar");
    const removeBtn = page.locator("[data-avatar-remove]");
    const status = page.locator("[data-avatar-status]");

    await expect(heroAvatar).toHaveText("ИФ");
    await expect(heroAvatar).not.toHaveClass(/is-photo/);
    await expect(removeBtn).toBeHidden();

    // Загружаем PNG — он превращается в JPEG 192×192
    await page.locator("[data-avatar-input]").setInputFiles({
      name: "avatar.png",
      mimeType: "image/png",
      buffer: Buffer.from(PNG_1X1, "base64")
    });

    await expect(status).toContainText("Фото профиля обновлено");
    await expect(heroAvatar).toHaveClass(/is-photo/);
    await expect(heroAvatar).toHaveText("");
    await expect(headerAvatar).toHaveClass(/is-photo/);
    await expect(headerAvatar).toHaveText("");
    await expect(removeBtn).toBeVisible();

    const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("devsite-avatars")));
    expect(Object.keys(stored)).toEqual(["photo.test@example.com"]);
    expect(stored["photo.test@example.com"]).toMatch(/^data:image\/jpeg;base64,/);
    expect(stored["photo.test@example.com"].length).toBeLessThan(100000);

    // Пароль нигде не сохраняется
    const dump = await page.evaluate(() => JSON.stringify(localStorage) + JSON.stringify(sessionStorage));
    expect(dump).not.toContain("DemoPass123");

    // Фото остаётся после перезагрузки, показывается в профиле и в шапке на других страницах
    await page.reload();
    await expect(page.locator(".dashboard-hero__avatar")).toHaveClass(/is-photo/);
    await page.locator('.account-tabs__link[href="dashboard.html"]').click();
    await expect(page).toHaveURL(/dashboard\.html$/);
    await expect(page.locator(".dashboard-hero__avatar")).toHaveClass(/is-photo/);
    await expect(headerAvatar).toHaveClass(/is-photo/);
    await page.goto("/index.html");
    await expect(page.locator("header [data-user-avatar]")).toHaveClass(/is-photo/);
    await expect(page.locator("header [data-user-name]")).toHaveText("Иван Фото");
    await page.goto("/settings.html");
    await expect(page.locator(".dashboard-hero__avatar")).toHaveClass(/is-photo/);

    // Неподходящий тип файла — понятная ошибка, фото не меняется
    await page.locator("[data-avatar-input]").setInputFiles({
      name: "notes.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("not an image")
    });
    await expect(status).toContainText("Поддерживаются только JPG, PNG и WebP");
    await expect(page.locator(".dashboard-hero__avatar")).toHaveClass(/is-photo/);

    // Удаление возвращает инициалы
    await page.locator("[data-avatar-remove]").click();
    await expect(status).toContainText("Фото удалено");
    await expect(page.locator(".dashboard-hero__avatar")).not.toHaveClass(/is-photo/);
    await expect(page.locator(".dashboard-hero__avatar")).toHaveText("ИФ");
    await expect(page.locator("header [data-user-avatar]")).not.toHaveClass(/is-photo/);
    await expect(page.locator("header [data-user-avatar]")).toHaveText("ИФ");
    await expect(page.locator("[data-avatar-remove]")).toBeHidden();
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem("devsite-avatars")))).toEqual({});

    // Кнопка-камера на аватаре в настройках открывает выбор файла
    const [chooser] = await Promise.all([
      page.waitForEvent("filechooser"),
      page.locator(".settings .dashboard-hero__avatar-btn").click()
    ]);
    expect(chooser.isMultiple()).toBe(false);

    // В профиле-обзоре после удаления снова инициалы
    await page.locator('.account-tabs__link[href="dashboard.html"]').click();
    await expect(page).toHaveURL(/dashboard\.html$/);
    await expect(page.locator(".dashboard-hero__avatar")).toHaveText("ИФ");
    await expect(page.locator(".dashboard-hero__avatar")).not.toHaveClass(/is-photo/);

    expect(errors).toEqual([]);
  });

  test("статистика активности: дни, проекты, отзывы и последний визит", async ({ page }) => {
    const errors = trackErrors(page);
    await registerViaUi(page, { name: "Статистика Тест", email: "stats.test@example.com" });

    const stat = (name) => page.locator(`[data-stat="${name}"]`);

    await expect(stat("days")).toHaveText("1");
    await expect(stat("active-days")).toHaveText("1");
    await expect(stat("saved")).toHaveText("0");
    await expect(stat("reviews")).toHaveText("0");
    await expect(page.locator("[data-stat-last]")).toContainText("Последний визит:");
    await expect(page.locator("[data-stat-last]")).toContainText("входов: 1");
    await expect(page.locator('[data-stat-hint="saved"]')).toHaveText("из 6");
    await expect(page.locator("[data-save-project]")).toHaveCount(6);

    // Отмечаем проекты — счётчик обновляется сразу
    await page.locator('[data-save-project="devui"]').click();
    await expect(stat("saved")).toHaveText("1");
    await page.locator('[data-save-project="e2e"]').click();
    await expect(stat("saved")).toHaveText("2");

    // Отзыв с главной привязывается к аккаунту и учитывается в кабинете
    await page.goto("/index.html");
    await expect(page.locator("#review-name")).toHaveValue("Статистика Тест");
    await page.locator('label[for="review-rating-5"]').click();
    await page.locator("#review-text").fill("Отличный сайт, статистика активности очень наглядная!");
    await page.locator('#review-form button[type="submit"]').click();
    await expect(page.locator("[data-review-status]")).toContainText("Спасибо!");

    await page.goto("/dashboard.html");
    await expect(stat("reviews")).toHaveText("1");
    await expect(page.locator('[data-stat-hint="reviews"]')).toHaveText("на главной странице");

    // История активности: график за 7 дней и лента последних действий
    await expect(page.locator("[data-week-chart] .week-chart__item")).toHaveCount(7);
    await expect(page.locator('[data-week-chart] .week-chart__item[data-today="true"]')).toHaveAttribute(
      "data-active",
      "true"
    );
    const feed = page.locator("[data-activity-feed] .activity-feed__item");
    expect(await feed.count()).toBeGreaterThan(0);
    await expect(page.locator("[data-activity-feed]")).toContainText("Сохранён проект «Дизайн-система DevUI»");
    await expect(page.locator("[data-activity-feed]")).toContainText("Сохранён проект «E2E-автотесты портала»");
    await expect(page.locator("[data-activity-feed]")).toContainText("Опубликован отзыв");
    await expect(page.locator("[data-activity-feed]")).toContainText("Регистрация на сайте");
    await expect(page.locator("[data-activity-empty]")).toBeHidden();

    // Аккаунт «зарегистрирован 4 дня назад», вчера тоже был заход
    const dayKeys = await page.evaluate(() => {
      const map = JSON.parse(localStorage.getItem("devsite-activity"));
      const key = "stats.test@example.com";
      const created = new Date();
      created.setDate(created.getDate() - 4);
      const yesterday = new Date();
      yesterday.setDate(yesterday.getDate() - 1);
      const fmt = (d) =>
        `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      map[key].created = created.toISOString();
      map[key].days = [fmt(yesterday), fmt(new Date())];
      localStorage.setItem("devsite-activity", JSON.stringify(map));
      return map[key].days;
    });
    expect(dayKeys).toHaveLength(2);

    await page.reload();
    await expect(stat("days")).toHaveText("5");
    await expect(stat("active-days")).toHaveText("2");
    await expect(page.locator('[data-stat-hint="active-days"]')).toHaveText("2 дня с заходом на сайт");
    await expect(page.locator('[data-stat-hint="days"]')).toContainText("с ");

    // Второй вход увеличивает счётчик входов, данные аккаунта сохраняются
    await page.locator("header [data-logout]").click();
    await expect(page.locator('[data-dashboard="guest"]')).toBeVisible();
    await page.goto("/login.html");
    await page.locator("#login-email").fill("stats.test@example.com");
    await page.locator("#login-password").fill("DemoPass123");
    await page.locator("#login-remember").check();
    await page.locator('#login-form button[type="submit"]').click();
    await page.waitForURL("**/dashboard.html");
    await expect(page.locator("[data-stat-last]")).toContainText("входов: 2");
    await expect(stat("saved")).toHaveText("2");
    await expect(stat("reviews")).toHaveText("1");
    await expect(page.locator("[data-activity-feed]")).toContainText("Вход в аккаунт");

    // Гость статистику не видит
    await page.locator("[data-dashboard-logout]").click();
    await expect(page.locator('[data-dashboard="account"]')).toBeHidden();
    await expect(page.locator('[data-dashboard="guest"]')).toBeVisible();

    expect(errors).toEqual([]);
  });
});
