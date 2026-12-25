// Dessine les icônes de l'application (cristal et pioche, dessin original). Utilisation : node outils/icones.mjs
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';

const TABLE = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
const crc = b => { let c = 0xffffffff; for (const v of b) c = TABLE[(c ^ v) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function png(size, pixels) {
  const chunk = (type, data) => { const b = Buffer.concat([Buffer.from(type), data]), out = Buffer.alloc(b.length + 8); out.writeUInt32BE(data.length, 0); b.copy(out, 4); out.writeUInt32BE(crc(b), b.length + 4); return out; };
  const head = Buffer.alloc(13); head.writeUInt32BE(size, 0); head.writeUInt32BE(size, 4); head[8] = 8; head[9] = 6;
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) pixels.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}
const inside = (x, y, p) => { let r = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[i][1] > y !== p[j][1] > y && x < (p[j][0] - p[i][0]) * (y - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) r = !r; return r; };
// Dessin dans un carré de -1 à 1, y vers le bas ; du dessous vers le dessus
const crystal = (cx, base, w, h, tones) => { const t = base - h, s = base - h * 0.68, l = cx - w, r = cx + w; return [[[[l, base], [l, s], [cx, t], [cx, base]], tones[0]], [[[cx, base], [cx, t], [r, s], [r, base]], tones[1]], [[[l + w * 0.55, base], [l + w * 0.55, s + h * 0.05], [cx, t], [cx + w * 0.4, s + h * 0.1], [cx + w * 0.4, base]], tones[2]]]; };
const SHAPES = [
  [[[-1.2, 0.62], [-0.7, 0.3], [-0.35, 0.44], [0.1, 0.24], [0.62, 0.42], [1.2, 0.2], [1.2, 1.2], [-1.2, 1.2]], [38, 58, 84]],
  ...crystal(-0.36, 0.56, 0.15, 0.62, [[40, 158, 172], [24, 104, 128], [92, 214, 216]]),
  ...crystal(0.4, 0.56, 0.13, 0.5, [[40, 158, 172], [24, 104, 128], [92, 214, 216]]),
  ...crystal(0.02, 0.62, 0.23, 1.02, [[74, 206, 214], [32, 134, 158], [168, 244, 240]]),
  [[[-1.2, 0.7], [-0.5, 0.52], [0.1, 0.6], [0.7, 0.5], [1.2, 0.66], [1.2, 1.2], [-1.2, 1.2]], [24, 38, 58]]
];
const turn = (x, y, a) => [x * Math.cos(a) + y * Math.sin(a), -x * Math.sin(a) + y * Math.cos(a)];
function color(x, y) {
  let c = [30 - y * 8, 48 - y * 14, 72 - y * 20];
  const d = Math.hypot(x, y + 0.1); if (d < 1) c = c.map((v, i) => v + [26, 62, 74][i] * (1 - d) ** 1.6);
  for (const [p, tone] of SHAPES) if (inside(x, y, p)) c = tone;
  const [u, v] = turn(x - 0.05, y - 0.02, 0.72); // pioche en travers
  const arc = Math.hypot(u, v - 0.52), wide = 0.105 * (1 - (u / 0.72) ** 2) + 0.012;
  if (Math.abs(u) < 0.068 && v > -0.64 && v < 0.86) c = Math.abs(u) > 0.052 ? [74, 40, 18] : u < 0 ? [186, 118, 62] : [148, 88, 42];
  if (Math.abs(u) < 0.7 && v < 0 && Math.abs(arc - 1.06) < wide + 0.022) c = [74, 40, 18];
  if (Math.abs(u) < 0.69 && v < 0 && Math.abs(arc - 1.06) < wide) c = arc > 1.06 ? [255, 214, 104] : [232, 160, 48];
  return c;
}
function icon(size, { zoom = 1, corner = 0 } = {}) {
  const out = Buffer.alloc(size * size * 4), S = 4;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let r = 0, g = 0, b = 0, a = 0;
    for (let k = 0; k < S * S; k++) {
      const px = ((x + (k % S + 0.5) / S) / size) * 2 - 1, py = ((y + (Math.floor(k / S) + 0.5) / S) / size) * 2 - 1;
      const qx = Math.max(0, Math.abs(px) - 1 + corner), qy = Math.max(0, Math.abs(py) - 1 + corner);
      if (corner && Math.hypot(qx, qy) > corner) continue;
      const c = color(px * zoom, py * zoom); r += c[0]; g += c[1]; b += c[2]; a++;
    }
    const o = (y * size + x) * 4;
    if (a) { out[o] = Math.min(255, r / a); out[o + 1] = Math.min(255, g / a); out[o + 2] = Math.min(255, b / a); }
    out[o + 3] = a / (S * S) * 255;
  }
  return png(size, out);
}
mkdirSync('client/public/icones', { recursive: true });
for (const [name, size, options] of [['icone-192', 192, { corner: 0.36 }], ['icone-512', 512, { corner: 0.36 }], ['icone-masque-512', 512, { zoom: 1.28 }], ['icone-apple-180', 180, { zoom: 1.06 }]]) writeFileSync(`client/public/icones/${name}.png`, icon(size, options));
console.log('Icônes dessinées dans client/public/icones');
