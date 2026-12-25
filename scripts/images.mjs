// Store listing images, in one language: node scripts/images.mjs en|fr
// The extension records a made-up page, with a drawn character in place of the camera.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { launch } from './browser.mjs';

const language = process.argv[2] ?? 'en';
const pick = (en, fr) => (language === 'fr' ? fr : en);
const root = new URL('../', import.meta.url).pathname;
const out = `${root}store/${language}/`;
mkdirSync(out, { recursive: true });
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const workspace = realpathSync(mkdtempSync(`${tmpdir()}/clicglove-`));

const site = `<!doctype html><meta charset="utf-8"><title>Verdura</title><style>
*{box-sizing:border-box}body{margin:0;height:100vh;display:grid;grid-template-columns:210px 1fr;font:16px/1.4 system-ui;background:#f5f7f2;color:#1d2b22}
nav{background:#1f4a35;color:#dcebe1;padding:26px 18px;display:grid;gap:6px;align-content:start}nav b{font-size:22px;color:#fff;margin-bottom:18px}nav span{padding:10px 12px;border-radius:9px}nav .on{background:#ffffff22;color:#fff}
main{padding:30px 34px;display:grid;gap:20px;align-content:start}header{display:flex;justify-content:space-between;align-items:center}h1{margin:0;font-size:28px}
button{font:600 16px system-ui;border:0;border-radius:10px;background:#2f8f5b;color:#fff;padding:12px 20px;cursor:pointer}
.row{display:grid;grid-template-columns:repeat(3,1fr);gap:18px}.card{background:#fff;border-radius:14px;padding:18px 20px;box-shadow:0 1px 4px #1d2b221f}.card b{display:block;font-size:30px}.card small{color:#5f7267;font-size:14px}
.bars{display:flex;align-items:end;gap:16px;height:250px;padding-top:16px}.bars i{flex:1;border-radius:8px 8px 0 0;background:#9fd0b3}.bars i.max{background:#2f8f5b}
dialog{border:0;border-radius:16px;padding:26px;width:430px;box-shadow:0 20px 60px #0005}dialog::backdrop{background:#0f241a88}dialog h2{margin:0 0 16px}input{font:16px system-ui;width:100%;padding:12px;border:2px solid #cbd8cf;border-radius:10px;margin-bottom:16px}</style>
<nav><b>Verdura</b><span class="on">${pick('Overview', 'Accueil')}</span><span>${pick('Plants', 'Plantes')}</span><span>${pick('Orders', 'Commandes')}</span><span>${pick('Customers', 'Clients')}</span></nav>
<main><header><h1>${pick('Good morning', 'Bonjour')}</h1><button onclick="d.showModal()">${pick('Add a plant', 'Ajouter une plante')}</button></header>
<div class="row"><div class="card"><small>${pick('Orders this week', 'Commandes cette semaine')}</small><b>128</b></div><div class="card"><small>${pick('Plants in stock', 'Plantes en stock')}</small><b>342</b></div><div class="card"><small>${pick('To water today', "À arroser aujourd'hui")}</small><b>17</b></div></div>
<div class="card"><small>${pick('Sales by day', 'Ventes par jour')}</small><div class="bars">${[45, 60, 52, 78, 70, 100, 64].map((h) => `<i class="${h === 100 ? 'max' : ''}" style="height:${h}%"></i>`).join('')}</div></div></main>
<dialog id="d"><h2>${pick('New plant', 'Nouvelle plante')}</h2><input id="name" placeholder="${pick('Name', 'Nom')}"><button onclick="d.close()">${pick('Save', 'Enregistrer')}</button></dialog>`;
const server = createServer((_, response) => { response.setHeader('content-type', 'text/html; charset=utf-8'); response.end(site); }).listen(0);

const manifest = JSON.parse(readFileSync(`${root}extension/manifest.json`));
const extensionPath = `${workspace}/extension`;
cpSync(`${root}extension`, extensionPath, { recursive: true });
manifest.host_permissions = manifest.optional_host_permissions;
delete manifest.optional_host_permissions;
writeFileSync(`${extensionPath}/manifest.json`, JSON.stringify(manifest));
const id = createHash('sha256').update(extensionPath).digest('hex').slice(0, 32).replace(/./g, (c) => 'abcdefghijklmnop'[parseInt(c, 16)]);
mkdirSync(`${workspace}/profile/Default`, { recursive: true });
writeFileSync(`${workspace}/profile/Default/Preferences`, JSON.stringify({ profile: { content_settings: { exceptions: { media_stream_camera: { [`chrome-extension://${id}/,*`]: { setting: 1 } } } } } }));

