// MINEAGO : forme des sept mines. Aucun affichage : le navigateur les dessine, le serveur s'en sert pour vérifier les joueurs.
// Repère local de chaque mine : -z s'enfonce dans la montagne, y = 0 à l'entrée.
import { MINES, FRAMES, toWorld, localX, localZ } from './mines.js';
import { noise3, smooth, mix } from './noise.js';
import { heightAt } from './valley.js';

/* rooms : [x, z, hauteur du sol, demi-largeur, demi-profondeur, hauteur sous plafond]
   links : [salle, salle, rayon, étirement vertical] ; track : points de passage de la voie ferrée
   pools : [x, z, niveau, rayon, profondeur] ; pillars : [x, z, rayon] */
const ring = (n, r, cz, first, step) => Array.from({ length: n }, (_, k) => {
  const a = k / 8 * Math.PI * 2;
  return [Math.sin(a) * r, cz + Math.cos(a) * r, first + step * k, 9.5, 9.5, 9];
});
const PLANS = [
  { // 1. Galeries en zigzag
    rooms: [[0, -32, 0, 13, 10, 8], [24, -52, -1, 11, 12, 9], [-14, -72, -3, 17, 12, 11], [20, -96, -4, 13, 16, 10], [-24, -112, -2, 12, 11, 8], [4, -138, -6, 21, 15, 14], [48, -76, -1, 9, 9, 7]],
    links: [[0, 1, 3.1], [1, 2, 3.3], [2, 3, 3.1], [3, 4, 3], [4, 5, 3.3], [3, 5, 2.7], [1, 6, 2.6], [6, 3, 2.6]],
    track: [[3, -34], [21, -51], [2, -65], [-12, -74], [16, -95], [-8, -107], [-23, -116], [-6, -134], [2, -137]],
    pools: [[14, -141, -6.3, 5.5, 2.2]], pillars: [[-22, -68, 1.5], [24, -103, 1.6]], rough: 1
  },
  { // 2. Canyon étroit et très haut
    rooms: [[0, -30, 0, 10, 9, 8], [-12, -54, 1, 7, 17, 20], [7, -82, -2, 7.5, 18, 22], [-10, -110, -5, 7.5, 17, 21], [12, -136, -3, 8, 16, 20], [-6, -162, -7, 17, 12, 15], [-42, -80, 3, 12, 11, 10], [42, -112, -1, 13, 12, 10]],
    links: [[0, 1, 3, 1.6], [1, 2, 3, 2.6], [2, 3, 3, 2.6], [3, 4, 3, 2.6], [4, 5, 3.2, 1.8], [1, 6, 2.6, 1.2], [6, 3, 2.6, 1.2], [2, 7, 2.8, 1.2], [7, 4, 2.8, 1.2]],
    track: [[-3, -32], [-13, -52], [-8, -66], [7, -80], [3, -96], [-10, -110], [0, -125], [12, -137], [2, -152], [-4, -160]],
    pools: [[44, -114, -1.3, 6, 2], [-15, -164, -7.3, 4.5, 2]], pillars: [], rough: 1.3
  },
  { // 3. Puits géant : la voie descend en spirale
    rooms: [[0, -34, 0, 11, 10, 8], ...ring(8, 29, -96, -1, -2.6), [0, -96, -23, 24, 24, 40], [0, -153, -11, 17, 12, 11]],
    links: [[0, 1, 3.4], [1, 2, 3.4], [2, 3, 3.4], [3, 4, 3.4], [4, 5, 3.4], [5, 6, 3.4], [6, 7, 3.4], [7, 8, 3.4], [8, 9, 3.4], [5, 10, 3.2]],
    track: [[0, -36], [2, -64], [21.5, -74.5], [30, -96], [21.5, -117.5], [0, -126], [-21.5, -117.5], [-30, -96], [-21.5, -75], [-8, -85], [6, -88]],
    pools: [[2, -102, -23.3, 7.5, 3], [5, -155, -11.3, 5, 2]], pillars: [], rough: 1
  },
  { // 4. Cathédrale à piliers
    rooms: [[0, -32, 0, 11, 10, 8], [0, -84, -4, 37, 32, 25], [-46, -122, -2, 14, 13, 10], [42, -124, -6, 16, 14, 12], [0, -152, -8, 23, 15, 15]],
    links: [[0, 1, 4.2], [1, 2, 3.6], [1, 3, 3.6], [2, 4, 3.2], [3, 4, 3.2]],
    track: [[0, -34], [4, -58], [22, -72], [27, -92], [38, -114], [42, -126], [24, -141], [4, -149]],
    pools: [[-4, -84, -4.3, 9, 2.6], [-8, -155, -8.3, 5, 2]], rough: 0.8,
    pillars: [[-15, -68, 2.3], [12, -76, 2], [-20, -96, 2.7], [14, -98, 2.5], [-2, -106, 2.2], [31, -80, 1.8], [-29, -80, 2]]
  },
  { // 5. Boucle autour de lacs de lave
    rooms: [[0, -32, 0, 12, 10, 8], [31, -58, -2, 14, 13, 10], [38, -95, -5, 13, 15, 11], [8, -124, -7, 18, 13, 12], [-32, -106, -6, 14, 15, 11], [-29, -66, -3, 14, 14, 10], [2, -82, -8, 20, 19, 18], [6, -158, -9, 17, 13, 11]],
    links: [[0, 1, 3.2], [1, 2, 3.2], [2, 3, 3.2], [3, 4, 3.2], [4, 5, 3.2], [5, 0, 3.2], [6, 2, 3.2], [6, 5, 3.2], [3, 7, 3.4]],
    track: [[4, -34], [30, -57], [37, -76], [37, -94], [24, -113], [7, -123], [-14, -118], [-31, -107], [-33, -86], [-28, -67]],
    pools: [[2, -82, -8.4, 12, 2], [45, -99, -5.4, 4, 1.5], [-38, -110, -6.4, 4, 1.5], [12, -161, -9.4, 5, 1.5]], pillars: [[14, -130, 1.7]], lava: true, rough: 1.3
  },
  { // 6. Caverne inondée : la voie passe sur une digue
    rooms: [[0, -32, 0, 11, 10, 8], [-6, -72, -2, 28, 22, 13], [40, -94, -1, 14, 14, 9], [2, -122, -4, 33, 22, 16], [-46, -106, 0, 12, 12, 8], [0, -160, -3, 17, 12, 10]],
    links: [[0, 1, 3.6], [1, 2, 3.4], [2, 3, 3.4], [1, 4, 3], [4, 3, 3], [3, 5, 3.6]],
    track: [[0, -34], [4, -54], [-2, -72], [16, -84], [38, -93], [30, -109], [10, -121], [2, -138], [0, -157]],
    pools: [[-7, -73, -2.2, 17, 3.6], [0, -122, -4.2, 20, 4.5], [8, -163, -3.2, 5, 2]], pillars: [[-19, -118, 2.2], [-20, -64, 1.8]], rough: 0.9
  },
  { // 7. Labyrinthe en terrasses, jusqu'à 25 m sous terre
    rooms: [[0, -32, 0, 10, 9, 8], [-26, -52, -3, 11, 10, 8], [24, -56, -4, 12, 10, 9], [0, -76, -7, 12, 10, 9], [-42, -84, -9, 11, 12, 8], [40, -90, -11, 12, 12, 9], [-12, -106, -14, 13, 11, 10], [22, -118, -17, 13, 11, 10], [-38, -126, -18, 12, 12, 9], [0, -152, -24, 24, 17, 18], [52, -132, -16, 11, 10, 8]],
    links: [[0, 1, 2.8], [0, 2, 3], [1, 3, 2.8], [2, 3, 3], [1, 4, 2.7], [2, 5, 2.7], [3, 6, 3], [4, 6, 2.7], [5, 7, 2.7], [6, 7, 3], [6, 8, 2.7], [4, 8, 2.7], [7, 10, 2.7], [5, 10, 2.7], [8, 9, 3], [7, 9, 3.2]],
    track: [[3, -34], [23, -55], [1, -76], [-12, -105], [21, -118], [14, -136], [3, -148]],
    pools: [[-10, -155, -24.3, 7, 2.5], [-44, -130, -18.3, 4, 1.8]], pillars: [[12, -158, 2]], terrace: 1.2, rough: 1.1
  }
];

