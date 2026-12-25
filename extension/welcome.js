import { offerAllSites } from './access.js';
import { change, granted } from './settings.js';
import { t, translate } from './text.js';

translate();

const done = () => { document.querySelector('#status').textContent = t('accessGranted'); };
const button = document.querySelector('#access');
await offerAllSites(button, done);
if (button.hidden) done();

const devices = document.querySelector('#devices');
const said = document.querySelector('#devices-status');

async function reach(name, constraints) {
  try {
    (await navigator.mediaDevices.getUserMedia(constraints)).getTracks().forEach((track) => track.stop());
    change({ [name]: true });
    return true;
  } catch {
    return false;
  }
}

async function showDevices() {
  const [camera, mic] = [await granted('camera'), await granted('microphone')];
  devices.hidden = camera && mic;
  if (camera || mic) said.textContent = t(camera && mic ? 'devicesAllowed' : camera ? 'cameraOnly' : 'micOnly');
}

devices.addEventListener('click', async () => {
  // Ensemble d'abord, pour une seule question ; séparément si l'un des deux manque.
  const both = await reach('camera', { video: true, audio: true });
  if (both) change({ mic: true });
  else {
    const camera = await reach('camera', { video: true });
    const mic = await reach('mic', { audio: true });
    if (!camera && !mic) said.textContent = t('devicesDenied');
  }
  await showDevices();
});
await showDevices();
document.body.dataset.ready = 'oui';