// Drawn character, given to Chrome as the camera picture.
const artist = await launch({ defaultViewport: { width: 1280, height: 720 } });
const easel = await artist.newPage();
await easel.setContent(`<body style="margin:0"><svg width="1280" height="720"><rect width="1280" height="720" fill="#bfe3d2"/><circle cx="1010" cy="160" r="70" fill="#fff3c4"/>
<path d="M380 720q20-190 260-190t260 190z" fill="#e34536"/><rect x="585" y="440" width="110" height="130" rx="50" fill="#a9683f"/><ellipse cx="640" cy="320" rx="150" ry="178" fill="#bd7a4c"/>
<path d="M480 330q-30-220 160-220t160 220q-30-120-90-140-120 40-200 10-20 40-30 130z" fill="#241a17"/><circle cx="585" cy="325" r="15" fill="#241a17"/><circle cx="695" cy="325" r="15" fill="#241a17"/>
<path d="M560 285q25-18 48-4M672 281q25-14 48 4" stroke="#241a17" stroke-width="9" fill="none" stroke-linecap="round"/><path d="M580 395q60 62 120 0z" fill="#fff" stroke="#241a17" stroke-width="7" stroke-linejoin="round"/></svg>`);
await easel.screenshot({ path: `${workspace}/face.png` });
execFileSync('ffmpeg', ['-v', 'error', '-loop', '1', '-i', `${workspace}/face.png`, '-t', '2', '-r', '30', '-pix_fmt', 'yuvj420p', '-q:v', '2', `${workspace}/face.mjpeg`]);

