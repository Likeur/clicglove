// Dans la page filmée : relève la souris et affiche le curseur cartoon, à la place du vrai.
// Chrome filme toujours le vrai curseur, sauf si la page le masque : background.js s'en charge.
(() => {
  window.__clicgloveStop?.();
  const { last: from, zoom: startZoom } = globalThis.__clicgloveFrom;

  // Le curseur visible : un calque au-dessus de tout, invisible pour la souris.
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
    // La page masque elle-même le curseur (jeu, lecteur vidéo) : on fait pareil.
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

  // Une fenêtre modale ou le plein écran passe devant : on repasse au-dessus.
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

  /** Heure du dernier relevé affiché : un relevé plus ancien, arrivé en retard d'un contenu intégré, est ignoré. */
  let seenAt = 0;
  let kind = 'arrow';
  let leaving = 0;
  let relayed = false;

  function leave(t) {
    clearTimeout(leaving);
    queue.push({ t, type: 'leave' });
    layer.style.display = 'none';
  }
  /** Passage entre la page et un contenu intégré : l'autre côté doit prendre le relais, sinon la souris est partie. */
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
    // Un clic peut quitter la page aussitôt : il part sans attendre.
    if (type === 'down' || type === 'up') flush();
  }

  // Coin de la page dans la fenêtre du navigateur, mesuré à chaque relevé de la page elle-même.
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
    // Les horloges de deux documents peuvent différer d'une ou deux millisecondes.
    if (event.t < seenAt - 4) return;
    if (event.type === 'out') { leaveUnlessTaken(event.t); return; }
    // Pas encore de mesure : la page occupe le bas de la fenêtre.
    const from = corner ?? { x: (outerWidth - innerWidth * zoom()) / 2, y: outerHeight - innerHeight * zoom() };
    place(event, (event.sx - from.x) / zoom(), (event.sy - from.y) / zoom());
  }

  const timer = setInterval(flush, 100);
  // Marque le départ : si le suivi ne reprend pas, le curseur s'efface à partir d'ici.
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
  // Après un changement de page, le curseur réapparaît où il était.
  if (from) show(from.x * innerWidth, from.y * innerHeight, from.kind, false);
})();