// Descente depuis l'entrée : [longueur ajoutée, profondeur]. Chaque mine a sa pente.
const RAMPS = [[18, 7], [34, 13], [30, 11], [40, 15], [28, 10], [22, 8], [36, 12]];
const CELL = 0.75; // maille des cartes de sol
const segment = (x, z, a, b) => {
  const bx = b[0] - a[0], bz = b[1] - a[1], t = Math.min(1, Math.max(0, ((x - a[0]) * bx + (z - a[1]) * bz) / (bx * bx + bz * bz)));
  return [Math.hypot(x - a[0] - bx * t, z - a[1] - bz * t), t];
};
function makeLayout(plan, i) {
  const [run, sink] = RAMPS[i], rooms = plan.rooms.map(([x, z, y, rx, rz, h]) => ({ x, y: y - sink, z: z - run, rx, rz, h }));
  const tunnel = [[0, 6, 0], [0, -15, 0], [rooms[0].x, rooms[0].z, rooms[0].y]];
  const links = [[tunnel[0], tunnel[1], 2.3, 1.05], [tunnel[1], tunnel[2], 3.1, 1.1], ...plan.links.map(([a, b, r, s = 1.15]) => [a, b].map(k => [rooms[k].x, rooms[k].z, rooms[k].y]).concat(r, s))]
    .map(([a, b, r, stretch]) => ({ a, b, r, stretch }));
  const box = rooms.reduce((m, r) => [Math.min(m[0], r.x - r.rx - 7), Math.max(m[1], r.x + r.rx + 7), Math.min(m[2], r.z - r.rz - 7), Math.min(m[3], r.y - 7), Math.max(m[4], r.y + r.h + 4)], [-8, 8, 0, 0, 9]);
  return { index: i, seed: i * 37.7 + 5, rooms, links, pillars: plan.pillars.map(([x, z, r]) => [x, z - run, r]), pools: plan.pools.map(([x, z, y, r, depth]) => ({ x, z: z - run, y: y - sink, r, depth, lava: !!plan.lava })),
    way: plan.track.map(([x, z]) => [x, z - run]), lava: !!plan.lava, terrace: plan.terrace || 0, rough: plan.rough, min: [box[0], box[3], box[2]], max: [box[1], box[4], 8] };
}
const layouts = PLANS.map(makeLayout);

