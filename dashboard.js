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

  const avatars = [...document.querySelectorAll("[data-dashboard-avatar]")];
  const nameTargets = [...document.querySelectorAll("[data-dashboard-name]")];
  const emailTargets = [...document.querySelectorAll("[data-dashboard-email]")];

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

  /* ---------- Отрисовка состояния сессии ---------- */
  const render = (user) => {
    const current = user === undefined ? DS.getUser() : user;

    guestSection.hidden = Boolean(current);
    accountSection.hidden = !current;

    if (!current) {
      nameTargets.forEach((el) => {
        el.textContent = "";
      });
      return;
    }

    avatars.forEach((el) => {
      el.textContent = DS.getInitials(current.name);
    });
    nameTargets.forEach((el) => {
      el.textContent = current.name;
    });
    emailTargets.forEach((el) => {
      el.textContent = current.email || "—";
    });

    if (profileName) profileName.value = current.name;

    renderSaved(current);
  };

  document.querySelectorAll("[data-dashboard-logout]").forEach((button) => {
    button.addEventListener("click", () => DS.clearUser());
  });

  DS.onChange(render);
  render(DS.getUser());
})();
