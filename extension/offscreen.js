// Records the tab, the camera and the microphone, each in its own file, plus the mouse events.
import { coded, failure } from './text.js';
import { Pauses } from './pauses.js';
import { adopt, remove, save } from './store.js';
import { AudioTake, syncClock, VideoTake, wallClock } from './take.js';

let session = null;
let devices = {};
/** Encoders already warmed up, for the next take. */
let encoders = {};

const DEVICE_DELAY = 8000;
const even = (value) => Math.max(2, Math.round(value / 2) * 2);

function release() {
  for (const stream of Object.values(devices)) stream?.getTracks().forEach((track) => track.stop());
  devices = {};
  for (const take of Object.values(encoders)) take.cancel();
  encoders = {};
}

/** Recorded size. Same proportions as the tab: otherwise Chrome adds black bars that shift the mouse. */
function frameSize(view) {
  const factor = Math.min(view.ratio, 2560 / Math.max(view.width, view.height));
  return { width: even(view.width * factor), height: even(view.height * factor) };
}

/** Everything slow happens before the start: camera, microphone and encoders. */
async function prepare({ camera, mic, view }) {
  if (session) throw failure('alreadyRecording');
  release();
  const warming = VideoTake.ready({ ...frameSize(view), bitrate: 12_000_000, fps: 60 });
  warming.catch(() => {});
  const reach = async (label, constraints) => {
    let late = false;
    const opening = navigator.mediaDevices.getUserMedia(constraints);
    // Arrived after the deadline: turn it off at once, nobody is waiting for it anymore.
    opening.then((stream) => { if (late) stream.getTracks().forEach((track) => track.stop()); }, () => {});
    try {
      return await Promise.race([opening, new Promise((_, reject) => setTimeout(() => reject(new DOMException('', 'TimeoutError')), DEVICE_DELAY))]);
    } catch (error) {
      late = true;
      if (error.name === 'TimeoutError') throw failure(`${label}Timeout`);
      const blocked = error.name === 'NotAllowedError';
      throw failure(`${label}${blocked ? 'Blocked' : 'Busy'}`);
    }
  };
  const device = (id) => (id ? { deviceId: { ideal: id } } : {});
  try {
    if (camera) devices.camera = await reach('camera', { video: { ...device(camera.id), width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } } });
    if (devices.camera) {
      const size = devices.camera.getVideoTracks()[0].getSettings();
      encoders.camera = await VideoTake.ready({ width: even(size.width), height: even(size.height), bitrate: 3_000_000, fps: 30 });
    }
    if (mic) devices.mic = await reach('mic', { audio: { ...device(mic.id), echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    encoders.screen = await warming;
    // Last: what matters is the state of the camera at the moment of starting.
    if (devices.camera) await settle(devices.camera);
  } catch (error) {
    warming.then((take) => take.cancel(), () => {});
    release();
    throw error;
  }
}

/** A camera hesitates when it turns on: wait for steady frames, three seconds at most. */
async function settle(stream) {
  const track = stream.getVideoTracks()[0].clone();
  const reader = new MediaStreamTrackProcessor({ track }).readable.getReader();
  const limit = setTimeout(() => reader.cancel(), 3000);
  let steady = 0;
  let last = 0;
  while (steady < 8) {
    const { value, done } = await reader.read();
    if (done) break;
    value.close();
    steady = wallClock() - last < 150 ? steady + 1 : 0;
    last = wallClock();
  }
  clearTimeout(limit);
  await reader.cancel().catch(() => {});
  track.stop();
}

async function start({ streamId, view, tabId }) {
  if (session) throw failure('alreadyRecording');
  const { width, height } = frameSize(view);
  syncClock();
  const stream = await navigator.mediaDevices.getUserMedia({
    video: {
      mandatory: {
        chromeMediaSource: 'tab', chromeMediaSourceId: streamId,
        minWidth: width, maxWidth: width, minHeight: height, maxHeight: height, maxFrameRate: 60
      }
    }
  });
  const track = stream.getVideoTracks()[0];
  const current = { tabId, width, height, pointer: [], pauses: new Pauses(), startedAt: wallClock(), lost: false, stopping: false, takes: {} };
  session = current;
  const { takes, pauses } = current;
  // The video made from the previous recording is no longer needed.
  await adopt();
  await remove('final.mp4');
  if (devices.camera) {
    const camera = devices.camera.getVideoTracks()[0];
    const size = camera.getSettings();
    current.camera = { width: even(size.width), height: even(size.height) };
    takes.camera = encoders.camera;
    await takes.camera.start(camera, 'camera.mp4', pauses);
  }
  if (devices.mic) takes.mic = await AudioTake.start(devices.mic.getAudioTracks()[0], 'voice.mp4', pauses);
  takes.screen = encoders.screen;
  encoders = {};
  await takes.screen.start(track, 'screen.mp4', pauses);
  track.addEventListener('ended', () => {
    // Tab closed, or sharing stopped from Chrome.
    if (session === current && !current.stopping) stop().finally(() => chrome.runtime.sendMessage({ type: 'capture-ended', tabId }));
  });
}

function markEnd() {
  if (!session || session.ended) return;
  session.ended = wallClock();
  for (const take of Object.values(session.takes)) take.endsAt = session.ended;
}

function toggle() {
  if (!session || session.ended) return;
  const { pauses, takes } = session;
  if (!pauses.active) { pauses.start(wallClock()); return; }
  pauses.end(wallClock());
  for (const take of Object.values(takes)) take.resume();
}

function trackingLost(current) {
  current.lost = true;
  const last = current.pointer.at(-1);
  if (last?.type === 'lost') return;
  if (last?.type === 'away') last.type = 'lost';
  else current.pointer.push({ t: wallClock(), type: 'lost' });
}

async function stop() {
  const current = session;
  if (!current || current.stopping) return;
  current.stopping = true;
  markEnd();
  try {
    // Let the last mouse events arrive.
    await new Promise((resolve) => setTimeout(resolve, 200));
    const { screen, camera, mic } = current.takes;
    await Promise.all(Object.values(current.takes).map((take) => take.end()));
    if (!screen || screen.first === null) throw screen?.failure ?? failure('noFrames');

    const origin = screen.startedAt;
    // `origin` and the start of each take already exclude their pauses.
    const { pauses } = current;
    const toVideo = (running) => (running - origin) / 1000;
    const duration = toVideo(pauses.running(current.ended));
    const usable = (take) => take && take.first !== null;
    const project = {
      version: 2,
      id: crypto.randomUUID(),
      width: current.width,
      height: current.height,
      duration,
      // Moments where recording resumed: the editor splits the clips there.
      pauses: pauses.list.map(({ from }) => toVideo(pauses.running(from))).filter((time) => time < duration),
      trackingLost: current.lost,
      // `start`: beginning of the file in video time, often slightly negative.
      camera: usable(camera) ? { ...current.camera, start: toVideo(camera.startedAt), gap: camera.gap / 1000 } : null,
      screenGap: screen.gap / 1000,
      dropped: { screen: screen.dropped ?? 0, camera: camera?.dropped ?? 0 },
      mic: usable(mic) ? { start: toVideo(mic.startedAt) } : null,
      warnings: [camera?.gap > 1000 && coded('cameraFroze', (camera.gap / 1000).toFixed(1)), camera?.failure && coded('cameraStopped'), mic?.failure && coded('micStopped')].filter(Boolean),
      pointer: pauses.filter(current.pointer.filter(({ t }) => t <= current.ended)).map(({ t, ...rest }) => ({ time: toVideo(pauses.running(t)), ...rest }))
    };
    await save('project.json', JSON.stringify(project));
    // An editor still open is working on files that were replaced: it must know.
    new BroadcastChannel('clicglove').postMessage(project.id);
    if (!project.camera) await remove('camera.mp4');
    if (!project.mic) await remove('voice.mp4');
    if (screen.failure) throw screen.failure;
  } finally {
    release();
    session = null;
  }
}

/** Failed start: close everything and keep nothing. */
async function abandon() {
  const current = session;
  session = null;
  if (current) await Promise.allSettled(Object.values(current.takes).map((take) => take.end()));
  release();
}

const works = { prepare, start, stop, abandon };

chrome.runtime.onMessage.addListener((message, _sender, reply) => {
  if (message.to !== 'offscreen') return;
  if (message.type === 'pointer') { session?.pointer.push(...message.events); return; }
  // The page being left does not always have time to say so itself.
  if (message.type === 'leaving') { session?.pointer.push({ t: wallClock(), type: 'away' }); return; }
  if (message.type === 'tracking-lost') { if (session) trackingLost(session); return; }
  if (message.type === 'mark') markEnd();
  if (message.type === 'toggle') toggle();
  if (['state', 'mark', 'toggle'].includes(message.type)) {
    const last = session?.pointer.findLast((event) => event.type === 'move' || event.type === 'up' || event.type === 'leave');
    reply({ recording: Boolean(session), ending: Boolean(session?.ended), paused: Boolean(session?.pauses.active), elapsed: session ? session.pauses.running(wallClock()) - session.startedAt : 0, tabId: session?.tabId, last: last?.type === 'leave' ? null : last });
    return;
  }
  works[message.type](message).then(() => reply({ ok: true }), (error) => reply({ error: error.message }));
  return true;
});
