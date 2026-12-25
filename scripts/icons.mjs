// Dessine l'icône avec le gant du curseur.
import { mkdirSync, writeFileSync } from 'node:fs';
import { launch } from './browser.mjs';

const root = new URL('../extension/', import.meta.url).pathname;
mkdirSync(`${root}icons`, { recursive: true });
const browser = await launch();
const page = await browser.newPage();
await page.addScriptTag({ path: `${root}cursor.js` });
for (const size of [16, 32, 48, 128]) {
  const url = await page.evaluate((size) => {
    const big = new OffscreenCanvas(1024, 1024);
    const c = big.getContext('2d');
    // Le store demande 16 px de marge autour de la grande icône ; les petites occupent toute la place.
    const pad = size === 128 ? 128 : 0;
    const side = 1024 - pad * 2;
    const paint = c.createLinearGradient(pad, pad, pad + side, pad + side);
    paint.addColorStop(0, '#f2b366');
    paint.addColorStop(1, '#e34536');
    c.fillStyle = paint;
    c.beginPath();
    c.roundRect(pad, pad, side, side, side * 0.23);
    c.fill();
    c.imageSmoothingQuality = 'high';
    const { art, spark } = ClicgloveCursor;
    const unit = side / 290 * (size < 48 ? 1.06 : 0.8);
    const [x, y] = [pad + side / 2 - 128 * unit, pad + side / 2 - 134 * unit];
    if (size >= 48) c.drawImage(spark, x + 6 * unit, y - 24 * unit, 120 * unit, 120 * unit);
    c.drawImage(art('link'), x, y + (size >= 48 ? 22 * unit : 0), 240 * unit, 290 * unit);
    // Réductions successives : plus net qu'en une fois.
    let from = big;
    while (from.width > size * 2) {
      const half = new OffscreenCanvas(from.width / 2, from.width / 2);
      const h = half.getContext('2d');
      h.imageSmoothingQuality = 'high';
      h.drawImage(from, 0, 0, half.width, half.width);
      from = half;
    }
    const out = document.createElement('canvas');
    out.width = out.height = size;
    const o = out.getContext('2d');
    o.imageSmoothingQuality = 'high';
    o.drawImage(from, 0, 0, size, size);
    return out.toDataURL();
  }, size);
  writeFileSync(`${root}icons/${size}.png`, Buffer.from(url.split(',')[1], 'base64'));
}
await browser.close();
