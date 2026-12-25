// Affiche une capture en caractères : node outils/voir.mjs nom [x0 y0 x1 y1] (proportions de 0 à 1)
import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
const [name, ...a] = process.argv.slice(2), [x0 = 0, y0 = 0, x1 = 1, y1 = 1] = a.map(Number), f = readFileSync(`outils/captures/${name}.png`);
let o = 8, w, h, type;
const idat = [];
while (o < f.length) { const n = f.readUInt32BE(o), t = f.toString('latin1', o + 4, o + 8), d = f.subarray(o + 8, o + 8 + n); if (t === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); type = d[9]; } if (t === 'IDAT') idat.push(d); o += n + 12; }
const c = type === 6 ? 4 : 3, raw = inflateSync(Buffer.concat(idat)), px = Buffer.alloc(w * h * c), s = w * c;
for (let y = 0; y < h; y++) for (let x = 0, k = raw[y * (s + 1)]; x < s; x++) {
  const l = x >= c ? px[y * s + x - c] : 0, u = y ? px[(y - 1) * s + x] : 0, q = x >= c && y ? px[(y - 1) * s + x - c] : 0, p = l + u - q;
  const pa = Math.abs(p - l), pb = Math.abs(p - u), pc = Math.abs(p - q);
  px[y * s + x] = raw[y * (s + 1) + 1 + x] + [0, l, u, (l + u) >> 1, pa <= pb && pa <= pc ? l : pb <= pc ? u : q][k];
}
const COLS = 118, ROWS = Math.round(COLS * (y1 - y0) * h / ((x1 - x0) * w) * 0.5);
for (let r = 0; r < ROWS; r++) {
  let line = '';
  for (let k = 0; k < COLS; k++) {
    const x = Math.min(w - 1, Math.floor((x0 + (x1 - x0) * (k + 0.5) / COLS) * w)), y = Math.min(h - 1, Math.floor((y0 + (y1 - y0) * (r + 0.5) / ROWS) * h)), i = (y * w + x) * c, l = px[i] * 0.3 + px[i + 1] * 0.59 + px[i + 2] * 0.11;
    line += ' .,:;-=+ox*XO#%@'[Math.min(15, Math.floor(Math.sqrt(l / 256) * 16))];
  }
  console.log(line);
}
