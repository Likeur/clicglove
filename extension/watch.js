// Observe la souris dans un document, page ou contenu intégré, et reconnaît la forme du curseur.
// Aucune touche n'est lue : seulement l'heure des frappes.
globalThis.ClicgloveWatch ??= (emit) => {
  // `performance` s'arrête pendant la veille : un onglet ouvert depuis hier aurait des heures de retard.
  const shift = Date.now() - performance.timeOrigin - performance.now();
  const now = () => performance.timeOrigin + performance.now() + shift;

  const SHAPES = {
    pointer: 'link', text: 'text', 'vertical-text': 'textVertical', none: 'none',
    grab: 'openHand', grabbing: 'closedHand', move: 'move', 'all-scroll': 'move',
    crosshair: 'crosshair', cell: 'crosshair', 'zoom-in': 'zoomIn', 'zoom-out': 'zoomOut',
    'not-allowed': 'forbidden', 'no-drop': 'forbidden', copy: 'copy', alias: 'alias',
    'context-menu': 'menu', help: 'help', wait: 'busy', progress: 'busy',
    'col-resize': 'resizeHorizontal', 'ew-resize': 'resizeHorizontal', 'e-resize': 'resizeHorizontal', 'w-resize': 'resizeHorizontal',
    'row-resize': 'resizeVertical', 'ns-resize': 'resizeVertical', 'n-resize': 'resizeVertical', 's-resize': 'resizeVertical',
    'nwse-resize': 'resizeFalling', 'nw-resize': 'resizeFalling', 'se-resize': 'resizeFalling',
    'nesw-resize': 'resizeRising', 'ne-resize': 'resizeRising', 'sw-resize': 'resizeRising'
  };

  let pressed = false;
  let latest = null;

  // Le masquage donne `none` partout : on le lève sur l'élément et ses parents, le temps de lire, sans rien afficher.
  let peeked = { target: null, until: 0, css: 'auto' };
  function cssCursor(target) {
    if (!(target instanceof Element)) return 'auto';
    if (peeked.target === target && now() < peeked.until) return peeked.css;
    const chain = [];
    for (let node = target; node; node = node.parentElement ?? node.getRootNode().host) chain.push(node);
    for (const node of chain) node.setAttribute('data-clicglove-peek', '');
    const css = getComputedStyle(target).cursor;
    for (const node of chain) node.removeAttribute('data-clicglove-peek');
    peeked = { target, until: now() + 300, css };
    return css;
  }

  // `auto` laisse le navigateur choisir : on refait son choix pour les cas courants.
  function overText(target, x, y) {
    if (getComputedStyle(target).userSelect === 'none') return false;
    const range = document.caretRangeFromPoint(x, y);
    if (range?.startContainer.nodeType !== Node.TEXT_NODE) return false;
    // Le navigateur renvoie le texte le plus proche : on vérifie que la souris est bien dessus.
    range.selectNodeContents(range.startContainer);
    return [...range.getClientRects()].some((r) => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom);
  }

  function shape(target, x, y) {
    const name = cssCursor(target).split(',').pop().trim();
    if (name !== 'auto') return SHAPES[name] ?? 'arrow';
    if (!(target instanceof Element)) return 'arrow';
    if (target.closest('a[href]')) return 'link';
    if (target.matches('textarea, input:not([type=button],[type=submit],[type=checkbox],[type=radio],[type=range],[type=file],[type=color])') || target.isContentEditable) return 'text';
    return overText(target, x, y) ? 'text' : 'arrow';
  }

  const isFrame = (node) => node instanceof HTMLIFrameElement;

  /** `sx`, `sy` : place dans la fenêtre du navigateur, la même vue de la page ou d'un contenu intégré. */
  function place(type, e, target) {
    const { clientX: x, clientY: y } = e;
    const sx = e.screenX - screenX;
    const sy = e.screenY - screenY;
    // Au-dessus d'un contenu intégré, c'est à lui de dire la forme.
    const into = isFrame(target);
    const kind = into ? null : shape(target, x, y);
    latest = { target, x, y, sx, sy, kind, into };
    emit({ t: now(), type, x, y, sx, sy, pressed, kind, into });
  }

  /** La page change souvent de curseur en réponse au clic (main qui se ferme) : on relit juste après. */
  function reread() {
    peeked.until = 0;
    requestAnimationFrame(() => {
      if (!latest || latest.into) return;
      const { target, x, y, sx, sy } = latest;
      const kind = shape(target, x, y);
      if (kind === latest.kind) return;
      latest.kind = kind;
      emit({ t: now(), type: 'move', x, y, sx, sy, pressed, kind, into: false });
    });
  }

  // Un déplacement par image suffit, et la page n'est pas ralentie.
  const onMove = (e) => place('move', e.getCoalescedEvents?.().at(-1) ?? e, e.target);
  const onDrag = (e) => place('move', e, e.target);
  const onDown = (e) => { pressed = true; place('down', e, e.target); reread(); };
  const onUp = (e) => { pressed = false; place('up', e, e.target); reread(); };
  const onKey = () => emit({ t: now(), type: 'key' });
  const onOut = (e) => { if (!e.relatedTarget || isFrame(e.relatedTarget)) emit({ t: now(), type: 'out', into: isFrame(e.relatedTarget) }); };

  const listeners = [
    ['pointermove', onMove], ['pointerdown', onDown], ['pointerup', onUp],
    ['pointercancel', onUp], ['keydown', onKey], ['pointerout', onOut], ['dragover', onDrag]
  ];
  for (const [name, handler] of listeners) addEventListener(name, handler, { capture: true, passive: true });

  // Un contenu intégré arrivé ou rechargé en cours de route doit être suivi à son tour.
  let asking = 0;
  const askFrames = () => {
    clearTimeout(asking);
    asking = setTimeout(() => emit({ t: now(), type: 'frames' }), 80);
  };
  const onLoad = (e) => { if (isFrame(e.target)) askFrames(); };
  document.addEventListener('load', onLoad, true);

  return {
    now, askFrames,
    stop() {
      clearTimeout(asking);
      document.removeEventListener('load', onLoad, true);
      for (const [name, handler] of listeners) removeEventListener(name, handler, { capture: true });
    }
  };
};
