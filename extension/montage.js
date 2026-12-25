// Edits: what is kept and where it zooms. Pure functions, times in seconds within the original recording.
import { zoomRanges } from './scene.js';

export const MIN_CLIP = 0.1;
export const MIN_ZOOM = 0.3;
export const MIN_SCENE = 0.3;
const clamp = (value, low, high) => Math.min(Math.max(value, low), high);
const byStart = (a, b) => a.start - b.start;

export function initial(project) {
  return {
    trimStart: 0,
    trimEnd: project.duration,
    clips: clipStarts(project).map((start) => ({ start, removed: false })),
    zooms: zoomRanges(project.pointer, project.duration).map((range, index) => ({ id: `z${index}`, ...range, level: 1.8 })),
    scenes: [firstScene(project)],
    look: { margin: 0.06, backdrop: 'ember' }
  };
}

/** One clip per resume, to easily remove what surrounds a pause. */
function clipStarts({ pauses = [], duration }) {
  const starts = [0];
  for (const time of pauses) if (time - starts.at(-1) >= MIN_CLIP && duration - time >= MIN_CLIP) starts.push(time);
  return starts;
}

function firstScene(project, values) {
  return { id: 's0', start: 0, layout: project.camera ? 'bubble' : 'screen', shape: 'circle', corner: 'bottom-right', ...values };
}

/** Edits saved before scenes existed: camera shape and position applied to the whole video. */
export function upgrade(edits, project) {
  if (edits.scenes) return edits;
  const { margin, shape, corner } = edits.look;
  const scene = firstScene(project, { corner, ...(shape ? { shape } : { layout: 'screen' }) });
  return { ...edits, scenes: [scene], look: { margin, backdrop: 'ember' } };
}

export const clipEnd = (edits, index, duration) => edits.clips[index + 1]?.start ?? duration;
export const clipAt = (edits, time) => edits.clips.findLastIndex((clip) => clip.start <= time);

/** Kept ranges, in order, with their position in the final video (`at`). */
export function keptRanges(edits, duration) {
  const ranges = [];
  let at = 0;
  edits.clips.forEach((clip, index) => {
    if (clip.removed) return;
    const start = Math.max(clip.start, edits.trimStart);
    const end = Math.min(clipEnd(edits, index, duration), edits.trimEnd);
    if (end - start < 1e-3) return;
    const previous = ranges.at(-1);
    if (previous && start - previous.end < 1e-6) previous.end = end;
    else ranges.push({ start, end, at });
    at += end - start;
  });
  return ranges;
}

/** Time within the camera file. It starts slightly after the screen, so its first frame covers the beginning. */
export function cameraTime(project, time) {
  const local = time - project.camera.start;
  return local < 0 && local > -0.5 ? 0 : local;
}

export const finalDuration = (ranges) => ranges.reduce((sum, range) => sum + range.end - range.start, 0);

/** Time in the final video, or `null` inside a deleted part. */
export function toFinal(ranges, time) {
  const range = ranges.find((r) => time >= r.start - 1e-6 && time < r.end);
  return range ? range.at + time - range.start : null;
}

export function toSource(ranges, time) {
  const range = ranges.findLast((r) => r.at <= time) ?? ranges[0];
  return range.start + time - range.at;
}

/** Splits the clip under `time`. Returns the same edits if the cut is too close to an edge. */
export function split(edits, time, duration) {
  const index = clipAt(edits, time);
  if (index < 0 || time - edits.clips[index].start < MIN_CLIP || clipEnd(edits, index, duration) - time < MIN_CLIP) return edits;
  return { ...edits, clips: edits.clips.toSpliced(index + 1, 0, { start: time, removed: edits.clips[index].removed }) };
}

/** Deletes or restores a clip. At least one always remains. */
export function toggleClip(edits, index, duration) {
  const clips = edits.clips.map((clip, i) => (i === index ? { ...clip, removed: !clip.removed } : clip));
  const next = { ...edits, clips };
  return keptRanges(next, duration).length ? next : edits;
}

