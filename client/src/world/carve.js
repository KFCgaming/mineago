// MINEAGO : creusement de la roche. Aucun affichage ici, pour pouvoir travailler hors de l'image en cours.
import { toWorld } from '../../../shared/mines.js';

// skip : saute les grandes zones de roche pleine ou d'air, inutiles à calculer finement
function makeGrid(min, max, cell, fn, skip = 0) {
  const n = min.map((v, a) => Math.ceil((max[a] - v) / cell) + 1), data = new Float32Array(n[0] * n[1] * n[2]), S = 4;
  const at = (i, j, k) => fn(min[0] + i * cell, min[1] + j * cell, min[2] + k * cell);
  if (!skip) {
    let o = 0;
    for (let k = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++) data[o++] = at(i, j, k);
    return { min, cell, n, data };
  }
  const c = n.map(v => Math.ceil((v - 1) / S) + 1), coarse = new Float32Array(c[0] * c[1] * c[2]);
  for (let k = 0, o = 0; k < c[2]; k++) for (let j = 0; j < c[1]; j++) for (let i = 0; i < c[0]; i++) coarse[o++] = at(i * S, j * S, k * S);
  for (let k = 0; k < c[2] - 1; k++) for (let j = 0; j < c[1] - 1; j++) for (let i = 0; i < c[0] - 1; i++) {
    let lo = Infinity, hi = -Infinity;
    for (let e = 0; e < 8; e++) { const v = coarse[((k + (e >> 2)) * c[1] + j + (e >> 1 & 1)) * c[0] + i + (e & 1)]; if (v < lo) lo = v; if (v > hi) hi = v; }
    const flat = hi < -skip ? hi : lo > skip ? lo : null;
    for (let z = k * S; z < Math.min(n[2], (k + 1) * S + (k === c[2] - 2)); z++) for (let y = j * S; y < Math.min(n[1], (j + 1) * S + (j === c[1] - 2)); y++) for (let x = i * S; x < Math.min(n[0], (i + 1) * S + (i === c[0] - 2)); x++)
      data[(z * n[1] + y) * n[0] + x] = flat ?? at(x, y, z);
  }
  return { min, cell, n, data };
}
function sample(g, x, y, z) {
  const [nx, ny, nz] = g.n, u = (x - g.min[0]) / g.cell, w = (z - g.min[2]) / g.cell, v = Math.max(0, (y - g.min[1]) / g.cell);
  if (u < 0 || w < 0 || u >= nx - 1 || v >= ny - 1 || w >= nz - 1) return -50;
  const i = u | 0, j = v | 0, k = w | 0, a = u - i, b = v - j, c = w - k, d = g.data, o = (k * ny + j) * nx + i, p = o + nx * ny;
  const lo = (d[o] * (1 - a) + d[o + 1] * a) * (1 - b) + (d[o + nx] * (1 - a) + d[o + nx + 1] * a) * b;
  const hi = (d[p] * (1 - a) + d[p + 1] * a) * (1 - b) + (d[p + nx] * (1 - a) + d[p + nx + 1] * a) * b;
  return lo * (1 - c) + hi * c;
}
// "Surface nets" : un sommet par case traversée, placé au milieu des croisements
function surface(g) {
  const { n, data, min, cell } = g, stride = [1, n[0], n[0] * n[1]], ids = new Int32Array(data.length).fill(-1), pos = [], index = [];
  const at = [0, 0, 0], sum = [0, 0, 0];
  for (at[2] = 0; at[2] < n[2] - 1; at[2]++) for (at[1] = 0; at[1] < n[1] - 1; at[1]++) for (at[0] = 0; at[0] < n[0] - 1; at[0]++) {
    const o = at[0] + at[1] * stride[1] + at[2] * stride[2];
    let count = 0;
    sum[0] = sum[1] = sum[2] = 0;
    for (let a = 0; a < 3; a++) {
      const b = (a + 1) % 3, c = (a + 2) % 3;
      for (let e = 0; e < 4; e++) {
 const db = e & 1, dc = e >> 1, p = o + db * stride[b] + dc * stride[c], v0 = data[p], v1 = data[p + stride[a]];
        if ((v0 > 0) === (v1 > 0)) continue;
 sum[a] += v0 / (v0 - v1); sum[b] += db; sum[c] += dc;
 count++;
      }
    }
    if (!count) continue;
    ids[o] = pos.length / 3;
    for (let a = 0; a < 3; a++) pos.push(min[a] + (at[a] + sum[a] / count) * cell);
  }
  for (at[2] = 0; at[2] < n[2] - 1; at[2]++) for (at[1] = 0; at[1] < n[1] - 1; at[1]++) for (at[0] = 0; at[0] < n[0] - 1; at[0]++) {
    const o = at[0] + at[1] * stride[1] + at[2] * stride[2], here = data[o] > 0;
    for (let a = 0; a < 3; a++) {
      const b = (a + 1) % 3, c = (a + 2) % 3, next = data[o + stride[a]] > 0;
      if (here === next || !at[b] || !at[c]) continue;
      const q = [ids[o - stride[b] - stride[c]], ids[o - stride[c]], ids[o], ids[o - stride[b]]];
      if (q.includes(-1)) continue;
      if (next) index.push(q[0], q[1], q[2], q[0], q[2], q[3]); else index.push(q[0], q[2], q[1], q[0], q[3], q[2]);
    }
  }
  return { pos, index };
}
// paint(x, y, z, zLocal) en coordonnées du monde renvoie [r, v, b, neige, lumière r, v, b]
function buildSurface(g, f, paint) {
  const { pos, index } = surface(g), count = pos.length / 3, air = (x, y, z) => sample(g, x, y, z), e = 0.35;
  const out = { pos: new Float32Array(pos), normal: new Float32Array(pos.length), color: new Float32Array(pos.length), snow: new Float32Array(count), lit: new Float32Array(pos.length), index };
  for (let i = 0; i < count; i++) {
    const o = i * 3, x = pos[o], y = pos[o + 1], z = pos[o + 2];
    let nx = air(x + e, y, z) - air(x - e, y, z), ny = air(x, y + e, z) - air(x, y - e, z), nz = air(x, y, z + e) - air(x, y, z - e);
    const l = Math.hypot(nx, ny, nz) || 1;
    nx /= l; ny /= l; nz /= l;
    const [wx, wz] = toWorld(f, x, z);
    out.pos[o] = wx; out.pos[o + 1] = y + f.y; out.pos[o + 2] = wz;
    out.normal[o] = nx * f.cos + nz * f.sin; out.normal[o + 1] = ny; out.normal[o + 2] = -nx * f.sin + nz * f.cos;
    const c = paint(wx, y + f.y, wz, z, out.normal, o);
    out.color[o] = c[0]; out.color[o + 1] = c[1]; out.color[o + 2] = c[2]; out.snow[i] = c[3];
    if (c.length > 4) { out.lit[o] = c[4]; out.lit[o + 1] = c[5]; out.lit[o + 2] = c[6]; }
  }
  return out;
}
// Découpe en carrés de "size" mètres : seuls les morceaux visibles sont dessinés
function splitSurface(s, size) {
  const parts = new Map();
  for (let t = 0; t < s.index.length; t += 3) {
    const o = s.index[t] * 3, key = Math.floor(s.pos[o] / size) + ',' + Math.floor(s.pos[o + 2] / size);
    if (!parts.has(key)) parts.set(key, { map: new Map(), list: [], index: [] });
    const p = parts.get(key);
    for (let k = 0; k < 3; k++) {
      const v = s.index[t + k];
      if (!p.map.has(v)) { p.map.set(v, p.list.length); p.list.push(v); }
      p.index.push(p.map.get(v));
    }
  }
  return [...parts.values()].map(p => {
    const pick = (a, w) => { const r = new Float32Array(p.list.length * w); p.list.forEach((v, i) => { for (let k = 0; k < w; k++) r[i * w + k] = a[v * w + k]; }); return r; };
    return { pos: pick(s.pos, 3), normal: pick(s.normal, 3), color: pick(s.color, 3), snow: pick(s.snow, 1), lit: pick(s.lit, 3), index: new Uint32Array(p.index) };
  });
}
// Lumière fixe reçue par un point : lights = [x, y, z, r, v, b, portée]. Avec une normale, les faces tournées vers la source reçoivent plus.
function lightAt(lights, x, y, z, normal = null, o = 0) {
  let r = 0.004, g = 0.0045, b = 0.007;
  for (const l of lights) {
    const dx = l[0] - x, dy = l[1] - y, dz = l[2] - z, d2 = dx * dx + dy * dy + dz * dz, range = l[6];
    if (d2 > range * range) continue;
    const fade = 1 - d2 / (range * range), side = normal ? 0.35 + 0.65 * Math.max(0, (dx * normal[o] + dy * normal[o + 1] + dz * normal[o + 2]) / Math.sqrt(d2 + 0.01)) : 0.7, k = fade * fade / (1 + d2 * 0.22) * side;
    r += l[3] * k; g += l[4] * k; b += l[5] * k;
  }
  return [Math.min(1.6, r), Math.min(1.6, g), Math.min(1.6, b)];
}

export { makeGrid, sample, buildSurface, splitSurface, lightAt };