// Hauteur moyenne des salles et galeries voisines
function baseFloor(L, x, z) {
  let sum = 0, total = 0;
  const add = (d, y) => { const w = 1 / (0.5 + d) ** 4; sum += w * y; total += w; };
  for (const r of L.rooms) add(Math.max(0, Math.hypot((x - r.x) / r.rx, (z - r.z) / r.rz) - 0.6) * Math.min(r.rx, r.rz), r.y);
  for (const l of L.links) { const [d, t] = segment(x, z, l.a, l.b); add(Math.max(0, d - 1.5), mix(l.a[2], l.b[2], t)); }
  return sum / total;
}
/* ---------- Voie ferrée : un point tous les 50 cm ---------- */
const STEP = 0.5, tracks = [];
function getTrack(i) {
  if (tracks[i]) return tracks[i];
  const L = layouts[i], w = [[0, -17], [0, -23], ...L.way], fine = [];
  const at = k => w[Math.min(w.length - 1, Math.max(0, k))];
  for (let k = 0; k < w.length - 1; k++) for (let n = 0; n < 60; n++) {
    const t = n / 60, [a, b, c, d] = [at(k - 1), at(k), at(k + 1), at(k + 2)];
    fine.push([0, 1].map(e => 0.5 * (2 * b[e] + (c[e] - a[e]) * t + (2 * a[e] - 5 * b[e] + 4 * c[e] - d[e]) * t * t + (3 * b[e] - a[e] - 3 * c[e] + d[e]) * t ** 3)));
  }
  const pts = [fine[0]];
  let rest = 0;
  for (let k = 1; k < fine.length; k++) {
    let a = fine[k - 1];
    const b = fine[k];
    let l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    while (rest + l >= STEP) { const t = (STEP - rest) / l; a = [mix(a[0], b[0], t), mix(a[1], b[1], t)]; pts.push(a); l = Math.hypot(b[0] - a[0], b[1] - a[1]); rest = 0; }
    rest += l;
  }
  let y = pts.map(p => baseFloor(L, p[0], p[1]));
  for (let pass = 0; pass < 3; pass++) y = y.map((_, k) => { let s = 0, n = 0; for (let e = Math.max(0, k - 9); e <= Math.min(y.length - 1, k + 9); e++) { s += y[e]; n++; } return s / n; });
  // La voie reste toujours au-dessus de l'eau et de la lave qu'elle traverse
  pts.forEach((p, k) => { for (const q of L.pools) if (Math.hypot(p[0] - q.x, p[1] - q.z) < q.r + 5) y[k] = Math.max(y[k], q.y + 0.45); });
  for (let pass = 0; pass < 2; pass++) y = y.map((_, k) => { let s = 0, n = 0; for (let e = Math.max(0, k - 5); e <= Math.min(y.length - 1, k + 5); e++) { s += y[e]; n++; } return s / n; });
  return tracks[i] = { points: pts.map((p, k) => [p[0], y[k], p[1]]), length: (pts.length - 1) * STEP };
}
// Position dans le monde à la distance s de la gare : a = direction, slope = pente
function trackAt(i, s, out = {}) {
  const { points, length } = getTrack(i), f = FRAMES[i], u = Math.min(length - 0.001, Math.max(0, s)) / STEP, k = Math.floor(u), t = u - k;
  const p = points[k], q = points[k + 1], before = points[Math.max(0, k - 1)], after = points[Math.min(points.length - 1, k + 2)];
  [out.x, out.z] = toWorld(f, mix(p[0], q[0], t), mix(p[2], q[2], t));
  out.y = f.y + mix(p[1], q[1], t);
  const dx = after[0] - before[0], dz = after[2] - before[2];
  out.a = Math.atan2(-dx, -dz) + f.a;
  out.slope = Math.atan2(after[1] - before[1], Math.hypot(dx, dz));
  return out;
}

