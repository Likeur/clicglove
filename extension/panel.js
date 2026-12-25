// Panneau de réglages : chaque choix est visible et dessiné, sans menu à ouvrir.
import { BACKDROPS, backdropStyle } from './backdrop.js';
import { arrange, LAYOUTS, SHAPES } from './layout.js';
import { t } from './text.js';
import { LAYOUT_NAMES } from './timeline.js';

const SHAPE_NAMES = { circle: 'round', square: 'square', rectangle: 'rectangle' };
const CORNERS = { 'top-left': 'topLeft', 'top-right': 'topRight', 'bottom-left': 'bottomLeft', 'bottom-right': 'bottomRight' };
const MARGINS = [[0, 'marginNone'], [0.035, 'marginSmall'], [0.06, 'marginMedium'], [0.1, 'marginLarge']];

const svg = (aspect, content) => `<svg viewBox="0 0 ${aspect} 1" aria-hidden="true">${content}</svg>`;
const rect = ({ x, y, w, h, corner = 0 }, name) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${corner}" class="${name}"/>`;

/** Caméra d'une vignette : une silhouette, pour la reconnaître d'un coup d'œil. */
function person(camera) {
  const size = Math.min(camera.w, camera.h);
  const [x, foot] = [camera.x + camera.w / 2, camera.y + camera.h];
  return rect(camera, 'camera')
    + `<circle cx="${x}" cy="${foot - size * 0.6}" r="${size * 0.17}" class="person"/>`
    + `<path d="M${x - size * 0.3} ${foot - size * 0.04}a${size * 0.3} ${size * 0.32} 0 0 1 ${size * 0.6} 0z" class="person"/>`;
}

/** `pick(name, value)` est appelé à chaque choix. */
export class Panel {
  constructor(root, aspect, pick) {
    this.root = root;
    this.aspect = aspect;
    this.fill('layout', LAYOUTS.map((layout, index) => [layout, `${t(LAYOUT_NAMES[layout])} (${index + 1})`]));
    this.fill('shape', Object.keys(SHAPES).map((shape) => [shape, t(SHAPE_NAMES[shape])]));
    this.fill('corner', Object.entries(CORNERS).map(([corner, name]) => [corner, t(name)]));
    this.fill('margin', MARGINS.map(([margin, name]) => [margin, t(name)]));
    this.fill('backdrop', BACKDROPS.map((name) => [name, t(name)]));
    for (const face of this.faces('backdrop')) face.style.background = backdropStyle(face.dataset.value);
    for (const face of this.faces('shape')) {
      const { aspect: wide, corner } = SHAPES[face.dataset.value];
      face.innerHTML = svg(1.55, rect({ x: (1.55 - wide * 0.9) / 2, y: 0.05, w: wide * 0.9, h: 0.9, corner: corner * 0.9 }, 'camera'));
    }
    for (const face of this.faces('margin')) {
      const margin = Number(face.dataset.value) * 1.6;
      face.innerHTML = svg(aspect, rect({ x: 0, y: 0, w: aspect, h: 1 }, 'ground') + rect({ x: aspect * margin, y: margin, w: aspect * (1 - margin * 2), h: 1 - margin * 2, corner: 0.05 }, 'screen'));
    }
    root.addEventListener('change', ({ target }) => pick(target.name, target.name === 'margin' ? Number(target.value) : target.value));
  }

  faces(name) { return this.root.querySelectorAll(`#${name} i`); }

  fill(name, options) {
    this.root.querySelector(`#${name}`).append(...options.map(([value, label]) => {
      const choice = document.createElement('label');
      choice.title = label;
      const input = Object.assign(document.createElement('input'), { type: 'radio', name, value });
      input.setAttribute('aria-label', label);
      const face = document.createElement('i');
      face.dataset.value = value;
      choice.append(input, face);
      return choice;
    }));
  }

  show(scene, look) {
    for (const [name, value] of Object.entries({ layout: scene.layout, shape: scene.shape, corner: scene.corner, ...look })) {
      for (const input of this.root.querySelectorAll(`[name=${name}]`)) input.checked = input.value === String(value);
    }
    // Forme et place ne concernent que la bulle.
    this.root.querySelector('#bubble').disabled = scene.layout !== 'bubble';
    this.root.querySelector('#corner').dataset.shape = scene.shape;
    // Vignettes tracées avec les mesures du vrai rendu.
    for (const face of this.faces('layout')) {
      const place = arrange({ ...scene, layout: face.dataset.value }, look.margin, this.aspect);
      const screen = rect(place.screen, 'screen');
      const camera = place.camera.alpha ? person(place.camera) : '';
      face.style.background = backdropStyle(look.backdrop);
      face.innerHTML = svg(this.aspect, face.dataset.value === 'camera' ? camera : screen + camera);
    }
  }
}
