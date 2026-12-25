// Dessine une image de la vidéo finale. L'aperçu et l'export passent tous les deux par ici.
import { fillBackdrop } from './backdrop.js';

const even = (value) => Math.max(2, Math.round(value / 2) * 2);

export function canvasSize(project, longEdge) {
  const factor = Math.min(1, longEdge / Math.max(project.width, project.height));
  return { width: even(project.width * factor), height: even(project.height * factor) };
}

function shape(context, x, y, w, h, corner) {
  context.beginPath();
  context.roundRect(x, y, w, h, Math.max(0, corner));
}

function shadow(context, height, strength) {
  context.shadowColor = `rgb(0 0 0 / ${strength})`;
  context.shadowBlur = height * 0.036;
  context.shadowOffsetY = height * 0.012;
}

export class Painter {
  constructor(context) {
    this.context = context;
    this.decor = new OffscreenCanvas(1, 1).getContext('2d', { alpha: false });
  }

  /** `screen` et `face` : { width, height, draw(context, x, y, w, h) }, ou `null`. `place` : voir layout.js. */
  paint({ screen, face, view, place, backdrop }) {
    const { context } = this;
    const { width, height } = context.canvas;
    const box = Object.fromEntries(['x', 'y', 'w', 'h', 'corner'].map((name) => [name, place.screen[name] * height]));
    const { camera } = place;
    const covered = face && camera.alpha === 1 && !camera.border && camera.h > 0.9999 && camera.w * height > width - 0.5;
    context.imageSmoothingQuality = 'high';
    if (!covered) {
      this.prepare(width, height, box, backdrop);
      context.drawImage(this.decor.canvas, 0, 0);
      if (screen) {
        const w = box.w * view.zoom;
        const h = box.h * view.zoom;
        context.save();
        shape(context, box.x, box.y, box.w, box.h, box.corner);
        context.clip();
        screen.draw(context, box.x + box.w / 2 - view.x * w, box.y + box.h / 2 - view.y * h, w, h);
        context.restore();
      }
    }
    if (face && camera.alpha > 0.002) drawCamera(context, face, camera, height);
  }

  /** Fond et ombre de l'écran, redessinés seulement quand ils changent. */
  prepare(width, height, box, backdrop) {
    const key = [width, height, backdrop, ...Object.values(box)].join();
    if (key === this.key) return;
    this.key = key;
    const context = this.decor;
    Object.assign(context.canvas, { width, height });
    fillBackdrop(context, backdrop, width, height);
    if (box.w > width - 1 && box.h > height - 1) return;
    shadow(context, height, 0.5);
    context.fillStyle = '#000';
    shape(context, box.x, box.y, box.w, box.h, box.corner);
    context.fill();
  }
}

/** Caméra en miroir, recadrée au centre, avec son liseré et son ombre. */
function drawCamera(context, image, camera, height) {
  const [x, y, w, h, corner, border] = ['x', 'y', 'w', 'h', 'corner', 'border'].map((name) => camera[name] * height);
  context.save();
  context.globalAlpha = Math.min(1, camera.alpha);
  if (border > 0.3 || camera.shadow > 0.002) {
    context.save();
    shadow(context, height, 0.45 * Math.min(1, camera.shadow));
    context.fillStyle = '#f7f2eb';
    shape(context, x - border / 2, y - border / 2, w + border, h + border, corner && corner + border / 2);
    context.fill();
    context.restore();
  }
  shape(context, x + border / 2, y + border / 2, w - border, h - border, corner - border / 2);
  context.clip();
  const factor = Math.max(w / image.width, h / image.height);
  const iw = image.width * factor;
  const ih = image.height * factor;
  context.translate(x + w / 2, y + h / 2);
  context.scale(-1, 1);
  image.draw(context, -iw / 2, -ih / 2, iw, ih);
  context.restore();
}
