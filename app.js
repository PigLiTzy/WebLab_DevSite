/* DevSite — небольшие улучшения интерфейса.
   Меню работает и без JS (CSS-хак с чекбоксом),
   а этот файл добавляет только доступность и удобство. */
(() => {
  "use strict";

  const toggle = document.querySelector(".burger-toggle");
  const button = document.querySelector(".burger-btn");
  const panel = document.querySelector(".header__panel");

  if (toggle && button && panel) {
    const sync = () => {
      toggle.setAttribute("aria-expanded", String(toggle.checked));
      toggle.setAttribute("aria-label", toggle.checked ? "Закрыть меню" : "Открыть меню");
    };

    sync();
    toggle.addEventListener("change", sync);

    // Закрываем меню после перехода по ссылке
    panel.addEventListener("click", (event) => {
      if (event.target.closest("a") && toggle.checked) {
        toggle.checked = false;
        sync();
      }
    });

    // Esc закрывает меню и возвращает фокус на кнопку
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && toggle.checked) {
        toggle.checked = false;
        sync();
        toggle.focus();
      }
    });

    // Клик вне шапки закрывает меню
    document.addEventListener("click", (event) => {
      if (toggle.checked && !event.target.closest(".header")) {
        toggle.checked = false;
        sync();
      }
    });
  }

  // Плавная прокрутка к якорям с учётом высоты липкой шапки.
  // Если браузер не поддерживает smooth behavior — просто переходим.
  document.querySelectorAll('a[href^="#"]').forEach((link) => {
    link.addEventListener("click", (event) => {
      const id = link.getAttribute("href");
      if (!id || id === "#") return;

      const target = document.querySelector(id);
      if (!target) return;

      event.preventDefault();
      target.scrollIntoView({ behavior: "smooth", block: "start" });

      // Обновляем адрес без прыжка страницы
      history.pushState(null, "", id);
      target.setAttribute("tabindex", "-1");
      target.focus({ preventScroll: true });
    });
  });
})();
