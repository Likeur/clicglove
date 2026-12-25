// Bulle de la caméra, mêmes proportions que dans l'app Mac.
const SHAPES = { circle: { aspect: 1, corner: 0.5 }, square: { aspect: 1, corner: 0.18 }, rectangle: { aspect: 1.55, corner: 0.14 } };
const SCALE = 0.26;
const MARGIN = 0.045;

/** `image` : image de la caméra ({ width, height, draw }), montrée en miroir et recadrée au centre. */
export function drawBubble(context, image, { shape, corner }, width, height) {
  const { aspect, corner: roundness } = SHAPES[shape];
  const side = Math.min(width, height);
  const h = side * SCALE;
  const w = h * aspect;
  const gap = side * MARGIN;
  const x = corner.endsWith('left') ? gap : width - gap - w;
  const y = corner.startsWith('top') ? gap : height - gap - h;
  const border = Math.max(5, h * 0.035);
  const radius = h * roundness;

  context.save();
  context.shadowColor = 'rgb(0 0 0 / 0.45)';
  context.shadowBlur = height * 0.036;
  context.shadowOffsetY = height * 0.012;
  context.fillStyle = '#f7f2eb';
  context.beginPath();
  context.roundRect(x - border / 2, y - border / 2, w + border, h + border, radius + border / 2);
  context.fill();
  context.restore();

  context.save();
  context.beginPath();
  context.roundRect(x + border / 2, y + border / 2, w - border, h - border, Math.max(0, radius - border / 2));
  context.clip();
  const factor = Math.max(w / image.width, h / image.height);
  const iw = image.width * factor;
  const ih = image.height * factor;
  context.translate(x + w / 2, y + h / 2);
  context.scale(-1, 1);
  image.draw(context, -iw / 2, -ih / 2, iw, ih);
  context.restore();
}
