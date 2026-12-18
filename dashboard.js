/* DevSite — личный кабинет (dashboard.html): профиль-обзор.
   Показывает приветствие с аватаром, статистику активности, график за неделю,
   ленту последних действий и сохранённые проекты. Редактирование имени, фото
   и демо-смена пароля живут на отдельной вкладке settings.html (settings.js). */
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

  const ownerKey = (user) => (user.email ? user.email.toLowerCase() : "local");

  const getSavedIds = (user) =>
    DS.getSavedProjects(user.email).filter((id) => projectIds.includes(id));

  const renderSaved = (user) => {
    if (!saveButtons.length) {
      updateStats(user);
      renderActivity(user);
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
    renderActivity(user);
  };

  saveButtons.forEach((button) => {
    button.addEventListener("click", () => {
      const user = DS.getUser();
      if (!user) return;

      const id = button.dataset.saveProject;
      const current = getSavedIds(user);
      const saved = current.includes(id);
      const next = saved ? current.filter((item) => item !== id) : [...current, id];
      // храним в порядке карточек, чтобы список был предсказуемым
      const ordered = projectIds.filter((item) => next.includes(item));
      const card = button.closest(".saved-project");
      const titleEl = card ? card.querySelector(".saved-project__title") : null;
      const title = titleEl ? titleEl.textContent.trim() : "Проект";

      if (!DS.setSavedProjects(user.email, ordered)) return;

      DS.logActivity(user.email, saved ? "unsave" : "save", title);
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
  const weekdayFormatter = new Intl.DateTimeFormat("ru-RU", { weekday: "short" });
  const feedTimeFormatter = new Intl.DateTimeFormat("ru-RU", {
    day: "numeric",
    month: "short",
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

  /* ---------- Активность за неделю и лента последних действий ---------- */
  const weekChart = document.querySelector("[data-week-chart]");
  const activityFeed = document.querySelector("[data-activity-feed]");
  const activityEmpty = document.querySelector("[data-activity-empty]");

  const EVENT_LABELS = {
    register: () => "Регистрация на сайте",
    login: () => "Вход в аккаунт",
    visit: () => "Заход на сайт",
    profile: (meta) => (meta ? `Обновлено имя профиля: ${meta}` : "Обновлено имя профиля"),
    avatar: (meta) => meta || "Обновлено фото профиля",
    save: (meta) => (meta ? `Сохранён проект «${meta}»` : "Сохранён проект"),
    unsave: (meta) => (meta ? `Убран из сохранённых проект «${meta}»` : "Проект убран из сохранённых"),
    review: (meta) => (meta ? `Опубликован отзыв: «${meta}»` : "Опубликован отзыв")
  };

  const renderWeek = (activity) => {
    if (!weekChart) return;

    weekChart.textContent = "";
    const now = new Date();

    for (let offset = 6; offset >= 0; offset -= 1) {
      const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() - offset);
      const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(
        date.getDate()
      ).padStart(2, "0")}`;
      const active = activity.days.includes(key);

      const item = document.createElement("li");
      item.className = "week-chart__item";
      item.dataset.active = String(active);
      if (offset === 0) item.dataset.today = "true";

      const bar = document.createElement("span");
      bar.className = "week-chart__bar";
      bar.setAttribute("aria-hidden", "true");

      const label = document.createElement("span");
      label.className = "week-chart__label";
      label.setAttribute("aria-hidden", "true");
      label.textContent = offset === 0 ? "сегодня" : weekdayFormatter.format(date).replace(".", "");

      const sr = document.createElement("span");
      sr.className = "visually-hidden";
      sr.textContent = `${dateFormatter.format(date)} — ${active ? "был заход" : "заходов не было"}`;

      item.append(bar, label, sr);
      weekChart.appendChild(item);
    }
  };

  const renderFeed = (activity) => {
    if (!activityFeed) return;

    activityFeed.textContent = "";
    const events = [...activity.events].reverse().slice(0, 8);

    events.forEach((event) => {
      const label = EVENT_LABELS[event.type];
      const time = parseDate(event.ts);

      const item = document.createElement("li");
      item.className = "activity-feed__item";
      item.dataset.eventType = event.type;

      const dot = document.createElement("span");
      dot.className = "activity-feed__dot";
      dot.setAttribute("aria-hidden", "true");

      const body = document.createElement("div");
      body.className = "activity-feed__body";

      const text = document.createElement("p");
      text.className = "activity-feed__text";
      text.textContent = label ? label(event.meta) : "Действие в аккаунте";

      const timeEl = document.createElement("p");
      timeEl.className = "activity-feed__time";
      timeEl.textContent = time ? feedTimeFormatter.format(time) : "";

      body.append(text, timeEl);
      item.append(dot, body);
      activityFeed.appendChild(item);
    });

    activityFeed.hidden = events.length === 0;
    if (activityEmpty) activityEmpty.hidden = events.length > 0;
  };

  function renderActivity(user) {
    if (!user) {
      if (weekChart) weekChart.textContent = "";
      if (activityFeed) activityFeed.textContent = "";
      if (activityEmpty) activityEmpty.hidden = true;
      return;
    }

    const activity = DS.getActivity(user.email);
    renderWeek(activity);
    renderFeed(activity);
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
      renderActivity(null);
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
