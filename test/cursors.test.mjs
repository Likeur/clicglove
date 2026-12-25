// Chaque curseur CSS doit donner la bonne forme, et chaque forme un dessin complet.
import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import puppeteer from 'puppeteer-core';

const executablePath = process.env.CHROME ?? `${homedir()}/Library/Caches/ms-playwright/chromium-1260/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing`;
const out = new URL('out/', import.meta.url).pathname;
mkdirSync(out, { recursive: true });
const expected = {
  default: 'arrow', pointer: 'link', text: 'text', 'vertical-text': 'textVertical', none: 'none',
  grab: 'openHand', grabbing: 'closedHand', move: 'move', 'all-scroll': 'move', crosshair: 'crosshair', cell: 'crosshair',
  'zoom-in': 'zoomIn', 'zoom-out': 'zoomOut', 'not-allowed': 'forbidden', 'no-drop': 'forbidden', copy: 'copy', alias: 'alias',
  'context-menu': 'menu', help: 'help', wait: 'busy', progress: 'busy', 'col-resize': 'resizeHorizontal', 'ew-resize': 'resizeHorizontal',
  'e-resize': 'resizeHorizontal', 'w-resize': 'resizeHorizontal', 'row-resize': 'resizeVertical', 'ns-resize': 'resizeVertical',
  'n-resize': 'resizeVertical', 's-resize': 'resizeVertical', 'nwse-resize': 'resizeFalling', 'nw-resize': 'resizeFalling',
  'se-resize': 'resizeFalling', 'nesw-resize': 'resizeRising', 'ne-resize': 'resizeRising', 'sw-resize': 'resizeRising',
  'url(x.png) 4 4, grab': 'openHand', 'url(x.png), auto': 'arrow'
};

test('formes de curseur', async (t) => {
  const browser = await puppeteer.launch({ executablePath, headless: true, defaultViewport: { width: 1200, height: 760 } });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setContent(`<style>body{margin:0}div{position:absolute;width:40px;height:40px}</style>${Object.keys(expected).map((css, i) => `<div style="left:${(i % 20) * 50}px;top:${Math.floor(i / 20) * 50}px;cursor:${css}"></div>`).join('')}`);
  for (const file of ['cursor.js', 'watch.js']) await page.addScriptTag({ path: new URL(`../extension/${file}`, import.meta.url).pathname });
  await page.evaluate(() => { window.seen = []; window.watch = ClicgloveWatch((e) => seen.push(e)); });
  // Le vrai curseur est masqué comme pendant un enregistrement : la forme doit être lue quand même.
  await page.addStyleTag({ content: '*:not([data-clicglove-peek]){cursor:none!important}' });

  await t.test('lecture', async () => {
    // La règle de la page est ici du même niveau que le style des éléments, d'où `!important` : lu seulement si l'attribut la lève.
    const found = {};
    for (const [i, css] of Object.keys(expected).entries()) {
      await page.mouse.move((i % 20) * 50 + 20, Math.floor(i / 20) * 50 + 20);
      found[css] = await page.evaluate(() => seen.at(-1).kind);
    }
    assert.deepEqual(found, expected);
  });

  await t.test('main qui se referme au clic', async () => {
    const kinds = await page.evaluate(async () => {
      const box = document.querySelector('div');
      box.style.cursor = 'grab';
      box.onpointerdown = () => { box.style.cursor = 'grabbing'; };
      box.onpointerup = () => { box.style.cursor = 'grab'; };
      seen.length = 0;
    }).then(async () => {
      const settle = () => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
      await page.mouse.move(12, 12); await page.mouse.down(); await settle();
      const held = await page.evaluate(() => seen.at(-1).kind);
      await page.mouse.up(); await settle();
      return [held, await page.evaluate(() => seen.at(-1).kind)];
    });
    assert.deepEqual(kinds, ['closedHand', 'openHand']);
  });

  await t.test('dessins', async () => {
    const drawn = await page.evaluate(() => {
      const { kinds, art, tip, BOX } = ClicgloveCursor;
      document.body.innerHTML = '';
      document.body.style.cssText = 'background:linear-gradient(90deg,#fff,#4b7bd8);display:flex;flex-wrap:wrap;align-items:start;gap:8px';
      return kinds.map((kind) => {
        const canvas = document.createElement('canvas');
        canvas.width = BOX.width; canvas.height = BOX.height;
        canvas.style.cssText = 'width:150px';
        const context = canvas.getContext('2d');
        context.drawImage(art(kind), 0, 0, BOX.width, BOX.height);
        const { data } = context.getImageData(0, 0, BOX.width, BOX.height);
        let filled = 0, cut = 0;
        for (let y = 0; y < BOX.height; y += 1) for (let x = 0; x < BOX.width; x += 1) {
          if (!data[(y * BOX.width + x) * 4 + 3]) continue;
          filled += 1;
          if (!x || !y || x === BOX.width - 1 || y === BOX.height - 1) cut += 1;
        }
        context.fillStyle = 'red';
        context.fillRect(tip(kind)[0] - 3, tip(kind)[1] - 3, 6, 6);
        document.body.append(canvas);
        return { kind, filled, cut };
      });
    });
    await page.screenshot({ path: `${out}curseurs.png` });
    assert.deepEqual(new Set(drawn.map((d) => d.kind)), new Set(Object.values(expected).filter((kind) => kind !== 'none')));
    for (const { kind, filled, cut } of drawn) assert.ok(filled > 3000 && cut === 0, `${kind} : ${filled} points, ${cut} coupés`);
  });
});
