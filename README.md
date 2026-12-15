# DevSite — сайт команды

Учебный проект по вёрстке: адаптивная навигация на Flexbox, сетка карточек на CSS Grid,
страницы профилей участников и аккуратная доступная разметка. Без фреймворков и сборки —
чистые HTML, CSS и немного прогрессивного JS.

## Страницы

| Файл | Что внутри |
| --- | --- |
| `index.html` | Главная: команда (Grid), секция проектов, контакты в подвале |
| `profile-alex.html` | Профиль Алекса Джонсона — Product Designer |
| `profile-maria.html` | Профиль Марии Сидоровой — Frontend Engineer |
| `profile-ivan.html` | Профиль Ивана Петрова — QA Engineer |
| `404.html` | Страница ошибки для GitHub Pages |

## Структура

```
.
├── index.html
├── profile-*.html
├── 404.html
├── style.css          # дизайн-токены, компоненты, адаптив, тёмная тема
├── theme.js           # выбор темы до первой отрисовки (localStorage)
├── app.js             # доступность бургер-меню, тема, плавная прокрутка к якорям
├── favicon.svg
├── .htmlvalidate.json # конфиг html-validate
└── .github/workflows/validate-html.yml
```

## Как посмотреть локально

Достаточно открыть `index.html` в браузере. Если нужен сервер (например, для проверки 404):

```bash
python -m http.server 8000
# затем http://localhost:8000
```

## Что реализовано

- **Flexbox** — шапка, списки, футер; **CSS Grid** — карточки команды и проектов
  (`repeat(auto-fill, minmax(min(100%, 17rem), 1fr))` — без медиазапросов).
- **Бургер-меню без JS** — хак с чекбоксом и `:checked`; `app.js` только добавляет
  `aria-expanded`, закрытие по Esc/клику вне меню и после перехода по ссылке.
- **Дизайн-токены** в `:root` — цвета, радиусы, тени, отступы.
- **Тёмная тема** автоматически по `prefers-color-scheme` + кнопка в шапке;
  выбор сохраняется в `localStorage`, а `theme.js` применяет его до отрисовки,
  чтобы не было вспышки светлой темы. Без JS работает системная тема.
- **Доступность**: skip-link, `aria-current`, `aria-controls`, видимый `:focus-visible`,
  декоративные аватары помечены `aria-hidden`, поддержка `prefers-reduced-motion`.
- **Адаптив**: 3 → 2 → 1 колонка, мобильная панель меню до 860px.
- **Метаданные**: `description`, Open Graph, `theme-color`, SVG-favicon.
- **Валидация HTML** в CI при каждом push и Pull Request.

## Проверка

```bash
npx --yes html-validate@9 "*.html"
```

## Публикация

1. Settings → Pages → Source: **Deploy from a branch**, ветка `main`, папка `/ (root)`.
2. Сайт будет доступен по адресу `https://piglitzy.github.io/WebLab_DevSite/`,
   а `404.html` подхватится автоматически.

## Идеи для развития

- Фильтр/поиск по участникам команды.
- Реальные фотографии с `loading="lazy"` и `width`/`height`.
- Вынести общую шапку и подвал в шаблон (11ty/Astro), чтобы не дублировать разметку.
- Микроразметка Schema.org `Person` на страницах профилей.
