/* DevSite — форма «Оставить отзыв» на главной.
   Отзыв сразу появляется в сетке и сохраняется в localStorage этого браузера
   (без сервера). Текст выводится только через textContent — как обычный текст. */
(() => {
  "use strict";

  const form = document.querySelector("[data-review-form]");
  const grid = document.querySelector("[data-reviews-grid]");
  if (!form || !grid) return;

  const DS = window.DevSite;
  const REVIEWS_KEY = "devsite-reviews";
  const MAX_SAVED = 30;
  const MAX_NAME = 40;
  const MIN_TEXT = 20;
  const MAX_TEXT = 500;

  const nameInput = document.getElementById("review-name");
  const textInput = document.getElementById("review-text");
  const counter = form.querySelector("[data-review-counter]");
  const statusEl = form.querySelector("[data-review-status]");
  const radios = [...form.querySelectorAll('input[name="rating"]')];
  const nameError = document.getElementById("review-name-error");
  const ratingError = document.getElementById("review-rating-error");
  const textError = document.getElementById("review-text-error");

  if (!nameInput || !textInput || !radios.length) return;

  form.noValidate = true;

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

  const setRatingError = (message) => {
    if (ratingError) ratingError.textContent = message;
    radios.forEach((radio) => {
      if (message) {
        radio.setAttribute("aria-invalid", "true");
      } else {
        radio.removeAttribute("aria-invalid");
      }
    });
  };

  const updateCounter = () => {
    if (counter) counter.textContent = `${textInput.value.length} / ${MAX_TEXT}`;
  };

  const getRating = () => {
    const checked = radios.find((radio) => radio.checked);
    return checked ? Number(checked.value) : 0;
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

  const validateRating = () => {
    const rating = getRating();
    const message = rating ? "" : "Поставьте оценку от 1 до 5 звёзд.";

    setRatingError(message);
    return !message;
  };

  const validateText = () => {
    const value = textInput.value.trim();
    let message = "";

    if (!value) {
      message = "Напишите текст отзыва.";
    } else if (value.length < MIN_TEXT) {
      message = `Расскажите чуть подробнее — хотя бы ${MIN_TEXT} символов.`;
    } else if (value.length > MAX_TEXT) {
      message = `Отзыв слишком длинный — не больше ${MAX_TEXT} символов.`;
    }

    setInputError(textInput, textError, message);
    return !message;
  };

  /* ---------- Сохранённые отзывы ---------- */
  const sanitizeReview = (item) => {
    if (!item || typeof item !== "object") return null;

    const name = DS ? DS.normalizeName(item.name).slice(0, MAX_NAME) : "";
    const text = typeof item.text === "string" ? item.text.trim().slice(0, MAX_TEXT) : "";
    const rating = Number(item.rating);

    if (!name || !text || !Number.isFinite(rating) || rating < 1 || rating > 5) return null;

    // email авторизованного автора — чтобы кабинет мог посчитать его отзывы
    const email = typeof item.email === "string" ? item.email.trim().toLowerCase().slice(0, 120) : "";
    return { name, text, rating: Math.round(rating), email };
  };

  const readReviews = () => {
    try {
      const raw = localStorage.getItem(REVIEWS_KEY);
      if (!raw) return [];

      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];

      return parsed.map(sanitizeReview).filter(Boolean).slice(0, MAX_SAVED);
    } catch (error) {
      return [];
    }
  };

  const writeReviews = (list) => {
    try {
      localStorage.setItem(REVIEWS_KEY, JSON.stringify(list));
      return true;
    } catch (error) {
      return false;
    }
  };

  const getInitials = (name) => {
    if (DS && typeof DS.getInitials === "function") return DS.getInitials(name);

    return (
      name
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((part) => part.charAt(0).toUpperCase())
        .join("") || "?"
    );
  };

  const buildReviewCard = (review) => {
    const figure = document.createElement("figure");
    figure.className = "review review--new";

    const ratingEl = document.createElement("p");
    ratingEl.className = "review__rating";

    const stars = document.createElement("span");
    stars.setAttribute("aria-hidden", "true");
    stars.textContent = "★".repeat(review.rating) + "☆".repeat(5 - review.rating);

    const starsLabel = document.createElement("span");
    starsLabel.className = "visually-hidden";
    starsLabel.textContent = `Оценка ${review.rating} из 5`;

    ratingEl.append(stars, starsLabel);

    const quote = document.createElement("blockquote");
    quote.className = "review__text";
    quote.textContent = review.text;

    const author = document.createElement("figcaption");
    author.className = "review__author";

    const avatar = document.createElement("span");
    avatar.className = "review__avatar";
    avatar.setAttribute("aria-hidden", "true");
    avatar.textContent = getInitials(review.name);

    const meta = document.createElement("span");
    meta.className = "review__meta";

    const nameEl = document.createElement("span");
    nameEl.className = "review__name";
    nameEl.textContent = review.name;

    const roleEl = document.createElement("span");
    roleEl.className = "review__role";
    roleEl.textContent = "Участник сообщества";

    meta.append(nameEl, roleEl);
    author.append(avatar, meta);
    figure.append(ratingEl, quote, author);
    return figure;
  };

  // Сохранённые отзывы показываем первыми (новые — выше старых)
  const savedReviews = readReviews();
  if (savedReviews.length) {
    const fragment = document.createDocumentFragment();
    savedReviews.forEach((review) => fragment.appendChild(buildReviewCard(review)));
    grid.insertBefore(fragment, grid.firstChild);
  }

  /* ---------- Предзаполнение имени для вошедшего пользователя ---------- */
  const prefillName = () => {
    if (!DS) return;
    const user = DS.getUser();
    if (user && user.name) nameInput.value = user.name;
  };

  prefillName();

  /* ---------- События ---------- */
  nameInput.addEventListener("blur", () => {
    if (nameInput.value.trim() !== "" || nameInput.getAttribute("aria-invalid") === "true") {
      validateName();
    }
  });

  nameInput.addEventListener("input", () => {
    if (nameInput.getAttribute("aria-invalid") === "true") validateName();
    setStatus("", "");
  });

  textInput.addEventListener("blur", () => {
    if (textInput.value.trim() !== "" || textInput.getAttribute("aria-invalid") === "true") {
      validateText();
    }
  });

  textInput.addEventListener("input", () => {
    updateCounter();
    if (textInput.getAttribute("aria-invalid") === "true") validateText();
    setStatus("", "");
  });

  radios.forEach((radio) => {
    radio.addEventListener("change", () => {
      if (getRating()) setRatingError("");
    });
  });

  form.addEventListener("submit", (event) => {
    event.preventDefault();

    const invalid = [];

    if (!validateName()) invalid.push(nameInput);
    if (!validateRating()) invalid.push(radios[0]);
    if (!validateText()) invalid.push(textInput);

    if (invalid.length) {
      setStatus("Проверьте выделенные поля — в них есть ошибки.", "error");
      invalid[0].focus();
      return;
    }

    const author = DS ? DS.getUser() : null;
    const review = {
      name: nameInput.value.trim(),
      rating: getRating(),
      text: textInput.value.trim(),
      email: author ? author.email : ""
    };

    const list = [review, ...readReviews()].slice(0, MAX_SAVED);
    const saved = writeReviews(list);

    grid.insertBefore(buildReviewCard(review), grid.firstChild);

    form.reset();
    updateCounter();
    setInputError(nameInput, nameError, "");
    setInputError(textInput, textError, "");
    setRatingError("");
    prefillName();

    if (saved) {
      setStatus("Спасибо! Отзыв опубликован и сохранён в этом браузере — он уже в списке выше.", "success");
    } else {
      setStatus(
        "Отзыв опубликован на странице, но браузер не разрешил сохранить его — после перезагрузки он исчезнет.",
        "error"
      );
    }
  });

  updateCounter();
})();
