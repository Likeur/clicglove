// Curseurs cartoon, transposés de CartoonCursor.swift (zone de dessin 240 × 290).
// Injecté dans la page filmée avant tracker.js.
globalThis.ClicgloveCursor ??= (() => {
  const INK = '#120f14';
  const SHADE = '#d4d9e8';
  const UNIT = 2;
  const BOX = { width: 240, height: 290 };
  const CENTER = [120, 120];
  const TIPS = {
    link: [66, 16], openHand: [120, 140], closedHand: [120, 140], zoomIn: [92, 92], zoomOut: [92, 92],
    text: CENTER, textVertical: CENTER, crosshair: CENTER, move: CENTER,
    resizeHorizontal: CENTER, resizeVertical: CENTER, resizeFalling: CENTER, resizeRising: CENTER
  };
  /** Point qui montre, dans la zone de dessin : la pointe de la flèche, sauf exception. */
  const tip = (kind) => TIPS[kind] ?? [34, 20];
  // Remplissage, puis sa partie à l'ombre.
  const WHITE = ['#fff', SHADE];
  const RED = ['#e63833', '#bd2e2a'];
  const GREEN = ['#3db85c', '#32974b'];
  const BLUE = ['#4085ed', '#346dc2'];
  const YELLOW = ['#ffc93b', '#d1a530'];

  const line = (x1, y1, x2, y2, r) => ({ points: [[x1, y1], [x2, y2]], r });
  const box = (x, y, w, h, r) => ({ box: [x, y, w, h, r] });
  const disc = (x, y, r) => box(x - r, y - r, r * 2, r * 2, r);

  function trace(context, part, grow) {
    context.beginPath();
    if (part.box) {
      context.roundRect(...part.box);
      context.fill();
      if (grow) { context.lineWidth = grow * 2; context.stroke(); }
      return;
    }
    part.points.forEach(([x, y], i) => (i ? context.lineTo(x, y) : context.moveTo(x, y)));
    if (part.closed) { context.closePath(); context.fill(); }
    context.lineWidth = (part.r + grow) * 2;
    context.stroke();
  }

  function canvas(width, height) {
    const surface = new OffscreenCanvas(width * UNIT, height * UNIT);
    const context = surface.getContext('2d');
    context.scale(UNIT, UNIT);
    context.lineCap = context.lineJoin = 'round';
    return [surface, context];
  }

  /** Contour noir, blanc, puis ombre en bas à droite, d'un seul tenant pour toutes les pièces. */
  function ink(target, parts, shadow, { transform = () => {}, fill = WHITE } = {}) {
    const paint = (context, color, grow, shift = 0) => {
      context.fillStyle = context.strokeStyle = color;
      context.save();
      transform(context);
      context.translate(-shift, -shift);
      for (const part of parts) trace(context, part, grow);
      context.restore();
    };
    paint(target, INK, 9);
    const [surface, body] = canvas(BOX.width, BOX.height);
    paint(body, fill[1], 0);
    body.globalCompositeOperation = 'source-atop';
    paint(body, fill[0], 0, shadow);
    target.drawImage(surface, 0, 0, BOX.width, BOX.height);
  }

  function crease(context, width, ...curves) {
    context.strokeStyle = INK;
    context.lineWidth = width;
    for (const [x1, y1, cx, cy, x2, y2] of curves) {
      context.beginPath();
      context.moveTo(x1, y1);
      context.quadraticCurveTo(cx, cy, x2, y2);
      context.stroke();
    }
  }

  function strokes(context, width, color, ...paths) {
    context.strokeStyle = color;
    context.lineWidth = width;
    for (const [[x, y], ...rest] of paths) {
      context.beginPath();
      context.moveTo(x, y);
      for (const point of rest) context.lineTo(...point);
      context.stroke();
    }
  }

  /** Flèche double, tournée de `angle`. */
  function arrows(context, angles, { head = 34, length = 38, reach = 78 } = {}) {
    const neck = reach - length;
    const shaft = Math.min(11, head * 0.3);
    const half = [[-reach, 0], [-neck, -head], [-neck, -shaft], [neck, -shaft], [neck, -head]];
    const outline = [...half, ...half.map(([x, y]) => [-x, -y])];
    ink(context, angles.map((angle) => {
      const [c, s] = [Math.cos(angle), Math.sin(angle)];
      return { closed: true, r: 5, points: outline.map(([x, y]) => [120 + x * c - y * s, 120 + x * s + y * c]) };
    }), 6);
  }

  function magnifier(context, plus) {
    ink(context, [line(146, 146, 196, 196, 14)], 6, { fill: RED });
    ink(context, [disc(92, 92, 62)], 8);
    context.fillStyle = '#ccebff';
    context.beginPath();
    context.arc(92, 92, 48, 0, Math.PI * 2);
    context.fill();
    strokes(context, 13, INK, [[68, 92], [116, 92]], ...(plus ? [[[92, 68], [92, 116]]] : []));
  }

  /** Flèche avec une pastille de couleur à son pied ; `sign` y dessine, origine au centre. */
  const badge = (fill, sign) => (context) => {
    drawings.arrow(context);
    ink(context, [disc(158, 210, 42)], 8, { fill });
    context.translate(158, 210);
    sign(context);
  };

  const drawings = {
    arrow(context) {
      ink(context, [{ closed: true, r: 8, points: [[43, 34], [43, 166], [76, 138], [98, 188], [124, 177], [102, 128], [144, 126]] }], 8);
    },
    link(context) {
      const tilt = (c) => { c.translate(66, 16); c.rotate(-0.16); c.translate(-66, -16); };
      ink(context, [
        box(52, 134, 138, 98, 46), line(66, 44, 74, 150, 25), line(117, 122, 113, 158, 24),
        line(155, 132, 147, 166, 22), line(187, 149, 176, 176, 19), line(31, 148, 72, 194, 20)
      ], 9, { transform: tilt });
      context.save();
      tilt(context);
      crease(context, 7, [95, 126, 94, 148, 98, 164], [137, 134, 134, 152, 135, 166], [173, 147, 167, 160, 166, 171], [54, 178, 70, 188, 72, 204]);
      crease(context, 6, [100, 182, 97, 192, 99, 201], [122, 183, 120, 193, 121, 202], [144, 182, 144, 192, 143, 201]);
      context.restore();
      ink(context, [box(64, 220, 114, 36, 18)], 8, { transform: tilt });
    },
    text(context) {
      ink(context, [line(120, 58, 120, 182, 8), line(94, 52, 146, 52, 8), line(94, 188, 146, 188, 8)], 4);
    },
    textVertical(context) {
      ink(context, [line(58, 120, 182, 120, 8), line(52, 94, 52, 146, 8), line(188, 94, 188, 146, 8)], 4);
    },
    openHand(context) {
      ink(context, [
        box(72, 112, 104, 104, 44), line(72, 66, 92, 140, 21), line(122, 46, 124, 140, 22),
        line(172, 66, 155, 140, 21), line(34, 134, 90, 184, 20)
      ], 8);
      crease(context, 6, [104, 164, 101, 174, 103, 185], [125, 164, 124, 175, 125, 186], [146, 164, 147, 174, 145, 185]);
      ink(context, [box(68, 206, 112, 34, 17)], 8);
    },
    closedHand(context) {
      ink(context, [
        box(66, 112, 116, 96, 40), line(86, 112, 88, 146, 21), line(124, 104, 124, 146, 22),
        line(162, 112, 160, 146, 21), line(54, 148, 84, 180, 18)
      ], 8);
      crease(context, 7, [105, 110, 103, 128, 106, 142], [143, 110, 145, 128, 142, 142], [70, 150, 94, 158, 96, 180]);
      ink(context, [box(68, 198, 112, 34, 17)], 8);
    },
    crosshair(context) {
      ink(context, [line(120, 62, 120, 178, 8), line(62, 120, 178, 120, 8)], 4);
    },
    resizeHorizontal: (context) => arrows(context, [0]),
    resizeVertical: (context) => arrows(context, [Math.PI / 2]),
    resizeFalling: (context) => arrows(context, [Math.PI / 4]),
    resizeRising: (context) => arrows(context, [-Math.PI / 4]),
    move: (context) => arrows(context, [0, Math.PI / 2], { head: 20, length: 24, reach: 92 }),
    zoomIn: (context) => magnifier(context, true),
    zoomOut: (context) => magnifier(context, false),
    forbidden: badge(RED, (context) => {
      context.strokeStyle = '#fff';
      context.lineWidth = 10;
      context.beginPath();
      context.arc(0, 0, 23, 0, Math.PI * 2);
      context.stroke();
      strokes(context, 10, '#fff', [[-16, -16], [16, 16]]);
    }),
    copy: badge(GREEN, (context) => strokes(context, 12, '#fff', [[-20, 0], [20, 0]], [[0, -20], [0, 20]])),
    alias: badge(BLUE, (context) => strokes(context, 11, '#fff', [[-16, 16], [15, -15]], [[-8, -17], [17, -17], [17, 8]])),
    menu: badge(WHITE, (context) => strokes(context, 8, INK, ...[-14, 0, 14].map((y) => [[-17, y], [17, y]]))),
    help: badge(YELLOW, (context) => {
      context.strokeStyle = context.fillStyle = INK;
      context.lineWidth = 10;
      context.beginPath();
      context.moveTo(-13, -11);
      context.bezierCurveTo(-10, -32, 30, -18, 0, 9);
      context.stroke();
      context.beginPath();
      context.arc(0, 23, 6, 0, Math.PI * 2);
      context.fill();
    }),
    busy: badge(WHITE, (context) => strokes(context, 9, INK, [[0, -19], [0, 0], [13, 9]]))
  };

  // Dessinées à la première demande : une page n'utilise que quelques formes.
  const ready = {};
  function art(kind) {
    if (!ready[kind]) {
      const [surface, context] = canvas(BOX.width, BOX.height);
      drawings[kind](context);
      ready[kind] = surface;
    }
    return ready[kind];
  }

  const [spark, sparkContext] = canvas(120, 120);
  for (const [color, width] of [['#fff', 15], [INK, 8]]) {
    sparkContext.strokeStyle = color;
    sparkContext.lineWidth = width;
    // Au-dessus du doigt.
    for (const angle of [0.45, 1.25, 2.05, 2.85]) {
      sparkContext.beginPath();
      sparkContext.moveTo(60 + Math.cos(angle) * 34, 60 - Math.sin(angle) * 34);
      sparkContext.lineTo(60 + Math.cos(angle) * 50, 60 - Math.sin(angle) * 50);
      sparkContext.stroke();
    }
  }

  return { BOX, tip, art, spark, kinds: Object.keys(drawings) };
})();
