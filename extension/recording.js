// Menu opened by the icon while recording. It is outside the page, so it is never recorded.
import { readable, t, translate } from './text.js';

translate();

const $ = (id) => document.getElementById(id);
let state = null;
let readAt = 0;

async function read() {
  state = await chrome.runtime.sendMessage({ to: 'offscreen', type: 'state' }).catch(() => null);
  readAt = performance.now();
  if (!state?.recording) { location.replace('popup.html'); return; }
  document.body.classList.toggle('paused', state.paused);
  $('label').textContent = t(state.paused ? 'paused' : 'recordingNow');
  $('pause').firstElementChild.textContent = t(state.paused ? 'resumeRecording' : 'pauseRecording');
  tick();
}

function tick() {
  if (!state?.recording) return;
  const seconds = Math.floor((state.elapsed + (state.paused ? 0 : performance.now() - readAt)) / 1000);
  $('time').textContent = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

async function order(type) {
  const answer = await chrome.runtime.sendMessage({ to: 'background', type }).catch((error) => ({ error: error.message }));
  $('message').textContent = answer?.error ? readable(answer.error) : '';
  $('message').hidden = !answer?.error;
  return !answer?.error;
}

$('pause').addEventListener('click', async () => {
  const resuming = state.paused;
  $('pause').disabled = true;
  const done = await order('toggle');
  // Resuming means recording: the menu gets out of the way.
  if (done && resuming) { window.close(); return; }
  $('pause').disabled = false;
  await read();
  $('pause').focus();
});
$('stop').addEventListener('click', async () => {
  $('pause').disabled = true;
  $('stop').disabled = true;
  if (await order('stop')) window.close();
});

for (const { name, shortcut } of await chrome.commands.getAll()) if (['pause', 'stop'].includes(name)) $(name).lastElementChild.textContent = shortcut;
await read();
setInterval(tick, 200);
// The keyboard shortcut can act while the menu is open.
chrome.runtime.onMessage.addListener((message) => { if (message.type === 'paused') read(); });
$('pause').focus();
document.body.dataset.ready = 'yes';
