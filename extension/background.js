// The menu (popup.html) starts recording; while it runs, recording.html offers pause and stop.
// State lives in the offscreen document: the service worker can be shut down at any time.

import { failure, readable, t } from './text.js';

const OFFSCREEN = 'offscreen.html';

async function hasOffscreen() {
  const found = await chrome.runtime.getContexts({ contextTypes: ['OFFSCREEN_DOCUMENT'] });
  return found.length > 0;
}

function badge(text, title, color = '#e34536') {
  chrome.action.setBadgeBackgroundColor({ color });
  chrome.action.setBadgeText({ text });
  chrome.action.setTitle({ title });
}

// USER origin: wins over every style on the site. The attribute lets watch.js read the original cursor.
const hidden = (target) => ({
  target, origin: 'USER',
  css: '*:not([data-clicglove-peek]), *::before, *::after { cursor: none !important; }'
});

// A changing page triggers several injections: run them one by one, or the hiding styles pile up and outlive the recording.
let turn = Promise.resolve();
function inTurn(work) {
  const result = turn.then(work);
  turn = result.catch(() => {});
  return result;
}

const ask = async (tabId, func) => (await chrome.scripting.executeScript({ target: { tabId }, func, injectImmediately: true }))[0]?.result;

/** A stuck embedded frame must not hold up the start or the stop. */
const within = (work, ms, otherwise) => Promise.race([work.catch(() => otherwise), new Promise((resolve) => setTimeout(resolve, ms, otherwise))]);

const probe = () => ({ tracked: Boolean(window.__clicgloveStop), masked: getComputedStyle(document.documentElement).cursor === 'none' });
/** State of every embedded frame Chrome lets us reach. */
const probeFrames = async (tabId) => (await within(chrome.scripting.executeScript({ target: { tabId, allFrames: true }, func: probe, injectImmediately: true }), 1000, []))
  .filter(({ frameId, result }) => frameId !== 0 && result);

/** The real cursor is hidden only once ours is in place: the page is never without a cursor. */
async function equip(target, state, files) {
  if (!state.tracked) await chrome.scripting.executeScript({ target, files, injectImmediately: true });
  if (!state.masked) await chrome.scripting.insertCSS(hidden(target));
}

async function inject(tabId, last = null) {
  const target = { tabId };
  const page = await ask(tabId, probe);
  if (!page.tracked) {
    const zoom = await chrome.tabs.getZoom(tabId);
    await chrome.scripting.executeScript({ target, func: (from) => { globalThis.__clicgloveFrom = from; }, args: [{ last, zoom }], injectImmediately: true });
  }
  await equip(target, page, ['cursor.js', 'watch.js', 'tracker.js']);
  // One by one: a frame can vanish in the meantime without affecting the others.
  const frames = await probeFrames(tabId);
  await Promise.all(frames.map(({ frameId, result }) => within(equip({ tabId, frameIds: [frameId] }, result, ['watch.js', 'relay.js']), 1000)));
}

async function restore(tabId) {
  // Repeat while a document still hides the cursor; if the site hides it itself, don't insist.
  for (let i = 0; i < 4; i += 1) {
    await chrome.scripting.removeCSS(hidden({ tabId })).catch(() => {});
    const [page, frames] = await Promise.all([ask(tabId, probe).catch(() => null), probeFrames(tabId)]);
    const masked = frames.filter(({ result }) => result.masked);
    await Promise.all(masked.map(({ frameId }) => within(chrome.scripting.removeCSS(hidden({ tabId, frameIds: [frameId] })), 1000)));
    if (!page?.masked && !masked.length) break;
  }
  await chrome.tabs.sendMessage(tabId, { type: 'clicglove-stop' }).catch(() => {});
}

async function send(type, data) {
  const answer = await chrome.runtime.sendMessage({ to: 'offscreen', type, ...data });
  if (answer?.error) throw new Error(answer.error);
  return answer;
}

const filming = () => badge('REC', t('recordingNow'));

/** Nothing is running anymore: the icon opens the start menu again. */
function ready() {
  badge('', 'Clicglove');
  chrome.action.setPopup({ popup: 'popup.html' });
}

