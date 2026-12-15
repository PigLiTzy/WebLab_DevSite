/* DevSite — демо-формы входа и регистрации.
   Данные не отправляются на сервер: имя и email хранятся в localStorage
   (или sessionStorage, если «Запомнить меня» не отмечено), пароль не сохраняется. */
(() => {
  "use strict";

  const USERS_KEY = "devsite-users";
  const SESSION_KEY = "devsite-user";
  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  const LETTER_RE = /[A-Za-zА-Яа-яЁё]/;
  const DIGIT_RE = /\d/;
  const SPECIAL_RE = /[^A-Za-zА-Яа-яЁё0-9]/;
  const UPPER_RE = /[A-ZА-ЯЁ]/;
  const LOWER_RE = /[a-zа-яё]/;

  const form = document.querySelector("[data-auth-form]");
  if (!form) return;

  // Дальше форму обрабатывает JS — отключаем нативные всплывашки,
  // чтобы показывать свои сообщения об ошибках по-русски.
  form.noValidate = true;

  const mode = form.dataset.authForm; // "login" | "register"
  const statusEl = form.querySelector("[data-form-status]");
  const submitBtn = form.querySelector('button[type="submit"]');
  const field = (name) => form.elements.namedItem(name);

  /* ---------- Безопасная работа с хранилищем ---------- */
  const getStore = (kind) => {
    try {
      return kind === "local" ? window.localStorage : window.sessionStorage;
    } catch (error) {
      return null;
    }
  };

  const readRaw = (store, key) => {
    if (!store) return null;
    try {
      return store.getItem(key);
    } catch (error) {
      return null;
    }
  };

  const writeRaw = (store, key, value) => {
    if (!store) return false;
    try {
      store.setItem(key, value);
      return true;
    } catch (error) {
      return false;
    }
  };

  const removeRaw = (store, key) => {
    if (!store) return;
    try {
      store.removeItem(key);
    } catch (error) {
      // игнорируем: без хранилища сессия просто не сохранится
    }
  };

  const readUsers = () => {
    const raw = readRaw(getStore("local"), USERS_KEY);
    if (!raw) return {};

    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
    } catch (error) {
      return {};
    }
  };

  // Сохраняем сессию: «Запомнить меня» → localStorage, иначе sessionStorage.
  // Если выбранное хранилище недоступно, пробуем второе.
  const writeSession = (user, preferLocal) => {
    const raw = JSON.stringify(user);
    const order = preferLocal ? ["local", "session"] : ["session", "local"];

    for (const kind of order) {
      const store = getStore(kind);

      if (store && writeRaw(store, SESSION_KEY, raw)) {
        removeRaw(getStore(kind === "local" ? "session" : "local"), SESSION_KEY);
        return true;
      }
    }

    return false;
  };

  /* ---------- Валидация полей ---------- */
  const controls = [...form.querySelectorAll(".field__input, .checkbox__input")];

  const setFieldError = (input, message) => {
    const error = document.getElementById(input.id + "-error");

    if (error) error.textContent = message;

    if (message) {
      input.setAttribute("aria-invalid", "true");
    } else {
      input.removeAttribute("aria-invalid");
    }
  };

  const validate = (input) => {
    // Пароли не обрезаем: пробелы в начале и конце — часть пароля
    const isPassword = input.name === "password" || input.name === "confirm";
    const value = isPassword ? input.value : input.value.trim();
    const name = input.name;
    let message = "";

    if (name === "name") {
      if (!value) {
        message = "Введите имя.";
      } else if (value.length < 2) {
        message = "Имя должно быть не короче 2 символов.";
      }
    } else if (name === "email") {
      if (!value) {
        message = "Введите email.";
      } else if (!EMAIL_RE.test(value)) {
        message = "Похоже, в email опечатка. Пример: name@example.com";
      }
    } else if (name === "password") {
      if (!value) {
        message = mode === "register" ? "Придумайте пароль." : "Введите пароль.";
      } else if (value.length < 8) {
        message = "Пароль должен быть не короче 8 символов.";
      } else if (mode === "register" && !(LETTER_RE.test(value) && DIGIT_RE.test(value))) {
        message = "Добавьте в пароль хотя бы одну букву и одну цифру.";
      }
    } else if (name === "confirm") {
      const password = field("password");
      const source = password ? password.value : "";

      if (!value) {
        message = "Повторите пароль.";
      } else if (value !== source) {
        message = "Пароли не совпадают.";
      }
    } else if (name === "agree") {
      if (!input.checked) {
        message = "Нужно согласие на обработку данных.";
      }
    }

    setFieldError(input, message);
    return !message;
  };

  /* ---------- Индикатор надёжности пароля ---------- */
  const strengthEl = form.querySelector("[data-strength]");
  const strengthLabel = form.querySelector("[data-strength-label]");
  const defaultHint = strengthLabel ? strengthLabel.textContent : "";
  const strengthText = {
    0: defaultHint,
    1: "Очень простой пароль",
    2: "Пока ненадёжный пароль",
    3: "Хороший пароль",
    4: "Надёжный пароль"
  };

  const updateStrength = () => {
    const password = field("password");
    if (!strengthEl || !strengthLabel || !password) return;

    const value = password.value;

    if (!value) {
      strengthEl.dataset.score = "0";
      strengthLabel.textContent = defaultHint;
      return;
    }

    let score = 0;
    if (value.length >= 8) score += 1;
    if (LETTER_RE.test(value) && DIGIT_RE.test(value)) score += 1;
    if (value.length >= 12 || SPECIAL_RE.test(value)) score += 1;
    if (UPPER_RE.test(value) && LOWER_RE.test(value)) score += 1;

    strengthEl.dataset.score = String(score);
    strengthLabel.textContent = strengthText[score] || defaultHint;
  };

  /* ---------- Показ/скрытие пароля ---------- */
  form.querySelectorAll("[data-toggle-password]").forEach((button) => {
    const control = button.closest(".field__control");
    const input = control ? control.querySelector("input") : null;
    if (!input) return;

    button.addEventListener("click", () => {
      const show = input.type === "password";

      input.type = show ? "text" : "password";
      button.setAttribute("aria-pressed", String(show));
      button.setAttribute("aria-label", show ? "Скрыть пароль" : "Показать пароль");
    });
  });

  /* ---------- События полей ---------- */
  controls.forEach((input) => {
    input.addEventListener("blur", () => {
      // Не ругаемся на пустое нетронутое поле — проверяем только после ввода или ошибки
      if (input.value.trim() !== "" || input.checked || input.getAttribute("aria-invalid") === "true") {
        validate(input);
      }
    });

    input.addEventListener("input", () => {
      if (input.getAttribute("aria-invalid") === "true") validate(input);

      if (input.name === "password" && mode === "register") updateStrength();

      // Если пароль изменили после ошибки в «Повторите пароль» — перепроверим совпадение
      if (input.name === "password") {
        const confirm = field("confirm");
        if (confirm && confirm.getAttribute("aria-invalid") === "true") validate(confirm);
      }
    });

    if (input.type === "checkbox") {
      input.addEventListener("change", () => {
        if (input.getAttribute("aria-invalid") === "true") validate(input);
      });
    }
  });

  /* ---------- Отправка ---------- */
  const setStatus = (message, kind) => {
    if (!statusEl) return;
    statusEl.textContent = message;
    statusEl.classList.toggle("is-error", kind === "error");
    statusEl.classList.toggle("is-success", kind === "success");
  };

  // Для входа без регистрации: alex.petrov@example.com → «Alex Petrov»
  const deriveName = (email) => {
    const local = email.split("@")[0] || "";

    return (
      local
        .split(/[._-]+/)
        .filter(Boolean)
        .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
        .join(" ") || "Участник"
    );
  };

  form.addEventListener("submit", (event) => {
    event.preventDefault();

    const invalid = controls.filter((input) => !validate(input));

    if (invalid.length) {
      setStatus("Проверьте выделенные поля — в них есть ошибки.", "error");
      invalid[0].focus();
      return;
    }

    const emailInput = field("email");
    const email = emailInput.value.trim().toLowerCase();
    const users = readUsers();
    let name;

    if (mode === "register") {
      name = field("name").value.trim().replace(/\s+/g, " ");
      const localStore = getStore("local");
      if (localStore) {
        writeRaw(localStore, USERS_KEY, JSON.stringify({ ...users, [email]: name }));
      }
    } else {
      name = typeof users[email] === "string" && users[email].trim() ? users[email].trim() : deriveName(email);
    }

    const remember = field("remember");
    const preferLocal = mode === "register" || Boolean(remember && remember.checked);

    if (!writeSession({ name, email }, preferLocal)) {
      setStatus("Не удалось сохранить вход: браузер запретил хранилище. Разрешите localStorage и попробуйте снова.", "error");
      return;
    }

    setStatus(
      mode === "register"
        ? `Аккаунт создан. Добро пожаловать, ${name}! Открываем главную…`
        : `Вы вошли как ${name}. Открываем главную…`,
      "success"
    );

    if (submitBtn) submitBtn.disabled = true;

    window.setTimeout(() => {
      window.location.href = "index.html";
    }, 900);
  });
})();
