import test from 'node:test';
import assert from 'node:assert/strict';
import * as m from '../extension/montage.js';
import { cameraPath } from '../extension/scene.js';

const click = (time, x = 0.8, y = 0.8) => ({ type: 'down', time, x, y, pressed: true });
const project = { duration: 20, pointer: [{ type: 'move', time: 0, x: 0.8, y: 0.8 }, click(3), click(12)] };
const start = m.initial(project);
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} ≠ ${b}`);

test('un zoom par clic, sans coupe au départ', () => {
  assert.equal(start.zooms.length, 2);
  near(start.zooms[0].start, 2.65);
  near(start.zooms[0].end, 5.5);
  near(m.finalDuration(m.keptRanges(start, 20)), 20);
});

test('couper, supprimer, rétablir', () => {
  let e = m.split(m.split(start, 5, 20), 8, 20);
  assert.equal(e.clips.length, 3);
  e = m.toggleClip(e, 1, 20);
  const ranges = m.keptRanges(e, 20);
  near(m.finalDuration(ranges), 17);
  assert.equal(m.toFinal(ranges, 6), null);
  near(m.toFinal(ranges, 9), 6);
  near(m.toSource(ranges, 6), 9);
  near(m.toSource(ranges, 4.9), 4.9);
  near(m.finalDuration(m.keptRanges(m.toggleClip(e, 1, 20), 20)), 20);
});

test('une coupe trop près d\'un bord ne fait rien', () => {
  assert.equal(m.split(start, 0.05, 20), start);
  assert.equal(m.split(start, 19.95, 20), start);
});

test('on ne peut pas tout supprimer', () => {
  assert.equal(m.toggleClip(start, 0, 20), start);
  const e = m.toggleClip(m.split(start, 10, 20), 0, 20);
  assert.equal(m.trim(e, 'end', 5, 20), e);
});

test('début et fin rognés', () => {
  const e = m.trim(m.trim(start, 'start', 2, 20), 'end', 15, 20);
  assert.deepEqual(m.keptRanges(e, 20), [{ start: 2, end: 15, at: 0 }]);
  near(m.trim(e, 'start', 30, 20).trimStart, 14.9);
});

test('les zooms ne se chevauchent jamais', () => {
  const [a, b] = start.zooms;
  near(m.moveZoom(start, a.id, 50, 20).zooms[0].end, b.start);
  near(m.moveZoom(start, a.id, -5, 20).zooms[0].start, 0);
  near(m.resizeZoom(start, a.id, 'end', 19, 20).zooms[0].end, b.start);
  near(m.resizeZoom(start, a.id, 'start', 9, 20).zooms[0].start, a.end - m.MIN_ZOOM);
  assert.equal(m.addZoom(start, 4, 20), null);
  near(m.addZoom(start, b.start - 1, 20, 'n').zooms[1].end, b.start);
  assert.equal(m.addZoom(start, b.start - 0.1, 20), null);
  assert.equal(m.removeZoom(start, a.id).zooms.length, 1);
});

test('la caméra suit les zooms et reste continue à travers une coupe', () => {
  const times = [];
  for (let t = 0; t < 4; t += 1 / 60) times.push(t);
  for (let t = 11; t < 14; t += 1 / 60) times.push(t);
  const path = cameraPath(project.pointer, m.changeZoom(start, start.zooms[0].id, { level: 2.4 }).zooms, times, 60);
  near(path(0).zoom, 1);
  assert.ok(path(239).zoom > 2.2);
  for (let i = 1; i < times.length; i += 1) assert.ok(Math.abs(path(i).zoom - path(i - 1).zoom) < 0.1, `saut à ${i}`);
  const without = cameraPath(project.pointer, [], times, 60);
  for (let i = 0; i < times.length; i += 1) near(without(i).zoom, 1);
});

test('un zoom ajouté à la main marche même sans souris', () => {
  const times = Array.from({ length: 300 }, (_, i) => i / 60);
  const zooms = [{ id: 'a', start: 1, end: 4, level: 2 }];
  const at = { type: 'move', time: -9, x: 0.9, y: 0.9 };
  for (const [pointer, side] of [[[], 0.5], [[at, { type: 'leave', time: -8 }], 0.75], [[at, { type: 'lost', time: -8 }], 0.5]]) {
    const view = cameraPath(pointer, zooms, times, 60)(200);
    assert.ok(view.zoom > 1.9, `zoom ${view.zoom}`);
    assert.ok(Math.abs(view.x - side) < 0.03, `centre ${view.x}, attendu ${side}`);
  }
});