async function start({ tabId, camera, mic }) {
  if (!(await hasOffscreen())) {
    await chrome.offscreen.createDocument({
      url: OFFSCREEN,
      reasons: ['USER_MEDIA'],
      justification: 'Record the tab chosen by the user, with their camera and microphone.'
    });
  }
  if ((await send('state')).recording) throw failure('alreadyRecording');
  // The tab first: a protected page must be refused before the camera turns on.
  const view = await ask(tabId, () => ({ width: innerWidth, height: innerHeight, ratio: devicePixelRatio }));
  try {
    await send('prepare', { camera, mic, view });
    const streamId = await chrome.tabCapture.getMediaStreamId({ targetTabId: tabId });
    await send('start', { streamId, view, tabId });
    await inTurn(() => inject(tabId));
  } catch (error) {
    await inTurn(() => restore(tabId));
    await send('abandon');
    throw error;
  }
  await chrome.action.setPopup({ popup: 'recording.html' });
  filming();
}

async function stop() {
  // The video ends here: the return of the real cursor is not in it.
  const { tabId } = await send('mark');
  await inTurn(() => restore(tabId));
  try {
    await send('stop');
  } finally {
    ready();
  }
  await chrome.tabs.create({ url: 'editor.html' });
}

async function toggle() {
  const { recording, paused } = await send('toggle');
  if (!recording) return;
  if (paused) badge('II', t('paused'), '#a8641c');
  else filming();
  chrome.runtime.sendMessage({ type: 'paused' }).catch(() => {});
}

let busy = false;
/** An order from the menu or the keyboard, one at a time. */
async function obey(work) {
  // While starting, the menu is only replaced once everything is in place.
  if (busy || !(await chrome.action.getPopup({})).endsWith('recording.html')) return;
  busy = true;
  try {
    if ((await hasOffscreen()) && (await send('state')).recording) await work();
    else ready();
  } catch (error) {
    console.error(error);
    badge('!', t('recordingFailed', readable(error.message)));
    throw error;
  } finally {
    busy = false;
  }
}

const orders = { toggle, stop };
chrome.commands.onCommand.addListener((name) => obey({ pause: toggle, stop }[name]).catch(() => {}));

// Put tracking back as soon as the new page arrives, then again once it has loaded.
chrome.tabs.onUpdated.addListener(async (tabId, change) => {
  if (!change.status || !(await hasOffscreen())) return;
  const state = await send('state').catch(() => null);
  if (!state?.recording || state.tabId !== tabId) return;
  if (change.status === 'loading') send('leaving').catch(() => {});
  try {
    await inTurn(async () => {
      const current = await send('state');
      if (current?.recording && !current.ending) await inject(tabId, state.last);
    });
  } catch {
    if (change.status === 'complete') send('tracking-lost').catch(() => {});
  }
});

/** An embedded frame appeared or moved to another page. */
function followFrames(tabId) {
  inTurn(async () => {
    const state = await send('state');
    if (state?.recording && !state.ending && state.tabId === tabId) await inject(tabId, state.last);
  }).catch(() => {});
}

chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (message.type === 'capture-ended') {
    inTurn(() => restore(message.tabId));
    ready();
    chrome.tabs.create({ url: 'editor.html' });
    return;
  }
  if (message.to !== 'background') return;
  // Mouse seen in an embedded frame: the page positions it and draws the cursor.
  if (message.type === 'relay') {
    chrome.tabs.sendMessage(sender.tab.id, { type: 'clicglove-frame', event: message.event }, { frameId: 0 }).catch(() => {});
    return;
  }
  if (message.type === 'frames') { followFrames(sender.tab.id); return; }
  const work = message.type === 'record' ? start(message) : message.type in orders && obey(orders[message.type]);
  if (!work) return;
  work.then(() => reply({ ok: true }), (error) => reply({ error: error.message }));
  return true;
});

// Access to all sites is requested from a button: Chrome refuses the request without a real click.
chrome.runtime.onInstalled.addListener(({ reason }) => {
  if (reason === 'install') chrome.tabs.create({ url: 'welcome.html' });
});
