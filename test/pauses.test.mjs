import assert from 'node:assert/strict';
import test from 'node:test';
import { initial } from '../extension/montage.js';
import { Pauses } from '../extension/pauses.js';

const paused = (...ranges) => { const pauses = new Pauses(); for (const [from, to] of ranges) { pauses.start(from); if (to) pauses.end(to); } return pauses; };

test('the clock stops during every pause, even one still open', () => {
  const pauses = paused([100, 300], [500]);
  assert.deepEqual([50, 100, 200, 300, 400, 500, 900].map((t) => pauses.running(t)), [50, 100, 100, 100, 200, 300, 300]);
  assert.ok(pauses.active && pauses.covers(100) && !pauses.covers(300) && pauses.covers(900));
});

test('while paused, only the last state of the mouse remains', () => {
  const pauses = paused([100, 300]);
  const events = [{ t: 90, type: 'down', x: 0, pressed: true }, { t: 120, type: 'up', x: 1, pressed: false }, { t: 150, type: 'key' }, { t: 200, type: 'down', x: 2, pressed: true }, { t: 210, type: 'up', x: 2, pressed: false }, { t: 310, type: 'move', x: 3 }];
  assert.deepEqual(pauses.filter(events).map(({ t, type, x }) => [t, type, x]), [[90, 'down', 0], [100, 'move', 2], [310, 'move', 3]]);
  assert.deepEqual(pauses.filter([{ t: 110, type: 'move', x: 1 }, { t: 120, type: 'leave' }]).map((e) => e.type), ['leave']);
  assert.deepEqual(pauses.filter([{ t: 110, type: 'move', x: 1 }, { t: 120, type: 'away' }]).map((e) => e.type), ['move', 'away']);
});

test('the editor splits clips where recording resumed, unless too close to an edge', () => {
  const { clips } = initial({ duration: 10, pointer: [], pauses: [0.05, 3, 3.02, 6, 9.95] });
  assert.deepEqual(clips.map((clip) => clip.start), [0, 3, 6]);
  assert.equal(initial({ duration: 10, pointer: [] }).clips.length, 1);
});
