// Graba index.html a vídeo 1080p. Uso (desde frontend/, donde está Playwright):
//   node ../video_funnels_busqueda/record.mjs            -> graba el vídeo completo
//   node ../video_funnels_busqueda/record.mjs preview    -> una captura por escena en preview/
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";
import fs from "node:fs";

// Playwright vive en frontend/node_modules, no junto a este archivo.
const { chromium } = await import(pathToFileURL(path.join(process.cwd(), "node_modules/playwright/index.mjs")).href);
const dir = path.dirname(fileURLToPath(import.meta.url));
const url = pathToFileURL(path.join(dir, "index.html")).href;
const size = { width: 1920, height: 1080 };
const preview = process.argv[2] === "preview";

const browser = await chromium.launch({ channel: "chrome" });
const context = await browser.newContext({
  viewport: size,
  deviceScaleFactor: 1,
  ...(preview ? {} : { recordVideo: { dir: path.join(dir, "out"), size } }),
});
const page = await context.newPage();
const opened = Date.now(); // el vídeo empieza a grabarse aquí
await page.goto(url);

if (preview) {
  fs.mkdirSync(path.join(dir, "preview"), { recursive: true });
  const count = await page.evaluate(() => document.querySelectorAll("section").length);
  for (let i = 0; i < count; i++) {
    await page.evaluate((n) => window.__preview(n), i);
    await page.waitForTimeout(1200);
    await page.screenshot({ path: path.join(dir, "preview", `escena-${String(i + 1).padStart(2, "0")}.png`) });
  }
} else {
  const total = await page.evaluate(() => window.__total);
  await page.waitForTimeout(800);
  await page.evaluate(() => window.__start());
  fs.writeFileSync(path.join(dir, "lead.txt"), String((Date.now() - opened) / 1000)); // segundos a recortar para cuadrar con la música
  await page.waitForFunction(() => window.__done === true, null, { timeout: (total + 30) * 1000 });
}
const video = page.video();
await context.close();
await browser.close();
if (video) {
  const target = path.join(dir, "funnels-de-busqueda.webm");
  fs.renameSync(await video.path(), target);
  console.log("Vídeo:", target);
}
