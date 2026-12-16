/* DevSite — личный кабинет (dashboard.html): профиль-обзор.
   Показывает приветствие с аватаром, статистику активности и сохранённые проекты.
   Редактирование имени, фото и демо-смена пароля живут на отдельной вкладке
   settings.html (settings.js). */
(() => {
  "use strict";

  const DS = window.DevSite;
  const guestSection = document.querySelector('[data-dashboard="guest"]');
  const accountSection = document.querySelector('[data-dashboard="account"]');

  if (!guestSection || !accountSection) return;

  if (!DS) {
    guestSection.hidden = false;
    return;
  }

  const SAVED_KEY = "devsite-saved-projects";
  const REVIEWS_KEY = "devsite-reviews";

  const avatars = [...document.querySelectorAll("[data-dashboard-avatar]")];
  const nameTargets = [...document.querySelectorAll("[data-dashboard-name]")];
  const emailTargets = [...document.querySelectorAll("[data-dashboard-email]")];

  /* ---------- Аватар в шапке кабинета ---------- */
  const renderAvatar = (user) => {
    const photo = user ? DS.getAvatar(user.email) : "";

    avatars.forEach((el) => {
      el.classList.toggle("is-photo", Boolean(photo));
      el.textContent = photo ? "" : user ? DS.getInitials(user.name) : "?";
      if (photo) {
        el.style.backgroundImage = `url("${photo}")`;
      } else {
        el.style.removeProperty("background-image");
      }
    });
  };

  /* ---------- Сохранённые проекты ---------- */
  const saveButtons = [...document.querySelectorAll("[data-save-project]")];
  const savedCount = document.querySelector("[data-saved-count]");
  const savedEmpty = document.querySelector("[data-saved-empty]");
  const projectIds = saveButtons.map((button) => button.dataset.saveProject);
  let savedMemory = {};

  const ownerKey = (user) => (user.email ? user.email.toLowerCase() : "local");

  const readSavedMap = () => {
    try {
      const raw = localStorage.getItem(SAVED_KEY);
      if (!raw) return {};

      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
    } catch (error) {
      return savedMemory;
    }
  };

  const writeSavedMap = (map) => {
    savedMemory = map;

    try {
      localStorage.setItem(SAVED_KEY, JSON.stringify(map));
      return true;
    } catch (error) {
      return false;
    }
  };

  const getSavedIds = (user) => {
    const list = readSavedMap()[ownerKey(user)];
    return Array.isArray(list) ? list.filter((id) => projectIds.includes(id)) : [];
  };

  const renderSaved = (user) => {
    if (!saveButtons.length) {
      updateStats(user);
      return;
    }

    const ids = getSavedIds(user);
    let count = 0;

    saveButtons.forEach((button) => {
      const id = button.dataset.saveProject;
      const saved = ids.includes(id);
      const card = button.closest(".saved-project");
      const label = button.querySelector("[data-save-label]");

      button.setAttribute("aria-pressed", String(saved));
      if (label) label.textContent = saved ? "Сохранено" : "Сохранить";
      if (card) card.classList.toggle("is-saved", saved);
      if (saved) count += 1;
    });

    if (savedCount) savedCount.textContent = `Сохранено: ${count} из ${saveButtons.length}`;
    if (savedEmpty) savedEmpty.hidden = count > 0;
    updateStats(user);
  };

  saveButtons.forEach((button) => {
    button.addEventListener("click", () => {
      const user = DS.getUser();
      if (!user) return;

      const id = button.dataset.saveProject;
      const key = ownerKey(user);
      const map = readSavedMap();
      const current = Array.isArray(map[key]) ? map[key].filter((item) => projectIds.includes(item)) : [];
      const next = current.includes(id) ? current.filter((item) => item !== id) : [...current, id];

      // храним в порядке карточек, чтобы список был предсказуемым
      map[key] = projectIds.filter((item) => next.includes(item));
      writeSavedMap(map);
      renderSaved(user);
    });
  });

  /* ---------- Статистика активности ---------- */
  const statTargets = {
    days: document.querySelector('[data-stat="days"]'),
    activeDays: document.querySelector('[data-stat="active-days"]'),
    saved: document.querySelector('[data-stat="saved"]'),
    reviews: document.querySelector('[data-stat="reviews"]')
  };
  const statHints = {
    days: document.querySelector('[data-stat-hint="days"]'),
    activeDays: document.querySelector('[data-stat-hint="active-days"]'),
    saved: document.querySelector('[data-stat-hint="saved"]'),
    reviews: document.querySelector('[data-stat-hint="reviews"]')
  };
  const statLast = document.querySelector("[data-stat-last]");
  const dateFormatter = new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "long", year: "numeric" });
  const shortDateFormatter = new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "long" });
  const dateTimeFormatter = new Intl.DateTimeFormat("ru-RU", {
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  });

  const parseDate = (value) => {
    if (typeof value !== "string" || !value) return null;
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
  };

  const plural = (count, one, few, many) => {
    const mod10 = count % 10;
    const mod100 = count % 100;
    if (mod10 === 1 && mod100 !== 11) return one;
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
    return many;
  };

  const readReviews = () => {
    try {
      const raw = localStorage.getItem(REVIEWS_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (error) {
      return [];
    }
  };

  // Свои отзывы: по email автора, а для старых записей без email — по имени
  const countUserReviews = (user) => {
    const email = ownerKey(user);
    const name = DS.normalizeName(user.name).toLowerCase();

    return readReviews().filter((item) => {
      if (!item || typeof item !== "object") return false;
      const itemEmail = typeof item.email === "string" ? item.email.trim().toLowerCase() : "";
      if (itemEmail) return itemEmail === email;
      return typeof item.name === "string" && DS.normalizeName(item.name).toLowerCase() === name;
    }).length;
  };

  function updateStats(user) {
    if (!user) return;

    const activity = DS.getActivity(user.email);
    const created = parseDate(activity.created);
    const lastSeen = parseDate(activity.lastSeen);
    const now = new Date();
    let daysWithUs = 1;

    if (created) {
      const start = new Date(created.getFullYear(), created.getMonth(), created.getDate());
      const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      daysWithUs = Math.max(1, Math.round((today - start) / 86400000) + 1);
    }

    const activeDays = Math.max(activity.days.length, 1);
    const savedTotal = getSavedIds(user).length;
    const reviewsTotal = countUserReviews(user);

    if (statTargets.days) statTargets.days.textContent = String(daysWithUs);
    if (statTargets.activeDays) statTargets.activeDays.textContent = String(activeDays);
    if (statTargets.saved) statTargets.saved.textContent = String(savedTotal);
    if (statTargets.reviews) statTargets.reviews.textContent = String(reviewsTotal);

    if (statHints.days) {
      if (!created) {
        statHints.days.textContent = "с сегодняшнего дня";
      } else if (created.getFullYear() === now.getFullYear()) {
        // В текущем году год не пишем — подсказка короче и не переносится
        statHints.days.textContent = `с ${shortDateFormatter.format(created)}`;
      } else {
        statHints.days.textContent = `с ${dateFormatter.format(created)}`;
      }
    }
    if (statHints.activeDays) {
      statHints.activeDays.textContent = `${activeDays} ${plural(activeDays, "день", "дня", "дней")} с заходом на сайт`;
    }
    if (statHints.saved) statHints.saved.textContent = `из ${projectIds.length}`;
    if (statHints.reviews) {
      statHints.reviews.textContent = reviewsTotal > 0 ? "на главной странице" : "пока ни одного";
    }
    if (statLast) {
      const parts = [];
      if (lastSeen) parts.push(`Последний визит: ${dateTimeFormatter.format(lastSeen)}`);
      if (activity.logins > 0) parts.push(`входов: ${activity.logins}`);
      statLast.textContent = parts.length ? parts.join(" · ") : "Последний визит: —";
    }
  }

  /* ---------- Отрисовка состояния сессии ---------- */
  const render = (user) => {
    const current = user === undefined ? DS.getUser() : user;

    guestSection.hidden = Boolean(current);
    accountSection.hidden = !current;

    if (!current) {
      renderAvatar(null);
      nameTargets.forEach((el) => {
        el.textContent = "";
      });
      return;
    }

    renderAvatar(current);
    nameTargets.forEach((el) => {
      el.textContent = current.name;
    });
    emailTargets.forEach((el) => {
      el.textContent = current.email || "—";
    });

    renderSaved(current);
  };

  // Изменения в соседней вкладке (отзыв, проект, фото, имя) — обновляем кабинет
  window.addEventListener("storage", (event) => {
    const keys = [
      "devsite-reviews",
      "devsite-saved-projects",
      "devsite-activity",
      "devsite-avatars",
      "devsite-user",
      "devsite-users"
    ];
    if (!event.key || keys.includes(event.key)) render(DS.getUser());
  });

  document.querySelectorAll("[data-dashboard-logout]").forEach((button) => {
    button.addEventListener("click", () => DS.clearUser());
  });

  DS.onChange(render);
  render(DS.getUser());
})();
