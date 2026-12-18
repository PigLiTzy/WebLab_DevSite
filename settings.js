/* DevSite — настройки профиля (settings.html): отдельная вкладка кабинета.
   Редактирование имени, загрузка/удаление фото (сжатие в квадрат 192×192 JPEG)
   и демо-смена пароля (только проверка полей, пароль никуда не сохраняется). */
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

  /* ---------- Редактирование имени ---------- */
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

      setStatus(profileStatus, "Имя сохранено — оно уже обновилось в шапке, в профиле и в приветствии.", "success");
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
        setStatus(avatarStatus, "Фото профиля обновлено — оно уже в шапке, в профиле и в настройках.", "success");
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

  /* ---------- Экспорт данных и удаление аккаунта ---------- */
  const exportBtn = document.querySelector("[data-export-data]");
  const deleteBtn = document.querySelector("[data-delete-account]");
  const dataStatus = document.querySelector("[data-data-status]");

  const readReviewsFor = (email) => {
    const key = String(email || "").toLowerCase();
    try {
      const raw = localStorage.getItem("devsite-reviews");
      const list = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(list)) return [];
      return list.filter(
        (item) => item && typeof item.email === "string" && item.email.trim().toLowerCase() === key
      );
    } catch (error) {
      return [];
    }
  };

  if (exportBtn) {
    exportBtn.addEventListener("click", () => {
      const user = DS.getUser();
      if (!user) return;

      const payload = {
        exportedAt: new Date().toISOString(),
        profile: {
          name: user.name,
          email: user.email
        },
        avatar: DS.getAvatar(user.email) || null,
        activity: DS.getActivity(user.email),
        savedProjects: DS.getSavedProjects(user.email),
        reviews: readReviewsFor(user.email)
      };

      try {
        const blob = new Blob([JSON.stringify(payload, null, 2)], {
          type: "application/json;charset=utf-8"
        });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        const safeEmail = (user.email || "devsite").toLowerCase().replace(/[^a-z0-9._-]+/g, "-");
        link.href = url;
        link.download = `devsite-${safeEmail}.json`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        URL.revokeObjectURL(url);
        setStatus(dataStatus, "Файл с данными сформирован — проверьте загрузки браузера.", "success");
      } catch (error) {
        setStatus(dataStatus, "Не удалось сформировать файл с данными.", "error");
      }
    });
  }

  if (deleteBtn) {
    deleteBtn.addEventListener("click", () => {
      const user = DS.getUser();
      if (!user) return;

      const confirmed = window.confirm(
        "Удалить аккаунт? Фото, статистика, сохранённые проекты и ваши отзывы будут удалены из этого браузера без возможности восстановления."
      );
      if (!confirmed) return;

      if (!DS.removeUserData(user.email)) {
        setStatus(dataStatus, "Не удалось удалить данные: браузер запретил хранилище.", "error");
        return;
      }

      setStatus(dataStatus, "Аккаунт удалён. Вы вышли из профиля.", "success");
      window.location.href = "index.html";
    });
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
      emailTargets.forEach((el) => {
        el.textContent = "—";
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
  };

  // Изменения в соседней вкладке (например, имя или фото в другом окне) — обновляем настройки
  window.addEventListener("storage", (event) => {
    const keys = ["devsite-user", "devsite-users", "devsite-avatars"];
    if (!event.key || keys.includes(event.key)) render(DS.getUser());
  });

  DS.onChange(render);
  render(DS.getUser());
})();
