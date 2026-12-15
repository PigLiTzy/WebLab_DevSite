/* Тема применяется до первой отрисовки, чтобы не было вспышки светлой темы.
   Режимы: «system» (по умолчанию, как в системе), «light» и «dark».
   Выбор хранится в localStorage; data-theme — уже вычисленная тема. */
(() => {
  const root = document.documentElement;
  const media = window.matchMedia("(prefers-color-scheme: dark)");
  let saved = null;

  try {
    saved = localStorage.getItem("theme");
  } catch (error) {
    // localStorage может быть запрещён (приватный режим) — остаёмся на системной теме
  }

  const mode = saved === "light" || saved === "dark" || saved === "system" ? saved : "system";
  const dark = mode === "system" ? media.matches : mode === "dark";

  root.dataset.themeMode = mode;
  root.dataset.theme = dark ? "dark" : "light";
})();
