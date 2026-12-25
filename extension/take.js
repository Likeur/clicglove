// Une prise : une piste (onglet, caméra ou micro) écrite dans son propre fichier.
import { failure } from './text.js';
import {
  AudioSample, AudioSampleSource, EncodedPacket, EncodedVideoPacketSource, Mp4OutputFormat, Output, StreamTarget, getFirstEncodableAudioCodec
} from './vendor/mediabunny.min.mjs';
import { open } from './store.js';

// `performance` s'arrête pendant la veille, et chaque page a la sienne : `Date` les met d'accord avant chaque prise.
let shift = 0;
export const syncClock = () => { shift = Date.now() - performance.timeOrigin - performance.now(); };
export const wallClock = () => performance.timeOrigin + performance.now() + shift;

/** Secondes entre deux images clés : assez court pour que l'éditeur saute vite n'importe où. */
const KEY_EVERY = 2;
/** Attente la plus longue pour chauffer un encodeur, en ms. */
const WARM_UP = 6000;

class Take {
  constructor() {
    this.first = null;
    this.delay = Infinity;
    // Plus long silence entre deux données, en ms.
    this.gap = 0;
    this.endsAt = Infinity;
    this.failure = null;
  }

  async begin(track, file, addTrack) {
    this.track = track;
    this.output = new Output({ format: new Mp4OutputFormat({ fastStart: false }), target: new StreamTarget(await open(file), { chunked: true, chunkSize: 2 ** 22 }) });
    addTrack(this.output);
    await this.output.start();
    this.reader = new MediaStreamTrackProcessor({ track: this.track }).readable.getReader();
    this.loop = this.pump();
  }

  async pump() {
    for (;;) {
      const { value, done } = await this.reader.read();
      if (done) break;
      const wall = wallClock();
      if (wall > this.endsAt || this.failure) { value.close(); continue; }
      // Les données arrivent avec un retard variable : le plus petit relie l'horloge de la piste à la nôtre.
      this.first ??= value.timestamp;
      this.delay = Math.min(this.delay, wall - (value.timestamp + (this.lag(value))) / 1000);
      try {
        // Une image jetée faute de place compte comme un silence.
        if ((await this.write(value, value.timestamp - this.first)) !== false) {
          if (this.previous) this.gap = Math.max(this.gap, wall - this.previous);
          this.previous = wall;
        }
      } catch (error) {
        this.failure = error;
      }
      value.close();
    }
  }

  /** Une image arrive dès qu'elle est prise ; un bloc de son, une fois rempli. */
  lag() { return 0; }

  /** Heure du début du fichier, sur l'horloge commune. */
  get startedAt() { return this.first === null ? null : this.first / 1000 + this.delay; }

  async end() {
    if (!this.track) { this.cancel(); return; }
    this.track.stop();
    await this.reader.cancel().catch(() => {});
    await this.loop;
    await this.flush();
    if (this.first === null) { await this.output.cancel(); return; }
    await this.output.finalize();
  }

  async flush() {}
  cancel() {}
}

export class VideoTake extends Take {
  /** Prêt à filmer : l'encodeur matériel met parfois deux secondes à sortir sa première image. */
  static async ready({ width, height, bitrate, fps }) {
    const take = new VideoTake();
    take.count = 0;
    take.fps = fps;
    take.writes = Promise.resolve();
    // La description du flux n'accompagne que le tout premier paquet, celui de l'échauffement.
    let description = null;
    take.encoder = new VideoEncoder({
      output: (chunk, meta) => {
        if (meta?.decoderConfig) description = meta;
        if (!take.source) return;
        take.writes = take.writes.then(() => take.source.add(EncodedPacket.fromEncodedChunk(chunk), description)).catch((error) => { take.failure ??= error; });
      },
      error: (error) => { take.failure ??= error; }
    });
    take.encoder.configure({ codec: 'avc1.640034', width, height, bitrate, framerate: fps, latencyMode: 'realtime' });
    const blank = new OffscreenCanvas(width, height);
    blank.getContext('2d').fillRect(0, 0, width, height);
    const frame = new VideoFrame(blank, { timestamp: 0 });
    take.encoder.encode(frame, { keyFrame: true });
    frame.close();
    await Promise.race([take.encoder.flush(), new Promise((resolve) => setTimeout(resolve, WARM_UP))]);
    if (take.failure) throw failure('encoderStuck');
    return take;
  }

  async start(track, file) {
    this.source = new EncodedVideoPacketSource('avc');
    await this.begin(track, file, (output) => output.addVideoTrack(this.source));
  }

  cancel() { if (this.encoder.state !== 'closed') this.encoder.close(); }

  write(frame, time) {
    if (this.encoder.encodeQueueSize >= 8) { this.dropped = (this.dropped ?? 0) + 1; return false; }
    const shifted = new VideoFrame(frame, { timestamp: time });
    this.encoder.encode(shifted, { keyFrame: this.count % (this.fps * KEY_EVERY) === 0 });
    shifted.close();
    this.count += 1;
  }

  async flush() {
    if (this.encoder.state === 'configured') await this.encoder.flush();
    await this.writes;
    this.cancel();
  }
}

export class AudioTake extends Take {
  static async start(track, file) {
    const codec = await getFirstEncodableAudioCodec(['aac', 'opus']);
    if (!codec) throw failure('noAudioEncoder');
    const take = new AudioTake();
    take.source = new AudioSampleSource({ codec, bitrate: 128_000 });
    await take.begin(track, file, (output) => output.addAudioTrack(take.source));
    return take;
  }

  lag(data) { return data.duration; }

  async write(data, time) {
    const sample = new AudioSample(data.clone());
    sample.setTimestamp(time / 1e6);
    await this.source.add(sample);
    sample.close();
  }
}
