/* Проверка, что общая шапка и подвал не разъехались по страницам.
   Сайт статический и без сборки, поэтому шапка и подвал лежат в каждом HTML.
   Скрипт извлекает <header class="header"> и <footer class="footer"> со всех
   страниц и сравнивает их с эталоном (первая страница по алфавиту).
   Допустимые отличия в шапке: активный пункт меню (aria-current) и префикс
   index.html# в якорных ссылках. Всё остальное должно совпадать байт в байт.

   Запуск: node scripts/check-shared.mjs (из любой папки). */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const pages = fs
  .readdirSync(root)
  .filter((name) => name.endsWith(".html"))
  .sort();

if (pages.length < 2) {
  console.error("Не найдено HTML-страниц для проверки.");
  process.exit(1);
}

const HEADER_RE = /<header class="header">[\s\S]*?<\/header>/;
const FOOTER_RE = /<footer class="footer">[\s\S]*?<\/footer>/;

const normalize = (block) =>
  block
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((line) => line.replace(/[ \t]+$/g, ""))
    .join("\n")
    // активный пункт меню у каждой страницы свой
    .replace(/ aria-current="[^"]*"/g, "")
    // на главной якоря свои (#team), на остальных — index.html#team
    .replace(/href="index\.html#/g, 'href="#');

const extract = (html, re, file, label) => {
  const matches = html.match(new RegExp(re.source, "g")) || [];
  if (matches.length !== 1) {
    throw new Error(`${file}: ожидался ровно один блок «${label}», найдено ${matches.length}`);
  }
  return matches[0];
};

const canonical = {};
const blocksByPage = new Map();

for (const file of pages) {
  const html = fs.readFileSync(path.join(root, file), "utf8");
  const blocks = {
    "шапка": normalize(extract(html, HEADER_RE, file, "шапка")),
    "подвал": normalize(extract(html, FOOTER_RE, file, "подвал"))
  };

  blocksByPage.set(file, blocks);

  for (const [label, block] of Object.entries(blocks)) {
    if (!canonical[label]) canonical[label] = { file, block };
  }
}

let failed = false;

for (const file of pages) {
  const blocks = blocksByPage.get(file);

  for (const label of ["шапка", "подвал"]) {
    const reference = canonical[label];

    if (blocks[label] !== reference.block) {
      failed = true;
      console.error(`\n${file}: ${label} отличается от ${reference.file}`);

      const actualLines = blocks[label].split("\n");
      const expectedLines = reference.block.split("\n");
      const max = Math.max(actualLines.length, expectedLines.length);

      for (let i = 0; i < max; i += 1) {
        if (actualLines[i] !== expectedLines[i]) {
          console.error(`  строка ${i + 1}:`);
          console.error(`    ${reference.file}: ${expectedLines[i] ?? "(нет строки)"}`);
          console.error(`    ${file}: ${actualLines[i] ?? "(нет строки)"}`);
          break;
        }
      }
    }
  }
}

if (failed) {
  console.error("\nОбновите шапку/подвал на страницах из эталона, чтобы разметка снова совпадала.");
  process.exit(1);
}

console.log(`OK: шапка и подвал совпадают на всех страницах (${pages.length} шт.).`);
