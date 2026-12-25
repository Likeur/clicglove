// Timeline : plans, zooms, bornes et tête de lecture. Temps de l'enregistrement d'origine.
import { number, t } from './text.js';
import { clipEnd, moveScene, moveZoom, resizeZoom, sceneEnd, trim } from './montage.js';

export const LAYOUT_NAMES = { bubble: 'layoutBubble', side: 'layoutSide', sideLeft: 'layoutSideLeft', column: 'layoutColumn', camera: 'layoutCamera', screen: 'layoutScreen' };
const DRAG = 3;
const SNAP = 7;
const STEPS = [0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600];

export const clock = (time, digits = 0) => {
  const whole = Math.floor(time / 60);
  const rest = number(time - whole * 60, digits);
  return `${whole}:${rest.padStart(digits ? 3 + digits : 2, '0')}`;
};

const make = (tag, className, parent) => {
  const element = document.createElement(tag);
  element.className = className;
  parent.append(element);
  return element;
};

/** `on` : { seek(time), select(selection), change(edits, final) }. */
export class Timeline {
  constructor(root, duration, on) {
    this.root = root;
    this.duration = duration;
    this.on = on;
    this.scale = 1;
    this.nodes = new Map();
    this.track = make('div', 'track', root);
    this.ruler = make('div', 'ruler', this.track);
    this.clips = make('div', 'lane clips', this.track);
    this.scenes = make('div', 'lane scenes', this.track);
    this.zooms = make('div', 'lane zooms', this.track);
    this.hint = make('p', 'hint', this.zooms);
    this.hint.textContent = t('noZooms');
    this.edges = Object.fromEntries(['start', 'end'].map((side) => {
      const edge = make('div', `trim ${side}`, this.clips);
      edge.dataset.trim = side;
      edge.title = t(side === 'start' ? 'videoStart' : 'videoEnd');
      return [side, edge];
    }));
    this.head = make('div', 'head', this.track);
    this.track.addEventListener('pointerdown', (event) => this.press(event));
    this.track.addEventListener('click', (event) => {
      // Clavier : Entrée sur un bloc le sélectionne. La souris est déjà traitée.
      if (event.detail === 0) this.on.select(this.selectionOf(event.target));
    });
    new ResizeObserver(() => this.drawRuler()).observe(root);
  }

  setScale(scale) {
    const anchor = this.time ?? 0;
    this.scale = scale;
    this.track.style.width = `${scale * 100}%`;
    this.root.scrollLeft = (anchor / this.duration) * this.track.clientWidth - this.root.clientWidth / 2;
    this.drawRuler();
  }

  drawRuler() {
    const width = this.track.clientWidth;
    if (!width) return;
    const step = STEPS.find((s) => (s / this.duration) * width >= 70) ?? 1200;
    this.ruler.replaceChildren();
    for (let time = 0; time < this.duration; time += step) {
      const mark = make('span', '', this.ruler);
      mark.style.left = this.percent(time);
      mark.textContent = clock(time, step < 1 ? 1 : 0);
    }
  }

  percent(time) { return `${(time / this.duration) * 100}%`; }

  timeAt(event) {
    const box = this.track.getBoundingClientRect();
    return Math.min(Math.max((event.clientX - box.left) / box.width, 0), 1) * this.duration;
  }

  /** Colle au repère le plus proche (tête de lecture, coupes) s'il est à quelques pixels. */
  snap(time) {
    const reach = (SNAP / this.track.clientWidth) * this.duration;
    const marks = [this.time, 0, this.duration, ...this.edits.clips.map((clip) => clip.start)];
    const near = marks.reduce((best, mark) => (Math.abs(mark - time) < Math.abs(best - time) ? mark : best), Infinity);
    return Math.abs(near - time) < reach ? near : time;
  }

  selectionOf(target) {
    const { clip, scene, zoom } = target.closest('[data-clip], [data-scene], [data-zoom]')?.dataset ?? {};
    if (clip !== undefined) return { clip: Number(clip) };
    if (scene) return { scene };
    return zoom ? { zoom } : null;
  }

