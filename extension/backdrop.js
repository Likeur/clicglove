// Fonds de la vidéo. Le nom sert aussi de clé pour son texte.
// Coin haut gauche, coin bas droite, puis halo facultatif en haut à droite.
const TINTS = [
  ['ember', '#e8ab66', '#e34536'],
  ['peach', '#ffdcae', '#ff8f7a'],
  ['citrus', '#ffe873', '#f3a125'],
  ['sand', '#f2dec4', '#cca88a', '#fff5e3'],
  ['candy', '#ffa9cf', '#a06be8'],
  ['aurora', '#5c45db', '#211f6b', '#ed78c7'],
  ['sunset', '#f26b57', '#802961', '#ffc26b'],
  ['berry', '#8d2f73', '#2a1036', '#e2607f'],
  ['sky', '#b4dcff', '#4b7bec'],
  ['lagoon', '#1a73cc', '#0d2b66', '#61dedb'],
  ['mint', '#b8f0d8', '#3fa39c'],
  ['meadow', '#1f856b', '#0d3b45', '#c2e075'],
  ['night', '#2c3a78', '#0b0e24', '#6c7fd8'],
  ['graphite', '#3d404a', '#14141a', '#757d8f'],
  ['black', '#0d0c0b', '#0d0c0b'],
  ['cream', '#f5ecdd', '#f5ecdd'],
  ['white', '#ffffff', '#ffffff'],
  ['red', '#e34536', '#e34536']
];
const find = (name) => TINTS.find(([id]) => id === name) ?? TINTS[0];

export const BACKDROPS = TINTS.map(([name]) => name);

export function backdropStyle(name) {
  const [, from, to, glow] = find(name);
  return `${glow ? `radial-gradient(circle at 100% 0, ${glow}, ${glow}00 75%), ` : ''}linear-gradient(135deg, ${from}, ${to})`;
}

export function fillBackdrop(context, name, width, height) {
  const [, from, to, glow] = find(name);
  const linear = context.createLinearGradient(0, 0, width, height);
  linear.addColorStop(0, from);
  linear.addColorStop(1, to);
  context.fillStyle = linear;
  context.fillRect(0, 0, width, height);
  if (!glow) return;
  const halo = context.createRadialGradient(width, 0, 0, width, 0, width * 0.75);
  halo.addColorStop(0, glow);
  halo.addColorStop(1, `${glow}00`);
  context.fillStyle = halo;
  context.fillRect(0, 0, width, height);
}