const browser = await launch({
  userDataDir: `${workspace}/profile`, pipe: true, defaultViewport: null, enableExtensions: [extensionPath],
  args: ['--window-size=1280,887', '--force-device-scale-factor=2', '-AppleLanguages', `(${language})`, `--lang=${language}`, '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${workspace}/face.mjpeg`]
});
try {
  const welcome = await (await browser.waitForTarget((t) => t.type() === 'page' && t.url().endsWith('welcome.html'))).asPage();
  await welcome.waitForFunction(() => document.body.dataset.ready);
  await welcome.evaluate(async () => (await import('./settings.js')).change({ camera: true }));
  const page = await browser.newPage();
  await page.goto(`http://localhost:${server.address().port}/`);
  await page.bringToFront();
  const worker = await (await browser.waitForTarget((t) => t.type() === 'service_worker')).worker();
  const extension = [...(await browser.extensions()).values()][0];
  await page.triggerExtensionAction(extension);
  const popup = await (await browser.waitForTarget((t) => t.url().endsWith('popup.html'))).asPage();
  await popup.waitForFunction(() => document.body.dataset.ready);
  popup.click('#record').catch(() => {});
  while ((await worker.evaluate(() => chrome.action.getBadgeText({}))) !== 'REC') await wait(100);
  let from = [420, 480];
  const glide = async (selector) => {
    const box = await (await page.$(selector)).boundingBox();
    const to = [box.x + box.width / 2, box.y + box.height / 2];
    for (let i = 0; i <= 45; i += 1) {
      const p = (1 - Math.cos((Math.PI * i) / 45)) / 2;
      await page.mouse.move(from[0] + (to[0] - from[0]) * p, from[1] + (to[1] - from[1]) * p);
      await wait(14);
    }
    from = to;
  };
  await wait(500);
  await glide('header button');
  await wait(200);
  await page.mouse.click(...from);
  await wait(900);
  await glide('#name');
  await page.mouse.click(...from);
  await page.keyboard.type('Monstera', { delay: 90 });
  await wait(400);
  await glide('dialog button');
  await wait(900);
  await page.mouse.click(...from);
  await wait(3200);
  await page.triggerExtensionAction(extension);
  const control = await (await browser.waitForTarget((t) => t.url().endsWith('recording.html'))).asPage();
  await control.waitForFunction(() => document.body.dataset.ready);
  control.click('#stop').catch(() => {});
  const editor = await (await browser.waitForTarget((t) => t.type() === 'page' && t.url().endsWith('editor.html'))).asPage();
  await editor.setViewport({ width: 1280, height: 800 });
  await editor.waitForFunction(() => document.body.dataset.ready);
  await editor.bringToFront();
  // When the hand aims at the dialog button.
  const at = await editor.evaluate(async () => {
    const project = JSON.parse(await (await (await import('./store.js')).load('project.json')).text());
    return (project.pointer.findLast((e) => e.type === 'down').time - 0.4) / project.duration;
  });
  const ruler = await editor.$eval('.ruler', (e) => { const b = e.getBoundingClientRect(); return [b.left, b.width, b.top + b.height / 2]; });
  // A second scene, side by side, for the ending.
  await editor.mouse.click(ruler[0] + ruler[1] * Math.min(at + 0.16, 0.9), ruler[2]);
  await editor.keyboard.press('s');
  await editor.keyboard.press('2');
  await editor.keyboard.press('Escape');
  await editor.mouse.click(ruler[0] + ruler[1] * at, ruler[2]);
  await wait(500);
  await editor.screenshot({ path: `${out}1-editor.png` });
  const frame = await editor.$eval('#canvas', (e) => e.toDataURL());

  // Posters: a frame of the video, the cursor shapes, then the small tile.
  const poster = await browser.newPage();
  const show = async (name, width, height, body) => {
    await poster.setViewport({ width, height, deviceScaleFactor: 1 });
    await poster.setContent(`<style>*{box-sizing:border-box}body{margin:0;width:${width}px;height:${height}px;overflow:hidden;background:#171412;color:#f5f0e6;font:20px/1.3 system-ui;display:grid;place-items:center;align-content:center}h1{margin:0;font-size:46px;letter-spacing:-.02em;text-align:center}</style><body></body>`);
    await poster.addScriptTag({ path: `${root}extension/cursor.js` });
    await poster.evaluate(body.draw, body.data);
    await poster.evaluate(() => Promise.all([...document.images].map((i) => i.decode())));
    await poster.screenshot({ path: `${out}${name}.png` });
  };
  await show('2-zoom', 1280, 800, {
    data: { frame, title: pick('Zooms in on your clicks', 'Zoome sur tes clics') },
    draw: ({ frame, title }) => { document.body.innerHTML = `<h1>${title}</h1><img src="${frame}" style="height:640px;margin-top:28px;border-radius:16px">`; }
  });
  await show('3-cursors', 1280, 800, {
    data: { title: pick('A cursor people can follow', 'Un curseur facile à suivre') },
    draw: ({ title }) => {
      document.body.style.background = 'linear-gradient(135deg,#f2b366,#e34536)';
      document.body.innerHTML = `<h1 style="color:#171412;margin-bottom:36px">${title}</h1><div style="display:grid;grid-template-columns:repeat(5,170px);gap:24px 34px;justify-items:center"></div>`;
      for (const kind of ['link', 'openHand', 'closedHand', 'arrow', 'text', 'resizeHorizontal', 'resizeFalling', 'move', 'zoomIn', 'forbidden']) {
        const canvas = document.createElement('canvas');
        canvas.width = 480; canvas.height = 580;
        canvas.style.width = '190px';
        canvas.getContext('2d').drawImage(ClicgloveCursor.art(kind), 0, 0);
        document.querySelector('div').append(canvas);
      }
    }
  });
  await show('tile', 440, 280, {
    data: { title: 'Clicglove', text: pick('Demos that zoom themselves', 'Des démos qui zooment seules') },
    draw: ({ title, text }) => {
      document.body.style.cssText += 'background:linear-gradient(135deg,#f2b366,#e34536);color:#171412;grid-template-columns:150px 1fr;padding:0 22px 0 18px;gap:12px';
      document.body.innerHTML = `<canvas width="480" height="580" style="width:150px"></canvas><div><h1 style="font-size:42px;text-align:left">${title}</h1><p style="margin:8px 0 0;font-weight:600">${text}</p></div>`;
      document.querySelector('canvas').getContext('2d').drawImage(ClicgloveCursor.art('link'), 0, 0);
    }
  });
} finally {
  await Promise.all([artist.close(), browser.close()]);
  server.close();
  rmSync(workspace, { recursive: true, force: true });
}