export function trim(edits, side, time, duration) {
  const next = side === 'start'
    ? { ...edits, trimStart: clamp(time, 0, edits.trimEnd - MIN_CLIP) }
    : { ...edits, trimEnd: clamp(time, edits.trimStart + MIN_CLIP, duration) };
  return keptRanges(next, duration).length ? next : edits;
}

/** Free room around a zoom, between its neighbors. */
function room(edits, id, duration) {
  const index = edits.zooms.findIndex((zoom) => zoom.id === id);
  return { zoom: edits.zooms[index], low: edits.zooms[index - 1]?.end ?? 0, high: edits.zooms[index + 1]?.start ?? duration };
}

export function changeZoom(edits, id, values) {
  return { ...edits, zooms: edits.zooms.map((zoom) => (zoom.id === id ? { ...zoom, ...values } : zoom)) };
}

export function moveZoom(edits, id, start, duration) {
  const { zoom, low, high } = room(edits, id, duration);
  const length = zoom.end - zoom.start;
  const placed = clamp(start, low, high - length);
  return changeZoom(edits, id, { start: placed, end: placed + length });
}

export function resizeZoom(edits, id, side, time, duration) {
  const { zoom, low, high } = room(edits, id, duration);
  return changeZoom(edits, id, side === 'start'
    ? { start: clamp(time, low, zoom.end - MIN_ZOOM) }
    : { end: clamp(time, zoom.start + MIN_ZOOM, high) });
}

/** Adds a two-second zoom, shortened if it touches the next one. Returns `null` if there is no room. */
export function addZoom(edits, time, duration, id = crypto.randomUUID()) {
  if (edits.zooms.some((zoom) => time >= zoom.start && time < zoom.end)) return null;
  const next = edits.zooms.find((zoom) => zoom.start > time)?.start ?? duration;
  const end = Math.min(time + 2, next);
  if (end - time < MIN_ZOOM) return null;
  return { ...edits, zooms: [...edits.zooms, { id, start: time, end, level: 1.8 }].sort(byStart) };
}

export const removeZoom = (edits, id) => ({ ...edits, zooms: edits.zooms.filter((zoom) => zoom.id !== id) });

export const sceneAt = (edits, time) => edits.scenes.findLast((scene) => scene.start <= time + 1e-6) ?? edits.scenes[0];
export const sceneEnd = (edits, index, duration) => edits.scenes[index + 1]?.start ?? duration;

export function changeScene(edits, id, values) {
  return { ...edits, scenes: edits.scenes.map((scene) => (scene.id === id ? { ...scene, ...values } : scene)) };
}

/** Starts a scene at `time`, set up like the one it splits. Returns `null` too close to another one. */
export function addScene(edits, time, duration, id = crypto.randomUUID()) {
  const scene = sceneAt(edits, time);
  const index = edits.scenes.indexOf(scene);
  if (time - scene.start < MIN_SCENE || sceneEnd(edits, index, duration) - time < MIN_SCENE) return null;
  return { ...edits, scenes: edits.scenes.toSpliced(index + 1, 0, { ...scene, id, start: time }) };
}

/** Moves the start of a scene between its neighbors. The first one always starts at zero. */
export function moveScene(edits, id, time, duration) {
  const index = edits.scenes.findIndex((scene) => scene.id === id);
  if (index < 1) return edits;
  return changeScene(edits, id, { start: clamp(time, edits.scenes[index - 1].start + MIN_SCENE, sceneEnd(edits, index, duration) - MIN_SCENE) });
}

/** The previous scene takes over, or the next one if it was the first. One always remains. */
export function removeScene(edits, id) {
  if (edits.scenes.length < 2) return edits;
  const [first, ...rest] = edits.scenes.filter((scene) => scene.id !== id);
  return { ...edits, scenes: [{ ...first, start: 0 }, ...rest] };
}
