/* Мини-статический сервер без зависимостей (Node 18+).
   Нужен для локальных smoke-тестов Playwright и Lighthouse:
   node scripts/serve.mjs [порт]  (по умолчанию 4173, или переменная PORT). */
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const port = Number(process.argv[2] || process.env.PORT || 4173);
const host = process.env.HOST || "127.0.0.1";

const types = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".ico": "image/x-icon",
  ".webp": "image/webp"
};

const send = (res, status, filePath) => {
  fs.readFile(filePath, (error, data) => {
    if (error) {
      res.writeHead(status, { "Content-Type": "text/plain; charset=utf-8" });
      res.end(status === 404 ? "Not found" : "Server error");
      return;
    }

    res.writeHead(status, {
      "Content-Type": types[path.extname(filePath).toLowerCase()] || "application/octet-stream",
      "Cache-Control": "no-cache"
    });
    res.end(data);
  });
};

const server = http.createServer((req, res) => {
  let pathname = "/";

  try {
    pathname = decodeURIComponent(new URL(req.url, `http://${req.headers.host || "localhost"}`).pathname);
  } catch (error) {
    res.writeHead(400, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Bad request");
    return;
  }

  const relative = pathname.replace(/^\/+/, "");
  let filePath = path.resolve(root, relative);

  // не выходим за пределы корня сайта
  if (filePath !== root && !filePath.startsWith(root + path.sep)) {
    res.writeHead(403, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Forbidden");
    return;
  }

  fs.stat(filePath, (error, stats) => {
    if (!error && stats.isDirectory()) {
      const indexFile = path.join(filePath, "index.html");
      if (fs.existsSync(indexFile)) {
        send(res, 200, indexFile);
        return;
      }
      send(res, 404, path.join(root, "404.html"));
      return;
    }

    if (error) {
      // для путей без расширения пробуем .html, иначе отдаём 404.html
      const htmlCandidate = `${filePath}.html`;
      if (!path.extname(filePath) && fs.existsSync(htmlCandidate)) {
        send(res, 200, htmlCandidate);
        return;
      }

      send(res, 404, path.join(root, "404.html"));
      return;
    }

    send(res, 200, filePath);
  });
});

server.listen(port, host, () => {
  console.log(`DevSite server: http://${host}:${port}/`);
});
