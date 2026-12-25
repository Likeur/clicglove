import { change, granted, settings } from './settings.js';
import { readable, t, translate } from './text.js';

translate();

const $ = (id) => document.getElementById(id);
const kinds = [
  { name: 'camera', id: 'cameraId', permission: 'camera', kind: 'videoinput' },
  { name: 'mic', id: 'micId', permission: 'microphone', kind: 'audioinput' }
];
let stream = null;

function say(text) {
  $('message').textContent = text;
  $('message').hidden = !text;
}

function release() {
  stream?.getTracks().forEach((track) => track.stop());
  stream = null;
}

async function preview() {
  release();
  const { camera, cameraId } = settings();
  $('preview').hidden = !camera;
  if (!camera) return;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { ...(cameraId && { deviceId: { ideal: cameraId } }), width: 640, height: 360 } });
    $('preview').srcObject = stream;
  } catch {
    $('preview').hidden = true;
    say(t('cameraSilent'));
  }
}

for (const { name, id, permission, kind } of kinds) {
  const allowed = await granted(permission);
  if (!allowed) change({ [name]: false });
  $(name).checked = settings()[name];
  if (allowed) {
    const devices = (await navigator.mediaDevices.enumerateDevices()).filter((device) => device.kind === kind);
    $(id).replaceChildren(...devices.map((device) => new Option(device.label, device.deviceId)));
    if (devices.some((device) => device.deviceId === settings()[id])) $(id).value = settings()[id];
  }
  $(id).hidden = !$(name).checked;
  $(name).addEventListener('change', async () => {
    // Le menu se fermerait devant la fenêtre d'autorisation de Chrome : elle s'ouvre depuis une page.
    if (!allowed) { chrome.tabs.create({ url: 'welcome.html#camera' }); return; }
    change({ [name]: $(name).checked });
    $(id).hidden = !$(name).checked;
    if (name === 'camera') await preview();
  });
  $(id).addEventListener('change', async () => {
    change({ [id]: $(id).value });
    if (name === 'camera') await preview();
  });
}
preview();

$('record').addEventListener('click', async () => {
  $('record').disabled = true;
  $('record').textContent = t('starting');
  say('');
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const { camera, cameraId, mic, micId } = settings();
  // Couper l'aperçu pendant l'enregistrement figerait la caméra : elle change de réglage. On la rend avant.
  release();
  const answer = await chrome.runtime.sendMessage({
    to: 'background', type: 'record', tabId: tab.id, camera: camera && { id: cameraId }, mic: mic && { id: micId }
  }).catch((error) => ({ error: error.message }));
  if (!answer?.error) { window.close(); return; }
  $('record').disabled = false;
  preview();
  $('record').textContent = t('record');
  say(/cannot be scripted|Cannot access|cannot be captured/i.test(answer.error) ? t('pageForbidden') : readable(answer.error));
});
document.body.dataset.ready = 'oui';
