import { test, expect } from "@playwright/test";
import { trackErrors } from "./helpers.js";

test.describe("Главная страница", () => {
  test("загружается без ошибок консоли и показывает команду", async ({ page }) => {
    const errors = trackErrors(page);

    await page.goto("/index.html");

    await expect(page).toHaveTitle(/DevSite/);
    await expect(page.locator("h1")).toHaveText("Наша команда");
    await expect(page.locator(".profile-card:visible")).toHaveCount(6);
    await expect(page.locator("[data-team-count]")).toHaveText("Показано участников: 6 из 6");

    // В разделе «Проекты» — шесть карточек, включая новые
    const projects = page.locator("#projects .project-item");
    await expect(projects).toHaveCount(6);
    await expect(projects.locator(".project-item__title")).toHaveText([
      "Дизайн-система DevUI",
      "Дашборд аналитики SaaS",
      "E2E-автотесты портала",
      "API учебной платформы",
      "Конвейер сборки и деплоя DevSite",
      "Онбординг новых участников"
    ]);
    expect(errors).toEqual([]);
  });

  test("поиск и фильтр команды по ролям и навыкам", async ({ page }) => {
    await page.goto("/index.html");

    const cards = page.locator(".profile-card:visible");
    const count = page.locator("[data-team-count]");
    const empty = page.locator("[data-team-empty]");
    const search = page.locator("[data-team-search]");

    // Фильтр по роли-чипу
    await page.locator('[data-team-role="qa"]').click();
    await expect(page.locator('[data-team-role="qa"]')).toHaveAttribute("aria-pressed", "true");
    await expect(cards).toHaveCount(1);
    await expect(cards.first()).toContainText("Иван Петров");
    await expect(count).toHaveText("Показано участников: 1 из 6");

    // Новые роли: бэкенд, DevOps и проект-менеджер
    await page.locator('[data-team-role="backend"]').click();
    await expect(cards).toHaveCount(1);
    await expect(cards.first()).toContainText("Дмитрий Козлов");
    await page.locator('[data-team-role="devops"]').click();
    await expect(cards).toHaveCount(1);
    await expect(cards.first()).toContainText("Елена Смирнова");
    await page.locator('[data-team-role="pm"]').click();
    await expect(cards).toHaveCount(1);
    await expect(cards.first()).toContainText("Олег Кузнецов");

    // Поиск по навыку (data-skills) в нижнем регистре
    await page.locator('[data-team-role="all"]').click();
    await expect(cards).toHaveCount(6);
    await search.fill("playwright");
    await expect(cards).toHaveCount(1);
    await expect(cards.first()).toContainText("Иван Петров");

    // Поиск по тексту карточки
    await search.fill("react");
    await expect(cards).toHaveCount(1);
    await expect(cards.first()).toContainText("Мария Сидорова");

    // «Ё» и «е» считаются одной буквой
    await search.fill("верстка");
    await expect(cards).toHaveCount(1);
    await expect(cards.first()).toContainText("Мария Сидорова");

    // Пустое состояние
    await search.fill("нет такого участника");
    await expect(cards).toHaveCount(0);
    await expect(empty).toBeVisible();
    await expect(empty.locator(".empty-state__title")).toHaveText("Ничего не найдено");
    await expect(count).toHaveText("Ничего не найдено");

    // Сброс фильтров
    await page.locator("[data-team-reset]").click();
    await expect(cards).toHaveCount(6);
    await expect(empty).toBeHidden();
    await expect(search).toHaveValue("");
    await expect(page.locator('[data-team-role="all"]')).toHaveAttribute("aria-pressed", "true");
    await expect(count).toHaveText("Показано участников: 6 из 6");
  });

  test("форма отзыва: валидация, публикация и сохранение в localStorage", async ({ page }) => {
    await page.goto("/index.html");

    const form = page.locator("[data-review-form]");
    const status = form.locator("[data-review-status]");
    const reviews = page.locator("[data-reviews-grid] .review");
    const startCount = await reviews.count();
    expect(startCount).toBeGreaterThan(0);

    // Пустая отправка показывает ошибки по-русски
    await form.locator('button[type="submit"]').click();
    await expect(page.locator("#review-name-error")).toHaveText("Введите имя.");
    await expect(page.locator("#review-rating-error")).toHaveText("Поставьте оценку от 1 до 5 звёзд.");
    await expect(page.locator("#review-text-error")).toHaveText("Напишите текст отзыва.");
    await expect(status).toContainText("Проверьте выделенные поля");

    const name = "Тестовый Пользователь";
    const text = "Очень полезный сайт команды, помог разобраться с вёрсткой!";

    await page.locator("#review-name").fill(name);
    await page.locator('label[for="review-rating-5"]').click();
    await expect(page.locator("#review-rating-5")).toBeChecked();
    await page.locator("#review-text").fill(text);
    await expect(page.locator("[data-review-counter]")).toHaveText(`${text.length} / 500`);

    await form.locator('button[type="submit"]').click();
    await expect(status).toContainText("Спасибо!");
    await expect(reviews).toHaveCount(startCount + 1);

    const first = reviews.first();
    await expect(first).toHaveClass(/review--new/);
    await expect(first.locator(".review__text")).toHaveText(text);
    await expect(first.locator(".review__name")).toHaveText(name);
    await expect(first.locator(".review__avatar")).toHaveText("ТП");
    await expect(first.locator(".review__rating")).toContainText("Оценка 5 из 5");

    // Форма очищена после отправки
    await expect(page.locator("#review-text")).toHaveValue("");
    await expect(page.locator("[data-review-counter]")).toHaveText("0 / 500");

    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("devsite-reviews")));
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({ name, text, rating: 5 });

    // Отзыв остаётся на месте после перезагрузки
    await page.reload();
    await expect(page.locator("[data-reviews-grid] .review")).toHaveCount(startCount + 1);
    await expect(page.locator("[data-reviews-grid] .review").first().locator(".review__text")).toHaveText(text);

    // HTML в отзыве выводится как обычный текст (без XSS)
    const htmlText = '<img src=x onerror="window.__xss = true"> проверка безопасного вывода';
    await page.locator("#review-name").fill("Безопасность");
    await page.locator('label[for="review-rating-4"]').click();
    await page.locator("#review-text").fill(htmlText);
    await form.locator('button[type="submit"]').click();
    await expect(page.locator("[data-reviews-grid] .review").first().locator(".review__text")).toHaveText(htmlText);
    await expect(page.locator("[data-reviews-grid] .review").first().locator(".review__text img")).toHaveCount(0);
    expect(await page.evaluate(() => window.__xss)).toBeUndefined();
  });

  test("обратная связь: валидация и письмо через mailto:", async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto("/index.html");
    await page.locator("#contacts").scrollIntoViewIfNeeded();

    // Перехватываем программный клик по ссылке mailto, чтобы не запускать почтовый клиент
    await page.evaluate(() => {
      window.__mailto = null;
      HTMLAnchorElement.prototype.click = function interceptClick() {
        window.__mailto = this.getAttribute("href");
      };
    });

    const form = page.locator("[data-feedback-form]");
    const status = form.locator("[data-feedback-status]");
    const fallback = form.locator("[data-feedback-fallback]");

    await form.locator('button[type="submit"]').click();
    await expect(page.locator("#feedback-name-error")).toHaveText("Введите имя.");
    await expect(page.locator("#feedback-email-error")).toHaveText("Введите email.");
    await expect(page.locator("#feedback-message-error")).toHaveText("Напишите сообщение.");
    await expect(status).toContainText("Проверьте выделенные поля");
    await expect(fallback).toBeHidden();

    await page.locator("#feedback-name").fill("Иван");
    await page.locator("#feedback-email").fill("ivan@example.com");
    const message = "Здравствуйте! Хочу узнать, как попасть в команду.";
    await page.locator("#feedback-message").fill(message);
    await expect(page.locator("[data-feedback-counter]")).toHaveText(`${message.length} / 1000`);

    await form.locator('button[type="submit"]').click();
    await expect(status).toContainText("Письмо готово");
    await expect(fallback).toBeVisible();

    const mailto = await page.evaluate(() => window.__mailto);
    expect(mailto).toMatch(/^mailto:hello@devsite\.example\?subject=/);

    const decoded = decodeURIComponent(mailto.replace(/\+/g, " "));
    expect(decoded).toContain("Иван");
    expect(decoded).toContain("ivan@example.com");
    expect(decoded).toContain(message);
    await expect(fallback.locator("[data-feedback-link]")).toHaveAttribute("href", mailto);
    expect(errors).toEqual([]);
  });

  test("тема: системная → тёмная → светлая → системная", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto("/index.html");

    const root = page.locator("html");
    const toggle = page.locator(".theme-toggle");

    await expect(root).toHaveAttribute("data-theme-mode", "system");
    await expect(root).toHaveAttribute("data-theme", "light");
    await expect(toggle).toHaveAttribute("aria-label", /Тема: системная \(светлая\)\. Переключить на тёмную/);
    await expect(page.locator(".theme-toggle__icon--auto")).toBeVisible();
    await expect(page.locator(".theme-toggle__icon--sun")).toBeHidden();
    await expect(page.locator(".theme-toggle__icon--moon")).toBeHidden();

    await toggle.click();
    await expect(root).toHaveAttribute("data-theme-mode", "dark");
    await expect(root).toHaveAttribute("data-theme", "dark");
    await expect(toggle).toHaveAttribute("aria-label", /Тема: тёмная\. Переключить на светлую/);
    await expect(page.locator(".theme-toggle__icon--sun")).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem("theme"))).toBe("dark");

    await toggle.click();
    await expect(root).toHaveAttribute("data-theme-mode", "light");
    await expect(root).toHaveAttribute("data-theme", "light");
    await expect(toggle).toHaveAttribute("aria-label", /Тема: светлая\. Переключить на системную/);
    await expect(page.locator(".theme-toggle__icon--moon")).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem("theme"))).toBe("light");

    await toggle.click();
    await expect(root).toHaveAttribute("data-theme-mode", "system");
    await expect(root).toHaveAttribute("data-theme", "light");
    await expect(page.locator(".theme-toggle__icon--auto")).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem("theme"))).toBe("system");

    // Выбор сохраняется между перезагрузками
    await toggle.click();
    await expect(root).toHaveAttribute("data-theme-mode", "dark");
    await page.reload();
    await expect(root).toHaveAttribute("data-theme-mode", "dark");
    await expect(root).toHaveAttribute("data-theme", "dark");
    await expect(page.locator(".theme-toggle__icon--sun")).toBeVisible();
  });

  test("системная тема следует настройке ОС", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await page.goto("/index.html");

    const root = page.locator("html");
    await expect(root).toHaveAttribute("data-theme-mode", "system");
    await expect(root).toHaveAttribute("data-theme", "dark");
    await expect(page.locator(".theme-toggle")).toHaveAttribute(
      "aria-label",
      /Тема: системная \(тёмная\)\. Переключить на светлую/
    );

    // Круг при системной тёмной: system → light → dark → system
    const toggle = page.locator(".theme-toggle");
    await toggle.click();
    await expect(root).toHaveAttribute("data-theme-mode", "light");
    await expect(root).toHaveAttribute("data-theme", "light");
    await expect(toggle).toHaveAttribute("aria-label", /Тема: светлая\. Переключить на тёмную/);

    await toggle.click();
    await expect(root).toHaveAttribute("data-theme-mode", "dark");
    await expect(root).toHaveAttribute("data-theme", "dark");
    await expect(toggle).toHaveAttribute("aria-label", /Тема: тёмная\. Переключить на системную/);

    await toggle.click();
    await expect(root).toHaveAttribute("data-theme-mode", "system");
    await expect(root).toHaveAttribute("data-theme", "dark");
    await expect(toggle).toHaveAttribute("aria-label", /Тема: системная \(тёмная\)\. Переключить на светлую/);
  });

  test("кнопка «Наверх» появляется после прокрутки и возвращает к началу", async ({ page }) => {
    await page.goto("/index.html");
    const toTop = page.locator(".to-top");

    await expect(toTop).toBeHidden();

    await page.evaluate(() => {
      document.documentElement.style.scrollBehavior = "auto";
      window.scrollTo(0, 1400);
    });
    await expect(toTop).toBeVisible();
    await expect(toTop).toHaveAttribute("aria-label", "Наверх");

    await toTop.click();
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
    await expect(toTop).toBeHidden();
  });

  test("scroll-spy подсвечивает активный раздел в меню", async ({ page }) => {
    await page.goto("/index.html");
    await page.evaluate(() => {
      document.documentElement.style.scrollBehavior = "auto";
    });

    const homeLink = page.locator('.nav-menu__link[href="index.html"]');
    const faqLink = page.locator('.nav-menu__link[href="#faq"]');
    const reviewsLink = page.locator('.nav-menu__link[href="#reviews"]');
    const contactsLink = page.locator('.nav-menu__link[href="#contacts"]');

    await expect(homeLink).toHaveAttribute("aria-current", "page");

    await page.evaluate(() => document.getElementById("faq").scrollIntoView({ behavior: "instant", block: "start" }));
    await expect(faqLink).toHaveAttribute("aria-current", "location");
    await expect(homeLink).not.toHaveAttribute("aria-current");

    await page.evaluate(() => document.getElementById("reviews").scrollIntoView({ behavior: "instant", block: "start" }));
    await expect(reviewsLink).toHaveAttribute("aria-current", "location");
    await expect(faqLink).not.toHaveAttribute("aria-current");

    // У самого низа активен последний раздел — «Контакты»
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await expect(contactsLink).toHaveAttribute("aria-current", "location");

    // Наверху снова активна «Главная»
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect(homeLink).toHaveAttribute("aria-current", "page");
    await expect(contactsLink).not.toHaveAttribute("aria-current");
  });

  test("мобильное меню: бургер открывает панель и закрывается по Esc", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/index.html");

    const toggle = page.locator("#burger-toggle");
    const burger = page.locator(".burger-btn");
    const panel = page.locator("#site-menu");

    await expect(burger).toBeVisible();
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(panel).toBeHidden();

    await burger.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    await expect(panel).toBeVisible();

    await page.keyboard.press("Escape");
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(panel).toBeHidden();
  });

  test("возврат к просмотренному профилю после перехода в другой раздел", async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto("/index.html");

    // Пока профиль не открывали, ссылки «К профилю» нет
    await expect(page.locator("[data-profile-return]")).toHaveCount(0);

    // Открываем профиль Елены с главной
    await page.locator('.profile-card:has-text("Елена Смирнова") a').click();
    await expect(page).toHaveURL(/profile-elena\.html$/);
    await expect(page.locator("h1")).toHaveText("Елена Смирнова");
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem("devsite-last-profile")))).toEqual({
      slug: "elena"
    });

    // Уходим в другой раздел главной — «Проекты»
    await page.locator('.nav-menu__link[href="index.html#projects"]').click();
    await expect(page).toHaveURL(/index\.html#projects$/);
    await expect(page.locator("#projects")).toBeVisible();

    // Внизу слева появляется ссылка «К профилю» с именем участника
    const back = page.locator("[data-profile-return]");
    await expect(back).toBeVisible();
    await expect(back).toContainText("К профилю:");
    await expect(back).toContainText("Елена Смирнова");
    await expect(back).toHaveAttribute("href", "profile-elena.html");
    await expect(back).toHaveAttribute("aria-label", "Вернуться к профилю: Елена Смирнова");

    // Клик возвращает на страницу профиля
    await back.click();
    await expect(page).toHaveURL(/profile-elena\.html$/);
    await expect(page.locator("h1")).toHaveText("Елена Смирнова");

    // На самом профиле плавающая ссылка не показывается
    await expect(page.locator("[data-profile-return]")).toHaveCount(0);

    // Если открыть профиль другого участника, запомнится последний
    await page.goto("/profile-oleg.html");
    await page.goto("/index.html");
    const olegBack = page.locator("[data-profile-return]");
    await expect(olegBack).toContainText("Олег Кузнецов");
    await expect(olegBack).toHaveAttribute("href", "profile-oleg.html");

    expect(errors).toEqual([]);
  });
});
