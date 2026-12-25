// Dessine une image de la vidéo finale. L'aperçu et l'export passent tous les deux par ici.
import { drawBubble } from './bubble.js';

const even = (value) => Math.max(2, Math.round(value / 2) * 2);

export function canvasSize(project, longEdge) {
  const factor = Math.min(1, longEdge / Math.max(project.width, project.height));
  return { width: even(project.width * factor), height: even(project.height * factor) };
}

export class Painter {
  constructor(context) {
    this.context = context;
    this.backdrop = { margin: null };
  }

  /** `screen` et `face` : { width, height, draw(context, x, y, w, h) }, ou `null`. */
  paint({ screen, face, view, look }) {
    const { context } = this;
    const { width, height } = context.canvas;
    const { margin } = look;
    const inner = 1 - margin * 2;
    const clip = { x: width * margin, y: height * margin, w: width * inner, h: height * inner };
    const corner = margin ? height * 0.018 : 0;
    if (this.backdrop.margin !== margin || this.backdrop.canvas.width !== width || this.backdrop.canvas.height !== height) {
      this.backdrop = { margin, canvas: paintBackdrop(width, height, clip, corner, margin) };
    }
    context.imageSmoothingQuality = 'high';
    context.drawImage(this.backdrop.canvas, 0, 0);
    if (screen) {
      const w = clip.w * view.zoom;
      const h = clip.h * view.zoom;
      context.save();
      context.beginPath();
      context.roundRect(clip.x, clip.y, clip.w, clip.h, corner);
      context.clip();
      screen.draw(context, clip.x + clip.w / 2 - view.x * w, clip.y + clip.h / 2 - view.y * h, w, h);
      context.restore();
    }
    if (face && look.shape) drawBubble(context, face, look, width, height);
  }
}

function paintBackdrop(width, height, clip, corner, margin) {
  const canvas = new OffscreenCanvas(width, height);
  const context = canvas.getContext('2d', { alpha: false });
  if (!margin) return canvas;
  const gradient = context.createLinearGradient(0, 0, width, height);
  gradient.addColorStop(0, '#e8ab66');
  gradient.addColorStop(1, '#e34536');
  context.fillStyle = gradient;
  context.fillRect(0, 0, width, height);
  context.shadowColor = 'rgb(0 0 0 / 0.5)';
  context.shadowBlur = height * 0.036;
  context.shadowOffsetY = height * 0.012;
  context.fillStyle = '#000';
  context.beginPath();
  context.roundRect(clip.x, clip.y, clip.w, clip.h, corner);
  context.fill();
  return canvas;
}
