/* Тема применяется до первой отрисовки, чтобы не было вспышки светлой темы.
   Выбор хранится в localStorage; при первом визите берётся системный. */
(() => {
  const root = document.documentElement;
  let saved = null;

  try {
    saved = localStorage.getItem("theme");
  } catch (error) {
    // localStorage может быть запрещён (приватный режим) — остаёмся на системной теме
  }

  const dark = saved
    ? saved === "dark"
    : window.matchMedia("(prefers-color-scheme: dark)").matches;

  root.dataset.theme = dark ? "dark" : "light";
})();
