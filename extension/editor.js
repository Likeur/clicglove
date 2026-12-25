import { offerAllSites } from './access.js';
import { arrange, LAYOUTS } from './layout.js';
import { addScene, addZoom, changeScene, changeZoom, clipAt, clipEnd, initial, removeScene, removeZoom, sceneAt, split, toggleClip, upgrade } from './montage.js';
import { Panel } from './panel.js';
import { Preview } from './preview.js';
import { exportMovie, movieSize } from './render.js';
import { change, settings } from './settings.js';
import { load, save } from './store.js';
import { number, readable, t, translate } from './text.js';
import { clock, Timeline } from './timeline.js';

translate();

const $ = (id) => document.getElementById(id);
const say = (text) => { $('status').textContent = text; };
const optional = (name) => load(name).catch(() => null);

let project;
let screen;
let preview;
let timeline;
let panel;
let edits;
let selection = null;
let shown = null;
const past = [];
const future = [];

/** Affiche un montage sans le retenir : c'est ce qui se passe pendant qu'on glisse. */
function show(next) {
  edits = next;
  preview.setEdits(edits);
  timeline.update(edits, selection);
  showPanels();
  showTime();
}

let saved;
/** Retient un montage : il devient annulable, et on le retrouve en rouvrant la page. */
function commit(next, from = saved) {
  if (next === from) { show(next); return; }
  past.push(from);
  future.length = 0;
  keep(next);
}

function keep(next) {
  saved = next;
  if (selection?.zoom && !next.zooms.some((zoom) => zoom.id === selection.zoom)) selection = null;
  if (selection?.clip >= next.clips.length) selection = null;
  if (selection?.scene && !next.scenes.some((scene) => scene.id === selection.scene)) selection = null;
  show(next);
  $('undo').disabled = !past.length;
  $('redo').disabled = !future.length;
  save('montage.json', JSON.stringify({ id: project.id, edits: next })).catch(() => say(t('editsNotSaved')));
}

function travel(from, to) {
  if (!from.length) return;
  to.push(saved);
  keep(from.pop());
}

function select(next) {
  selection = next;
  timeline.update(edits, selection);
  showPanels();
}

function showPanels() {
  const zoom = edits.zooms.find((z) => z.id === selection?.zoom);
  $('zoom').hidden = !zoom;
  if (zoom) {
    $('level').value = zoom.level;
    $('levelText').textContent = `${number(zoom.level, 1)}×`;
  }
  const clip = edits.clips[selection?.clip];
  $('clip').hidden = !clip;
  if (clip) {
    const length = clipEnd(edits, selection.clip, project.duration) - clip.start;
    $('clipText').textContent = t(clip.removed ? 'secondsRemoved' : 'seconds', number(length, 1));
    $('removeClip').textContent = t(clip.removed ? 'restoreClip' : 'removeClip');
  }
  showScene();
}

/** Le panneau règle toujours la scène qu'on voit, celle sous la tête de lecture. */
function showScene() {
  const scene = sceneAt(edits, preview.time);
  shown = scene;
  panel.show(scene, edits.look);
  timeline.setScene(scene.id);
  const several = edits.scenes.length > 1;
  $('sceneText').textContent = several ? t('sceneOf', edits.scenes.indexOf(scene) + 1, edits.scenes.length) : '';
  $('removeScene').hidden = !several;
}

function pick(name, value) {
  if (name === 'margin' || name === 'backdrop') commit({ ...edits, look: { ...edits.look, [name]: value } });
  else commit(changeScene(edits, sceneAt(edits, preview.time).id, { [name]: value }));
  preview.settle();
}

function showTime() {
  const final = preview.finalTime;
  const ended = preview.time >= preview.ranges.at(-1).end - 1e-6;
  $('cut').hidden = final !== null || ended;
  $('time').textContent = `${ended ? clock(preview.length, 1) : final === null ? '–' : clock(final, 1)} / ${clock(preview.length, 1)}`;
  $('play').textContent = t(preview.playing ? 'pause' : 'play');
  $('size').textContent = t('about', number(Math.max(1, movieSize(project, preview.length, settings().fps) / 1e6)));
  if (sceneAt(edits, preview.time) !== shown) showScene();
}

const playPause = () => (preview.playing ? preview.pause() : preview.play());

function cut() {
  const next = split(edits, preview.time, project.duration);
  if (next === edits) { say(t('splitTooClose')); return; }
  say('');
  selection = { clip: clipAt(next, preview.time) };
  commit(next);
}

