/* DevSite — небольшие улучшения интерфейса.
   Меню работает и без JS (CSS-хак с чекбоксом),
   а этот файл добавляет только доступность и удобство. */
(() => {
  "use strict";

  const toggle = document.querySelector(".burger-toggle");
  const button = document.querySelector(".burger-btn");
  const panel = document.querySelector(".header__panel");

  if (toggle && button && panel) {
    const sync = () => {
      toggle.setAttribute("aria-expanded", String(toggle.checked));
      toggle.setAttribute("aria-label", toggle.checked ? "Закрыть меню" : "Открыть меню");
    };

    sync();
    toggle.addEventListener("change", sync);

    // Закрываем меню после перехода по ссылке
    panel.addEventListener("click", (event) => {
      if (event.target.closest("a") && toggle.checked) {
        toggle.checked = false;
        sync();
      }
    });

    // Esc закрывает меню и возвращает фокус на кнопку
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && toggle.checked) {
        toggle.checked = false;
        sync();
        toggle.focus();
      }
    });

    // Клик вне шапки закрывает меню
    document.addEventListener("click", (event) => {
      if (toggle.checked && !event.target.closest(".header")) {
        toggle.checked = false;
        sync();
      }
    });
  }

  // Тема: переключение и сохранение выбора
  const themeToggle = document.querySelector(".theme-toggle");
  const metaThemeColor = document.querySelector('meta[name="theme-color"]');
  const systemTheme = window.matchMedia("(prefers-color-scheme: dark)");
  const root = document.documentElement;

  const applyTheme = (theme) => {
    const isDark = theme === "dark";

    root.dataset.theme = theme;

    if (themeToggle) {
      themeToggle.setAttribute("aria-pressed", String(isDark));
    }

    if (metaThemeColor) {
      metaThemeColor.setAttribute("content", isDark ? "#0b0e14" : "#4f46e5");
    }
  };

  // theme.js уже выставил тему до отрисовки — синхронизируем aria-состояние
  applyTheme(root.dataset.theme === "dark" ? "dark" : "light");

  if (themeToggle) {
    themeToggle.addEventListener("click", () => {
      const next = root.dataset.theme === "dark" ? "light" : "dark";

      applyTheme(next);

      try {
        localStorage.setItem("theme", next);
      } catch (error) {
        // без localStorage тема просто не запомнится между визитами
      }
    });
  }

  // Пока тема не выбрана вручную, следим за настройкой системы
  const syncWithSystem = (event) => {
    let saved = null;

    try {
      saved = localStorage.getItem("theme");
    } catch (error) {
      saved = null;
    }

    if (!saved) {
      applyTheme(event.matches ? "dark" : "light");
    }
  };

  if (typeof systemTheme.addEventListener === "function") {
    systemTheme.addEventListener("change", syncWithSystem);
  } else if (typeof systemTheme.addListener === "function") {
    systemTheme.addListener(syncWithSystem);
  }

  // Демо-аккаунт: если пользователь вошёл (см. auth.js), показываем имя в шапке
  const AUTH_KEY = "devsite-user";
  const guestBlock = document.querySelector('[data-auth="guest"]');
  const userBlock = document.querySelector('[data-auth="user"]');

  if (guestBlock && userBlock) {
    const userName = userBlock.querySelector("[data-user-name]");
    const userAvatar = userBlock.querySelector("[data-user-avatar]");
    const logoutBtn = userBlock.querySelector("[data-logout]");
    const userChip = userBlock.querySelector(".header__user");
    let guestForced = false;

    const readUser = () => {
      try {
        const raw = localStorage.getItem(AUTH_KEY) || sessionStorage.getItem(AUTH_KEY);
        if (!raw) return null;

        const user = JSON.parse(raw);
        return user && typeof user.name === "string" && user.name.trim() ? user : null;
      } catch (error) {
        return null;
      }
    };

    const getInitials = (name) =>
      name
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((part) => part.charAt(0).toUpperCase())
        .join("") || "?";

    const renderAuth = () => {
      const user = guestForced ? null : readUser();

      guestBlock.hidden = Boolean(user);
      userBlock.hidden = !user;

      if (user && userName) userName.textContent = user.name;
      if (user && userAvatar) userAvatar.textContent = getInitials(user.name);
      if (user && userChip) userChip.title = user.name;
    };

    renderAuth();

    if (logoutBtn) {
      logoutBtn.addEventListener("click", () => {
        try {
          localStorage.removeItem(AUTH_KEY);
        } catch (error) {
          guestForced = true;
        }

        try {
          sessionStorage.removeItem(AUTH_KEY);
        } catch (error) {
          guestForced = true;
        }

        renderAuth();
      });
    }
  }

  // Плавная прокрутка к якорям с учётом высоты липкой шапки.
  // Если браузер не поддерживает smooth behavior — просто переходим.
  document.querySelectorAll('a[href^="#"]').forEach((link) => {
    link.addEventListener("click", (event) => {
      const id = link.getAttribute("href");
      if (!id || id === "#") return;

      const target = document.querySelector(id);
      if (!target) return;

      event.preventDefault();
      target.scrollIntoView({ behavior: "smooth", block: "start" });

      // Обновляем адрес без прыжка страницы
      history.pushState(null, "", id);
      target.setAttribute("tabindex", "-1");
      target.focus({ preventScroll: true });
    });
  });
})();
