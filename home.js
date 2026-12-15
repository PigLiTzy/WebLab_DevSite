/* DevSite — поиск и фильтр команды на главной.
   Поиск идёт по имени, роли, описанию и навыкам (data-skills), фильтр по ролям —
   кнопками-чипами. Без результатов показываем пустое состояние с кнопкой сброса. */
(() => {
  "use strict";

  const searchInput = document.querySelector("[data-team-search]");
  const grid = document.querySelector("[data-team-grid]");
  const chips = [...document.querySelectorAll("[data-team-role]")];
  const countEl = document.querySelector("[data-team-count]");
  const emptyEl = document.querySelector("[data-team-empty]");
  const resetBtn = document.querySelector("[data-team-reset]");

  if (!searchInput || !grid) return;

  const cards = [...grid.querySelectorAll(".profile-card")];
  const total = cards.length;
  if (!total) return;

  // Приводим к нижнему регистру и считаем «ё» и «е» одной буквой
  const normalize = (value) => String(value || "").toLowerCase().replace(/ё/g, "е");
  const haystacks = new Map(
    cards.map((card) => [card, normalize(`${card.textContent} ${card.dataset.skills || ""}`)])
  );

  let activeRole = "all";

  const syncChips = () => {
    chips.forEach((chip) => {
      chip.setAttribute("aria-pressed", String(chip.dataset.teamRole === activeRole));
    });
  };

  const apply = () => {
    const tokens = normalize(searchInput.value).split(/\s+/).filter(Boolean);
    let shown = 0;

    cards.forEach((card) => {
      const roleOk = activeRole === "all" || card.dataset.role === activeRole;
      const haystack = haystacks.get(card) || "";
      const textOk = tokens.every((token) => haystack.indexOf(token) !== -1);
      const visible = roleOk && textOk;

      card.hidden = !visible;
      if (visible) shown += 1;
    });

    if (countEl) {
      countEl.textContent =
        shown === 0 ? "Ничего не найдено" : `Показано участников: ${shown} из ${total}`;
    }

    if (emptyEl) emptyEl.hidden = shown !== 0;
  };

  chips.forEach((chip) => {
    chip.addEventListener("click", () => {
      activeRole = chip.dataset.teamRole || "all";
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
      activeRole = "all";
      syncChips();
      apply();
      searchInput.focus();
    });
  }

  syncChips();
  apply();
})();
