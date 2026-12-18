/* DevSite — общие улучшения интерфейса.
   Меню работает и без JS (CSS-хак с чекбоксом), а этот файл добавляет доступность,
   переключение темы, демо-аккаунт, кнопку «Наверх» и подсветку активного раздела. */
(() => {
  "use strict";

  const root = document.documentElement;

  /* ---------- Демо-аккаунт: общее хранилище сессии ----------
     Сессия лежит в localStorage («Запомнить меня» или регистрация) либо в
     sessionStorage. Пароль не хранится никогда — только имя и email. */
  const USER_KEY = "devsite-user";
  const USERS_KEY = "devsite-users";
  const authListeners = new Set();
  let forcedGuest = false;

  const guestBlock = document.querySelector('[data-auth="guest"]');
  const userBlock = document.querySelector('[data-auth="user"]');
  const userNameEl = userBlock ? userBlock.querySelector("[data-user-name]") : null;
  const userAvatarEl = userBlock ? userBlock.querySelector("[data-user-avatar]") : null;
  const logoutBtn = userBlock ? userBlock.querySelector("[data-logout]") : null;
  const userChip = userBlock ? userBlock.querySelector(".header__user") : null;

  const getStore = (kind) => {
    try {
      return kind === "local" ? window.localStorage : window.sessionStorage;
    } catch (error) {
      return null;
    }
  };

  const readRaw = (kind, key) => {
    const store = getStore(kind);
    if (!store) return null;

    try {
      return store.getItem(key);
    } catch (error) {
      return null;
    }
  };

  const writeRaw = (kind, key, value) => {
    const store = getStore(kind);
    if (!store) return false;

    try {
      store.setItem(key, value);
      return true;
    } catch (error) {
      return false;
    }
  };

  const removeRaw = (kind, key) => {
    const store = getStore(kind);
    if (!store) return true;

    try {
      store.removeItem(key);
      return true;
    } catch (error) {
      return false;
    }
  };

  const normalizeName = (value) =>
    String(value == null ? "" : value)
      .trim()
      .replace(/\s+/g, " ");

  const normalizeUser = (value) => {
    if (!value || typeof value !== "object") return null;

    const name = typeof value.name === "string" ? normalizeName(value.name) : "";
    if (!name) return null;

    const email = typeof value.email === "string" ? value.email.trim().toLowerCase() : "";
    return { name, email };
  };

  const getUser = () => {
    if (forcedGuest) return null;

    const raw = readRaw("local", USER_KEY) || readRaw("session", USER_KEY);
    if (!raw) return null;

    try {
      return normalizeUser(JSON.parse(raw));
    } catch (error) {
      return null;
    }
  };

  const getUsers = () => {
    const raw = readRaw("local", USERS_KEY);
    if (!raw) return {};

    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
    } catch (error) {
      return {};
    }
  };

  const rememberName = (email, name) => {
    const key = String(email || "").trim().toLowerCase();
    const cleanName = normalizeName(name);
    if (!key || !cleanName) return;

    const users = getUsers();
    users[key] = cleanName;
    writeRaw("local", USERS_KEY, JSON.stringify(users));
  };

  // «Запомнить меня» → localStorage, иначе sessionStorage. Если выбранное
  // хранилище недоступно (приватный режим), пробуем второе.
  // event: "register" | "login" — нужно только для статистики активности.
  const saveUser = (user, preferLocal, event) => {
    const clean = normalizeUser(user);
    if (!clean) return false;

    const raw = JSON.stringify(clean);
    const order = preferLocal ? ["local", "session"] : ["session", "local"];

    for (const kind of order) {
      if (writeRaw(kind, USER_KEY, raw)) {
        removeRaw(kind === "local" ? "session" : "local", USER_KEY);
        forcedGuest = false;
        touchActivity(clean.email, event === "register" ? "register" : event === "login" ? "login" : "visit");
        emitAuthChange();
        return true;
      }
    }

    return false;
  };

  const updateName = (rawName) => {
    const current = getUser();
    const name = normalizeName(rawName);
    if (!current || !name) return false;

    const payload = JSON.stringify({ name, email: current.email });
    const inLocal = readRaw("local", USER_KEY) !== null;
    const inSession = readRaw("session", USER_KEY) !== null;
    let saved = false;

    if (inLocal) {
      saved = writeRaw("local", USER_KEY, payload);
      if (saved && inSession) removeRaw("session", USER_KEY);
    } else if (inSession) {
      saved = writeRaw("session", USER_KEY, payload);
    }

    if (!saved) return false;

    if (current.email) {
      rememberName(current.email, name);
      touchActivity(current.email, "profile", name);
    }
    emitAuthChange();
    return true;
  };

  const clearUser = () => {
    const okLocal = removeRaw("local", USER_KEY);
    const okSession = removeRaw("session", USER_KEY);

    // Если браузер не дал очистить хранилище — до перезагрузки считаем гостём
    if (!okLocal || !okSession) forcedGuest = true;
    emitAuthChange();
  };

  const getInitials = (name) =>
    normalizeName(name)
      .split(" ")
      .slice(0, 2)
      .map((part) => part.charAt(0).toUpperCase())
      .join("") || "?";

  // Для входа без регистрации: alex.petrov@example.com → «Alex Petrov»
  const deriveName = (email) => {
    const local = String(email || "").split("@")[0] || "";

    return (
      local
        .split(/[._-]+/)
        .filter(Boolean)
        .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
        .join(" ") || "Участник"
    );
  };

  /* ---------- Фото профиля и статистика активности ----------
     Хранятся только в localStorage этого браузера, отдельно для каждого email.
     Фото — сжатый квадрат 192×192 в JPEG (data URL), не больше ~300 КБ. */
  const AVATARS_KEY = "devsite-avatars";
  const ACTIVITY_KEY = "devsite-activity";
  const SAVED_KEY = "devsite-saved-projects";
  const REVIEWS_KEY = "devsite-reviews";
  const MAX_AVATAR_LENGTH = 400000;
  const AVATAR_DATA_RE = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;
  const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
  const MAX_ACTIVITY_DAYS = 400;
  const MAX_ACTIVITY_EVENTS = 30;
  const ACTIVITY_EVENTS = ["register", "login", "visit", "profile", "avatar", "save", "unsave", "review"];

  const ownerKey = (email) => String(email || "").trim().toLowerCase() || "local";

  const readLocalMap = (key) => {
    const raw = readRaw("local", key);
    if (!raw) return {};

    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
    } catch (error) {
      return {};
    }
  };

  const writeLocalMap = (key, map) => writeRaw("local", key, JSON.stringify(map));

  const isSafeAvatar = (value) =>
    typeof value === "string" && value.length <= MAX_AVATAR_LENGTH && AVATAR_DATA_RE.test(value);

  const getAvatar = (email) => {
    const value = readLocalMap(AVATARS_KEY)[ownerKey(email)];
    return isSafeAvatar(value) ? value : "";
  };

  const setAvatar = (email, dataUrl) => {
    if (!isSafeAvatar(dataUrl)) return false;

    const map = readLocalMap(AVATARS_KEY);
    map[ownerKey(email)] = dataUrl;
    const saved = writeLocalMap(AVATARS_KEY, map);
    if (saved) {
      touchActivity(email, "avatar", "Фото профиля обновлено");
      renderAuth();
    }
    return saved;
  };

  const removeAvatar = (email) => {
    const map = readLocalMap(AVATARS_KEY);
    const key = ownerKey(email);
    if (!(key in map)) return true;

    delete map[key];
    const saved = writeLocalMap(AVATARS_KEY, map);
    if (saved) {
      touchActivity(email, "avatar", "Фото профиля удалено");
      renderAuth();
    }
    return saved;
  };

  const dayKey = (date) => {
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${date.getFullYear()}-${month}-${day}`;
  };

  const normalizeEvents = (value) => {
    if (!Array.isArray(value)) return [];

    return value
      .filter(
        (event) =>
          event && typeof event === "object" && ACTIVITY_EVENTS.includes(event.type)
      )
      .map((event) => ({
        type: event.type,
        ts:
          typeof event.ts === "string" && !Number.isNaN(Date.parse(event.ts))
            ? new Date(event.ts).toISOString()
            : "",
        meta: typeof event.meta === "string" ? event.meta.trim().slice(0, 80) : ""
      }))
      .filter((event) => event.ts)
      .slice(-MAX_ACTIVITY_EVENTS);
  };

  const normalizeActivity = (item) => {
    if (!item || typeof item !== "object") return null;

    const text = (value) => (typeof value === "string" && value ? value : "");
    const days = Array.isArray(item.days)
      ? item.days.filter((day) => typeof day === "string" && DAY_RE.test(day)).slice(-MAX_ACTIVITY_DAYS)
      : [];
    const logins = Number.isFinite(Number(item.logins)) ? Math.max(0, Math.round(Number(item.logins))) : 0;

    return {
      created: text(item.created),
      lastSeen: text(item.lastSeen),
      days,
      logins,
      events: normalizeEvents(item.events)
    };
  };

  const getActivity = (email) =>
    normalizeActivity(readLocalMap(ACTIVITY_KEY)[ownerKey(email)]) || {
      created: "",
      lastSeen: "",
      days: [],
      logins: 0,
      events: []
    };

  const touchActivity = (email, event, meta) => {
    if (!email) return;

    const type = ACTIVITY_EVENTS.includes(event) ? event : "visit";
    const key = ownerKey(email);
    const map = readLocalMap(ACTIVITY_KEY);
    const current =
      normalizeActivity(map[key]) || { created: "", lastSeen: "", days: [], logins: 0, events: [] };
    const now = new Date();
    const today = dayKey(now);
    const lastEvent = current.events[current.events.length - 1];
    // Заход на сайт пишем в ленту не чаще одного раза в день, чтобы она не
    // забивалась переходами между страницами
    const duplicateVisit =
      type === "visit" && lastEvent && lastEvent.type === "visit" && lastEvent.ts.slice(0, 10) === today;

    if (!current.created || type === "register") current.created = now.toISOString();
    if (type === "login" || type === "register") current.logins += 1;
    current.lastSeen = now.toISOString();
    if (!current.days.includes(today)) current.days = [...current.days, today].slice(-MAX_ACTIVITY_DAYS);

    if (!duplicateVisit) {
      current.events = [
        ...current.events,
        { type, ts: now.toISOString(), meta: typeof meta === "string" ? meta.trim().slice(0, 80) : "" }
      ].slice(-MAX_ACTIVITY_EVENTS);
    }

    map[key] = current;
    writeLocalMap(ACTIVITY_KEY, map);
  };

  /* ---------- Сохранённые проекты (общие для главной и кабинета) ---------- */
  const getSavedProjects = (email) => {
    const list = readLocalMap(SAVED_KEY)[ownerKey(email)];
    return Array.isArray(list)
      ? list.filter((id) => typeof id === "string" && id).slice(0, 100)
      : [];
  };

  const setSavedProjects = (email, ids) => {
    if (!email || !Array.isArray(ids)) return false;

    const map = readLocalMap(SAVED_KEY);
    map[ownerKey(email)] = [...new Set(ids.filter((id) => typeof id === "string" && id))].slice(0, 100);
    return writeLocalMap(SAVED_KEY, map);
  };

  /* ---------- Полное удаление данных аккаунта из этого браузера ---------- */
  const removeUserData = (email) => {
    const key = ownerKey(email);
    if (!email) return false;

    [AVATARS_KEY, ACTIVITY_KEY, SAVED_KEY].forEach((storageKey) => {
      const map = readLocalMap(storageKey);
      if (key in map) {
        delete map[key];
        writeLocalMap(storageKey, map);
      }
    });

    // Отзывы, привязанные к email, тоже удаляем
    try {
      const list = JSON.parse(readRaw("local", REVIEWS_KEY) || "[]");
      if (Array.isArray(list)) {
        const kept = list.filter(
          (item) => !item || typeof item.email !== "string" || item.email.trim().toLowerCase() !== key
        );
        writeRaw("local", REVIEWS_KEY, JSON.stringify(kept));
      }
    } catch (error) {
      // если хранилище недоступно, остальные данные всё равно пытаемся очистить
    }

    const users = getUsers();
    if (key in users) {
      delete users[key];
      writeRaw("local", USERS_KEY, JSON.stringify(users));
    }

    const current = getUser();
    if (current && ownerKey(current.email) === key) clearUser();
    return true;
  };

  /* ---------- Надёжность пароля (общая для регистрации и кабинета) ---------- */
  const LETTER_RE = /[A-Za-zА-Яа-яЁё]/;
  const DIGIT_RE = /\d/;
  const SPECIAL_RE = /[^A-Za-zА-Яа-яЁё0-9]/;
  const UPPER_RE = /[A-ZА-ЯЁ]/;
  const LOWER_RE = /[a-zа-яё]/;
  const passwordLabels = {
    1: "Очень простой пароль",
    2: "Пока ненадёжный пароль",
    3: "Хороший пароль",
    4: "Надёжный пароль"
  };

  const passwordScore = (value) => {
    const text = String(value || "");
    let score = 0;

    if (text.length >= 8) score += 1;
    if (LETTER_RE.test(text) && DIGIT_RE.test(text)) score += 1;
    if (text.length >= 12 || SPECIAL_RE.test(text)) score += 1;
    if (UPPER_RE.test(text) && LOWER_RE.test(text)) score += 1;
    return score;
  };

  function renderAuth() {
    if (!guestBlock || !userBlock) return;

    const user = getUser();
    guestBlock.hidden = Boolean(user);
    userBlock.hidden = !user;

    if (userNameEl) userNameEl.textContent = user ? user.name : "";

    if (userAvatarEl) {
      const photo = user ? getAvatar(user.email) : "";
      userAvatarEl.classList.toggle("is-photo", Boolean(photo));
      userAvatarEl.textContent = photo ? "" : user ? getInitials(user.name) : "?";
      if (photo) {
        userAvatarEl.style.backgroundImage = `url("${photo}")`;
      } else {
        userAvatarEl.style.removeProperty("background-image");
      }
    }

    if (userChip) {
      userChip.title = user ? "Открыть личный кабинет" : "";
      if (user) {
        userChip.setAttribute("aria-label", `${user.name} — открыть личный кабинет`);
      } else {
        userChip.removeAttribute("aria-label");
      }
    }
  }

  const emitAuthChange = () => {
    const user = getUser();
    authListeners.forEach((listener) => {
      try {
        listener(user);
      } catch (error) {
        // ошибка в подписчике не должна ломать шапку и остальные обработчики
      }
    });
    renderAuth();
  };

  window.DevSite = {
    getUser,
    getUsers,
    rememberName,
    saveUser,
    updateName,
    clearUser,
    getInitials,
    deriveName,
    normalizeName,
    passwordScore,
    passwordLabels,
    getAvatar,
    setAvatar,
    removeAvatar,
    getActivity,
    logActivity: (email, type, meta) => touchActivity(email, type, meta),
    getSavedProjects,
    setSavedProjects,
    removeUserData,
    onChange(listener) {
      if (typeof listener !== "function") return () => {};
      authListeners.add(listener);
      return () => authListeners.delete(listener);
    }
  };

  renderAuth();

  // Каждый заход на страницу сайта отмечается в статистике активности
  (() => {
    const user = getUser();
    if (user) touchActivity(user.email, "visit");
  })();

  /* ---------- Возврат к последнему просмотренному профилю команды ----------
     На странице участника запоминаем, чей профиль открыт. На главной, если
     пользователь перешёл в другой раздел, показываем плавающую ссылку
     «К профилю» — она возвращает к просмотренному профилю одним кликом. */
  const TEAM_PROFILES = {
    alex: "Алекс Джонсон",
    maria: "Мария Сидорова",
    ivan: "Иван Петров",
    dmitry: "Дмитрий Козлов",
    elena: "Елена Смирнова",
    oleg: "Олег Кузнецов"
  };
  const LAST_PROFILE_KEY = "devsite-last-profile";

  const getProfileSlug = () => {
    const match = window.location.pathname.match(/(?:^|\/)profile-([a-z0-9-]+)\.html$/i);
    const slug = match ? match[1].toLowerCase() : "";
    return Object.prototype.hasOwnProperty.call(TEAM_PROFILES, slug) ? slug : "";
  };

  const currentProfileSlug = getProfileSlug();

  if (currentProfileSlug) {
    writeRaw("local", LAST_PROFILE_KEY, JSON.stringify({ slug: currentProfileSlug }));
  }

  const readLastProfile = () => {
    const raw = readRaw("local", LAST_PROFILE_KEY);
    if (!raw) return "";

    try {
      const parsed = JSON.parse(raw);
      const slug = parsed && typeof parsed.slug === "string" ? parsed.slug.toLowerCase() : "";
      return Object.prototype.hasOwnProperty.call(TEAM_PROFILES, slug) ? slug : "";
    } catch (error) {
      return "";
    }
  };

  let profileReturn = null;

  const updateProfileReturn = () => {
    // Ссылка нужна только на главной, где есть разделы-вкладки
    if (!document.getElementById("team")) return;

    const slug = readLastProfile();
    if (!slug || slug === currentProfileSlug) {
      if (profileReturn) profileReturn.hidden = true;
      return;
    }

    if (!profileReturn) {
      profileReturn = document.createElement("a");
      profileReturn.className = "profile-return";
      profileReturn.dataset.profileReturn = "";

      const arrow = document.createElement("span");
      arrow.className = "profile-return__arrow";
      arrow.setAttribute("aria-hidden", "true");
      arrow.textContent = "←";

      const label = document.createElement("span");
      label.className = "profile-return__label";
      label.textContent = "К профилю:";

      const name = document.createElement("span");
      name.className = "profile-return__name";
      name.dataset.profileReturnName = "";

      profileReturn.append(arrow, label, name);
      document.body.appendChild(profileReturn);
    }

    const name = TEAM_PROFILES[slug];
    profileReturn.href = `profile-${slug}.html`;
    profileReturn.setAttribute("aria-label", `Вернуться к профилю: ${name}`);
    const nameEl = profileReturn.querySelector("[data-profile-return-name]");
    if (nameEl) nameEl.textContent = name;
    profileReturn.hidden = false;
  };

  updateProfileReturn();

  window.addEventListener("storage", (event) => {
    if (!event.key || event.key === LAST_PROFILE_KEY) updateProfileReturn();
  });

  // При возврате на главную из кэша браузера ссылка тоже должна обновиться
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) updateProfileReturn();
  });

  if (logoutBtn) {
    logoutBtn.addEventListener("click", clearUser);
  }

  /* ---------- Показ/скрытие пароля (все формы сайта) ---------- */
  document.querySelectorAll("[data-toggle-password]").forEach((button) => {
    const control = button.closest(".field__control");
    const input = control ? control.querySelector("input") : null;
    if (!input) return;

    button.addEventListener("click", () => {
      const show = input.type === "password";

      input.type = show ? "text" : "password";
      button.setAttribute("aria-pressed", String(show));
      button.setAttribute("aria-label", show ? "Скрыть пароль" : "Показать пароль");
    });

    // После сброса формы пароль снова скрыт
    const form = button.closest("form");
    if (form) {
      form.addEventListener("reset", () => {
        input.type = "password";
        button.setAttribute("aria-pressed", "false");
        button.setAttribute("aria-label", "Показать пароль");
      });
    }
  });

  /* ---------- Бургер-меню ---------- */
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

  /* ---------- Тема: системная → тёмная → светлая (по кругу) ---------- */
  const themeToggle = document.querySelector(".theme-toggle");
  const metaThemeColor = document.querySelector('meta[name="theme-color"]');
  const systemTheme = window.matchMedia("(prefers-color-scheme: dark)");
  const THEME_MODES = ["system", "dark", "light"];

  const isThemeMode = (value) => THEME_MODES.indexOf(value) !== -1;

  const resolveTheme = (mode) => {
    if (mode === "system") return systemTheme.matches ? "dark" : "light";
    return mode === "dark" ? "dark" : "light";
  };

  // Круг режимов: из системного — на противоположную явную тему (чтобы клик
  // всегда менял картинку), затем вторая явная тема и возврат к системной.
  // При системной светлой: system → dark → light → system.
  // При системной тёмной:  system → light → dark → system.
  const nextThemeMode = (mode) => {
    if (mode === "system") return systemTheme.matches ? "light" : "dark";
    const first = systemTheme.matches ? "light" : "dark";
    return mode === first ? (systemTheme.matches ? "dark" : "light") : "system";
  };

  const themeNames = {
    system: "системная",
    dark: "тёмная",
    light: "светлая"
  };
  const themeNamesAccusative = {
    system: "системную",
    dark: "тёмную",
    light: "светлую"
  };

  const applyTheme = (mode) => {
    const safeMode = isThemeMode(mode) ? mode : "system";
    const resolved = resolveTheme(safeMode);
    const isDark = resolved === "dark";

    root.dataset.theme = resolved;
    root.dataset.themeMode = safeMode;

    if (metaThemeColor) {
      metaThemeColor.setAttribute("content", isDark ? "#0b0e14" : "#4f46e5");
    }

    if (themeToggle) {
      const next = nextThemeMode(safeMode);
      const currentLabel =
        safeMode === "system" ? `системная (${isDark ? "тёмная" : "светлая"})` : themeNames[safeMode];
      const label = `Тема: ${currentLabel}. Переключить на ${themeNamesAccusative[next]}`;

      themeToggle.setAttribute("aria-label", label);
      themeToggle.title = label;
    }
  };

  // theme.js уже выставил тему и режим до отрисовки — синхронизируем подпись и meta
  applyTheme(root.dataset.themeMode || "system");

  if (themeToggle) {
    themeToggle.addEventListener("click", () => {
      const mode = isThemeMode(root.dataset.themeMode) ? root.dataset.themeMode : "system";
      const next = nextThemeMode(mode);

      applyTheme(next);

      try {
        localStorage.setItem("theme", next);
      } catch (error) {
        // без localStorage выбор темы просто не запомнится между визитами
      }
    });
  }

  // Пока выбран системный режим, следим за настройкой системы
  const syncWithSystem = () => {
    if ((root.dataset.themeMode || "system") === "system") applyTheme("system");
  };

  if (typeof systemTheme.addEventListener === "function") {
    systemTheme.addEventListener("change", syncWithSystem);
  } else if (typeof systemTheme.addListener === "function") {
    systemTheme.addListener(syncWithSystem);
  }

  /* ---------- Кнопка «Наверх» ---------- */
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  if (document.body) {
    const toTopBtn = document.createElement("button");
    toTopBtn.type = "button";
    toTopBtn.className = "to-top";
    toTopBtn.hidden = true;
    toTopBtn.setAttribute("aria-label", "Наверх");
    toTopBtn.title = "Наверх";
    toTopBtn.innerHTML =
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" focusable="false" aria-hidden="true">' +
      '<path d="M12 19V5"></path><path d="M5 12l7-7 7 7"></path></svg>';
    document.body.appendChild(toTopBtn);

    const syncToTop = () => {
      toTopBtn.hidden = window.scrollY <= 480;
    };

    let topTicking = false;
    window.addEventListener(
      "scroll",
      () => {
        if (topTicking) return;
        topTicking = true;
        window.requestAnimationFrame(() => {
          topTicking = false;
          syncToTop();
        });
      },
      { passive: true }
    );
    syncToTop();

    toTopBtn.addEventListener("click", () => {
      window.scrollTo({
        top: 0,
        behavior: reduceMotion.matches ? "auto" : "smooth"
      });

      try {
        history.replaceState(null, "", window.location.pathname + window.location.search);
      } catch (error) {
        // на file:// история может быть недоступна — не критично
      }

      const logo = document.querySelector(".logo");
      if (logo) logo.focus({ preventScroll: true });
    });
  }

  /* ---------- Плавная прокрутка к якорям с учётом высоты липкой шапки ---------- */
  document.querySelectorAll('a[href^="#"]').forEach((link) => {
    link.addEventListener("click", (event) => {
      const id = link.getAttribute("href");
      if (!id || id === "#") return;

      const target = document.querySelector(id);
      if (!target) return;

      event.preventDefault();
      target.scrollIntoView({
        behavior: reduceMotion.matches ? "auto" : "smooth",
        block: "start"
      });

      // Обновляем адрес без прыжка страницы
      try {
        history.pushState(null, "", id);
      } catch (error) {
        // игнорируем: прокрутка уже произошла
      }
      target.setAttribute("tabindex", "-1");
      target.focus({ preventScroll: true });
    });
  });

  /* ---------- Подсветка активного раздела на главной (scroll-spy) ----------
     Наблюдаем секции через IntersectionObserver: активен раздел, пересекающий
     узкую полосу в верхней трети экрана. У верха страницы активна «Главная». */
  const spyLinks = [...document.querySelectorAll('.nav-menu__link[href^="#"]')]
    .map((link) => {
      const id = (link.getAttribute("href") || "").slice(1);
      return { link, id, el: id ? document.getElementById(id) : null };
    })
    .filter((item) => item.el);

  if (spyLinks.length && "IntersectionObserver" in window) {
    const homeLink = document.querySelector('.nav-menu__link[href="index.html"]');
    const visible = new Set();
    let lastActive = null;

    const setActive = (id) => {
      if (id === lastActive) return;
      lastActive = id;

      spyLinks.forEach(({ link, id: linkId }) => {
        if (id === linkId) {
          link.setAttribute("aria-current", "location");
        } else {
          link.removeAttribute("aria-current");
        }
      });

      if (homeLink) {
        if (id) {
          homeLink.removeAttribute("aria-current");
        } else {
          homeLink.setAttribute("aria-current", "page");
        }
      }
    };

    const atTop = () => window.scrollY <= 8;
    const atBottom = () =>
      window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;

    const applyActive = () => {
      if (atTop()) {
        setActive(null);
        return;
      }

      if (atBottom() && window.scrollY > 0) {
        setActive(spyLinks[spyLinks.length - 1].id);
        return;
      }

      const hit = spyLinks.find(({ id }) => visible.has(id));
      if (hit) setActive(hit.id);
    };

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            visible.add(entry.target.id);
          } else {
            visible.delete(entry.target.id);
          }
        });
        applyActive();
      },
      { rootMargin: "-35% 0px -60% 0px", threshold: 0 }
    );

    spyLinks.forEach(({ el }) => observer.observe(el));

    // Страховка для самого низа и самого верха страницы, где полоса может
    // оказаться вне секций (например, поверх подвала)
    let spyTicking = false;
    window.addEventListener(
      "scroll",
      () => {
        if (spyTicking) return;
        spyTicking = true;
        window.requestAnimationFrame(() => {
          spyTicking = false;
          applyActive();
        });
      },
      { passive: true }
    );

    applyActive();
  }

  /* ---------- PWA: офлайн-режим и установка на телефон ----------
     Регистрируем service worker только по http(s), чтобы file:// и тесты
     без сервера не писали ошибок в консоль. */
  if ("serviceWorker" in navigator && /^https?:$/.test(window.location.protocol)) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("sw.js").catch(() => {
        // без service worker сайт продолжает работать как обычно
      });
    });
  }
})();