  press(event) {
    if (event.button !== 0) return;
    const side = event.target.dataset.trim;
    const handle = event.target.dataset.handle;
    const selection = this.selectionOf(event.target);
    const from = this.edits;
    const origin = this.timeAt(event);
    const zoom = selection?.zoom && from.zooms.find((z) => z.id === selection.zoom);
    // Une poignée part de sa place exacte, où qu'on la saisisse.
    const scene = handle && from.scenes.find((s) => s.id === selection.scene);
    const held = side ? from[side === 'start' ? 'trimStart' : 'trimEnd'] : handle ? (scene ?? zoom)[handle] : origin;
    let moved = false;
    let latest = from;

    const scrub = !side && !zoom && !scene;
    if (!side) this.on.select(selection);
    if (scrub) this.on.seek(origin);

    const move = (e) => {
      if (!moved && Math.abs(e.clientX - event.clientX) < DRAG) return;
      moved = true;
      const time = this.timeAt(e);
      if (scrub) { this.on.seek(time); return; }
      if (side) latest = trim(from, side, this.snap(held + time - origin), this.duration);
      else if (scene) latest = moveScene(from, scene.id, this.snap(held + time - origin), this.duration);
      else if (handle) latest = resizeZoom(from, zoom.id, handle, this.snap(held + time - origin), this.duration);
      else latest = moveZoom(from, zoom.id, zoom.start + time - origin, this.duration);
      this.on.change(latest, false);
      if (side) this.on.seek(side === 'start' ? latest.trimStart : latest.trimEnd);
    };
    const end = (e) => {
      stop.abort();
      if (scrub) return;
      if (moved) this.on.change(e.type === 'pointerup' ? latest : from, true);
      else if (zoom) this.on.seek(origin);
    };
    const stop = new AbortController();
    const { signal } = stop;
    addEventListener('pointermove', move, { signal });
    addEventListener('pointerup', end, { signal });
    addEventListener('pointercancel', end, { signal });
  }

  /** Réutilise les blocs existants : un bloc garde le clavier pendant qu'on le modifie. */
  node(key, lane, build) {
    let node = this.nodes.get(key);
    if (!node) {
      node = make('button', 'block', lane);
      node.type = 'button';
      build(node);
      this.nodes.set(key, node);
    }
    this.used.add(key);
    return node;
  }

  place(node, start, end) {
    node.style.left = this.percent(start);
    node.style.width = this.percent(end - start);
  }

  update(edits, selection) {
    this.edits = edits;
    this.used = new Set();
    edits.clips.forEach((clip, index) => {
      const node = this.node(`clip ${index}`, this.clips, (n) => { n.dataset.clip = index; });
      const end = clipEnd(edits, index, this.duration);
      this.place(node, clip.start, end);
      const chosen = selection?.clip === index;
      node.classList.toggle('removed', clip.removed);
      node.setAttribute('aria-pressed', chosen);
      node.setAttribute('aria-label', t(clip.removed ? 'clipLabelRemoved' : 'clipLabel', index + 1, clock(clip.start, 1), clock(end, 1)));
      node.textContent = clip.removed ? t('removed') : t('clip', index + 1);
    });
    edits.scenes.forEach((scene, index) => {
      const node = this.node(`scene ${scene.id}`, this.scenes, (n) => {
        n.dataset.scene = scene.id;
        make('span', 'handle start', n).dataset.handle = 'start';
        make('span', 'label', n);
      });
      const end = sceneEnd(edits, index, this.duration);
      const name = t(LAYOUT_NAMES[scene.layout]);
      this.place(node, scene.start, end);
      node.firstChild.hidden = !index;
      node.setAttribute('aria-pressed', selection?.scene === scene.id);
      node.setAttribute('aria-label', t('sceneLabel', index + 1, name, clock(scene.start, 1), clock(end, 1)));
      node.lastChild.textContent = name;
    });
    edits.zooms.forEach((zoom) => {
      const node = this.node(`zoom ${zoom.id}`, this.zooms, (n) => {
        n.dataset.zoom = zoom.id;
        make('span', 'label', n);
        for (const side of ['start', 'end']) make('span', `handle ${side}`, n).dataset.handle = side;
      });
      this.place(node, zoom.start, zoom.end);
      node.setAttribute('aria-pressed', selection?.zoom === zoom.id);
      node.setAttribute('aria-label', t('zoomLabel', number(zoom.level, 1), clock(zoom.start, 1), clock(zoom.end, 1)));
      node.firstChild.textContent = `${number(zoom.level, 1)}×`;
    });
    for (const [key, node] of this.nodes) if (!this.used.has(key)) { node.remove(); this.nodes.delete(key); }
    this.hint.hidden = edits.zooms.length > 0;
    this.edges.start.style.width = this.percent(edits.trimStart);
    this.edges.end.style.width = this.percent(this.duration - edits.trimEnd);
  }

  /** Scène sous la tête de lecture : c'est elle que règle le panneau. */
  setScene(id) {
    for (const node of this.scenes.children) node.classList.toggle('current', node.dataset.scene === id);
  }

  setTime(time, playing) {
    this.time = time;
    this.head.style.left = this.percent(time);
    if (!playing || this.scale === 1) return;
    const x = (time / this.duration) * this.track.clientWidth;
    if (x < this.root.scrollLeft || x > this.root.scrollLeft + this.root.clientWidth - 40) this.root.scrollLeft = x - 40;
  }
}
