// Records with pauses, then checks that nothing that happens during them gets into the video: node test/pause.mjs
import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, mkdtempSync, realpathSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { launch } from '../scripts/browser.mjs';

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
let failed = false;
const check = (name, ok, detail = '') => { if (!ok) failed = true; console.log(ok ? 'ok ' : 'FAIL', name, detail); };
// The page only moves when its color changes: Chrome then sends no frame in between.
const server = createServer((_, response) => {
  response.setHeader('content-type', 'text/html; charset=utf-8');
  response.end('<!doctype html><title>Pause</title><style>body{margin:0;height:100vh;background:#f00}</style>');
}).listen(0);
const workspace = realpathSync(mkdtempSync(`${tmpdir()}/clicglove-pause-`));
const extensionPath = `${workspace}/extension`;
cpSync(new URL('../extension', import.meta.url), extensionPath, { recursive: true });
const id = createHash('sha256').update(extensionPath).digest('hex').slice(0, 32).replace(/./g, (c) => 'abcdefghijklmnop'[parseInt(c, 16)]);
const allow = { [`chrome-extension://${id}/,*`]: { setting: 1 } };
mkdirSync(`${workspace}/profile/Default`, { recursive: true });
writeFileSync(`${workspace}/profile/Default/Preferences`, JSON.stringify({ profile: { content_settings: { exceptions: { media_stream_camera: allow, media_stream_mic: allow } } } }));
const browser = await launch({
  userDataDir: `${workspace}/profile`, pipe: true, defaultViewport: null, enableExtensions: [extensionPath],
  args: ['--window-size=1280,860', '-AppleLanguages', '(fr)', '--lang=fr', '--use-fake-device-for-media-stream']
});
try {
  const timeout = 15000;
  const welcome = await (await browser.waitForTarget((t) => t.type() === 'page' && t.url().endsWith('welcome.html'), { timeout })).asPage();
  await welcome.waitForFunction(() => document.body.dataset.ready, { timeout });
  await welcome.evaluate(async () => (await import('./settings.js')).change({ camera: true, mic: true }));
  const page = await browser.newPage();
  await page.goto(`http://localhost:${server.address().port}/`);
  await page.bringToFront();
  const worker = await (await browser.waitForTarget((t) => t.type() === 'service_worker', { timeout })).worker();
  const extension = [...(await browser.extensions()).values()][0];
  const badge = () => worker.evaluate(() => chrome.action.getBadgeText({}));
  const until = async (text) => { for (let i = 0; i < 100; i += 1) { if ((await badge()) === text) return; await wait(50); } throw new Error(`badge "${text}" never shown: ${await badge()}`); };
  const menu = async (name) => {
    await page.triggerExtensionAction(extension);
    const popup = await (await browser.waitForTarget((t) => t.url().endsWith(name), { timeout })).asPage();
    await popup.waitForFunction(() => document.body.dataset.ready, { timeout });
    return popup;
  };
  const paint = (color) => page.evaluate((value) => { document.body.style.background = value; }, color);
  const closed = async () => { for (let i = 0; i < 40; i += 1) { if (!browser.targets().some((t) => t.url().endsWith('recording.html'))) return true; await wait(50); } return false; };

  const start = await menu('popup.html');
  start.click('#record').catch(() => {});
  await until('REC');
  const began = Date.now();
  await page.mouse.move(300, 300);
  await wait(1500);
  await page.mouse.down();

  const first = await menu('recording.html');
  await first.click('#pause');
  await until('II');
  let live = Date.now() - began;
  const pausedAt = Date.now();
  await first.waitForFunction(() => document.body.classList.contains('paused'), { timeout });
  const [label, button, clock] = await first.evaluate(() => [document.querySelector('#label').textContent, document.querySelector('#pause span').textContent, document.querySelector('#time').textContent]);
  check('menu while paused', label === 'En pause' && button === 'Reprendre', `${label}, ${button}`);
  await first.screenshot({ path: `${workspace}/menu.png` });
  await paint('#00f');
  await page.mouse.up();
  await page.mouse.click(700, 400);
  await page.keyboard.type('secret');
  await wait(2500);
  check('the timer stops', (await first.$eval('#time', (e) => e.textContent)) === clock, clock);
  // The page changes while paused, then nothing moves: resuming must show that last state.
  await paint('#0f0');
  await wait(400);
  first.click('#pause').catch(() => {});
  await until('REC');
  const resumedAt = Date.now();
  check('menu closed on resuming', await closed());
  await wait(1800);
  await page.mouse.click(500, 500);
  await paint('#ff0');
  const clickedAt = live + Date.now() - resumedAt;
  await wait(1200);

  // Second pause, then stop without resuming.
  const second = await menu('recording.html');
  await second.click('#pause');
  await until('II');
  live += Date.now() - resumedAt;
  await paint('#00f');
  await wait(1500);
  second.click('#stop').catch(() => {});
  const editor = await (await browser.waitForTarget((t) => t.type() === 'page' && t.url().endsWith('editor.html'), { timeout })).asPage();
  await editor.waitForFunction(() => document.body.dataset.ready, { timeout });
  const seen = await editor.evaluate(async () => {
    const { load } = await import('./store.js');
    const { initial } = await import('./montage.js');
    const { Input, BlobSource, ALL_FORMATS, VideoSampleSink, AudioSampleSink } = await import('./vendor/mediabunny.min.mjs');
    const project = JSON.parse(await (await load('project.json')).text());
    const open = async (name) => new Input({ source: new BlobSource(await load(name)), formats: ALL_FORMATS });
    const context = new OffscreenCanvas(8, 8).getContext('2d', { willReadFrequently: true });
    const colors = [];
    let monotone = true, last = -1;
    for await (const sample of new VideoSampleSink(await (await open('screen.mp4')).getPrimaryVideoTrack()).samples()) {
      sample.draw(context, 0, 0, 8, 8);
      const [r, g, b] = context.getImageData(7, 0, 1, 1).data;
      const name = b > 128 ? 'blue' : r > 128 ? (g > 128 ? 'yellow' : 'red') : 'green';
      if (colors.at(-1)?.name !== name) colors.push({ name, time: sample.timestamp });
      monotone &&= sample.timestamp > last;
      last = sample.timestamp;
      sample.close();
    }
    const camera = await (await open('camera.mp4')).getPrimaryVideoTrack();
    let hole = 0, before = null;
    for await (const sample of new VideoSampleSink(camera).samples()) { if (before !== null) hole = Math.max(hole, sample.timestamp - before); before = sample.timestamp; sample.close(); }
    let voice = 0, silence = 0;
    for await (const sample of new AudioSampleSink(await (await open('voice.mp4')).getPrimaryAudioTrack()).samples()) { silence = Math.max(silence, sample.timestamp - voice); voice = sample.timestamp + sample.duration; sample.close(); }
    return { colors, monotone, hole, silence, voiceEnd: voice + project.mic.start, cameraEnd: before + project.camera.start, duration: project.duration, pauses: project.pauses, dropped: project.dropped, gap: project.camera.gap, warnings: project.warnings, pointer: project.pointer, edits: initial(project), clips: document.querySelectorAll('.clip').length };
  });
  console.log(JSON.stringify({ ...seen, pointer: seen.pointer.length, paused: (resumedAt - pausedAt) / 1000 }));
  check('nothing recorded while paused', seen.colors.map((c) => c.name).join() === 'red,green,yellow', seen.colors.map((c) => c.name).join());
  check('resuming shows the page as it is', Math.abs(seen.colors[1].time - seen.pauses[0]) < 0.05, `${seen.colors[1].time.toFixed(3)} / ${seen.pauses[0].toFixed(3)} s`);
  check('pauses left out of the duration', Math.abs(seen.duration - live / 1000) < 0.6, `${seen.duration.toFixed(2)} / ${(live / 1000).toFixed(2)} s`);
  check('frames in order', seen.monotone);
  check('camera in sync to the end', Math.abs(seen.cameraEnd - seen.duration) < 0.15 && seen.hole < 0.3, `${seen.cameraEnd.toFixed(2)} / ${seen.duration.toFixed(2)} s, gap ${seen.hole.toFixed(2)}`);
  check('voice in sync to the end', Math.abs(seen.voiceEnd - seen.duration) < 0.15 && seen.silence < 0.05, `${seen.voiceEnd.toFixed(2)} / ${seen.duration.toFixed(2)} s, gap ${seen.silence.toFixed(3)}`);
  const downs = seen.pointer.filter((e) => e.type === 'down');
  check('clicks and keys from the pause ignored', downs.length === 2 && !seen.pointer.some((e) => e.type === 'key'), downs.map((e) => e.time.toFixed(2)).join());
  check('button released while paused', !seen.pointer.find((e) => e.time >= seen.pauses[0])?.pressed);
  const yellow = seen.colors[2]?.time;
  check('mouse in sync after resuming', Math.abs(downs[1].time - yellow) < 0.15 && Math.abs(downs[1].time - clickedAt / 1000) < 0.6, `click ${downs[1].time.toFixed(3)}, frame ${yellow?.toFixed(3)} s`);
  check('one clip per resume', seen.edits.clips.length === 2 && seen.pauses.length === 1, JSON.stringify(seen.edits.clips));
  check('no warning', !seen.warnings.length && seen.dropped.screen + seen.dropped.camera === 0, seen.warnings.join());
  // A recording made with version 1.0, whose files had French names.
  await editor.evaluate(async () => {
    const folder = await navigator.storage.getDirectory();
    for (const [name, old] of [['project.json', 'projet.json'], ['screen.mp4', 'ecran.mp4'], ['voice.mp4', 'voix.mp4']]) await (await folder.getFileHandle(name)).move(old);
  });
  await editor.reload();
  await editor.waitForFunction(() => document.body.dataset.ready, { timeout });
  check('recording from version 1.0 still opens', (await editor.evaluate(() => document.body.dataset.ready)) === 'yes');
} catch (error) {
  failed = true;
  console.log('FAIL', error);
} finally {
  await browser.close();
  server.close();
}
process.exit(failed ? 1 : 0);
