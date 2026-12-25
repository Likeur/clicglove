// Zoom calculé après coup, à partir des relevés de souris. Le curseur, lui, est déjà dans l'image.
// Transposé de ZoomDirector.swift : mêmes ressorts, mêmes durées.

const HOLD = 2.5;
const LEAD = 0.35;
const CALM = 0.5;
// On connaît la suite : la caméra part un peu avant la souris.
const AHEAD = 0.2;
// Place gardée autour de la pointe, en fraction de la page : le dessin s'étend en bas à droite.
const ROOM = { before: 0.015, right: 0.035, below: 0.07 };
const clamp = (value, low, high) => Math.min(Math.max(value, low), high);

class Spring {
  constructor(value) { this.value = value; this.velocity = 0; }
  move(target, speed, dt) {
    const offset = this.value - target;
    const impulse = (this.velocity + speed * offset) * dt;
    const decay = Math.exp(-speed * dt);
    this.velocity = (this.velocity - speed * impulse) * decay;
    this.value = target + (offset + impulse) * decay;
  }
  snap(target) { this.value = target; this.velocity = 0; }
}

/** Périodes zoomées : un clic ouvre, un glissement ou une frappe prolonge. */
export function zoomRanges(pointer, duration) {
  const ranges = [];
  let open = null;
  for (const event of pointer) {
    if (open && event.time > open.end) { ranges.push(open); open = null; }
    if (event.type === 'lost') {
      if (open) open.end = event.time;
    } else if (event.type === 'down') {
      open ??= { start: Math.max(0, event.time - LEAD), end: 0 };
      open.end = event.time + HOLD;
    } else if (open && (event.type === 'key' || (event.type === 'move' && event.pressed))) {
      open.end = event.time + HOLD;
    }
  }
  if (open) ranges.push(open);
  const merged = [];
  for (const range of ranges) {
    const previous = merged.at(-1);
    if (previous && range.start - previous.end < 0.6) previous.end = range.end;
    else merged.push(range);
  }
  return merged.map(({ start, end }) => ({ start, end: Math.min(end, duration) })).filter((r) => r.end - r.start >= 0.3);
}

/** À interroger image par image, dans l'ordre du temps. `zooms` : périodes avec leur grossissement. */
export class Scene {
  constructor(pointer, zooms) {
    this.moves = pointer.filter((event) => event.type !== 'key' && event.type !== 'away');
    this.zooms = zooms;
    this.level = 1;
    this.scale = new Spring(1);
    this.ax = new Spring(0.5);
    this.ay = new Spring(0.5);
    this.view = null;
    this.index = { now: -1, ahead: -1 };
  }

  pointerAt(time, reader = 'now') {
    let index = this.index[reader];
    while (index + 1 < this.moves.length && this.moves[index + 1].time <= time) index += 1;
    this.index[reader] = index;
    const from = this.moves[index];
    if (!from || from.type === 'leave' || from.type === 'lost') return null;
    const to = this.moves[index + 1];
    // Entre deux relevés proches on interpole ; sinon la souris était immobile.
    if (to && to.type === 'move' && to.time - from.time < 0.1) {
      const part = (time - from.time) / Math.max(to.time - from.time, 1e-6);
      return { ...from, x: from.x + (to.x - from.x) * part, y: from.y + (to.y - from.y) * part };
    }
    return from;
  }

  /** Souris sortie de la page : on garde sa dernière place. Jamais vue, ou suivi perdu : le centre. */
  lastSeen() {
    for (let index = this.index.now; index >= 0; index -= 1) {
      const event = this.moves[index];
      if (event.type === 'lost') break;
      if (event.type !== 'leave') return event;
    }
    return { x: 0.5, y: 0.5 };
  }

  /** `dt` : temps écoulé dans la vidéo finale, qui continue à travers une coupe. */
  step(time, dt) {
    const pointer = this.pointerAt(time);
    const target = this.pointerAt(time + AHEAD, 'ahead') ?? pointer ?? this.lastSeen();
    const active = this.zooms.find((zoom) => time >= zoom.start && time < zoom.end);
    if (active) this.level = active.level;

    if (active && this.level > 1.01) {
      const resting = this.scale.value < 1.01;
      this.view = this.follow(target, resting ? null : this.view);
      const x = this.anchor(this.view.x);
      const y = this.anchor(this.view.y);
      if (resting) { this.ax.snap(x); this.ay.snap(y); }
      this.ax.move(x, 6, dt);
      this.ay.move(y, 6, dt);
      this.scale.move(this.level, 6.5, dt);
    } else {
      this.scale.move(1, 4.5, dt);
    }

    const zoom = Math.max(1, this.scale.value);
    if (pointer && zoom > 1.01) this.keepInside(pointer, zoom);
    return {
      zoom,
      x: this.ax.value + (0.5 - this.ax.value) / zoom,
      y: this.ay.value + (0.5 - this.ay.value) / zoom
    };
  }

  /** Si la souris va plus vite que la caméra, le cadre l'accompagne : elle ne sort jamais de la vue. */
  keepInside(pointer, zoom) {
    const half = 0.5 / zoom;
    const keep = (spring, position, after) => {
      const center = spring.value + (0.5 - spring.value) / zoom;
      const kept = clamp(clamp(center, position + after - half, position - ROOM.before + half), half, 1 - half);
      if (Math.abs(kept - center) > 1e-6) spring.value = (kept - half) / (1 - 1 / zoom);
    };
    keep(this.ax, pointer.x, ROOM.right);
    keep(this.ay, pointer.y, ROOM.below);
  }

  follow(pointer, previous) {
    const reach = CALM / 2 / this.level;
    const margin = 0.5 / this.level;
    const axis = (target, current) => clamp(clamp(current ?? target, target - reach, target + reach), margin, 1 - margin);
    return { x: axis(pointer.x, previous?.x), y: axis(pointer.y, previous?.y) };
  }

  anchor(center) {
    return clamp((center - 0.5 / this.level) / (1 - 1 / this.level), 0, 1);
  }
}

/** Cadrage de chaque image de la vidéo finale. Calculé d'un bloc : on peut ensuite sauter n'importe où. */
export function cameraPath(pointer, zooms, times, fps) {
  const scene = new Scene(pointer, zooms);
  const values = new Float32Array(times.length * 3);
  times.forEach((time, index) => {
    const { zoom, x, y } = scene.step(time, index ? 1 / fps : 0);
    values.set([zoom, x, y], index * 3);
  });
  return (index) => {
    const at = clamp(index, 0, times.length - 1) * 3;
    return { zoom: values[at], x: values[at + 1], y: values[at + 2] };
  };
}
