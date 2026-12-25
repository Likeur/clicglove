import { offerAllSites } from './access.js';
import { addZoom, changeZoom, clipAt, clipEnd, initial, removeZoom, split, toggleClip } from './montage.js';
import { Preview } from './preview.js';
import { exportMovie } from './render.js';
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
let edits;
let selection = null;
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
  const { look } = edits;
  for (const [name, value] of Object.entries(look)) $('look').elements[name].value = value ?? '';
  $('look').elements.corner.disabled = !look.shape;
}

function showTime() {
  const final = preview.finalTime;
  const ended = preview.time >= preview.ranges.at(-1).end - 1e-6;
  $('cut').hidden = final !== null || ended;
  $('time').textContent = `${ended ? clock(preview.length, 1) : final === null ? '–' : clock(final, 1)} / ${clock(preview.length, 1)}`;
  $('play').textContent = t(preview.playing ? 'pause' : 'play');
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

function removeSelected() {
  if (selection?.zoom) commit(removeZoom(edits, selection.zoom));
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
  if (event.metaKey || event.ctrlKey || event.altKey || event.target.matches('select, input')) return;
  const work = keys[event.key.length === 1 ? event.key.toLowerCase() : event.key];
  if (!work) return;
  event.preventDefault();
  work(event);
});
// Espace lit la vidéo partout, même quand un bouton a le clavier. Entrée continue de l'activer.
addEventListener('keyup', (event) => { if (event.key === ' ' && event.target.matches('button') && !document.querySelector('dialog[open]')) event.preventDefault(); });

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
  $('look').addEventListener('change', () => {
    const { margin, shape, corner } = $('look').elements;
    commit({ ...edits, look: { margin: Number(margin.value), shape: shape.value, corner: corner.value } });
  });
  $('export').addEventListener('click', create);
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
  saved = stored && stored.id === project.id ? stored.edits : initial(project);
  for (const field of document.querySelectorAll('.camera')) field.hidden = !project.camera;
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
