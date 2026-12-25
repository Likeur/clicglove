// Records a page with the extension in a real Chromium, exports it, then measures the gap between mouse and video.
// CHROME=/path/to/chrome npm test
import puppeteer from 'puppeteer-core';
import { createServer } from 'node:http';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { createHash } from 'node:crypto';

const chrome = process.env.CHROME ?? `${homedir()}/Library/Caches/ms-playwright/chromium-1260/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing`;
const granted = process.argv[2] !== 'denied';
// One case per interface language.
const language = granted ? 'fr' : 'en';
const out = new URL(`out/${granted ? 'granted' : 'denied'}/`, import.meta.url).pathname;
mkdirSync(out, { recursive: true });
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const page2 = (name) => `<!doctype html><title>${name}</title><style>body{margin:0;height:100vh;background:#f4f4f8;font:20px system-ui}
#dot{position:fixed;width:24px;height:24px;margin:-12px;border-radius:50%;background:#f0f;pointer-events:none;left:-99px}
a,button,input{position:absolute;font-size:22px;padding:14px}</style>
<h1 style="padding:20px">${name}</h1><a href="${name === 'Page two' ? `http://127.0.0.1:${server.address().port}/three` : '/two'}" style="left:200px;top:200px">Link</a><button style="left:850px;top:500px;cursor:pointer!important">Confirm</button><input style="left:500px;top:350px" value="Text">
<div id="dot"></div><script>addEventListener('pointermove',e=>{dot.style.left=e.clientX-40+'px';dot.style.top=e.clientY+'px'})</script>`;
// Embedded frame from another site: a surface to grab, unrelated to the page.
const inner = `<!doctype html><style>body{margin:0;height:100vh;background:#1c5c3a;cursor:grab}body.held{cursor:grabbing}</style>
<script>addEventListener('pointerdown',(e)=>{window.down=[e.clientX+940,e.clientY+110]});addEventListener('pointerdown',()=>document.body.classList.add('held'));addEventListener('pointerup',()=>document.body.classList.remove('held'))</script>`;
const server = createServer((request, response) => {
  response.setHeader('content-type', 'text/html; charset=utf-8');
  if (request.url === '/frame') { response.end(inner); return; }
  response.end(page2({ '/two': 'Page two', '/three': 'Page three' }[request.url] ?? 'Page one'));
}).listen(0);

// Chrome's permission prompt cannot be driven: the "granted" case uses a copy of the manifest.
const workspace = realpathSync(mkdtempSync(`${tmpdir()}/clicglove-`));
const extensionPath = `${workspace}/extension`;
cpSync(new URL('../extension', import.meta.url), extensionPath, { recursive: true });
if (granted) {
  const manifest = JSON.parse(readFileSync(`${extensionPath}/manifest.json`));
  manifest.host_permissions = manifest.optional_host_permissions;
  delete manifest.optional_host_permissions;
  writeFileSync(`${extensionPath}/manifest.json`, JSON.stringify(manifest));
}

// Camera and microphone: permission is written in the profile, as after a real "Allow".
if (granted) {
  const id = createHash('sha256').update(extensionPath).digest('hex').slice(0, 32).replace(/./g, (c) => 'abcdefghijklmnop'[parseInt(c, 16)]);
  const allow = { [`chrome-extension://${id}/,*`]: { setting: 1 } };
  mkdirSync(`${workspace}/profile/Default`, { recursive: true });
  writeFileSync(`${workspace}/profile/Default/Preferences`, JSON.stringify({
    profile: { content_settings: { exceptions: { media_stream_camera: allow, media_stream_mic: allow } } }
  }));
}

