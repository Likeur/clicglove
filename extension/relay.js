// Inside an embedded frame: passes the mouse on to the page, which alone draws the cursor.
(() => {
  window.__clicgloveStop?.();
  const send = (message) => chrome.runtime.sendMessage({ to: 'background', ...message }).catch(() => {});
  const watch = ClicgloveWatch((event) => send(event.type === 'frames' ? { type: 'frames' } : { type: 'relay', event }));

  function stop() {
    watch.stop();
    chrome.runtime.onMessage.removeListener(onMessage);
    delete window.__clicgloveStop;
  }
  const onMessage = (message) => { if (message.type === 'clicglove-stop') stop(); };
  chrome.runtime.onMessage.addListener(onMessage);
  window.__clicgloveStop = stop;
  send({ type: 'relay', event: { type: 'hello' } });
})();
