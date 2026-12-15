/* DevSite — демо-формы входа и регистрации.
   Данные не отправляются на сервер: имя и email хранятся в localStorage
   (или sessionStorage, если «Запомнить меня» не отмечено), пароль не сохраняется.
   Общее хранилище сессии и шапка живут в app.js (window.DevSite). */
(() => {
  "use strict";

  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  const LETTER_RE = /[A-Za-zА-Яа-яЁё]/;
  const DIGIT_RE = /\d/;

  const form = document.querySelector("[data-auth-form]");
  if (!form) return;

  // Дальше форму обрабатывает JS — отключаем нативные всплывашки,
  // чтобы показывать свои сообщения об ошибках по-русски.
  form.noValidate = true;

  const DS = window.DevSite;
  if (!DS) return;

  const mode = form.dataset.authForm; // "login" | "register"
  const statusEl = form.querySelector("[data-form-status]");
  const submitBtn = form.querySelector('button[type="submit"]');
  const field = (name) => form.elements.namedItem(name);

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

  const updateStrength = () => {
    const password = field("password");
    if (!strengthEl || !strengthLabel || !password) return;

    const value = password.value;

    if (!value) {
      strengthEl.dataset.score = "0";
      strengthLabel.textContent = defaultHint;
      return;
    }

    const score = DS.passwordScore(value);
    strengthEl.dataset.score = String(score);
    strengthLabel.textContent = DS.passwordLabels[score] || defaultHint;
  };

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
    const users = DS.getUsers();
    let name;

    if (mode === "register") {
      name = DS.normalizeName(field("name").value);
      DS.rememberName(email, name);
    } else {
      const saved = users[email];
      name = typeof saved === "string" && saved.trim() ? DS.normalizeName(saved) : DS.deriveName(email);
    }

    const remember = field("remember");
    const preferLocal = mode === "register" || Boolean(remember && remember.checked);

    if (!DS.saveUser({ name, email }, preferLocal)) {
      setStatus("Не удалось сохранить вход: браузер запретил хранилище. Разрешите localStorage и попробуйте снова.", "error");
      return;
    }

    setStatus(
      mode === "register"
        ? `Аккаунт создан. Добро пожаловать, ${name}! Открываем личный кабинет…`
        : `Вы вошли как ${name}. Открываем личный кабинет…`,
      "success"
    );

    if (submitBtn) submitBtn.disabled = true;

    window.setTimeout(() => {
      window.location.href = "dashboard.html";
    }, 900);
  });
})();