function insertZoom() {
  const next = addZoom(edits, preview.time, project.duration);
  if (!next) { say(t('zoomNoRoom')); return; }
  say('');
  selection = { zoom: next.zooms.find((zoom) => !edits.zooms.includes(zoom)).id };
  commit(next);
}

function insertScene() {
  if (!project.camera) return;
  const next = addScene(edits, preview.time, project.duration);
  if (!next) { say(t('sceneNoRoom')); return; }
  say('');
  selection = { scene: sceneAt(next, preview.time).id };
  commit(next);
}

function removeSelected() {
  if (selection?.scene) commit(removeScene(edits, selection.scene));
  else if (selection?.zoom) commit(removeZoom(edits, selection.zoom));
  else if (selection?.clip !== undefined) {
    const next = toggleClip(edits, selection.clip, project.duration);
    say(next === edits ? t('keepOneClip') : '');
    commit(next);
  }
}

const keys = {
  ' ': playPause,
  c: cut,
  z: insertZoom,
  s: insertScene,
  ...Object.fromEntries(LAYOUTS.map((layout, index) => [index + 1, () => { if (project.camera) pick('layout', layout); }])),
  Delete: removeSelected,
  Backspace: removeSelected,
  ArrowLeft: (event) => preview.step(event.shiftKey ? -60 : -1),
  ArrowRight: (event) => preview.step(event.shiftKey ? 60 : 1),
  Escape: () => select(null)
};

addEventListener('keydown', (event) => {
  if (!preview || document.querySelector('dialog[open]')) return;
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'z') {
    event.preventDefault();
    if (event.shiftKey) travel(future, past);
    else travel(past, future);
    return;
  }
  if (event.metaKey || event.ctrlKey || event.altKey) return;
  // Une réglette ou un choix garde ses flèches ; le reste du clavier commande toujours le montage.
  if (event.target.matches('input') && /^(Arrow|Home|End|Page)/.test(event.key)) return;
  const work = keys[event.key.length === 1 ? event.key.toLowerCase() : event.key];
  if (!work) return;
  event.preventDefault();
  work(event);
});
// Espace lit la vidéo partout, même quand un bouton a le clavier. Entrée continue de l'activer.
addEventListener('keyup', (event) => { if (event.key === ' ' && event.target.matches('button, input') && !document.querySelector('dialog[open]')) event.preventDefault(); });

/** Point de l'aperçu en hauteurs d'image, l'unité de layout.js. */
function pointOn(event) {
  const box = $('canvas').getBoundingClientRect();
  return { x: (event.clientX - box.left) / box.height, y: (event.clientY - box.top) / box.height };
}

function overBubble(event) {
  const scene = sceneAt(edits, preview.time);
  if (!project.camera || scene.layout !== 'bubble') return false;
  const { x, y } = pointOn(event);
  const { camera } = arrange(scene, edits.look.margin, preview.aspect);
  return x > camera.x && x < camera.x + camera.w && y > camera.y && y < camera.y + camera.h;
}

/** La bulle se glisse aussi dans l'image, vers le coin de son choix. */
function holdBubble(event) {
  if (event.button !== 0 || !overBubble(event)) return;
  event.preventDefault();
  preview.pause();
  const from = edits;
  const { id } = sceneAt(edits, preview.time);
  const stop = new AbortController();
  const move = (e) => {
    const { x, y } = pointOn(e);
    const corner = `${y < 0.5 ? 'top' : 'bottom'}-${x < preview.aspect / 2 ? 'left' : 'right'}`;
    if (corner === sceneAt(edits, preview.time).corner) return;
    show(changeScene(edits, id, { corner }));
    preview.settle();
  };
  const end = (e) => {
    stop.abort();
    if (e.type === 'pointercancel') show(from);
    else if (edits !== from) commit(edits);
    preview.settle();
  };
  addEventListener('pointermove', move, { signal: stop.signal });
  for (const type of ['pointerup', 'pointercancel']) addEventListener(type, end, { signal: stop.signal });
}

