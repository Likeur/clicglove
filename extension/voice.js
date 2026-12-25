// Voix montée : les passages gardés, bout à bout, à l'échantillon près.
import { AudioSample, AudioSampleSink } from './vendor/mediabunny.min.mjs';

/** Fondu aux coupes, en secondes : sans lui, chaque raccord claque. */
const FADE = 0.005;

/** Blocs de son de la vidéo finale. `start` : début du fichier dans l'enregistrement. */
export async function* editedVoice(track, start, ranges) {
  const rate = await track.getSampleRate();
  const channels = await track.getNumberOfChannels();
  const sink = new AudioSampleSink(track);
  const fade = Math.round(FADE * rate);
  let written = 0;

  const block = (frames, fill) => {
    const data = new Float32Array(frames * channels);
    fill?.(data);
    const sample = new AudioSample({ data, format: 'f32-planar', numberOfChannels: channels, sampleRate: rate, timestamp: written / rate });
    written += frames;
    return sample;
  };
  function* silence(frames) {
    for (let left = frames; left > 0; left -= rate) yield block(Math.min(left, rate));
  }

  for (const range of ranges) {
    const first = Math.round((range.start - start) * rate);
    // La fin se cale sur la vidéo finale : les arrondis ne s'accumulent pas d'une coupe à l'autre.
    const last = first + Math.round((range.at + range.end - range.start) * rate) - written;
    let position = first;
    for await (const sample of sink.samples(Math.max(0, first / rate), Math.max(0, last / rate))) {
      const begin = Math.round(sample.timestamp * rate);
      const from = Math.max(begin, position);
      const to = Math.min(begin + sample.numberOfFrames, last);
      if (to > from) {
        yield* silence(from - position);
        const frames = to - from;
        const planes = Array.from({ length: channels }, (_, planeIndex) => {
          const plane = new Float32Array(frames);
          sample.copyTo(plane, { planeIndex, format: 'f32-planar', frameOffset: from - begin, frameCount: frames });
          return plane;
        });
        yield block(frames, (data) => planes.forEach((plane, channel) => {
          for (let i = 0; i < frames; i += 1) {
            const edge = Math.min(from + i - first, last - 1 - (from + i));
            data[channel * frames + i] = plane[i] * Math.min(1, edge / fade);
          }
        }));
        position = to;
      }
      sample.close();
    }
    yield* silence(last - position);
  }
}
