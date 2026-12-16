/* DevSite — личный кабинет (dashboard.html).
   Работает поверх демо-сессии из app.js: редактирование имени, смена пароля
   (только проверка полей, пароль никуда не сохраняется) и сохранённые проекты. */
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

  const LETTER_RE = /[A-Za-zА-Яа-яЁё]/;
  const DIGIT_RE = /\d/;
  const SAVED_KEY = "devsite-saved-projects";
  const REVIEWS_KEY = "devsite-reviews";
  const AVATAR_SIZE = 192;
  const MAX_AVATAR_SOURCE = 5 * 1024 * 1024;
  const AVATAR_TYPES = ["image/png", "image/jpeg", "image/webp"];

  const avatars = [...document.querySelectorAll("[data-dashboard-avatar]")];
  const nameTargets = [...document.querySelectorAll("[data-dashboard-name]")];
  const emailTargets = [...document.querySelectorAll("[data-dashboard-email]")];
  const avatarInput = document.querySelector("[data-avatar-input]");
  const avatarPickButtons = [...document.querySelectorAll("[data-avatar-pick]")];
  const avatarRemoveBtn = document.querySelector("[data-avatar-remove]");
  const avatarStatus = document.querySelector("[data-avatar-status]");

  const setError = (input, message) => {
    const error = document.getElementById(input.id + "-error");

    if (error) error.textContent = message;

    if (message) {
      input.setAttribute("aria-invalid", "true");
    } else {
      input.removeAttribute("aria-invalid");
    }
  };

  const setStatus = (element, message, kind) => {
    if (!element) return;
    element.textContent = message;
    element.classList.toggle("is-error", kind === "error");
    element.classList.toggle("is-success", kind === "success");
  };

  /* ---------- Редактирование профиля ---------- */
  const profileForm = document.getElementById("profile-form");
  const profileName = document.getElementById("profile-name");
  const profileStatus = document.querySelector("[data-profile-status]");

  const validateProfileName = () => {
    const value = DS.normalizeName(profileName.value);
    let message = "";

    if (!value) {
      message = "Введите имя.";
    } else if (value.length < 2) {
      message = "Имя должно быть не короче 2 символов.";
    } else if (value.length > 60) {
      message = "Имя слишком длинное — не больше 60 символов.";
    }

    setError(profileName, message);
    return !message;
  };

  if (profileForm && profileName) {
    profileForm.noValidate = true;

    profileForm.addEventListener("submit", (event) => {
      event.preventDefault();

      if (!DS.getUser()) return;

      if (!validateProfileName()) {
        setStatus(profileStatus, "Проверьте выделенное поле — в нём есть ошибка.", "error");
        profileName.focus();
        return;
      }

      if (!DS.updateName(profileName.value)) {
        setStatus(profileStatus, "Не удалось сохранить имя: браузер запретил хранилище.", "error");
        return;
      }

      setStatus(profileStatus, "Имя сохранено — оно уже обновилось в шапке и в приветствии.", "success");
    });

    profileName.addEventListener("input", () => {
      if (profileName.getAttribute("aria-invalid") === "true") validateProfileName();
      setStatus(profileStatus, "", "");
    });

    profileName.addEventListener("blur", () => {
      if (profileName.value.trim() !== "" || profileName.getAttribute("aria-invalid") === "true") {
        validateProfileName();
      }
    });
  }

  /* ---------- Фото профиля ---------- */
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

    if (avatarRemoveBtn) avatarRemoveBtn.hidden = !photo;
  };

  // Читает файл, обрезает квадрат по центру и сжимает в JPEG 192×192,
  // чтобы фото занимало в localStorage считаные килобайты.
  const compressAvatar = (file) =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();

      reader.onerror = () => reject(new Error("read"));
      reader.onload = () => {
        const image = new Image();

        image.onerror = () => reject(new Error("decode"));
        image.onload = () => {
          const side = Math.min(image.naturalWidth, image.naturalHeight);
          const canvas = document.createElement("canvas");
          const context = side > 0 ? canvas.getContext("2d") : null;

          if (!context) {
            reject(new Error("canvas"));
            return;
          }

          const sx = (image.naturalWidth - side) / 2;
          const sy = (image.naturalHeight - side) / 2;

          canvas.width = AVATAR_SIZE;
          canvas.height = AVATAR_SIZE;
          // Белая подложка — чтобы прозрачный PNG не стал чёрным в JPEG
          context.fillStyle = "#ffffff";
          context.fillRect(0, 0, AVATAR_SIZE, AVATAR_SIZE);
          context.imageSmoothingQuality = "high";
          context.drawImage(image, sx, sy, side, side, 0, 0, AVATAR_SIZE, AVATAR_SIZE);

          try {
            resolve(canvas.toDataURL("image/jpeg", 0.85));
          } catch (error) {
            reject(new Error("encode"));
          }
        };
        image.src = String(reader.result);
      };
      reader.readAsDataURL(file);
    });

  avatarPickButtons.forEach((button) => {
    button.addEventListener("click", () => {
      if (!DS.getUser() || !avatarInput) return;
      setStatus(avatarStatus, "", "");
      avatarInput.click();
    });
  });

  if (avatarInput) {
    avatarInput.addEventListener("change", async () => {
      const file = avatarInput.files && avatarInput.files[0];
      avatarInput.value = "";
      const user = DS.getUser();
      if (!file || !user) return;

      if (!AVATAR_TYPES.includes(file.type)) {
        setStatus(avatarStatus, "Поддерживаются только JPG, PNG и WebP.", "error");
        return;
      }

      if (file.size > MAX_AVATAR_SOURCE) {
        setStatus(avatarStatus, "Файл слишком большой — максимум 5 МБ.", "error");
        return;
      }

      setStatus(avatarStatus, "Обрабатываем фото…", "");

      try {
        const dataUrl = await compressAvatar(file);
        const current = DS.getUser();
        if (!current) return;

        if (!DS.setAvatar(current.email, dataUrl)) {
          setStatus(avatarStatus, "Не удалось сохранить фото: браузер запретил хранилище.", "error");
          return;
        }

        renderAvatar(current);
        setStatus(avatarStatus, "Фото профиля обновлено — оно уже в шапке и в кабинете.", "success");
      } catch (error) {
        setStatus(avatarStatus, "Не удалось прочитать файл. Попробуйте другое изображение.", "error");
      }
    });
  }

  if (avatarRemoveBtn) {
    avatarRemoveBtn.addEventListener("click", () => {
      const user = DS.getUser();
      if (!user) return;

      if (!DS.removeAvatar(user.email)) {
        setStatus(avatarStatus, "Не удалось удалить фото: браузер запретил хранилище.", "error");
        return;
      }

      renderAvatar(user);
      setStatus(avatarStatus, "Фото удалено — снова показываем инициалы.", "success");
    });
  }

  /* ---------- Смена пароля (демо) ---------- */
  const passwordForm = document.getElementById("password-form");
  const pwCurrent = document.getElementById("password-current");
  const pwNew = document.getElementById("password-new");
  const pwConfirm = document.getElementById("password-confirm");
  const passwordStatus = document.querySelector("[data-password-status]");
  const strengthEl = passwordForm ? passwordForm.querySelector("[data-strength]") : null;
  const strengthLabel = passwordForm ? passwordForm.querySelector("[data-strength-label]") : null;
  const defaultStrengthHint = strengthLabel ? strengthLabel.textContent : "";
  const pwControls = [pwCurrent, pwNew, pwConfirm].filter(Boolean);

  const updateStrength = () => {
    if (!strengthEl || !strengthLabel || !pwNew) return;

    const value = pwNew.value;
    if (!value) {
      strengthEl.dataset.score = "0";
      strengthLabel.textContent = defaultStrengthHint;
      return;
    }

    const score = DS.passwordScore(value);
    strengthEl.dataset.score = String(score);
    strengthLabel.textContent = DS.passwordLabels[score] || defaultStrengthHint;
  };

  const validatePassword = (input) => {
    const value = input.value;
    let message = "";

    if (input.name === "current-password") {
      if (!value) {
        message = "Введите текущий пароль.";
      } else if (value.length < 8) {
        message = "Пароль должен быть не короче 8 символов.";
      }
    } else if (input.name === "new-password") {
      if (!value) {
        message = "Придумайте новый пароль.";
      } else if (value.length < 8) {
        message = "Пароль должен быть не короче 8 символов.";
      } else if (!(LETTER_RE.test(value) && DIGIT_RE.test(value))) {
        message = "Добавьте в пароль хотя бы одну букву и одну цифру.";
      } else if (pwCurrent && pwCurrent.value && value === pwCurrent.value) {
        message = "Новый пароль должен отличаться от текущего.";
      }
    } else if (input.name === "confirm-password") {
      if (!value) {
        message = "Повторите новый пароль.";
      } else if (value !== (pwNew ? pwNew.value : "")) {
        message = "Пароли не совпадают.";
      }
    }

    setError(input, message);
    return !message;
  };

  if (passwordForm && pwCurrent && pwNew && pwConfirm) {
    passwordForm.noValidate = true;

    pwControls.forEach((input) => {
      input.addEventListener("blur", () => {
        if (input.value !== "" || input.getAttribute("aria-invalid") === "true") {
          validatePassword(input);
        }
      });

      input.addEventListener("input", () => {
        if (input.getAttribute("aria-invalid") === "true") validatePassword(input);

        if (input === pwNew) {
          updateStrength();
          if (pwConfirm.getAttribute("aria-invalid") === "true") validatePassword(pwConfirm);
        }

        if (input === pwCurrent && pwNew.getAttribute("aria-invalid") === "true") {
          validatePassword(pwNew);
        }

        setStatus(passwordStatus, "", "");
      });
    });

    passwordForm.addEventListener("submit", (event) => {
      event.preventDefault();

      if (!DS.getUser()) return;

      const invalid = pwControls.filter((input) => !validatePassword(input));

      if (invalid.length) {
        setStatus(passwordStatus, "Проверьте выделенные поля — в них есть ошибки.", "error");
        invalid[0].focus();
        return;
      }

      // Пароль нигде не сохраняется: демо-форма только показывает сценарий
      passwordForm.reset();
      pwControls.forEach((input) => setError(input, ""));
      updateStrength();
      setStatus(
        passwordStatus,
        "Пароль обновлён (демо). Он нигде не сохраняется — при следующем входе подойдёт любой пароль от 8 символов.",
        "success"
      );
    });
  }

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
    if (!saveButtons.length) return;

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

  const updateStats = (user) => {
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
  };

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

    if (profileName) profileName.value = current.name;

    renderSaved(current);
  };

  // Изменения в соседней вкладке (отзыв, проект, фото) — обновляем кабинет
  window.addEventListener("storage", (event) => {
    const keys = ["devsite-reviews", "devsite-saved-projects", "devsite-activity", "devsite-avatars", "devsite-user"];
    if (!event.key || keys.includes(event.key)) render(DS.getUser());
  });

  document.querySelectorAll("[data-dashboard-logout]").forEach((button) => {
    button.addEventListener("click", () => DS.clearUser());
  });

  DS.onChange(render);
  render(DS.getUser());
})();