/* ---------- Cartes de sol : hauteur, distance et niveau de la voie ---------- */
const maps = [];
function getMaps(i) {
  if (maps[i]) return maps[i];
  const L = layouts[i], x0 = L.min[0], z0 = L.min[2], nx = Math.ceil((L.max[0] - x0) / CELL) + 2, nz = Math.ceil((L.max[2] - z0) / CELL) + 2;
  const floor = new Float32Array(nx * nz), near = new Float32Array(nx * nz).fill(9), rail = new Float32Array(nx * nz), s = L.seed;
  for (const [px, py, pz] of getTrack(i).points) {
    const ci = Math.round((px - x0) / CELL), cj = Math.round((pz - z0) / CELL);
    for (let j = Math.max(0, cj - 11); j <= Math.min(nz - 1, cj + 11); j++) for (let e = Math.max(0, ci - 11); e <= Math.min(nx - 1, ci + 11); e++) {
      const d = Math.hypot(x0 + e * CELL - px, z0 + j * CELL - pz), o = j * nx + e;
      if (d < near[o]) { near[o] = d; rail[o] = py; }
    }
  }
  for (let j = 0; j < nz; j++) for (let e = 0; e < nx; e++) {
    const x = x0 + e * CELL, z = z0 + j * CELL, o = j * nx + e, calm = smooth(-z, 8, 20);
    let f = baseFloor(L, x, z);
    if (L.terrace) { const t = f / L.terrace, k = Math.floor(t); f = (k + smooth(t - k, 0.3, 0.75)) * L.terrace; }
    f += calm * ((noise3(x * 0.09 + s, 2, z * 0.09) - 0.5) * 2.8 + (noise3(x * 0.32 + s, 9, z * 0.32) - 0.5) * 0.7);
    for (const q of L.pools) { // cuvette avec une rive au-dessus de l'eau
      const d = Math.hypot(x - q.x, z - q.z) + (noise3(x * 0.25 + s, 17, z * 0.25) - 0.5) * 3;
      if (d < q.r + 4) f = d < q.r ? mix(q.y - q.depth, q.y + 0.25, smooth(d, q.r * 0.45, q.r)) : mix(q.y + 0.25, f, smooth(d, q.r, q.r + 4));
    }
    floor[o] = near[o] < 4 ? mix(rail[o], f, smooth(near[o], 1.2, 3.9)) : f;
  }
  return maps[i] = { x0, z0, nx, nz, floor, near, rail };
}
function sampleMap(m, data, x, z) {
  const u = Math.min(m.nx - 1.001, Math.max(0, (x - m.x0) / CELL)), v = Math.min(m.nz - 1.001, Math.max(0, (z - m.z0) / CELL)), a = u | 0, b = v | 0, s = u - a, t = v - b, o = b * m.nx + a;
  return mix(mix(data[o], data[o + 1], s), mix(data[o + m.nx], data[o + m.nx + 1], s), t);
}
const caveFloor = (i, x, z) => { const m = getMaps(i); return sampleMap(m, m.floor, x, z); };
const trackDistance = (i, x, z) => { const m = getMaps(i); return sampleMap(m, m.near, x, z); };

