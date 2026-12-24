/**
 * Renders public/og-image.png, the 1200 × 630 picture that Facebook, WhatsApp, X and others
 * show when a link to the site is shared. It draws the real outlines of every area of Neiva.
 *
 *   npm run og:image
 *
 * Needs Playwright's Chromium (npx playwright install chromium --only-shell).
 * Rerun it when the data or the cities covered change, and commit the PNG.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { geometryBounds, validateCollection } from '../src/data.ts';

const WIDTH = 1200;
const HEIGHT = 630;
const output = fileURLToPath(new URL('../public/og-image.png', import.meta.url));

const collection: unknown = JSON.parse(readFileSync(new URL('../public/data/neiva.geojson', import.meta.url), 'utf8'));
validateCollection(collection);
const features = collection.features;

// Bounds of the whole city, longitude shrunk by the cosine of the latitude so shapes keep their proportions.
let [south, west, north, east] = [Infinity, Infinity, -Infinity, -Infinity];
for (const feature of features) {
  const [[s, w], [n, e]] = geometryBounds(feature.geometry);
  [south, west, north, east] = [Math.min(south, s), Math.min(west, w), Math.max(north, n), Math.max(east, e)];
}
const xScale = Math.cos(((south + north) / 2) * Math.PI / 180);
const box = { left: 640, top: 40, width: 520, height: 550 };
const scale = Math.min(box.width / ((east - west) * xScale), box.height / (north - south));
const offsetX = box.left + (box.width - (east - west) * xScale * scale) / 2;
const offsetY = box.top + (box.height - (north - south) * scale) / 2;

const palette = ['#245b9c', '#167c68', '#82b8cb', '#3d7fb8', '#5aa58f'];
const paths = features.map((feature, index) => {
  const polygons = feature.geometry.type === 'Polygon' ? [feature.geometry.coordinates] : feature.geometry.coordinates;
  const d = polygons.flatMap((polygon) => polygon.map((ring) => ring.map(([lng, lat], i) =>
    `${i ? 'L' : 'M'}${((lng - west) * xScale * scale + offsetX).toFixed(1)},${((north - lat) * scale + offsetY).toFixed(1)}`,
  ).join('') + 'Z')).join('');
  return `<path d="${d}" fill="${palette[index % palette.length]}" fill-opacity="0.55" />`;
}).join('');

const html = `<!doctype html>
<html lang="es"><head><meta charset="UTF-8" /><style>
  * { margin: 0; box-sizing: border-box; }
  body { width: ${WIDTH}px; height: ${HEIGHT}px; overflow: hidden; font-family: 'Segoe UI', system-ui, sans-serif;
    background: radial-gradient(circle at 78% 50%, #1d4a63 0%, #15364a 55%, #0f2837 100%); color: #fff; position: relative; }
  svg.map { position: absolute; inset: 0; }
  svg.map path { stroke: #e9f4f8; stroke-width: 1; stroke-linejoin: round; fill-rule: evenodd; }
  .text { position: absolute; left: 72px; top: 0; bottom: 0; width: 560px; display: flex; flex-direction: column; justify-content: center; gap: 28px; }
  .brand { display: flex; align-items: center; gap: 16px; font-size: 34px; font-weight: 700; letter-spacing: -0.5px; }
  .brand svg { width: 56px; height: 56px; }
  .brand .dot { color: #82b8cb; }
  h1 { font-size: 74px; line-height: 1.02; font-weight: 800; letter-spacing: -2px; }
  p { font-size: 28px; line-height: 1.35; color: #cfe3ec; }
  .pill { align-self: flex-start; font-size: 22px; font-weight: 600; line-height: 1.5; padding: 10px 24px; border-radius: 28px; background: rgba(130, 184, 203, 0.18); border: 1.5px solid rgba(130, 184, 203, 0.55); color: #e9f4f8; }
</style></head><body>
  <svg class="map" viewBox="0 0 ${WIDTH} ${HEIGHT}" aria-hidden="true">${paths}</svg>
  <div class="text">
    <div class="brand"><svg viewBox="0 0 42 42" fill="none"><path d="m3 10 15-6 5 13-9 9-11-4Z" fill="#4f8ad0"/><path d="m23 4 16 6v14l-12-6Z" fill="#2fae93"/><path d="m16 29 9-8 14 7-15 10-14-5Z" fill="#82b8cb"/></svg><span>barrios-colombia<span class="dot">.</span></span></div>
    <h1>Encuentra tu barrio en el mapa</h1>
    <p>Busca por nombre y mira sus límites. Con información pública, gratis.</p>
    <span class="pill">Bogotá · Medellín · Cali · Barranquilla · Cartagena<br>Bucaramanga · Pereira · Ibagué · Manizales · Neiva</span>
  </div>
</body></html>`;

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT } });
  await page.setContent(html);
  await page.screenshot({ path: output, type: 'png' });
} finally {
  await browser.close();
}
console.log(`Escrito ${output}`);
