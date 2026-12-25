// Place de l'écran et de la caméra dans l'image, scène par scène. Transposé de ScenePlan.swift :
// une transition n'est pas une coupe, tout glisse d'une disposition à l'autre.
import { sceneAt } from './montage.js';

export const LAYOUTS = ['bubble', 'side', 'sideLeft', 'column', 'camera', 'screen'];
export const SHAPES = { circle: { aspect: 1, corner: 0.5 }, square: { aspect: 1, corner: 0.18 }, rectangle: { aspect: 1.55, corner: 0.14 } };
const BUBBLE = 0.26;
const GAP = 0.045;
// Environ 0,6 s d'une disposition à l'autre.
const SPEED = 14;

/** Tout est en hauteurs d'image. `aspect` : largeur / hauteur. */
export function arrange({ layout, shape, corner }, margin, aspect) {
  const card = { x: aspect * margin, y: margin, w: aspect * (1 - margin * 2), h: 1 - margin * 2, corner: margin ? 0.018 : 0 };
  const form = SHAPES[shape];
  const side = Math.min(aspect, 1);
  const h = side * BUBBLE;
  const w = h * form.aspect;
  const gap = side * GAP;
  const bubble = {
    x: corner.endsWith('left') ? gap : aspect - gap - w, y: corner.startsWith('top') ? gap : 1 - gap - h, w, h,
    corner: h * form.corner, border: h * 0.035, shadow: 1, alpha: 1
  };
  if (layout === 'side' || layout === 'sideLeft') {
    const edge = aspect * 0.04;
    const [wide, narrow] = [aspect * 0.62, aspect * 0.276];
    const left = layout === 'sideLeft';
    return {
      screen: { x: left ? aspect - edge - wide : edge, y: 0.19, w: wide, h: 0.62, corner: 0.018 },
      camera: { x: left ? edge : aspect - edge - narrow, y: 0.19, w: narrow, h: 0.62, corner: 0.018, border: 0, shadow: 1, alpha: 1 }
    };
  }
  if (layout === 'column') {
    return {
      screen: { x: aspect * 0.03, y: 0.18, w: aspect * 0.64, h: 0.64, corner: 0.018 },
      camera: { x: aspect * 0.7, y: 0, w: aspect * 0.3, h: 1, corner: 0, border: 0, shadow: 0, alpha: 1 }
    };
  }
  if (layout === 'camera') return { screen: card, camera: { x: 0, y: 0, w: aspect, h: 1, corner: 0, border: 0, shadow: 0, alpha: 1 } };
  if (layout === 'screen') {
    // La bulle s'efface en rétrécissant sur place.
    return { screen: card, camera: { ...bubble, x: bubble.x + w * 0.15, y: bubble.y + h * 0.15, w: w * 0.7, h: h * 0.7, corner: bubble.corner * 0.7, shadow: 0, alpha: 0 } };
  }
  return { screen: card, camera: bubble };
}

const FIELDS = [
  ...['x', 'y', 'w', 'h', 'corner'].map((name) => ['screen', name]),
  ...['x', 'y', 'w', 'h', 'corner', 'border', 'shadow', 'alpha'].map((name) => ['camera', name])
];
const flat = (place) => FIELDS.map(([part, name]) => place[part][name]);

/** Disposition de chaque image de la vidéo finale. `times` : heures d'origine, dans l'ordre. */
export function layoutPath(edits, aspect, times, fps) {
  const goals = new Map(edits.scenes.map((scene) => [scene, flat(arrange(scene, edits.look.margin, aspect))]));
  const size = FIELDS.length;
  const values = new Float32Array(times.length * size);
  const first = goals.get(sceneAt(edits, times[0]));
  // Deux ressorts à la suite : le départ est aussi doux que l'arrivée.
  const springs = [0, 1].map(() => ({ value: [...first], velocity: first.map(() => 0) }));
  const decay = Math.exp(-SPEED / fps);
  let still = first;
  times.forEach((time, index) => {
    const goal = goals.get(sceneAt(edits, time));
    if (goal !== still) {
      let target = goal;
      let gap = 0;
      for (const { value, velocity } of springs) {
        for (let i = 0; i < size; i += 1) {
          const offset = value[i] - target[i];
          const impulse = (velocity[i] + SPEED * offset) / fps;
          velocity[i] = (velocity[i] - SPEED * impulse) * decay;
          value[i] = target[i] + (offset + impulse) * decay;
          gap = Math.max(gap, Math.abs(value[i] - goal[i]), Math.abs(velocity[i]) / fps);
        }
        target = value;
      }
      still = null;
      // Arrivée : on fige, pour que le décor puisse resservir d'une image à l'autre.
      if (gap < 1e-4) {
        still = goal;
        for (const spring of springs) { spring.value = [...goal]; spring.velocity.fill(0); }
      }
    }
    values.set(springs[1].value, index * size);
  });
  return (index) => {
    const at = Math.min(Math.max(index, 0), times.length - 1) * size;
    const place = { screen: {}, camera: {} };
    FIELDS.forEach(([part, name], i) => { place[part][name] = values[at + i]; });
    return place;
  };
}