const smax = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.max(a, b) + h * h * k * 0.25; };
// Reste toujours sous la surface du sol, avec quelques mètres de roche au-dessus
const ceilingLimit = (i, x, z) => { if (z > -9) return 9; const f = FRAMES[i], [wx, wz] = toWorld(f, x, z); return Math.min(9 - z * 0.3, heightAt(wx, wz) - f.y - 2.6); };
// Distance à la roche, positive dans l'air
function caveAir(i, x, y, z) {
  const L = layouts[i], m = getMaps(i), near = sampleMap(m, m.near, x, z), s = L.seed, calm = smooth(-z, 8, 19) * smooth(near, 2, 6);
  // Déplacer le point avant de mesurer rend les salles irrégulières
  const wx = x + calm * (noise3(x * 0.07 + s, y * 0.05, z * 0.07) - 0.5) * 11 * L.rough, wz = z + calm * (noise3(x * 0.07, y * 0.05 + s, z * 0.07 + 40) - 0.5) * 11 * L.rough;
  let air = -40;
  for (const l of L.links) {
    const [d, t] = segment(wx, wz, l.a, l.b);
    if (d > l.r + 8) continue;
    air = smax(air, l.r - Math.hypot(d, (y - mix(l.a[2], l.b[2], t) - l.r * 0.62) / l.stretch), 2);
  }
  if (z < -12) for (const r of L.rooms) {
    const px = (wx - r.x) / r.rx, pz = (wz - r.z) / r.rz;
    if (px * px + pz * pz > 4) continue;
    const dy = y - r.y - r.h * 0.12, ry = dy > 0 ? r.h * 0.88 : r.h * 0.5 + 5, py = dy / ry, k = Math.hypot(px, py, pz);
    air = smax(air, k < 0.05 ? 6 : -k * (k - 1) / Math.hypot(px / r.rx, py / ry, pz / r.rz), 3);
  }
  if (calm) air += calm * L.rough * ((noise3(x * 0.2 + s, y * 0.24, z * 0.2) - 0.5) * 3 + (noise3(x * 0.55, y * 0.55 + s, z * 0.55) - 0.5) * 1.2);
  for (const p of L.pillars) { const d = Math.hypot(x - p[0], z - p[1]); if (d < p[2] * 3) { const h = (y - baseFloor(L, p[0], p[1]) - 6) / 9; air = Math.min(air, d - p[2] * (0.75 + Math.min(1.4, h * h)) - (noise3(x, y * 0.6, z) - 0.5) * 0.8); } }
  if (near < 5 && z < -14) air = Math.max(air, 2.25 - Math.hypot(near, (y - sampleMap(m, m.rail, x, z) - 1.3) / 1.15)); // gabarit des wagons
  return Math.min(air, y - sampleMap(m, m.floor, x, z), x - L.min[0] - 1, L.max[0] - x - 1, z - L.min[2] - 1, ceilingLimit(i, x, z) - y);
}
// Mine où se trouve un point du monde, ou -1. margin : profondeur minimale sous le sol
function mineAt(x, y, z, margin = 0.8, start = -2.5) {
  for (let i = 0; i < FRAMES.length; i++) {
    const f = FRAMES[i], L = layouts[i], lz = localZ(f, x, z);
    if (lz > start || lz < L.min[2]) continue;
    const lx = localX(f, x, z);
    if (lx > L.min[0] && lx < L.max[0] && y - f.y > L.min[1] - 6 && y < heightAt(x, z) - margin) return i;
  }
  return -1;
}
function poolAt(i, x, z, margin = 0) {
  for (const q of layouts[i].pools) if (Math.hypot(x - q.x, z - q.z) < q.r + margin) return q;
  return null;
}