const browser = await puppeteer.launch({
  userDataDir: `${workspace}/profile`,
  executablePath: chrome, headless: true, pipe: true, defaultViewport: null, args: ['--window-size=1280,860', '-AppleLanguages', `(${language})`, `--lang=${language}`, '--use-fake-device-for-media-stream', '--enable-gpu-benchmarking', ...(process.env.SCALE ? [`--force-device-scale-factor=${process.env.SCALE}`] : [])],
  enableExtensions: [extensionPath]
});
let failed = false;
const check = (label, ok, detail = '') => { failed ||= !ok; console.log(ok ? 'ok ' : 'FAIL', label, detail); };
try {
  const timeout = 6000;
  const welcome = await (await browser.waitForTarget((t) => t.type() === 'page' && t.url().endsWith('welcome.html'), { timeout })).asPage();
  await welcome.waitForFunction(() => document.body.dataset.ready, { timeout });
  const offered = await welcome.$eval('#access', (e) => !e.hidden);
  check('access button on the welcome page', offered === !granted);
  if (offered) {
    // We cannot answer Chrome's prompt, but a request refused outright would fail at once.
    await welcome.evaluate(() => {
      const ask = chrome.permissions.request.bind(chrome.permissions);
      window.outcome = 'waiting';
      chrome.permissions.request = (what) => {
        const answer = ask(what);
        answer.then((v) => { window.outcome = `answer ${v}`; }, (e) => { window.outcome = `error ${e.message}`; });
        return answer;
      };
    });
    await welcome.click('#access');
    await wait(700);
    const outcome = await welcome.evaluate(() => window.outcome);
    check('request accepted by Chrome', !outcome.startsWith('error'), outcome);
  }
  await welcome.close();
  const page = await browser.newPage();
  await page.goto(`http://localhost:${server.address().port}/`);
  await page.bringToFront();
  const target = await browser.waitForTarget((t) => t.type() === 'service_worker', { timeout });
  const worker = await target.worker();
  const extension = [...(await browser.extensions()).values()][0];
  const until = async (text) => {
    for (let i = 0; i < 60; i += 1) {
      const seen = await worker.evaluate(async () => [await chrome.action.getBadgeText({}), await chrome.action.getTitle({})]);
      if (seen[0] === text) return;
      if (seen[0] === '!') throw new Error(seen[1]);
      await wait(100);
    }
    throw new Error(`badge "${text}" never shown`);
  };
  const glide = async (x1, y1, x2, y2, steps = 45) => {
    for (let i = 0; i <= steps; i += 1) {
      const p = (1 - Math.cos((Math.PI * i) / steps)) / 2;
      await page.mouse.move(x1 + (x2 - x1) * p, y1 + (y2 - y1) * p);
      await wait(14);
    }
  };

  // A tab left open during sleep: its clock is an hour behind the others.
  await worker.evaluate(async () => {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: () => { const real = performance.now.bind(performance); performance.now = () => real() - 3_600_000; } });
  }).catch((error) => { if (granted) throw error; });

  // The "granted" case also records the camera and microphone (simulated by Chromium).
  await page.triggerExtensionAction(extension);
  const popup = await (await browser.waitForTarget((t) => t.url().endsWith('popup.html'), { timeout })).asPage();
  await popup.waitForFunction(() => document.body.dataset.ready, { timeout });
  if (granted) {
    await popup.click('#camera');
    await popup.click('#mic');
    const seen = await popup.waitForFunction(() => document.querySelector('#preview').videoWidth > 0, { timeout }).then(() => true, () => false);
    check('camera preview in the menu', seen);
  }
  await popup.screenshot({ path: `${out}menu.png` });
  popup.click('#record').catch(() => {});
  await until('REC').catch(async (error) => {
    throw new Error(`${error.message}, menu: ${await popup.$eval('main', (e) => e.innerText).catch(() => 'closed')}`);
  });
  await wait(300);
  const cursors = () => page.evaluate(() => ['body', 'button', 'a', 'input'].map((s) => getComputedStyle(document.querySelector(s)).cursor).join());
  check('real cursor hidden everywhere', (await cursors()) === 'none,none,none,none', await cursors());
  // Arrives while recording, like a video loaded on scroll.
  await page.evaluate((src) => {
    const frame = Object.assign(document.createElement('iframe'), { src });
    frame.style.cssText = 'position:absolute;left:940px;top:110px;width:240px;height:280px;border:0';
    document.body.append(frame);
  }, `http://127.0.0.1:${server.address().port}/frame`);
  const frame = await page.waitForFrame((f) => f.url().endsWith('/frame'), { timeout });
  await wait(700);
  const masked = await frame.evaluate(() => getComputedStyle(document.body).cursor);
  check(granted ? 'real cursor hidden in an embedded frame' : 'real cursor left alone without access to the embedded frame', masked === (granted ? 'none' : 'grab'), masked);
  await page.mouse.move(60, 50); await wait(100);
  // `page.mouse` skips Chrome's routing between documents: the page would not know that the mouse left it.
  await page.evaluate(() => new Promise((done) => {
    const actions = [];
    const path = (x1, y1, x2, y2, steps) => {
      for (let i = 0; i <= steps; i += 1) {
        const p = (1 - Math.cos((Math.PI * i) / steps)) / 2;
        actions.push({ name: 'pointerMove', x: x1 + (x2 - x1) * p, y: y1 + (y2 - y1) * p });
      }
    };
    const rest = (ms) => actions.push({ name: 'pause', duration: ms });
    path(60, 50, 1060, 250, 45); rest(700);
    actions.push({ name: 'pointerDown', x: 1060, y: 250, button: 0 }); rest(350);
    path(1060, 250, 1100, 300, 12);
    actions.push({ name: 'pointerUp', button: 0 }); rest(350);
    path(1100, 300, 100, 100, 45);
    chrome.gpuBenchmarking.pointerActionSequence([{ source: 'mouse', actions }], done);
  }));
  // Position of the click according to the embedded frame itself.
  const down = await frame.evaluate(() => window.down);
  await glide(100, 100, 900, 525);
  await page.mouse.down(); await wait(90); await page.mouse.up();
  await wait(700);
  await glide(900, 525, 560, 375);
  await page.mouse.click(560, 375); await page.keyboard.type('welcome', { delay: 60 });
  await glide(560, 375, 225, 225);
  await page.mouse.click(225, 225);
  await page.waitForFunction(() => document.title === 'Page two', { timeout });
  await wait(500);
  await glide(225, 225, 400, 300, 20);
  await glide(400, 300, 225, 225, 20);
  // A lone click that changes page at once: it must zoom all the same.
  await wait(2800);
  await page.mouse.click(225, 225);
  // Another address: this is where `activeTab` ends.
  await page.waitForFunction(() => document.title === 'Page three', { timeout });
  await wait(500);
  await glide(225, 225, 900, 525);
  await wait(2800);
  const viewWidth = await page.evaluate(() => innerWidth);
  await page.triggerExtensionAction(extension);
  const control = await (await browser.waitForTarget((t) => t.url().endsWith('recording.html'), { timeout })).asPage();
  await control.waitForFunction(() => document.body.dataset.ready, { timeout });
  await control.screenshot({ path: `${out}stop.png` });
  control.click('#stop').catch(() => {});
  const opened = await browser.waitForTarget((t) => t.type() === 'page' && t.url().endsWith('editor.html'), { timeout });
  const result = await opened.asPage();
  const errors = [];
  result.on('pageerror', (error) => errors.push(error.message));
  await result.setViewport({ width: 1280, height: 860 });
  await result.waitForFunction(() => document.body.dataset.ready, { timeout });
  const words = await result.evaluate(() => [document.documentElement.lang, document.querySelector('#export').textContent, document.querySelector('#notes').textContent]);
  check('interface in the right language', words[0] === language && words[1] === { fr: 'Créer la vidéo', en: 'Create video' }[language], words.join(' | '));
  check('editor open', (await result.evaluate(() => document.body.dataset.ready)) === 'yes', await result.$eval('#status', (e) => e.textContent));

  const after = await cursors();
  check('real cursor back at the end', !after.includes('none') && after.includes('pointer'), after);
  const measure = await result.evaluate(async (viewWidth, granted) => {
    const { load } = await import('./store.js');
    const { Input, BlobSource, ALL_FORMATS, VideoSampleSink } = await import('./vendor/mediabunny.min.mjs');
    const movie = await load('screen.mp4');
    const project = JSON.parse(await (await load('project.json')).text());
    const { Scene, zoomRanges } = await import('./scene.js');
    const { initial } = await import('./montage.js');
    const scene = new Scene(project.pointer, initial(project).zooms);
    let outside = 0;
    let ending;
    for (let t = 0; t < project.duration; t += 1 / 60) {
      ending = scene.step(t, t ? 1 / 60 : 0);
      const p = scene.pointerAt(t);
      if (p && Math.max(Math.abs(p.x - ending.x), Math.abs(p.y - ending.y)) > 0.5 / ending.zoom + 1e-6) outside += 1;
    }
    // Embedded frame: click recorded in the right place, and cursor drawn by the page.
    const grab = project.pointer.find((e) => e.type === 'down');
    const release = project.pointer.find((e) => e.type === 'up');
    const held = project.pointer.filter((e) => e.time >= grab.time && e.time < release.time);
    const lastClick = project.pointer.findLast((e) => e.type === 'down').time;
    const lastZoom = zoomRanges(project.pointer, project.duration).at(-1);
    const track = await new Input({ source: new BlobSource(movie), formats: ALL_FORMATS }).getPrimaryVideoTrack();
    const W = project.width, H = project.height;
    const context = new OffscreenCanvas(W, H).getContext('2d', { willReadFrequently: true });
    const seen = [];
    let frames = 0;
    let glove = null;
    // Without access, the mouse "leaves" the page when it enters the embedded frame, then stays there for half a second.
    const looking = granted ? grab.time + 0.25 : project.pointer.find((e) => e.type === 'leave').time + 0.5;
    for await (const sample of new VideoSampleSink(track).samples()) {
      frames += 1;
      sample.draw(context, 0, 0, W, H);
      const time = sample.timestamp;
      sample.close();
      const { data } = context.getImageData(0, 0, W, H);
      if (time <= looking) {
        // A frame stays on screen until the next one: the last one before the wanted moment is the right one.
        // The glove is white, the embedded frame dark green.
        const [cx, cy, r] = [Math.round(1060 * W / viewWidth), Math.round(250 * W / viewWidth), Math.round(20 * W / viewWidth)];
        let white = 0;
        for (let y = cy - r; y < cy + r; y += 1) for (let x = cx - r; x < cx + r; x += 1) if (data[(y * W + x) * 4] > 200) white += 1;
        glove = white / (4 * r * r);
      }
      let n = 0, sx = 0, sy = 0;
      for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) {
        const i = (y * W + x) * 4;
        if (data[i] > 200 && data[i + 1] < 90 && data[i + 2] > 200) { n += 1; sx += x; sy += y; }
      }
      if (n > 40) seen.push({ time, x: (sx / n + 40 * W / viewWidth) / W, y: sy / n / H });
    }
    // Lag for which the recorded path best matches the events.
    const moves = project.pointer.filter((e) => e.type === 'move');
    const lostAt = project.pointer.find((e) => e.type === 'lost')?.time ?? Infinity;
    const at = (t) => { if (t >= lostAt) return null; let b = null; for (const m of moves) { if (m.time > t) break; b = m; } return b; };
    // The marker belongs to the page: it does not follow the mouse into the embedded frame.
    const framed = (m) => m.time < release.time + 1 && m.x * viewWidth > 930 && m.y * viewWidth * H / W < 400;
    let best = { error: Infinity };
    for (let lag = -100; lag <= 150; lag += 2) {
      let sum = 0, n = 0;
      for (const s of seen) { const m = at(s.time - lag / 1000); if (m && !framed(m)) { sum += Math.hypot((m.x - s.x) * W, (m.y - s.y) * H); n += 1; } }
      if (n && sum / n < best.error) best = { lag, error: sum / n };
    }
    return { glove, grab: { x: grab.x * viewWidth, y: grab.y * viewWidth * H / W }, heldKinds: [...new Set(held.map((e) => e.kind))], outside, leavingClick: lastZoom.start < lastClick && lastZoom.end > lastClick, size: [W, H], frames, duration: project.duration, events: project.pointer.length, seen: seen.length, best, lost: project.trackingLost, ending: { zoom: ending.zoom },
      kinds: [...new Set(project.pointer.map((e) => e.kind).filter(Boolean))], overTitle: moves.some((m) => m.y < 0.09 && m.kind === 'text'), late: moves.filter((m) => m.time > project.duration - 4).length };
  }, viewWidth, granted);
  console.log(JSON.stringify(measure));
  check('frames received', measure.frames > 60, measure.frames);
  check('text cursor over text', measure.overTitle);
  check('click that changes page is zoomed', measure.leavingClick);
  check('cursor always in the frame', measure.outside === 0, measure.outside);
  check('three cursor shapes', ['arrow', 'link', 'text'].every((k) => measure.kinds.includes(k)), measure.kinds);
  if (granted) {
    check('click recorded in an embedded frame', Math.hypot(measure.grab.x - down[0], measure.grab.y - down[1]) < 2, `${JSON.stringify(measure.grab)} / ${down}`);
    check('hand closing in an embedded frame', measure.heldKinds.includes('closedHand') && measure.kinds.includes('openHand'), measure.heldKinds);
    check('cursor drawn over the embedded frame', measure.glove > 0.25, measure.glove);
    check('tracking resumed on another site', measure.late > 20 && !measure.lost, measure.late);
  } else {
    check('no cursor over an inaccessible frame', measure.glove < 0.02, measure.glove);
    check('lost tracking reported', measure.lost && measure.late === 0);
    check('zoom released', measure.ending.zoom < 1.01, JSON.stringify(measure.ending));
  }
  check('mouse / video gap under 50 ms', Math.abs(measure.best.lag) <= 50 && measure.best.error < 5, `${measure.best.lag} ms, ${measure.best.error.toFixed(1)} px`);

  const stored = () => result.evaluate(async () => { const { load } = await import('./store.js'); await new Promise((r) => setTimeout(r, 150)); return JSON.parse(await (await load('montage.json')).text()).edits; });
  const spot = (selector, part = 0.5) => result.$eval(selector, (e, p) => { const b = e.getBoundingClientRect(); return [b.left + b.width * p, b.top + b.height / 2]; }, part);
  await result.bringToFront();
  await result.screenshot({ path: `${out}editeur.png` });
  if (granted) {
    // Cut: press "C" twice, then delete the middle clip.
    const total = measure.duration;
    for (const second of [6, 8]) {
      await result.mouse.click(...(await spot('.ruler', second / total)));
      await result.keyboard.press('c');
    }
    await result.mouse.click(...(await spot('[data-clip="1"]')));
    await result.keyboard.press('Delete');
    let edits = await stored();
    check('middle clip deleted', edits.clips.length === 3 && edits.clips[1].removed && Math.abs(edits.clips[1].start - 6) < 0.05, JSON.stringify(edits.clips));
    check('deleted part announced', await result.$eval('#cut', (e) => !e.hidden));

    // Mouse drag, with intermediate steps.
    const pull = async (from, dx) => {
      await result.mouse.move(...from); await result.mouse.down();
      await result.mouse.move(from[0] + dx, from[1], { steps: 8 }); await result.mouse.up();
    };
    const perSecond = (await result.$eval('.track', (e) => e.getBoundingClientRect().width)) / total;
    await pull(await spot('.trim.start', 0.5), perSecond * 0.6);
    edits = await stored();
    check('start trimmed with the mouse', Math.abs(edits.trimStart - 0.6) < 0.1, edits.trimStart);
    const before = edits.zooms[0];
    await pull(await spot('.zooms .handle.start'), -perSecond * 0.3);
    edits = await stored();
    check('zoom extended with the mouse', Math.abs(before.start - 0.3 - edits.zooms[0].start) < 0.1 && edits.zooms[0].end === before.end, edits.zooms[0].start);
    await result.$eval('#level', (e) => { e.value = 2.4; e.dispatchEvent(new Event('input')); e.dispatchEvent(new Event('change')); });
    edits = await stored();
    check('zoom level set', edits.zooms[0].level === 2.4, edits.zooms[0].level);

    const count = edits.zooms.length;
    await result.click('.zooms .block:last-of-type');
    await result.keyboard.press('Delete');
    const without = (await stored()).zooms.length;
    await result.click('#undo');
    const undone = (await stored()).zooms.length;
    await result.click('#redo'); await result.click('#undo');
    check('zoom deleted, undone, redone', without === count - 1 && undone === count && (await stored()).zooms.length === count);

    // Scenes: a new one at the playhead, adjusted without touching the first.
    await result.mouse.click(...(await spot('.ruler', 9 / total)));
    await result.keyboard.press('s');
    await result.click('#layout label:nth-child(2)');
    edits = await stored();
    check('scene added and laid out', edits.scenes.length === 2 && edits.scenes[0].layout === 'bubble' && edits.scenes[1].layout === 'side' && Math.abs(edits.scenes[1].start - 9) < 0.05, JSON.stringify(edits.scenes));
    await result.screenshot({ path: `${out}editeur-scenes.png` });
    await result.keyboard.press('5');
    check('layout chosen with the keyboard', (await stored()).scenes[1].layout === 'camera');
    await result.click('#undo');
    await pull(await spot('[data-scene]:not([data-scene=s0]) .handle'), perSecond);
    edits = await stored();
    check('scene moved with the mouse', Math.abs(edits.scenes[1].start - 10) < 0.1 && edits.scenes[1].layout === 'side', JSON.stringify(edits.scenes[1]));
    await result.click('#backdrop label:nth-child(6)');
    await result.click('#margin label:nth-child(4)');
    edits = await stored();
    check('backdrop and margin chosen', edits.look.backdrop === 'aurora' && edits.look.margin === 0.1, JSON.stringify(edits.look));
    // The bubble can be dragged from one corner of the picture to another.
    await result.mouse.click(...(await spot('.ruler', 3 / total)));
    const image = await result.$eval('#canvas', (e) => { const b = e.getBoundingClientRect(); return [b.left, b.top, b.width, b.height]; });
    await result.mouse.move(image[0] + image[2] - image[3] * 0.17, image[1] + image[3] * 0.83); await result.mouse.down();
    await result.mouse.move(image[0] + 60, image[1] + 60, { steps: 8 }); await result.mouse.up();
    edits = await stored();
    check('bubble dragged to another corner', edits.scenes[0].corner === 'top-left' && edits.scenes[1].corner === 'bottom-right', JSON.stringify(edits.scenes[0]));
    await result.screenshot({ path: `${out}editeur-glisse.png` });
    await result.click('#undo');
    // After a choice made with the mouse, the keyboard still controls playback.
    await result.click('#shape label:nth-child(1)');
    await result.keyboard.press(' ');
    check('Space plays after a choice', await result.$eval('#play', (e) => e.textContent) === 'Pause');
    await result.keyboard.press(' ');

    // Jumping in the video: never a black frame while waiting for the right one.
    const dark = await result.evaluate(async () => {
      const canvas = document.querySelector('#canvas');
      const ruler = document.querySelector('.ruler').getBoundingClientRect();
      const small = new OffscreenCanvas(1, 1).getContext('2d', { willReadFrequently: true });
      let count = 0;
      for (let i = 0; i < 90; i += 1) {
        if (i % 6 === 0) {
          const at = { bubbles: true, button: 0, clientX: ruler.left + ruler.width * (0.1 + ((i * 7) % 80) / 100), clientY: ruler.top + 5 };
          document.querySelector('.ruler').dispatchEvent(new PointerEvent('pointerdown', at));
          dispatchEvent(new PointerEvent('pointerup', at));
        }
        await new Promise(requestAnimationFrame);
        small.drawImage(canvas, canvas.width * 0.3, canvas.height * 0.25, canvas.width * 0.1, canvas.height * 0.1, 0, 0, 1, 1);
        const [r, g, b] = small.getImageData(0, 0, 1, 1).data;
        if (r + g + b < 30) count += 1;
      }
      return count;
    });
    check('no black flash when seeking', dark === 0, dark);

    // Playback: it skips the deleted part and runs at the right speed.
    await result.mouse.click(...(await spot('.ruler', 5 / total)));
    await result.keyboard.press(' ');
    const played = await result.evaluate(async () => {
      const seen = []; const from = performance.now();
      const total = parseFloat(document.querySelector('#time').textContent.split(':').at(-1));
      while (performance.now() - from < 2500) { await new Promise(requestAnimationFrame); seen.push([performance.now() - from, parseFloat(document.querySelector('.head').style.left), document.querySelector('#cut').hidden]); }
      return { seen, total, playing: document.querySelector('#play').textContent };
    });
    await result.keyboard.press(' ');
    const at = played.seen.map(([, left]) => (left / 100) * total);
    const inside = at.filter((t) => t > 6.02 && t < 7.98).length;
    const advance = at.at(-1) - at[0] - 2;
    check('playback across the cut', played.playing === 'Pause' && inside === 0 && advance > 1.7 && advance < 2.7, `${inside} forbidden frames, ${advance.toFixed(2)} s played in 2.5 s`);
    await result.screenshot({ path: `${out}editeur-monte.png` });

    await result.click('.zooms .block');
    await result.setViewport({ width: 700, height: 760 });
    await result.screenshot({ path: `${out}editeur-etroit.png`, fullPage: true });
    await result.setViewport({ width: 1280, height: 640 });
    await result.$eval('#scale', (e) => { e.value = 4; e.dispatchEvent(new Event('input')); });
    await result.screenshot({ path: `${out}editeur-zoom.png` });
    await result.setViewport({ width: 1280, height: 860 });
    await result.reload();
    await result.waitForFunction(() => document.body.dataset.ready, { timeout });
    check('edits still there after reloading', (await result.$$('.block.removed')).length === 1);

    // Cancel an export along the way, then start again.
    await result.click('#export');
    await result.waitForFunction(() => document.querySelector('#progress').value > 0, { timeout });
    await result.click('#close');
    check('export can be cancelled', await result.$eval('#making', (e) => !e.open));
  }
  // One case per frame rate.
  const heavy = await result.$eval('#size', (e) => parseFloat(e.textContent.replace(/\D+/, '')));
  if (!granted) {
    await result.click('#rate input[value="30"]');
    await result.reload();
    await result.waitForFunction(() => document.body.dataset.ready, { timeout });
    const kept = await result.evaluate(() => [document.querySelector('#rate input:checked').value, parseFloat(document.querySelector('#size').textContent.replace(/\D+/, ''))]);
    check('light video chosen, remembered and half the size', kept[0] === '30' && Math.abs(kept[1] - heavy / 2) <= 1, `${heavy} → ${kept[1]} MB`);
  }
  await result.click('#export');
  await result.waitForFunction(() => ['ready', 'failed'].includes(document.querySelector('#making').dataset.state), { timeout: 40000 });
  const status = await result.$eval('#making', (e) => e.innerText.replaceAll('\n', ' '));

  // The preview and the exported video must show the same thing at the same time.
  const twin = await result.evaluate(async () => {
    const { load } = await import('./store.js');
    const { Preview } = await import('./preview.js');
    const { finalDuration, initial, keptRanges, toSource } = await import('./montage.js');
    const { Input, BlobSource, ALL_FORMATS, VideoSampleSink, AudioSampleSink } = await import('./vendor/mediabunny.min.mjs');
    const read = (file) => new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
    const project = JSON.parse(await (await load('project.json')).text());
    const edits = await load('montage.json').then(async (f) => JSON.parse(await f.text()).edits, () => initial(project));
    const ranges = keptRanges(edits, project.duration);
    const canvas = document.createElement('canvas');
    const preview = await Preview.open(canvas, project, { screen: await load('screen.mp4'), camera: project.camera && await load('camera.mp4') }, () => {});
    preview.setEdits(edits);
    const small = new OffscreenCanvas(320, 200).getContext('2d', { willReadFrequently: true });
    const pixels = (draw) => { draw(); return small.getImageData(0, 0, 320, 200).data.slice(); };
    const track = await read(await load('final.mp4')).getPrimaryVideoTrack();
    const sink = new VideoSampleSink(track);
    const total = finalDuration(ranges);
    const gaps = [];
    for (let k = 0; k < 12; k += 1) {
      const index = Math.floor(((k + 0.5) / 12) * total * 60);
      preview.seek(toSource(ranges, (index + 0.5) / 60));
      await new Promise((done) => setTimeout(done, 120));
      const mine = pixels(() => small.drawImage(canvas, 0, 0, 320, 200));
      const sample = await sink.getSample((index + 0.5) / 60);
      const theirs = pixels(() => sample.draw(small, 0, 0, 320, 200));
      sample.close();
      let sum = 0;
      for (let i = 0; i < mine.length; i += 1) sum += Math.abs(mine[i] - theirs[i]);
      gaps.push(sum / mine.length);
    }
    // Sound: envelope of the original, edited, against that of the export.
    const envelope = async (name) => {
      const sound = await read(await load(name)).getPrimaryAudioTrack();
      const levels = [];
      for await (const sample of new AudioSampleSink(sound).samples()) {
        const data = new Float32Array(sample.numberOfFrames);
        sample.copyTo(data, { format: 'f32-planar', planeIndex: 0 });
        for (let i = 0; i < data.length; i += 1) { const at = Math.floor((sample.timestamp + i / sample.sampleRate) * 200); if (at >= 0) levels[at] = Math.max(levels[at] ?? 0, Math.abs(data[i])); }
        sample.close();
      }
      return levels;
    };
    let lag = null;
    if (project.mic) {
      const [source, edited] = [await envelope('voice.mp4'), await envelope('final.mp4')];
      let best = -1;
      for (let shift = -40; shift <= 40; shift += 1) {
        let dot = 0, a = 0, b = 0;
        for (let i = 0; i < edited.length; i += 1) {
          const x = edited[i] ?? 0;
          const y = source[Math.floor((toSource(ranges, (i + shift + 0.5) / 200) - project.mic.start) * 200)] ?? 0;
          dot += x * y; a += x * x; b += y * y;
        }
        const likeness = dot / Math.sqrt(a * b);
        if (likeness > best) { best = likeness; lag = { ms: shift * 5, likeness }; }
      }
    }
    // The bubble must be there from the first frame, even if the camera started slightly after the screen.
    let bubble = null;
    if (project.camera) {
      const first = await sink.getSample(0);
      const full = new OffscreenCanvas(first.displayWidth, first.displayHeight).getContext('2d');
      first.draw(full, 0, 0);
      const { width: w, height: h } = full.canvas;
      const side = Math.min(w, h);
      bubble = [...full.getImageData(Math.round(w - side * 0.175), Math.round(h - side * 0.085), 1, 1).data];
      first.close();
    }
    return { bubble, gaps, lag, expected: total, camera: project.camera };
  });
  check('preview identical to the video', Math.max(...twin.gaps) < 4, `max mean difference ${Math.max(...twin.gaps).toFixed(2)} / 255`);
  if (granted) check('bubble from the first frame', twin.bubble[1] > 90 && twin.bubble[0] < 80, twin.bubble);
  if (granted) check('voice edited in the right place', Math.abs(twin.lag.ms) <= 10 && twin.lag.likeness > 0.9, JSON.stringify(twin.lag));
  const final = await result.evaluate(async () => {
    const { load } = await import('./store.js');
    const { Input, BlobSource, ALL_FORMATS, VideoSampleSink, AudioSampleSink } = await import('./vendor/mediabunny.min.mjs');
    const project = JSON.parse(await (await load('project.json')).text());
    const input = new Input({ source: new BlobSource(await load('final.mp4')), formats: ALL_FORMATS });
    const video = await input.getPrimaryVideoTrack();
    const audio = await input.getPrimaryAudioTrack();
    let peak = 0, sound = 0;
    if (audio) for await (const sample of new AudioSampleSink(audio).samples()) {
      const data = new Float32Array(sample.allocationSize({ format: 'f32-planar', planeIndex: 0 }) / 4);
      sample.copyTo(data, { format: 'f32-planar', planeIndex: 0 });
      for (const value of data) peak = Math.max(peak, Math.abs(value));
      sound = sample.timestamp + sample.duration;
      sample.close();
    }
    return { camera: project.camera, mic: project.mic, warnings: project.warnings, dropped: project.dropped, screenGap: project.screenGap, duration: await video.computeDuration(), fps: (await video.computePacketStats()).averagePacketRate, bitrate: ((await load('final.mp4')).size * 8) / (await video.computeDuration()), sound, peak };
  });
  console.log(JSON.stringify(final));
  check('requested frame rate', Math.abs(final.fps - (granted ? 60 : 30)) < 0.5, final.fps);
  check('bitrate under control', final.bitrate < (granted ? 5.5e6 : 2.8e6), `${(final.bitrate / 1e6).toFixed(1)} Mb/s`);
  check('edited duration respected', Math.abs(final.duration - twin.expected) < 0.03, `${final.duration.toFixed(2)} / ${twin.expected.toFixed(2)} s`);
  check('no dropped frame', final.dropped.screen + final.dropped.camera === 0, JSON.stringify(final.dropped));
  if (granted) {
    check('camera in sync with the video', final.camera?.start < 0.2 && final.camera.start > -5, final.camera?.start);
    check('smooth camera', final.camera?.gap < 0.5, `${final.camera?.gap.toFixed(2)} s`);
    check('voice in sync with the video', final.mic?.start < 0.2 && final.mic.start > -5, final.mic?.start);
    check('voice present to the end', final.peak > 0.05 && Math.abs(final.sound - final.duration) < 0.15, `${final.sound.toFixed(2)} / ${final.duration.toFixed(2)} s`);
  } else {
    check('no camera or sound without permission', !final.camera && !final.mic && final.sound === 0);
  }
  const menu = await worker.evaluate(() => chrome.action.getPopup({}));
  check('menu back after stopping', menu.endsWith('popup.html'));
  check('export', await result.$eval('#making', (e) => e.dataset.state === 'ready'), status);
  check('no error in the editor', errors.length === 0, errors.join(' | '));
  for (const [name, code] of [['raw.mp4', "import('./store.js').then(s=>s.load('screen.mp4'))"], ['final.mp4', "fetch(document.querySelector('#save').href).then(r=>r.blob())"]]) {
    const data = await result.evaluate(`(async()=>{const b=await ${code};return await new Promise(r=>{const f=new FileReader();f.onload=()=>r(f.result.split(',')[1]);f.readAsDataURL(b)})})()`);
    writeFileSync(out + name, Buffer.from(data, 'base64'));
  }
} catch (error) {
  failed = true;
  console.log('FAIL', error);
} finally {
  await browser.close();
  server.close();
}
process.exit(failed ? 1 : 0);
