import { mkdir, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const output = path.join(root, "apps", "web", "public", "classics");
const require = createRequire(path.join(root, "apps", "web", "package.json"));
const sharp = require("sharp");
const books = [
  { id: "the-wonderful-wizard-of-oz", source: "https://standardebooks.org/ebooks/l-frank-baum/the-wonderful-wizard-of-oz/text/single-page" },
  { id: "alices-adventures-in-wonderland", source: "https://standardebooks.org/ebooks/lewis-carroll/alices-adventures-in-wonderland/john-tenniel/text/single-page" },
  { id: "anne-of-green-gables", source: "https://standardebooks.org/ebooks/l-m-montgomery/anne-of-green-gables/text/single-page" },
  { id: "the-secret-garden", source: "https://standardebooks.org/ebooks/frances-hodgson-burnett/the-secret-garden/text/single-page" },
];

await mkdir(output, { recursive: true });
for (const book of books) {
  const response = await fetch(book.source, { headers: { "User-Agent": "Myvel classic text importer/1.0" } });
  if (!response.ok) throw new Error(`Could not fetch ${book.id}: HTTP ${response.status}`);
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("text/html") && !contentType.includes("application/xhtml+xml")) throw new Error(`Unexpected content type for ${book.id}: ${contentType}`);
  let html = await response.text();
  if (!html.includes("id=\"uncopyright\"") || !html.includes("id=\"chapter-1\"")) {
    throw new Error(`The full text or its license notice was not found for ${book.id}`);
  }
  html = html.replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi, "");
  const imageDirectory = path.join(output, "assets", book.id);
  await mkdir(imageDirectory, { recursive: true });
  const inlineSvgPattern = /data:image\/svg\+xml;charset=utf-8,([^"'\s]+)/g;
  const inlineSvgs = [...html.matchAll(inlineSvgPattern)];
  for (const [index, match] of inlineSvgs.entries()) {
    const svg = decodeURIComponent(match[1]);
    const imageName = `illustration-${String(index + 1).padStart(3, "0")}.webp`;
    const webp = await sharp(Buffer.from(svg)).resize({ width: 1100, withoutEnlargement: true }).webp({ quality: 82 }).toBuffer();
    await writeFile(path.join(imageDirectory, imageName), webp);
    html = html.replace(match[0], `/classics/assets/${book.id}/${imageName}`);
  }
  const sourceOrigin = new URL(book.source).origin;
  const makeAbsolute = (value) => {
    if (value.startsWith("#") || /^(?:[a-z]+:|\/\/)/i.test(value)) return value;
    return new URL(value, book.source).href;
  };
  html = html
    .replace(/<base\b[^>]*>/gi, "")
    .replace(/\b(href|src)="([^"]+)"/gi, (_, attribute, value) => `${attribute}="${makeAbsolute(value)}"`)
    .replace(/url\((['"]?)([^)'"\s]+)\1\)/gi, (_, quote, value) => `url(${quote}${makeAbsolute(value)}${quote})`);
  await writeFile(path.join(output, `${book.id}.html`), html, "utf8");
  process.stdout.write(`Imported ${book.id} (${Buffer.byteLength(html)} HTML bytes; ${inlineSvgs.length} illustrations optimized)\n`);
}

await writeFile(path.join(output, "SOURCES.md"), [
  "# Myvel free classics",
  "",
  "These full-text pages were imported from Standard Ebooks’ public online reading editions. Their edition contributions are dedicated to the public domain under CC0 1.0. The source text and artwork are believed to be public domain in the United States; users should check local copyright rules. Source imprint, colophon, and uncopyright notices are preserved in each HTML file.",
  "",
  ...books.map((book) => `- [${book.id}](${book.source})`),
  "",
].join("\n"), "utf8");
