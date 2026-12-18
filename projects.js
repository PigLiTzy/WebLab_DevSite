/* DevSite — проекты на главной: поиск, фильтр по направлению и сохранение
   в личный кабинет. Список сохранённых лежит в localStorage отдельно для
   каждого email и общий с dashboard.html (через window.DevSite). */
(() => {
  "use strict";

  const DS = window.DevSite;
  const grid = document.querySelector("[data-projects-grid]");
  const searchInput = document.querySelector("[data-project-search]");
  if (!grid || !searchInput) return;

  const cards = [...grid.querySelectorAll(".project-item")];
  const total = cards.length;
  if (!total) return;

  const chips = [...document.querySelectorAll("[data-project-direction]")];
  const countEl = document.querySelector("[data-projects-count]");
  const emptyEl = document.querySelector("[data-projects-empty]");
  const resetBtn = document.querySelector("[data-projects-reset]");
  const statusEl = document.querySelector("[data-projects-status]");
  const saveButtons = [...document.querySelectorAll("[data-save-project]")];

  // «ё» и «е» считаем одной буквой, регистр не важен
  const normalize = (value) => String(value || "").toLowerCase().replace(/ё/g, "е");
  const haystacks = new Map(
    cards.map((card) => [card, normalize(`${card.textContent} ${card.dataset.skills || ""}`)])
  );

  let activeDirection = "all";

  const setStatus = (message, kind) => {
    if (!statusEl) return;
    statusEl.textContent = message;
    statusEl.classList.toggle("is-error", kind === "error");
    statusEl.classList.toggle("is-success", kind === "success");
  };

  const showLoginPrompt = () => {
    if (!statusEl) return;
    statusEl.textContent = "";
    statusEl.classList.remove("is-success");
    statusEl.classList.add("is-error");
    statusEl.append("Чтобы сохранять проекты, ");
    const link = document.createElement("a");
    link.href = "login.html";
    link.textContent = "войдите в аккаунт";
    statusEl.append(link, " — это демо-режим без сервера.");
  };

  const syncChips = () => {
    chips.forEach((chip) => {
      chip.setAttribute("aria-pressed", String(chip.dataset.projectDirection === activeDirection));
    });
  };

  const apply = () => {
    const tokens = normalize(searchInput.value).split(/\s+/).filter(Boolean);
    let shown = 0;

    cards.forEach((card) => {
      const directionOk = activeDirection === "all" || card.dataset.direction === activeDirection;
      const haystack = haystacks.get(card) || "";
      const textOk = tokens.every((token) => haystack.indexOf(token) !== -1);
      const visible = directionOk && textOk;

      card.hidden = !visible;
      if (visible) shown += 1;
    });

    if (countEl) {
      countEl.textContent =
        shown === 0 ? "Ничего не найдено" : `Показано проектов: ${shown} из ${total}`;
    }

    if (emptyEl) emptyEl.hidden = shown !== 0;
  };

  chips.forEach((chip) => {
    chip.addEventListener("click", () => {
      activeDirection = chip.dataset.projectDirection || "all";
      syncChips();
      apply();
    });
  });

  searchInput.addEventListener("input", apply);
  searchInput.addEventListener("search", apply);

  searchInput.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && searchInput.value) {
      searchInput.value = "";
      apply();
    }
  });

  if (resetBtn) {
    resetBtn.addEventListener("click", () => {
      searchInput.value = "";
      activeDirection = "all";
      syncChips();
      apply();
      searchInput.focus();
    });
  }

  /* ---------- Сохранение проектов в кабинет ---------- */
  const renderSaved = () => {
    const user = DS ? DS.getUser() : null;
    const ids = user ? DS.getSavedProjects(user.email) : [];

    saveButtons.forEach((button) => {
      const saved = Boolean(user) && ids.includes(button.dataset.saveProject);
      const label = button.querySelector("[data-save-label]");

      button.setAttribute("aria-pressed", String(saved));
      if (label) label.textContent = saved ? "Сохранено" : "Сохранить";
      button.title = user
        ? saved
          ? "Убрать из сохранённых"
          : "Сохранить в личный кабинет"
        : "Войдите, чтобы сохранять проекты";
    });
  };

  saveButtons.forEach((button) => {
    button.addEventListener("click", () => {
      const user = DS ? DS.getUser() : null;

      if (!user) {
        showLoginPrompt();
        return;
      }

      const id = button.dataset.saveProject;
      const ids = DS.getSavedProjects(user.email);
      const saved = ids.includes(id);
      const next = saved ? ids.filter((item) => item !== id) : [...ids, id];
      const card = button.closest(".project-item");
      const titleEl = card ? card.querySelector(".project-item__title") : null;
      const title = titleEl ? titleEl.textContent.trim() : "Проект";

      if (!DS.setSavedProjects(user.email, next)) {
        setStatus("Не удалось сохранить: браузер запретил хранилище.", "error");
        return;
      }

      DS.logActivity(user.email, saved ? "unsave" : "save", title);
      renderSaved();
      setStatus(
        saved
          ? `Проект «${title}» убран из сохранённых.`
          : `Проект «${title}» сохранён — он уже в личном кабинете.`,
        "success"
      );
    });
  });

  window.addEventListener("storage", (event) => {
    if (!event.key || event.key === "devsite-saved-projects" || event.key === "devsite-user") {
      renderSaved();
    }
  });

  if (DS && typeof DS.onChange === "function") DS.onChange(renderSaved);

  syncChips();
  apply();
  renderSaved();
})();
