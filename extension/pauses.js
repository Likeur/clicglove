// Pauses in a recording. Times in ms, on the shared clock (wallClock).

export class Pauses {
  constructor() { this.list = []; }

  get active() { return this.list.at(-1)?.to === Infinity; }
  start(at) { if (!this.active) this.list.push({ from: at, to: Infinity }); }
  end(at) { if (this.active) this.list.at(-1).to = at; }

  covers(at) { return this.list.some(({ from, to }) => at >= from && at < to); }
  /** Time spent paused before `at`. */
  before(at) { return this.list.reduce((sum, { from, to }) => sum + Math.max(0, Math.min(at, to) - from), 0); }
  /** The same time on a clock that stops during pauses. */
  running(at) { return at - this.before(at); }

  /** Mouse events without what happened while paused: only the state of the mouse on resuming remains. */
  filter(events) {
    const kept = events.filter(({ t }) => !this.covers(t));
    for (const { from, to } of this.list) {
      const during = events.filter(({ t, type }) => t >= from && t < to && type !== 'key');
      const last = during.findLast(({ type }) => type !== 'away');
      // A click made while paused is not a click in the video: only its position is kept.
      if (last) kept.push({ ...last, t: from, type: ['down', 'up'].includes(last.type) ? 'move' : last.type });
      if (during.at(-1)?.type === 'away') kept.push({ ...during.at(-1), t: from });
    }
    return kept.sort((a, b) => a.t - b.t);
  }
}
