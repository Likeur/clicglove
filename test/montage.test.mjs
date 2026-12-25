import test from 'node:test';
import assert from 'node:assert/strict';
import * as m from '../extension/montage.js';
import { arrange, LAYOUTS, layoutPath, SHAPES } from '../extension/layout.js';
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

const filmed = m.initial({ ...project, camera: { start: 0 } });

test('scènes : ajouter, déplacer, supprimer', () => {
  assert.equal(start.scenes[0].layout, 'screen');
  assert.equal(filmed.scenes[0].layout, 'bubble');
  assert.equal(m.addScene(filmed, 0.1, 20), null);
  let e = m.addScene(m.addScene(filmed, 5, 20, 'a'), 10, 20, 'b');
  assert.deepEqual(e.scenes.map((s) => s.start), [0, 5, 10]);
  assert.equal(m.sceneAt(e, 9.99).id, 'a');
  assert.equal(m.sceneAt(e, 10).id, 'b');
  near(m.moveScene(e, 'a', 50, 20).scenes[1].start, 10 - m.MIN_SCENE);
  near(m.moveScene(e, 'b', 0, 20).scenes[2].start, 5 + m.MIN_SCENE);
  assert.equal(m.moveScene(e, 's0', 3, 20), e);
  e = m.removeScene(e, 's0');
  assert.deepEqual(e.scenes.map((s) => [s.id, s.start]), [['a', 0], ['b', 10]]);
  assert.equal(m.removeScene(m.removeScene(e, 'b'), 'a').scenes.length, 1);
});

test('un ancien montage garde son allure', () => {
  const { scenes, ...old } = filmed;
  const camera = { camera: { start: 0 } };
  const next = m.upgrade({ ...old, look: { margin: 0, shape: 'square', corner: 'top-left' } }, camera);
  assert.deepEqual([next.scenes[0].layout, next.scenes[0].shape, next.scenes[0].corner, next.look.margin], ['bubble', 'square', 'top-left', 0]);
  assert.equal(m.upgrade({ ...old, look: { margin: 0, shape: '', corner: 'top-left' } }, camera).scenes[0].layout, 'screen');
  assert.equal(m.upgrade(filmed, camera), filmed);
});

test('chaque disposition tient dans l\'image, sans se chevaucher ni déformer l\'écran', () => {
  for (const aspect of [0.6, 1, 1.6, 2.2]) for (const layout of LAYOUTS) for (const shape of Object.keys(SHAPES)) for (const margin of [0, 0.1]) {
    const { screen, camera } = arrange({ layout, shape, corner: 'bottom-right' }, margin, aspect);
    for (const b of [screen, camera]) assert.ok(b.x >= -1e-9 && b.y >= -1e-9 && b.x + b.w <= aspect + 1e-9 && b.y + b.h <= 1 + 1e-9, `${layout} ${aspect}`);
    near(screen.w / screen.h, aspect);
    if (['side', 'sideLeft', 'column'].includes(layout)) assert.ok(screen.x + screen.w <= camera.x || camera.x + camera.w <= screen.x, layout);
  }
});

test('les dispositions glissent sans saut, puis se posent', () => {
  const e = m.changeScene(m.addScene(filmed, 5, 20, 'a'), 'a', { layout: 'camera' });
  const times = Array.from({ length: 600 }, (_, i) => (i + 0.5) / 60);
  const place = layoutPath(e, 1.6, times, 60);
  assert.ok(Math.abs(place(299).camera.w - 0.26) < 1e-6);
  near(place(420).camera.w, Math.fround(1.6));
  for (let i = 1; i < 600; i += 1) {
    const step = place(i).camera.w - place(i - 1).camera.w;
    assert.ok(step >= -1e-6 && step < 0.12, `saut à ${i} : ${step}`);
  }
});
