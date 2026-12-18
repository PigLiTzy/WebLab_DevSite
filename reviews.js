/* DevSite — отзывы на главной: форма «Оставить отзыв» и управление своими
   отзывами (редактирование и удаление). Отзыв сразу появляется в сетке и
   сохраняется в localStorage этого браузера (без сервера). Текст выводится
   только через textContent — как обычный текст. */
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
  const submitBtn = form.querySelector("[data-review-submit]");
  const cancelBtn = form.querySelector("[data-review-cancel]");
  const radios = [...form.querySelectorAll('input[name="rating"]')];
  const nameError = document.getElementById("review-name-error");
  const ratingError = document.getElementById("review-rating-error");
  const textError = document.getElementById("review-text-error");

  if (!nameInput || !textInput || !radios.length) return;

  form.noValidate = true;

  const currentUser = () => (DS ? DS.getUser() : null);
  const makeId = () => `r-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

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

  const setRating = (value) => {
    radios.forEach((radio) => {
      radio.checked = Number(radio.value) === value;
    });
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

    // email авторизованного автора — чтобы кабинет считал отзывы, а автор мог их редактировать
    const email = typeof item.email === "string" ? item.email.trim().toLowerCase().slice(0, 120) : "";
    const id = typeof item.id === "string" && /^[a-z0-9-]{6,40}$/i.test(item.id) ? item.id : "";
    const createdAt =
      typeof item.createdAt === "string" && !Number.isNaN(Date.parse(item.createdAt))
        ? new Date(item.createdAt).toISOString()
        : "";

    return { id, createdAt, name, text, rating: Math.round(rating), email };
  };

  const writeReviews = (list) => {
    try {
      localStorage.setItem(REVIEWS_KEY, JSON.stringify(list));
      return true;
    } catch (error) {
      return false;
    }
  };

  const readReviews = () => {
    try {
      const raw = localStorage.getItem(REVIEWS_KEY);
      if (!raw) return [];

      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];

      let changed = false;
      const list = parsed
        .map((item) => {
          const review = sanitizeReview(item);
          if (!review) return null;
          if (!review.id) {
            review.id = makeId();
            changed = true;
          }
          if (!review.createdAt) {
            review.createdAt = new Date().toISOString();
            changed = true;
          }
          return review;
        })
        .filter(Boolean)
        .slice(0, MAX_SAVED);

      // Старым отзывам без id/даты дописываем их один раз, чтобы их можно было редактировать
      if (changed) writeReviews(list);
      return list;
    } catch (error) {
      return [];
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

  const isOwnReview = (review) => {
    const user = currentUser();
    if (!user || !user.email || !review || !review.email) return false;
    return review.email.trim().toLowerCase() === user.email.trim().toLowerCase();
  };

  const buildReviewCard = (review) => {
    const figure = document.createElement("figure");
    figure.className = "review review--new";
    figure.dataset.reviewId = review.id;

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
    roleEl.textContent = isOwnReview(review) ? "Ваш отзыв" : "Участник сообщества";

    meta.append(nameEl, roleEl);
    author.append(avatar, meta);
    figure.append(ratingEl, quote, author);

    if (isOwnReview(review)) {
      const actions = document.createElement("div");
      actions.className = "review__actions";

      const editBtn = document.createElement("button");
      editBtn.type = "button";
      editBtn.className = "chip review__action";
      editBtn.dataset.reviewEdit = review.id;
      editBtn.textContent = "Изменить";

      const deleteBtn = document.createElement("button");
      deleteBtn.type = "button";
      deleteBtn.className = "chip review__action review__action--danger";
      deleteBtn.dataset.reviewDelete = review.id;
      deleteBtn.textContent = "Удалить";

      actions.append(editBtn, deleteBtn);
      figure.append(actions);
    }

    return figure;
  };

  /* ---------- Список сохранённых отзывов ---------- */
  let savedReviews = readReviews();
  let editingId = "";

  const renderSavedReviews = () => {
    grid.querySelectorAll("[data-saved-review]").forEach((node) => node.remove());

    if (!savedReviews.length) return;

    const fragment = document.createDocumentFragment();
    savedReviews.forEach((review) => {
      const card = buildReviewCard(review);
      card.dataset.savedReview = review.id;
      fragment.appendChild(card);
    });
    // Сохранённые отзывы показываем первыми (новые — выше старых)
    grid.insertBefore(fragment, grid.firstChild);
  };

  renderSavedReviews();

  /* ---------- Предзаполнение имени для вошедшего пользователя ---------- */
  const prefillName = () => {
    const user = currentUser();
    if (user && user.name) nameInput.value = user.name;
  };

  prefillName();

  /* ---------- Режим редактирования ---------- */
  const exitEdit = () => {
    editingId = "";
    if (submitBtn) submitBtn.textContent = "Опубликовать отзыв";
    if (cancelBtn) cancelBtn.hidden = true;
  };

  const enterEdit = (review) => {
    editingId = review.id;
    nameInput.value = review.name;
    setRating(review.rating);
    textInput.value = review.text;
    updateCounter();
    setInputError(nameInput, nameError, "");
    setInputError(textInput, textError, "");
    setRatingError("");
    if (submitBtn) submitBtn.textContent = "Сохранить изменения";
    if (cancelBtn) cancelBtn.hidden = false;
    setStatus("Редактируете отзыв — измените текст или оценку и сохраните.", "");
    textInput.focus();
  };

  const cancelEdit = () => {
    exitEdit();
    form.reset();
    updateCounter();
    setInputError(nameInput, nameError, "");
    setInputError(textInput, textError, "");
    setRatingError("");
    prefillName();
    setStatus("Редактирование отменено.", "");
  };

  if (cancelBtn) cancelBtn.addEventListener("click", cancelEdit);

  // Кнопки «Изменить» и «Удалить» на карточках своих отзывов
  grid.addEventListener("click", (event) => {
    const editBtn = event.target.closest("[data-review-edit]");
    const deleteBtn = event.target.closest("[data-review-delete]");

    if (editBtn) {
      const review = savedReviews.find((item) => item.id === editBtn.dataset.reviewEdit);
      if (review && isOwnReview(review)) enterEdit(review);
      return;
    }

    if (deleteBtn) {
      const review = savedReviews.find((item) => item.id === deleteBtn.dataset.reviewDelete);
      if (!review || !isOwnReview(review)) return;

      const confirmed = window.confirm("Удалить отзыв? Это действие нельзя отменить.");
      if (!confirmed) return;

      savedReviews = savedReviews.filter((item) => item.id !== review.id);
      writeReviews(savedReviews);
      if (editingId === review.id) {
        exitEdit();
        form.reset();
        updateCounter();
        setInputError(nameInput, nameError, "");
        setInputError(textInput, textError, "");
        setRatingError("");
        prefillName();
      }
      renderSavedReviews();
      setStatus("Отзыв удалён — он больше не показывается в списке.", "success");
    }
  });

  /* ---------- События формы ---------- */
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

    const author = currentUser();
    const name = nameInput.value.trim();
    const rating = getRating();
    const text = textInput.value.trim();

    // Сохранение изменений в своём отзыве
    if (editingId) {
      const target = savedReviews.find((item) => item.id === editingId);
      if (target && isOwnReview(target)) {
        target.name = name;
        target.rating = rating;
        target.text = text;
        const updated = writeReviews(savedReviews);
        exitEdit();
        renderSavedReviews();
        form.reset();
        updateCounter();
        setInputError(nameInput, nameError, "");
        setInputError(textInput, textError, "");
        setRatingError("");
        prefillName();
        setStatus(
          updated
            ? "Отзыв обновлён — изменения сохранены в этом браузере."
            : "Отзыв обновлён на странице, но браузер не разрешил сохранить изменения.",
          updated ? "success" : "error"
        );
        return;
      }
      exitEdit();
    }

    const review = {
      id: makeId(),
      createdAt: new Date().toISOString(),
      name,
      rating,
      text,
      email: author ? author.email : ""
    };

    const list = [review, ...savedReviews].slice(0, MAX_SAVED);
    const saved = writeReviews(list);

    if (saved) {
      savedReviews = list;
      renderSavedReviews();
      if (author && author.email && DS) {
        const snippet = text.length > 60 ? `${text.slice(0, 60)}…` : text;
        DS.logActivity(author.email, "review", snippet);
      }
    } else {
      grid.insertBefore(buildReviewCard(review), grid.firstChild);
    }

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

  // После входа/выхода в соседней вкладке перерисовываем кнопки управления
  if (DS && typeof DS.onChange === "function") {
    DS.onChange(() => {
      if (editingId) {
        const target = savedReviews.find((item) => item.id === editingId);
        if (!target || !isOwnReview(target)) {
          exitEdit();
          form.reset();
          updateCounter();
          prefillName();
        }
      }
      renderSavedReviews();
    });
  }

  updateCounter();
})();
