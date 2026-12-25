// Aperçu en direct du montage. Même dessin que l'export ; les images viennent des lecteurs vidéo de Chrome.
import { failure } from './text.js';
import { cameraTime, finalDuration, keptRanges, toFinal, toSource } from './montage.js';
import { canvasSize, Painter } from './paint.js';
import { cameraPath } from './scene.js';
import { frameTimes } from './render.js';

const FPS = 60;
const WHOLE = { zoom: 1, x: 0.5, y: 0.5 };
const clamp = (value, low, high) => Math.min(Math.max(value, low), high);

const drawable = (video) => (video?.readyState >= 2 ? {
  width: video.videoWidth, height: video.videoHeight, draw: (context, ...box) => context.drawImage(video, ...box)
} : null);

function player(kind, file) {
  const element = document.createElement(kind);
  element.preload = 'auto';
  element.src = URL.createObjectURL(file);
  return new Promise((resolve, reject) => {
    element.addEventListener('loadeddata', () => resolve(element), { once: true });
    element.addEventListener('error', () => reject(failure('unreadable')), { once: true });
  });
}

export class Preview {
  /** `files` : { screen, camera, voice }, les deux derniers facultatifs. `onTime` est appelé à chaque image. */
  static async open(canvas, project, files, onTime) {
    const preview = new Preview();
    const [screen, camera, voice] = await Promise.all([
      player('video', files.screen), files.camera && player('video', files.camera), files.voice && player('audio', files.voice)
    ]);
    screen.muted = true;
    if (camera) camera.muted = true;
    Object.assign(preview, { canvas, project, onTime, screen, camera, voice, time: 0, playing: false });
    Object.assign(canvas, canvasSize(project, 1600));
    preview.painter = new Painter(canvas.getContext('2d', { alpha: false }));
    // Une image cherchée à l'arrêt arrive plus tard : on redessine à ce moment-là.
    for (const video of [screen, camera]) video?.addEventListener('seeked', () => { if (!preview.playing) preview.seek(preview.time); });
    document.addEventListener('visibilitychange', () => { if (document.hidden) preview.pause(); });
    return preview;
  }

  setEdits(edits) {
    if (edits.zooms !== this.edits?.zooms || edits.clips !== this.edits.clips || edits.trimStart !== this.edits.trimStart || edits.trimEnd !== this.edits.trimEnd) {
      this.ranges = keptRanges(edits, this.project.duration);
      this.path = cameraPath(this.project.pointer, edits.zooms, frameTimes(this.ranges, FPS), FPS);
    }
    this.edits = edits;
    this.draw();
  }

  get length() { return finalDuration(this.ranges); }
  /** Place dans la vidéo finale, ou `null` dans un passage supprimé. */
  get finalTime() { return toFinal(this.ranges, this.time); }

  seek(time) {
    this.time = clamp(time, 0, this.project.duration);
    if (!this.playing) {
      this.follow(false);
      this.draw();
    }
    this.onTime(this.time);
  }

  /** Aligne les lecteurs sur le temps du montage. Ne corrige en route que les vrais écarts. */
  follow(playing) {
    const { mic } = this.project;
    this.align(this.screen, clamp(this.time, 0, this.screen.duration - 0.001), playing);
    if (this.camera) this.align(this.camera, cameraTime(this.project, this.time), playing);
    if (this.voice) this.align(this.voice, this.time - mic.start, playing);
  }

  align(element, local, playing) {
    const inside = local >= 0 && local < element.duration;
    if (!inside || !playing) element.pause();
    if (!inside) return;
    const starting = playing && element.paused;
    if (!element.seeking && Math.abs(element.currentTime - local) > (playing && !starting ? 0.12 : 0.004)) element.currentTime = local;
    if (starting) element.play().catch(() => {});
  }

  play() {
    if (this.playing) return;
    const last = this.ranges.at(-1);
    if (this.time >= last.end - 0.05) this.time = this.ranges[0].start;
    this.playing = true;
    this.before = null;
    this.follow(true);
    this.request = requestAnimationFrame((now) => this.tick(now));
    this.onTime(this.time);
  }

  pause() {
    if (!this.playing) return;
    this.playing = false;
    cancelAnimationFrame(this.request);
    this.seek(this.time);
  }

  tick(now) {
    const waiting = this.screen.seeking || this.camera?.seeking || this.voice?.seeking;
    if (!waiting && this.before !== null) this.time += Math.min(0.1, (now - this.before) / 1000);
    this.before = now;
    const inside = this.ranges.some((range) => this.time >= range.start && this.time < range.end);
    if (!inside) {
      const next = this.ranges.find((range) => range.start >= this.time);
      if (!next) { this.time = this.ranges.at(-1).end; this.pause(); return; }
      this.time = next.start;
    }
    this.follow(true);
    // Pendant un saut, l'ancienne image reste affichée plutôt qu'une image d'un passage supprimé.
    if (!this.screen.seeking) this.draw();
    this.onTime(this.time);
    this.request = requestAnimationFrame((next) => this.tick(next));
  }

  draw() {
    // Juste à la fin du montage, on garde le cadrage de la dernière image.
    const end = this.ranges.at(-1).end;
    const final = Math.abs(this.time - end) < 1e-6 ? this.length : this.finalTime;
    const view = final === null ? WHOLE : this.path(Math.floor(final * FPS + 1e-6));
    const local = this.camera ? cameraTime(this.project, this.time) : -1;
    const face = local >= 0 && local <= this.camera.duration + 0.5 ? drawable(this.camera) : null;
    this.painter.paint({ screen: drawable(this.screen), face, view, look: this.edits.look });
  }

  /** Heure d'origine de l'image finale la plus proche, décalée de `count` images. */
  step(count) {
    const from = this.finalTime ?? 0;
    this.seek(toSource(this.ranges, clamp(from + count / FPS, 0, Math.max(0, this.length - 0.5 / FPS))));
  }
}