async function create() {
  preview.pause();
  const stop = new AbortController();
  const snapshot = edits;
  const began = performance.now();
  URL.revokeObjectURL($('save').href);
  $('save').hidden = true;
  $('progress').hidden = false;
  $('progress').value = 0;
  $('making').dataset.state = 'busy';
  $('makingTitle').textContent = t('creating');
  $('makingText').textContent = t('percent', 0);
  $('close').textContent = t('cancel');
  $('making').showModal();
  $('making').addEventListener('close', () => stop.abort(), { once: true });
  try {
    const movie = await exportMovie(screen, project, snapshot, {
      fps: settings().fps,
      signal: stop.signal,
      onProgress: (part) => { $('progress').value = part; $('makingText').textContent = t('percent', Math.round(part * 100)); }
    });
    $('save').href = URL.createObjectURL(movie);
    $('save').hidden = false;
    $('making').dataset.state = 'ready';
    $('makingTitle').textContent = t('videoReady');
    $('makingText').textContent = t('videoDetails', clock(preview.length, 1), number(movie.size / 1e6, 1), Math.round((performance.now() - began) / 1000));
    $('save').focus();
  } catch (error) {
    if (stop.signal.aborted) return;
    $('making').dataset.state = 'failed';
    $('makingTitle').textContent = t('creationFailed');
    $('makingText').textContent = readable(error.message);
  }
  $('progress').hidden = true;
  $('close').textContent = t('close');
}

function connect() {
  $('play').addEventListener('click', playPause);
  $('split').addEventListener('click', cut);
  $('addZoom').addEventListener('click', insertZoom);
  $('undo').addEventListener('click', () => travel(past, future));
  $('redo').addEventListener('click', () => travel(future, past));
  $('removeZoom').addEventListener('click', removeSelected);
  $('removeClip').addEventListener('click', removeSelected);
  $('scale').addEventListener('input', (event) => timeline.setScale(Number(event.target.value)));
  $('level').addEventListener('input', () => show(changeZoom(edits, selection.zoom, { level: Number($('level').value) })));
  $('level').addEventListener('change', () => commit(edits));
  $('addScene').addEventListener('click', insertScene);
  $('removeScene').addEventListener('click', () => commit(removeScene(edits, sceneAt(edits, preview.time).id)));
  $('canvas').addEventListener('pointermove', (event) => { $('canvas').classList.toggle('grab', overBubble(event)); });
  $('canvas').addEventListener('pointerdown', holdBubble);
  $('export').addEventListener('click', create);
  for (const input of $('rate').querySelectorAll('input')) input.checked = Number(input.value) === settings().fps;
  $('rate').hidden = false;
  $('rate').addEventListener('change', ({ target }) => { change({ fps: Number(target.value) }); showTime(); });
  $('close').addEventListener('click', () => $('making').close());
  $('reload').addEventListener('click', () => location.reload());
  new BroadcastChannel('clicglove').addEventListener('message', ({ data }) => {
    if (data === project.id) return;
    preview.pause();
    $('making').close();
    $('replaced').showModal();
  });
}

async function begin() {
  project = JSON.parse(await (await load('projet.json')).text());
  screen = await load('ecran.mp4');
  $('editor').hidden = false;
  timeline = new Timeline($('timeline'), project.duration, {
    seek: (time) => { preview.pause(); preview.seek(time); },
    select,
    change: (next, final) => (final ? commit(next) : show(next))
  });
  preview = await Preview.open($('canvas'), project, {
    screen, camera: project.camera && (await load('camera.mp4')), voice: project.mic && (await load('voix.mp4'))
  }, (time) => { timeline.setTime(time, preview.playing); showTime(); });

  const stored = await optional('montage.json').then(async (file) => file && JSON.parse(await file.text())).catch(() => null);
  saved = stored && stored.id === project.id ? upgrade(stored.edits, project) : initial(project);
  edits = saved;
  panel = new Panel($('look'), preview.aspect, pick);
  for (const field of document.querySelectorAll('.camera, .scenes')) field.hidden = !project.camera;
  const notes = (project.warnings ?? []).map(readable);
  if (project.trackingLost) notes.push(t('trackingLost'));
  $('notes').replaceChildren(...notes.map((text) => Object.assign(document.createElement('p'), { textContent: text })));
  if (project.trackingLost) await offerAllSites($('access'), () => say(t('accessNext')));
  connect();
  timeline.setTime(0);
  show(saved);
  preview.seek(preview.ranges[0].start);
  $('export').disabled = false;
  document.body.dataset.ready = 'oui';
}

begin().catch((error) => {
  $('editor').hidden = true;
  say(error.name === 'NotFoundError' ? t('noRecording') : t('editorFailed', readable(error.message)));
  document.body.dataset.ready = 'erreur';
});
