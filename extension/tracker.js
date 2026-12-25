// In the recorded page: reads the mouse and shows the cartoon cursor instead of the real one.
// Chrome always records the real cursor unless the page hides it: background.js takes care of that.
(() => {
  window.__clicgloveStop?.();
  const { last: from, zoom: startZoom } = globalThis.__clicgloveFrom;

  // The visible cursor: a layer above everything, which the mouse goes through.
  const { BOX, tip, art, spark } = globalThis.ClicgloveCursor;
  const host = document.createElement('div');
  host.popover = 'manual';
  host.style.cssText = 'all:initial;position:fixed;inset:0;width:100%;height:100%;pointer-events:none;background:none;border:0;padding:0;margin:0;overflow:hidden;';
  const layer = document.createElement('div');
  layer.style.cssText = 'position:absolute;left:0;top:0;will-change:transform;display:none;';
  host.attachShadow({ mode: 'closed' }).append(layer);
  const unit = () => (innerHeight * 0.095) / BOX.height;

  function picture(source, width, height, [tipX, tipY]) {
    const canvas = document.createElement('canvas');
    canvas.width = source.width;
    canvas.height = source.height;
    canvas.getContext('2d').drawImage(source, 0, 0);
    canvas.style.cssText = `position:absolute;left:${-tipX}px;top:${-tipY}px;width:${width}px;height:${height}px;transform-origin:${tipX}px ${tipY}px;transition:transform 70ms ease-out;display:none;`;
    layer.append(canvas);
    return canvas;
  }
  const burst = picture(spark, 120, 120, [60, 60]);
  burst.style.display = 'block';
  burst.style.opacity = 0;
  const hands = {};
  const hand = (kind) => (hands[kind] ??= picture(art(kind), BOX.width, BOX.height, tip(kind)));

  let shown = null;
  function show(x, y, kind, pressed) {
    // The page hides the cursor itself (game, video player): do the same.
    layer.style.display = kind === 'none' ? 'none' : 'block';
    if (kind === 'none') return;
    layer.style.transform = `translate(${x}px, ${y}px) scale(${unit()})`;
    if (kind !== shown) {
      if (shown) hand(shown).style.display = 'none';
      hand(kind).style.display = 'block';
      if (shown) hand(kind).animate([{ scale: 1 }, { scale: 1.18 }, { scale: 1 }], 200);
      shown = kind;
    }
    hand(kind).style.transform = pressed ? 'scale(0.86) rotate(-0.1rad)' : 'none';
  }

  // A modal or full screen comes in front: go back on top.
  function raise() {
    if (!host.isConnected) document.documentElement.append(host);
    if (host.matches(':popover-open')) host.hidePopover();
    host.showPopover();
  }
  const onToggle = (e) => { if (e.target !== host) raise(); };

  let queue = [];
  function flush() {
    if (!queue.length) return;
    const events = queue;
    queue = [];
    chrome.runtime.sendMessage({ to: 'offscreen', type: 'pointer', events }).catch(() => {});
  }

  /** Time of the last event shown: an older one, arriving late from an embedded frame, is ignored. */
  let seenAt = 0;
  let kind = 'arrow';
  let leaving = 0;
  let relayed = false;

  function leave(t) {
    clearTimeout(leaving);
    queue.push({ t, type: 'leave' });
    layer.style.display = 'none';
  }
  /** Moving between the page and an embedded frame: the other side must take over, otherwise the mouse has left. */
  function leaveUnlessTaken(t) {
    if (!relayed) { leave(t); watch.askFrames(); return; }
    clearTimeout(leaving);
    leaving = setTimeout(() => { leave(t); watch.askFrames(); }, 250);
  }

  function place(event, x, y) {
    const { t, type, pressed } = event;
    clearTimeout(leaving);
    seenAt = t;
    kind = event.kind ?? kind;
    queue.push({ t, type, x: x / innerWidth, y: y / innerHeight, pressed, kind });
    show(x, y, kind, pressed);
    if (type === 'down') burst.animate([{ opacity: 1, scale: 0.7 }, { opacity: 1, scale: 1.2, offset: 0.5 }, { opacity: 0, scale: 1.2 }], 280);
    // A click can leave the page at once: send it without waiting.
    if (type === 'down' || type === 'up') flush();
  }

  // Corner of the page in the browser window, measured on every event of the page itself.
  const density = devicePixelRatio / startZoom;
  const zoom = () => devicePixelRatio / density;
  let corner = null;

  const watch = ClicgloveWatch((event) => {
    if (event.type === 'frames') { chrome.runtime.sendMessage({ to: 'background', type: 'frames' }).catch(() => {}); return; }
    if (event.type === 'key') { queue.push(event); return; }
    if (event.type === 'out') { (event.into ? leaveUnlessTaken : leave)(event.t); return; }
    corner = { x: event.sx - event.x * zoom(), y: event.sy - event.y * zoom() };
    place(event, event.x, event.y);
    if (event.into) leaveUnlessTaken(event.t);
  });

  function fromFrame(event) {
    relayed = true;
    if (event.type === 'hello') return;
    if (event.type === 'key') { queue.push(event); return; }
    // The clocks of two documents can differ by a millisecond or two.
    if (event.t < seenAt - 4) return;
    if (event.type === 'out') { leaveUnlessTaken(event.t); return; }
    // Not measured yet: the page takes up the bottom of the window.
    const from = corner ?? { x: (outerWidth - innerWidth * zoom()) / 2, y: outerHeight - innerHeight * zoom() };
    place(event, (event.sx - from.x) / zoom(), (event.sy - from.y) / zoom());
  }

  const timer = setInterval(flush, 100);
  // Marks the departure: if tracking does not come back, the cursor disappears from here on.
  const onHide = () => { queue.push({ t: watch.now(), type: 'away' }); flush(); };
  const listeners = [['pagehide', onHide], ['toggle', onToggle], ['fullscreenchange', raise]];
  for (const [name, handler] of listeners) addEventListener(name, handler, { capture: true });

  function stop() {
    flush();
    clearInterval(timer);
    clearTimeout(leaving);
    watch.stop();
    host.remove();
    for (const [name, handler] of listeners) removeEventListener(name, handler, { capture: true });
    chrome.runtime.onMessage.removeListener(onMessage);
    delete window.__clicgloveStop;
  }
  const onMessage = (message) => {
    if (message.type === 'clicglove-stop') stop();
    if (message.type === 'clicglove-frame') fromFrame(message.event);
  };
  chrome.runtime.onMessage.addListener(onMessage);
  window.__clicgloveStop = stop;

  raise();
  // After a page change, the cursor reappears where it was.
  if (from) show(from.x * innerWidth, from.y * innerHeight, from.kind, false);
})();
