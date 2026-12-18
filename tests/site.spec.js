import { test, expect } from "@playwright/test";
import { trackErrors } from "./helpers.js";

const SITE = "https://piglitzy.github.io/WebLab_DevSite/";
const OG_IMAGE = `${SITE}og-image.png`;
const PAGES = [
  "index.html",
  "login.html",
  "register.html",
  "dashboard.html",
  "settings.html",
  "profile-alex.html",
  "profile-maria.html",
  "profile-ivan.html",
  "profile-dmitry.html",
  "profile-elena.html",
  "profile-oleg.html",
  "404.html"
];
const PROFILE_PAGES = [
  ["profile-alex.html", "Алекс Джонсон", "Product Designer"],
  ["profile-maria.html", "Мария Сидорова", "Frontend Engineer"],
  ["profile-ivan.html", "Иван Петров", "QA Engineer"],
  ["profile-dmitry.html", "Дмитрий Козлов", "Backend Engineer"],
  ["profile-elena.html", "Елена Смирнова", "DevOps Engineer"],
  ["profile-oleg.html", "Олег Кузнецов", "Project Manager"]
];

test.describe("Страницы и SEO", () => {
  test("все страницы открываются без ошибок консоли и имеют один видимый h1", async ({ page }) => {
    for (const file of PAGES) {
      const errors = trackErrors(page);
      const response = await page.goto(`/${file}`);

      expect(response.status(), file).toBe(200);
      await expect(page, file).toHaveTitle(/DevSite/);
      await expect(page.locator("h1:visible"), file).toHaveCount(1);
      await expect(page.locator("h1:visible"), file).not.toHaveText("");
      await expect(page.locator('link[rel="icon"]'), file).toHaveCount(1);
      expect(errors, file).toEqual([]);
    }
  });

  test("несуществующий адрес отдаёт 404.html", async ({ page }) => {
    const response = await page.goto("/no-such-page-xyz");

    expect(response.status()).toBe(404);
    await expect(page).toHaveTitle(/Страница не найдена/);
    await expect(page.locator("h1")).toContainText("404");
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex");
  });

  test("служебные файлы SEO доступны и корректны", async ({ request }) => {
    const robots = await request.get("/robots.txt");
    expect(robots.status()).toBe(200);
    expect(robots.headers()["content-type"]).toMatch(/text\/plain/);
    const robotsText = await robots.text();
    expect(robotsText).toContain("User-agent: *");
    expect(robotsText).toContain("Allow: /");
    expect(robotsText).toContain("Disallow: /dashboard.html");
    expect(robotsText).toContain("Disallow: /settings.html");
    expect(robotsText).toContain(`Sitemap: ${SITE}sitemap.xml`);

    const sitemap = await request.get("/sitemap.xml");
    expect(sitemap.status()).toBe(200);
    expect(sitemap.headers()["content-type"]).toMatch(/xml/);
    const sitemapText = await sitemap.text();
    const locs = [...sitemapText.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
    expect(locs).toEqual([
      SITE,
      `${SITE}login.html`,
      `${SITE}register.html`,
      `${SITE}profile-alex.html`,
      `${SITE}profile-maria.html`,
      `${SITE}profile-ivan.html`,
      `${SITE}profile-dmitry.html`,
      `${SITE}profile-elena.html`,
      `${SITE}profile-oleg.html`
    ]);
    expect(new Set(locs).size).toBe(locs.length);
    expect(sitemapText).not.toContain("dashboard.html");
    expect(sitemapText).not.toContain("settings.html");
    expect(sitemapText).not.toContain("404.html");
    expect(sitemapText).toMatch(/<lastmod>\d{4}-\d{2}-\d{2}<\/lastmod>/);

    const ogImage = await request.get("/og-image.png");
    expect(ogImage.status()).toBe(200);
    expect(ogImage.headers()["content-type"]).toBe("image/png");
    const buffer = await ogImage.body();
    // PNG-подпись и размеры из IHDR: 1200 × 630
    expect(buffer.subarray(1, 4).toString("ascii")).toBe("PNG");
    expect(buffer.readUInt32BE(16)).toBe(1200);
    expect(buffer.readUInt32BE(20)).toBe(630);
  });

  test("главная: Open Graph, canonical и JSON-LD (Organization, WebSite, FAQPage)", async ({ page }) => {
    await page.goto("/index.html");

    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", SITE);
    await expect(page.locator('meta[property="og:url"]')).toHaveAttribute("content", SITE);
    await expect(page.locator('meta[property="og:type"]')).toHaveAttribute("content", "website");
    await expect(page.locator('meta[property="og:site_name"]')).toHaveAttribute("content", "DevSite");
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute("content", OG_IMAGE);
    await expect(page.locator('meta[property="og:image:width"]')).toHaveAttribute("content", "1200");
    await expect(page.locator('meta[property="og:image:height"]')).toHaveAttribute("content", "630");
    await expect(page.locator('meta[property="og:image:alt"]')).not.toHaveAttribute("content", "");
    await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute("content", "summary_large_image");
    await expect(page.locator('meta[name="twitter:image"]')).toHaveAttribute("content", OG_IMAGE);

    const blocks = await page.evaluate(() =>
      [...document.querySelectorAll('script[type="application/ld+json"]')].map((script) => JSON.parse(script.textContent))
    );
    expect(blocks).toHaveLength(1);

    const graph = blocks[0]["@graph"];
    expect(blocks[0]["@context"]).toBe("https://schema.org");
    const byType = Object.fromEntries(graph.map((item) => [item["@type"], item]));

    expect(byType.Organization).toBeTruthy();
    expect(byType.Organization.name).toBe("DevSite");
    expect(byType.Organization.url).toBe(SITE);

    expect(byType.WebSite).toBeTruthy();
    expect(byType.WebSite.url).toBe(SITE);
    expect(byType.WebSite.inLanguage).toBe("ru");

    expect(byType.FAQPage).toBeTruthy();
    expect(byType.FAQPage.mainEntity).toHaveLength(7);

    const faqQuestions = await page.locator("#faq details summary").allTextContents();
    expect(faqQuestions).toHaveLength(7);
    expect(byType.FAQPage.mainEntity.map((item) => item.name)).toEqual(
      faqQuestions.map((text) => text.replace(/[+−\s]+$/g, "").trim())
    );
    byType.FAQPage.mainEntity.forEach((item) => {
      expect(item["@type"]).toBe("Question");
      expect(item.acceptedAnswer["@type"]).toBe("Answer");
      expect(item.acceptedAnswer.text.length).toBeGreaterThan(20);
    });
  });

  test("профили: Person в JSON-LD и совпадение метаданных", async ({ page }) => {
    for (const [file, name, jobTitle] of PROFILE_PAGES) {
      const url = `${SITE}${file}`;
      await page.goto(`/${file}`);

      await expect(page.locator("h1"), file).toHaveText(name);
      await expect(page.locator('link[rel="canonical"]'), file).toHaveAttribute("href", url);
      await expect(page.locator('meta[property="og:url"]'), file).toHaveAttribute("content", url);
      await expect(page.locator('meta[property="og:image"]'), file).toHaveAttribute("content", OG_IMAGE);
      await expect(page.locator('meta[property="og:type"]'), file).toHaveAttribute("content", "profile");

      const blocks = await page.evaluate(() =>
        [...document.querySelectorAll('script[type="application/ld+json"]')].map((script) => JSON.parse(script.textContent))
      );
      expect(blocks, file).toHaveLength(1);
      expect(blocks[0]["@context"], file).toBe("https://schema.org");
      expect(blocks[0]["@type"], file).toBe("Person");
      expect(blocks[0].name, file).toBe(name);
      expect(blocks[0].jobTitle, file).toBe(jobTitle);
      expect(blocks[0].url, file).toBe(url);
      expect(blocks[0].knowsAbout.length, file).toBeGreaterThan(0);
      expect(blocks[0].worksFor.name, file).toBe("DevSite");
    }
  });

  test("остальные страницы имеют description, canonical, Open Graph и Twitter-карточку", async ({ page }) => {
    const expected = {
      "login.html": `${SITE}login.html`,
      "register.html": `${SITE}register.html`,
      "dashboard.html": `${SITE}dashboard.html`,
      "settings.html": `${SITE}settings.html`
    };

    for (const [file, url] of Object.entries(expected)) {
      await page.goto(`/${file}`);

      await expect(page.locator('meta[name="description"]'), file).not.toHaveAttribute("content", "");
      await expect(page.locator('link[rel="canonical"]'), file).toHaveAttribute("href", url);
      await expect(page.locator('meta[property="og:url"]'), file).toHaveAttribute("content", url);
      await expect(page.locator('meta[property="og:title"]'), file).not.toHaveAttribute("content", "");
      await expect(page.locator('meta[property="og:image"]'), file).toHaveAttribute("content", OG_IMAGE);
      await expect(page.locator('meta[name="twitter:card"]'), file).toHaveAttribute("content", "summary_large_image");
    }

    // Кабинет и настройки профиля закрыты от индексации и не попадают в sitemap
    for (const file of ["dashboard.html", "settings.html"]) {
      await page.goto(`/${file}`);
      await expect(page.locator('meta[name="robots"]'), file).toHaveAttribute("content", "noindex");
      expect(await page.locator('script[type="application/ld+json"]').count(), file).toBe(0);
    }
  });

  test("внутренние ссылки ведут на существующие файлы", async ({ page, request }) => {
    const checked = new Set();
    const missing = [];

    for (const file of PAGES) {
      await page.goto(`/${file}`);
      const hrefs = await page.evaluate(() =>
        [...document.querySelectorAll("a[href]")].map((link) => link.getAttribute("href"))
      );

      for (const href of hrefs) {
        if (!href || href.startsWith("#") || href.startsWith("mailto:") || href.startsWith("tel:")) continue;
        if (/^https?:\/\//.test(href)) continue;

        const target = href.split("#")[0].split("?")[0];
        if (!target || target === file || checked.has(target)) continue;
        checked.add(target);

        const response = await request.get(`/${target}`);
        if (response.status() !== 200) missing.push(`${file} → ${href} (${response.status()})`);
      }
    }

    expect(missing).toEqual([]);
    expect(checked.size).toBeGreaterThan(0);
  });

  test("на главной есть все разделы для навигации", async ({ page }) => {
    await page.goto("/index.html");

    for (const id of ["team", "projects", "faq", "reviews", "contacts"]) {
      await expect(page.locator(`#${id}`), id).toHaveCount(1);
    }

    const headerLinks = await page.locator(".nav-menu__link").evaluateAll((links) =>
      links.map((link) => link.getAttribute("href"))
    );
    expect(headerLinks).toEqual(["index.html", "#team", "#projects", "#faq", "#reviews", "#contacts"]);
  });

  test("PWA: manifest, иконки и service worker зарегистрированы", async ({ page, request }) => {
    const errors = trackErrors(page);

    for (const file of PAGES) {
      await page.goto(`/${file}`);
      await expect(page.locator('link[rel="manifest"]')).toHaveAttribute("href", "manifest.webmanifest");
    }

    const manifestResponse = await request.get("/manifest.webmanifest");
    expect(manifestResponse.status()).toBe(200);
    const manifest = await manifestResponse.json();
    expect(manifest.name).toContain("DevSite");
    expect(manifest.start_url).toBe("./");
    expect(manifest.display).toBe("standalone");
    const iconSizes = manifest.icons.map((icon) => icon.sizes);
    expect(iconSizes).toContain("192x192");
    expect(iconSizes).toContain("512x512");
    for (const icon of manifest.icons) {
      const response = await request.get(`/${icon.src}`);
      expect(response.status(), icon.src).toBe(200);
      expect(response.headers()["content-type"]).toContain("image/png");
    }

    const swResponse = await request.get("/sw.js");
    expect(swResponse.status()).toBe(200);

    await page.goto("/index.html");
    const swState = await page.evaluate(async () => {
      const registration = await navigator.serviceWorker.ready;
      return { active: Boolean(registration.active), scope: registration.scope };
    });
    expect(swState.active).toBe(true);
    expect(swState.scope).toContain("/");
    expect(errors).toEqual([]);
  });
});
