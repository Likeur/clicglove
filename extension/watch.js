// Watches the mouse in a document, page or embedded frame, and recognizes the cursor shape.
// No key is ever read: only the time of each key press.
globalThis.ClicgloveWatch ??= (emit) => {
  // `performance` stops during sleep: a tab open since yesterday would be hours behind.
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

  // Hiding gives `none` everywhere: lift it on the element and its parents, just long enough to read, without showing anything.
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

  // `auto` lets the browser choose: make the same choice for the common cases.
  function overText(target, x, y) {
    if (getComputedStyle(target).userSelect === 'none') return false;
    const range = document.caretRangeFromPoint(x, y);
    if (range?.startContainer.nodeType !== Node.TEXT_NODE) return false;
    // The browser returns the nearest text: check that the mouse is really over it.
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

  /** `sx`, `sy`: position in the browser window, the same whether seen from the page or an embedded frame. */
  function place(type, e, target) {
    const { clientX: x, clientY: y } = e;
    const sx = e.screenX - screenX;
    const sy = e.screenY - screenY;
    // Over an embedded frame, it is up to the frame to tell the shape.
    const into = isFrame(target);
    const kind = into ? null : shape(target, x, y);
    latest = { target, x, y, sx, sy, kind, into };
    emit({ t: now(), type, x, y, sx, sy, pressed, kind, into });
  }

  /** Pages often change the cursor in response to a click (a closing hand): read it again right after. */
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

  // One move per frame is enough, and the page is not slowed down.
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

  // An embedded frame that arrives or reloads along the way must be tracked too.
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
