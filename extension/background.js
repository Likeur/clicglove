// Le menu (popup.html) lance l'enregistrement ; un clic sur l'icône l'arrête et ouvre le résultat.
// L'état vit dans le document hors écran : le service worker peut être arrêté à tout moment.

import { failure, readable, t } from './text.js';

const OFFSCREEN = 'offscreen.html';

async function hasOffscreen() {
  const found = await chrome.runtime.getContexts({ contextTypes: ['OFFSCREEN_DOCUMENT'] });
  return found.length > 0;
}

function badge(text, title) {
  chrome.action.setBadgeBackgroundColor({ color: '#e34536' });
  chrome.action.setBadgeText({ text });
  chrome.action.setTitle({ title });
}

// Origine USER : l'emporte sur tous les styles du site. L'attribut sert à watch.js pour lire le curseur d'origine.
const hidden = (target) => ({
  target, origin: 'USER',
  css: '*:not([data-clicglove-peek]), *::before, *::after { cursor: none !important; }'
});

// Une page qui change déclenche plusieurs poses : l'une après l'autre, sinon le masquage s'empile et survit à l'arrêt.
let turn = Promise.resolve();
function inTurn(work) {
  const result = turn.then(work);
  turn = result.catch(() => {});
  return result;
}

const ask = async (tabId, func) => (await chrome.scripting.executeScript({ target: { tabId }, func, injectImmediately: true }))[0]?.result;

/** Un contenu intégré bloqué ne doit retenir ni le départ ni l'arrêt. */
const within = (work, ms, otherwise) => Promise.race([work.catch(() => otherwise), new Promise((resolve) => setTimeout(resolve, ms, otherwise))]);

const probe = () => ({ tracked: Boolean(window.__clicgloveStop), masked: getComputedStyle(document.documentElement).cursor === 'none' });
/** État de chaque contenu intégré auquel Chrome nous donne accès. */
const probeFrames = async (tabId) => (await within(chrome.scripting.executeScript({ target: { tabId, allFrames: true }, func: probe, injectImmediately: true }), 1000, []))
  .filter(({ frameId, result }) => frameId !== 0 && result);

/** Le vrai curseur n'est masqué qu'une fois le nôtre en place : la page n'est jamais sans curseur. */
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
  // Un par un : l'un d'eux peut disparaître entre-temps sans gêner les autres.
  const frames = await probeFrames(tabId);
  await Promise.all(frames.map(({ frameId, result }) => within(equip({ tabId, frameIds: [frameId] }, result, ['watch.js', 'relay.js']), 1000)));
}

async function restore(tabId) {
  // Tant qu'un document masque encore le curseur ; si le site le fait lui-même, on n'insiste pas.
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

/** Pendant l'enregistrement, un clic sur l'icône arrête ; le reste du temps, il ouvre le menu. */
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
  // D'abord l'onglet : une page protégée doit être refusée avant d'allumer la caméra.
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
  await chrome.action.setPopup({ popup: '' });
  badge('REC', t('stopRecording'));
}

async function stop() {
  // La vidéo s'arrête ici : le retour du vrai curseur n'y figure pas.
  const { tabId } = await send('mark');
  await inTurn(() => restore(tabId));
  try {
    await send('stop');
  } finally {
    ready();
  }
  await chrome.tabs.create({ url: 'editor.html' });
}

let busy = false;
chrome.action.onClicked.addListener(async () => {
  if (busy) return;
  busy = true;
  try {
    if ((await hasOffscreen()) && (await send('state')).recording) await stop();
    else ready();
  } catch (error) {
    console.error(error);
    badge('!', t('recordingFailed', readable(error.message)));
  } finally {
    busy = false;
  }
});

// On remet le suivi en place dès que la nouvelle page arrive, puis une fois chargée.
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

/** Un contenu intégré est arrivé ou a changé de page. */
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
  // Souris vue dans un contenu intégré : la page la place et dessine le curseur.
  if (message.type === 'relay') {
    chrome.tabs.sendMessage(sender.tab.id, { type: 'clicglove-frame', event: message.event }, { frameId: 0 }).catch(() => {});
    return;
  }
  if (message.type === 'frames') { followFrames(sender.tab.id); return; }
  if (message.type !== 'record') return;
  start(message).then(() => reply({ ok: true }), (error) => reply({ error: error.message }));
  return true;
});

// L'accès à tous les sites se demande depuis un bouton : Chrome refuse la demande hors d'un vrai clic.
chrome.runtime.onInstalled.addListener(({ reason }) => {
  if (reason === 'install') chrome.tabs.create({ url: 'welcome.html' });
});