/* ---------- Placement : sur un sol plat, hors de l'eau et des rails, sans chevauchement ---------- */
function planner(i, seed) {
  let n = (seed * 7919 + i * 104729) % 2147483646 + 1;
  const rand = () => (n = (n * 16807) % 2147483647) / 2147483647, taken = [], L = layouts[i];
  for (let k = 0; k < 6; k++) rand();
  const free = (x, z, gap) => z < -20 && trackDistance(i, x, z) > gap + 1.35 && !poolAt(i, x, z, gap + 1.2) && !taken.some(t => Math.hypot(t[0] - x, t[1] - z) < t[2] + gap);
  const flat = (x, z, limit) => { const e = 0.6, y = caveFloor(i, x, z); return Math.hypot(caveFloor(i, x + e, z) - y, caveFloor(i, x, z + e) - y) / e < limit; };
  return {
    rand, taken,
    // Au milieu d'une salle. gap : place occupée, clear : espace libre au-dessus
    spot(room, { t0 = 0.1, t1 = 0.75, gap = 0.6, clear = 0.8, slope = 0.55 } = {}) {
      const r = L.rooms[room];
      for (let k = 0; k < 50; k++) {
        const a = rand() * Math.PI * 2, t = t0 + (t1 - t0) * rand(), x = r.x + Math.cos(a) * r.rx * t, z = r.z + Math.sin(a) * r.rz * t;
        if (!free(x, z, gap) || !flat(x, z, slope)) continue;
        const y = caveFloor(i, x, z);
        if (caveAir(i, x, y + clear + 0.3, z) < clear * 0.8) continue;
 taken.push([x, z, gap]);
 return { x, y, z, a: rand() * Math.PI * 2 };
      }
      return null;
    },
    // Contre une paroi, tourné vers le centre de la salle (a = angle dont l'avant -z regarde la salle)
    wall(room, { gap = 0.6, clear = 0.7, slope = 0.9 } = {}) {
      const r = L.rooms[room];
      for (let k = 0; k < 50; k++) {
 const a = rand() * Math.PI * 2, dx = Math.cos(a), dz = Math.sin(a);
 let x = r.x, z = r.z, hit = false;
        for (let d = 1; d < 50; d += 0.5) {
   const nx = r.x + dx * d, nz = r.z + dz * d;
   if (caveAir(i, nx, caveFloor(i, nx, nz) + 1.1, nz) < clear) { hit = true; break; }
   x = nx; z = nz;
 }
        if (!hit || Math.hypot(x - r.x, z - r.z) > Math.max(r.rx, r.rz) * 1.6 || !free(x, z, gap) || !flat(x, z, slope)) continue;
        taken.push([x, z, gap]);
        return { x, y: caveFloor(i, x, z), z, a: Math.atan2(dx, dz) };
      }
      return null;
    }
  };
}

/* ---------- Cristaux : des filons contre les parois, puis quelques cristaux isolés ---------- */
const nodeLists = [], plans = [];
function getNodes(i) {
  if (nodeLists[i]) return nodeLists[i];
  const L = layouts[i], p = plans[i] = planner(i, 51), list = [], colors = MINES[i].colors;
  const add = (q, size, color) => { const [x, z] = toWorld(FRAMES[i], q.x, q.z); list.push({ x, y: q.y + FRAMES[i].y, z, size, color, turn: p.rand() * 6 }); };
  L.rooms.forEach((r, k) => {
    const veins = Math.round(Math.min(7, 1.5 + r.rx * r.rz / 70));
    for (let v = 0; v < veins; v++) {
      const heart = p.wall(k, { gap: 0.9, clear: 0.75 });
      if (!heart) continue;
      const color = colors[Math.floor(p.rand() * colors.length)];
      add(heart, p.rand() < 0.4 ? 2 : 1, color);
      for (let n = 0, want = 2 + Math.floor(p.rand() * 3), tries = 0; n < want && tries < 12; tries++) {
        const a = p.rand() * Math.PI * 2, d = 1.3 + p.rand() * 1.6, x = heart.x + Math.cos(a) * d, z = heart.z + Math.sin(a) * d, y = caveFloor(i, x, z);
        if (trackDistance(i, x, z) < 1.8 || poolAt(i, x, z, 0.6) || Math.abs(y - heart.y) > 1.6 || caveAir(i, x, y + 0.9, z) < 0.35 || p.taken.some(t => Math.hypot(t[0] - x, t[1] - z) < 0.75 + (t[2] > 0.8 ? 0.4 : 0))) continue;
        p.taken.push([x, z, 0.5]);
        add({ x, y, z }, p.rand() < 0.68 ? 0 : 1, color);
        n++;
      }
    }
    for (let n = 0; n < 3; n++) { const q = p.spot(k, { t0: 0.2, t1: 0.8, gap: 0.6, clear: 0.6 }); if (q) add(q, p.rand() < 0.7 ? 0 : 1, colors[Math.floor(p.rand() * colors.length)]); }
  });
  return nodeLists[i] = list;
}
// Suite du placement (décor), qui évite les cristaux déjà posés
const getPlanner = i => { getNodes(i); const p = planner(i, 97); p.taken.push(...plans[i].taken); return p; };

export { layouts, mineAt, caveFloor, caveAir, trackDistance, poolAt, getTrack, trackAt, getNodes, getPlanner, ceilingLimit };
