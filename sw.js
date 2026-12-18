/* DevSite — service worker для офлайн-режима и установки как приложение.
   Стратегия network-first: в сети всегда берём свежие файлы и обновляем кэш,
   без сети отдаём последнюю сохранённую копию страницы или оболочки. */
const CACHE_NAME = "devsite-shell-v1";
const SHELL = [
  "./",
  "index.html",
  "style.css",
  "theme.js",
  "app.js",
  "home.js",
  "projects.js",
  "reviews.js",
  "feedback.js",
  "favicon.svg",
  "manifest.webmanifest",
  "icons/icon-192.png",
  "icons/icon-512.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) =>
        Promise.all(
          SHELL.map((url) =>
            cache.add(new Request(url, { cache: "reload" })).catch(() => undefined)
          )
        )
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response && response.ok) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy)).catch(() => undefined);
        }
        return response;
      })
      .catch(async () => {
        const cache = await caches.open(CACHE_NAME);
        const cached = await cache.match(request, { ignoreSearch: true });
        if (cached) return cached;

        if (request.mode === "navigate") {
          const fallback =
            (await cache.match("index.html")) ||
            (await cache.match("./")) ||
            (await cache.match("404.html"));
          if (fallback) return fallback;
        }

        return new Response("Офлайн: страница ещё не сохранена в кэше.", {
          status: 503,
          headers: { "Content-Type": "text/plain; charset=utf-8" }
        });
      })
  );
});
