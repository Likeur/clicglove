// A take: one track (tab, camera or microphone) written to its own file.
import { failure } from './text.js';
import {
  AudioSample, AudioSampleSource, EncodedPacket, EncodedVideoPacketSource, Mp4OutputFormat, Output, StreamTarget, getFirstEncodableAudioCodec
} from './vendor/mediabunny.min.mjs';
import { open } from './store.js';

// `performance` stops during sleep, and each page has its own: `Date` brings them into line before every take.
let shift = 0;
export const syncClock = () => { shift = Date.now() - performance.timeOrigin - performance.now(); };
export const wallClock = () => performance.timeOrigin + performance.now() + shift;

/** Seconds between two key frames: short enough for the editor to jump anywhere quickly. */
const KEY_EVERY = 2;
/** Longest wait for an encoder to warm up, in ms. */
const WARM_UP = 6000;

class Take {
  constructor() {
    this.first = null;
    // Time already spent paused at the first data, then the end of the last data written (µs).
    this.skipped = 0;
    this.tail = -Infinity;
    this.delay = Infinity;
    // Longest silence between two pieces of data, in ms.
    this.gap = 0;
    this.endsAt = Infinity;
    this.failure = null;
  }

  async begin(track, file, pauses, addTrack) {
    this.pauses = pauses;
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
      // Data arrives with a varying delay: the smallest one links the track's clock to ours.
      this.delay = Math.min(this.delay, wall - (value.timestamp + (this.lag(value))) / 1000);
      const taken = value.timestamp / 1000 + this.delay;
      if (this.pauses.covers(taken)) { this.skip(value); continue; }
      try {
        // A frame dropped for lack of room counts as silence.
        if ((await this.write(value, this.place(value.timestamp, taken))) !== false) {
          if (this.previous) this.gap = Math.max(this.gap, wall - this.previous);
          this.previous = wall;
        }
      } catch (error) {
        this.failure = error;
      }
      value.close();
    }
  }

  /** Position in the file, in µs: pauses leave no gap in it. */
  place(timestamp, taken) {
    if (this.first === null) { this.first = timestamp; this.skipped = this.pauses.before(taken); }
    return timestamp - this.first - (this.pauses.before(taken) - this.skipped) * 1000;
  }

  /** Data taken during a pause. */
  skip(value) { value.close(); }

  /** The silence of a pause is not a failure. */
  resume() { this.previous = null; }

  /** A frame arrives as soon as it is taken; a block of sound, once it is full. */
  lag() { return 0; }

  /** Start time of the file, on the shared clock, pauses excluded. */
  get startedAt() { return this.first === null ? null : this.first / 1000 + this.delay - this.skipped; }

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
  /** Ready to record: a hardware encoder can take two seconds to output its first frame. */
  static async ready({ width, height, bitrate, fps }) {
    const take = new VideoTake();
    take.count = 0;
    take.fps = fps;
    take.writes = Promise.resolve();
    // The stream description only comes with the very first packet, the warm-up one.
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

  async start(track, file, pauses) {
    this.source = new EncodedVideoPacketSource('avc');
    await this.begin(track, file, pauses, (output) => output.addVideoTrack(this.source));
  }

  /** Chrome only sends a frame when the tab changes: the last one of the pause will open the next part. */
  skip(frame) {
    if (!this.pauses.active) { this.reopen(frame); return; }
    this.held?.close();
    this.held = frame;
  }

  resume() {
    super.resume();
    if (this.held && !this.failure) this.reopen(this.held);
    else this.held?.close();
    this.held = null;
  }

  /** Writes a frame taken during a pause as if it were taken on resuming. */
  reopen(frame) {
    const at = this.pauses.list.at(-1).to;
    try {
      this.write(frame, this.place((at - this.delay) * 1000, at), true);
    } catch (error) {
      this.failure ??= error;
    }
    frame.close();
  }

  cancel() { if (this.encoder.state !== 'closed') this.encoder.close(); }

  write(frame, wanted, keyFrame = false) {
    if (this.encoder.encodeQueueSize >= 8) { this.dropped = (this.dropped ?? 0) + 1; return false; }
    const time = Math.max(wanted, this.tail + 1000);
    this.tail = time;
    const shifted = new VideoFrame(frame, { timestamp: time });
    this.encoder.encode(shifted, { keyFrame: keyFrame || this.count % (this.fps * KEY_EVERY) === 0 });
    shifted.close();
    this.count += 1;
  }

  async flush() {
    this.held?.close();
    this.held = null;
    if (this.encoder.state === 'configured') await this.encoder.flush();
    await this.writes;
    this.cancel();
  }
}

export class AudioTake extends Take {
  static async start(track, file, pauses) {
    const codec = await getFirstEncodableAudioCodec(['aac', 'opus']);
    if (!codec) throw failure('noAudioEncoder');
    const take = new AudioTake();
    take.source = new AudioSampleSource({ codec, bitrate: 128_000 });
    await take.begin(track, file, pauses, (output) => output.addAudioTrack(take.source));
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
