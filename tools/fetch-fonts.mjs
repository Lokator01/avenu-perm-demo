import { mkdir, writeFile } from "node:fs/promises";
import { basename } from "node:path";

const cssUrl = "https://fonts.googleapis.com/css2?family=Onest:wght@400;500;600;700&family=Tenor+Sans&display=swap";
const out = "avenu/assets/fonts";
await mkdir(out, { recursive: true });
const ua = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const response = await fetch(cssUrl, { headers: { "user-agent": ua } });
if (!response.ok) throw new Error(`Font CSS request failed: ${response.status}`);
let css = await response.text();
// Keep only Latin and Cyrillic subsets to avoid carrying unused ranges.
css = css.replace(/\/\* ([a-z-]+) \*\/\s*@font-face\s*\{[^}]*\}/g, (block, subset) => {
  return ["latin", "cyrillic", "cyrillic-ext"].includes(subset) ? block : "";
});
const urls = [...new Set([...css.matchAll(/url\((https:\/\/[^)]+)\)/g)].map((m) => m[1]))];
for (const url of urls) {
  const filename = basename(new URL(url).pathname);
  const res = await fetch(url, { headers: { "user-agent": ua } });
  if (!res.ok) throw new Error(`Font fetch failed: ${res.status} ${url}`);
  await writeFile(`${out}/${filename}`, Buffer.from(await res.arrayBuffer()));
  css = css.replaceAll(url, filename);
  console.log("font", filename, res.headers.get("content-length"));
}
await writeFile(`${out}/fonts.css`, css, "utf8");
console.log("saved", urls.length, "font files");
