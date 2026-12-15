/* DevSite — форма обратной связи в блоке «Контакты» на главной.
   Сайт статический, поэтому отправка идёт через mailto: — открывается почтовый
   клиент с уже заполненным письмом на hello@devsite.example. */
(() => {
  "use strict";

  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  const CONTACT_EMAIL = "hello@devsite.example";
  const MAX_NAME = 40;
  const MIN_TEXT = 10;
  const MAX_TEXT = 1000;

  const form = document.querySelector("[data-feedback-form]");
  if (!form) return;

  form.noValidate = true;

  const DS = window.DevSite;
  const nameInput = document.getElementById("feedback-name");
  const emailInput = document.getElementById("feedback-email");
  const textInput = document.getElementById("feedback-message");
  const counter = form.querySelector("[data-feedback-counter]");
  const statusEl = form.querySelector("[data-feedback-status]");
  const fallbackEl = form.querySelector("[data-feedback-fallback]");
  const fallbackLink = form.querySelector("[data-feedback-link]");
  const nameError = document.getElementById("feedback-name-error");
  const emailError = document.getElementById("feedback-email-error");
  const textError = document.getElementById("feedback-message-error");

  if (!nameInput || !emailInput || !textInput) return;

  const setStatus = (message, kind) => {
    if (!statusEl) return;
    statusEl.textContent = message;
    statusEl.classList.toggle("is-error", kind === "error");
    statusEl.classList.toggle("is-success", kind === "success");
  };

  const setInputError = (input, errorEl, message) => {
    if (errorEl) errorEl.textContent = message;
    if (message) {
      input.setAttribute("aria-invalid", "true");
    } else {
      input.removeAttribute("aria-invalid");
    }
  };

  const updateCounter = () => {
    if (counter) counter.textContent = `${textInput.value.length} / ${MAX_TEXT}`;
  };

  const hideFallback = () => {
    if (fallbackEl) fallbackEl.hidden = true;
  };

  const validateName = () => {
    const value = nameInput.value.trim();
    let message = "";

    if (!value) {
      message = "Введите имя.";
    } else if (value.length < 2) {
      message = "Имя должно быть не короче 2 символов.";
    } else if (value.length > MAX_NAME) {
      message = `Имя слишком длинное — не больше ${MAX_NAME} символов.`;
    }

    setInputError(nameInput, nameError, message);
    return !message;
  };

  const validateEmail = () => {
    const value = emailInput.value.trim();
    let message = "";

    if (!value) {
      message = "Введите email.";
    } else if (!EMAIL_RE.test(value)) {
      message = "Похоже, в email опечатка. Пример: name@example.com";
    }

    setInputError(emailInput, emailError, message);
    return !message;
  };

  const validateText = () => {
    const value = textInput.value.trim();
    let message = "";

    if (!value) {
      message = "Напишите сообщение.";
    } else if (value.length < MIN_TEXT) {
      message = `Сообщение слишком короткое — хотя бы ${MIN_TEXT} символов.`;
    } else if (value.length > MAX_TEXT) {
      message = `Сообщение слишком длинное — не больше ${MAX_TEXT} символов.`;
    }

    setInputError(textInput, textError, message);
    return !message;
  };

  const fields = [
    { input: nameInput, validate: validateName },
    { input: emailInput, validate: validateEmail },
    { input: textInput, validate: validateText }
  ];

  fields.forEach(({ input, validate }) => {
    input.addEventListener("blur", () => {
      if (input.value.trim() !== "" || input.getAttribute("aria-invalid") === "true") validate();
    });

    input.addEventListener("input", () => {
      if (input === textInput) updateCounter();
      if (input.getAttribute("aria-invalid") === "true") validate();
      setStatus("", "");
      hideFallback();
      if (fallbackLink) fallbackLink.setAttribute("href", `mailto:${CONTACT_EMAIL}`);
    });
  });

  // Подставляем имя и email, если пользователь вошёл в демо-аккаунт
  if (DS) {
    const user = DS.getUser();
    if (user) {
      if (user.name) nameInput.value = user.name;
      if (user.email) emailInput.value = user.email;
    }
  }

  form.addEventListener("submit", (event) => {
    event.preventDefault();

    const invalid = fields.filter(({ validate }) => !validate()).map(({ input }) => input);

    if (invalid.length) {
      hideFallback();
      setStatus("Проверьте выделенные поля — в них есть ошибки.", "error");
      invalid[0].focus();
      return;
    }

    const name = nameInput.value.trim();
    const email = emailInput.value.trim();
    const message = textInput.value.trim();
    const subject = `Сообщение с сайта DevSite — ${name}`;
    const body = `Имя: ${name}\nEmail: ${email}\n\n${message}`;
    const mailto = `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

    setStatus("Письмо готово — открываем почтовый клиент…", "success");

    if (fallbackLink && fallbackEl) {
      fallbackLink.setAttribute("href", mailto);
      fallbackEl.hidden = false;
      // Открываем письмо через ссылку: если почтовый клиент не настроен,
      // пользователь увидит запасную ссылку и сможет скопировать адрес
      fallbackLink.click();
    } else {
      window.location.href = mailto;
    }
  });

  updateCounter();
})();
