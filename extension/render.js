import { failure } from './text.js';
import {
  ALL_FORMATS, AudioSampleSource, BlobSource, CanvasSource, Input, Mp4OutputFormat, Output, StreamTarget, VideoSampleSink, getFirstEncodableAudioCodec
} from './vendor/mediabunny.min.mjs';
import { cameraTime, finalDuration, keptRanges, toSource } from './montage.js';
import { canvasSize, Painter } from './paint.js';
import { cameraPath } from './scene.js';
import { load, open } from './store.js';
import { editedVoice } from './voice.js';

const read = (file) => new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
const drawable = (sample) => sample && { width: sample.displayWidth, height: sample.displayHeight, draw: (...args) => sample.draw(...args) };

/** Heure d'origine de chaque image finale, prise en son milieu pour ne jamais tomber juste avant une image source. */
export function frameTimes(ranges, fps) {
  const total = Math.max(1, Math.floor(finalDuration(ranges) * fps + 1e-6));
  return Array.from({ length: total }, (_, index) => toSource(ranges, (index + 0.5) / fps));
}

/** Rend une fonction qui écrit la voix jusqu'à une heure donnée de la vidéo finale. */
async function voiceWriter(output, project, ranges) {
  const track = project.mic && (await read(await load('voix.mp4')).getPrimaryAudioTrack());
  if (!track) return async () => {};
  const codec = await getFirstEncodableAudioCodec(['aac', 'opus']);
  const source = new AudioSampleSource({ codec, bitrate: 160_000 });
  output.addAudioTrack(source);
  const blocks = editedVoice(track, project.mic.start, ranges);
  let next = await blocks.next();
  return async (until) => {
    while (!next.done && next.value.timestamp < until) {
      await source.add(next.value);
      next.value.close();
      next = await blocks.next();
    }
  };
}

/** Images de la caméra aux heures demandées, ou rien. */
async function cameraFrames(project, times) {
  const track = project.camera && (await read(await load('camera.mp4')).getPrimaryVideoTrack());
  if (!track) return null;
  const end = await track.computeDuration();
  const local = times.map((time) => cameraTime(project, time));
  const samples = new VideoSampleSink(track).samplesAtTimestamps(local);
  let index = 0;
  return async () => {
    const { value } = await samples.next();
    // Caméra débranchée en route : la bulle s'efface au lieu de rester figée.
    if (local[index++] <= end + 0.5) return value ?? null;
    value?.close();
    return null;
  };
}

/** Rend le montage en MP4, image par image. `signal` permet d'annuler. */
export async function exportMovie(movie, project, edits, { fps = 60, longEdge = 1920, onProgress, signal } = {}) {
  const track = await read(movie).getPrimaryVideoTrack();
  if (!track) throw failure('noVideoTrack');
  const { width, height } = canvasSize(project, longEdge);
  const canvas = new OffscreenCanvas(width, height);
  const painter = new Painter(canvas.getContext('2d', { alpha: false }));
  const ranges = keptRanges(edits, project.duration);
  const times = frameTimes(ranges, fps);
  const path = cameraPath(project.pointer, edits.zooms, times, fps);

  const output = new Output({ format: new Mp4OutputFormat({ fastStart: false }), target: new StreamTarget(await open('final.mp4'), { chunked: true }) });
  try {
    const source = new CanvasSource(canvas, { codec: 'avc', bitrate: 12_000_000 });
    output.addVideoTrack(source, { frameRate: fps });
    const voiceUntil = await voiceWriter(output, project, ranges);
    await output.start();

    const nextFace = edits.look.shape ? await cameraFrames(project, times) : null;
    let index = 0;
    for await (const sample of new VideoSampleSink(track).samplesAtTimestamps(times)) {
      signal?.throwIfAborted();
      const face = await nextFace?.();
      painter.paint({ screen: drawable(sample), face: drawable(face), view: path(index), look: edits.look });
      sample?.close();
      face?.close();
      await voiceUntil((index + 1) / fps);
      await source.add(index / fps, 1 / fps);
      index += 1;
      if (index % 15 === 0) onProgress?.(index / times.length);
    }
    await output.finalize();
  } catch (error) {
    await output.cancel().catch(() => {});
    throw error;
  }
  onProgress?.(1);
  return load('final.mp4');
}
