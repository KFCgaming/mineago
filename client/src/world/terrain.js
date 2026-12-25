// MINEAGO : le sol de la vallée, le creusement des entrées et la distance à la roche.
// Une même fonction de distance sert au dessin ET aux collisions : pas de trou, pas de décalage.
import * as THREE from 'three';
import { scene } from '../core/engine.js';
import { Q } from '../core/quality.js';
import { setField } from '../core/physics.js';
import { MINES, FRAMES, localX, localZ, toWorld } from '../../../shared/mines.js';
import { BOUNDS, LODGE, STAFF, CELL, heightAt, zones, waterNear, pathAmount, railDistance, rectDistance } from '../../../shared/valley.js';
import { caveAir, mineAt } from '../../../shared/caves.js';
import { noise3, smooth, mix } from '../../../shared/noise.js';
import { MATERIALS } from './materials.js';
import { makeGrid, sample, buildSurface } from './carve.js';

const X0 = -458, Z0 = -360, NX = 521, NZ = 721, N = 40; // 13 x 18 morceaux de 64 m
function terrainAir(x, y, z) {
  const h = heightAt(x, z), gx = (heightAt(x + 0.7, z) - heightAt(x - 0.7, z)) / 1.4, gz = (heightAt(x, z + 0.7) - heightAt(x, z - 0.7)) / 1.4;
  return (y - h) / Math.sqrt(1 + gx * gx + gz * gz);
}

function groundMesh({ pos, normal, color, snow, lit = null, index }) {
  const g = new THREE.BufferGeometry(), set = (name, data, size) => g.setAttribute(name, data instanceof Float32Array ? new THREE.BufferAttribute(data, size) : new THREE.Float32BufferAttribute(data, size));
  set('position', pos, 3); set('normal', normal, 3); set('color', color, 3); set('snow', snow, 1);
  if (lit) set('lit', lit, 3);
  g.setIndex(index instanceof Uint32Array ? new THREE.BufferAttribute(index, 1) : index);
  const mesh = new THREE.Mesh(g, MATERIALS.ground.material);
  mesh.receiveShadow = true;
  return mesh;
}
/* ---------- Couleur du sol selon le milieu : prairie, sous-bois, alpage, chemin, ballast, berge ---------- */
const tones = { meadow: [0.17, 0.25, 0.055], dry: [0.27, 0.28, 0.08], wood: [0.115, 0.13, 0.048], tall: [0.07, 0.09, 0.036], alpine: [0.17, 0.2, 0.085], path: [0.34, 0.245, 0.15], ballast: [0.25, 0.235, 0.215], shore: [0.27, 0.25, 0.205], bed: [0.085, 0.09, 0.07] };
const blend = (c, tone, k) => { for (let a = 0; a < 3; a++) c[a] = mix(c[a], tone[a], k); };
function outdoorColor(x, z) {
  const q = zones(x, z), patch = noise3(x * 0.045, 51, z * 0.045), fine = noise3(x * 0.4, 53, z * 0.4), c = [...tones.meadow];
  blend(c, tones.dry, smooth(patch, 0.5, 0.78) * 0.8);
  blend(c, tones.wood, smooth(q.forest + (patch - 0.5) * 14, -2, 12));
  if (q.tall > -8) blend(c, tones.tall, smooth(q.tall + (patch - 0.5) * 10, -4, 10));
  if (q.relief > -4) blend(c, tones.alpine, smooth(q.relief, -4, 22));
  const w = waterNear(x, z);
  if (w) { const wide = w.half > 3 ? 3.4 : 1.8; blend(c, tones.shore, 1 - smooth(w.d + (fine - 0.5) * 2, wide * 0.4, wide)); if (w.d < 0) blend(c, tones.bed, smooth(-w.d, 0.2, 1.4)); }
  blend(c, tones.ballast, 1 - smooth(railDistance(x, z) + (fine - 0.5) * 1.2, 0.1, 1.5));
  blend(c, tones.path, pathAmount(x, z) * 0.92);
  const k = 0.82 + fine * 0.36;
  return [c[0] * k, c[1] * k, c[2] * k, 1];
}

/* ---------- Vallée : morceaux de 64 m, plus ou moins fins selon la distance ---------- */
const holes = (x, z) => FRAMES.some(f => Math.abs(x - f.x) < 11 && Math.abs(z - f.z) < 11 && Math.abs(localX(f, x, z)) < 7.4 && Math.abs(localZ(f, x, z)) < 7.2);
const SIDE = N + 1, EDGE = SIDE * SIDE; // sommets de la grille, puis jupe qui cache les raccords entre deux finesses
const edges = []; // sommets du bord, dans l'ordre, avec le sommet de jupe correspondant
for (let e = 0; e < 4; e++) for (let k = 0; k <= N; k++) edges.push(e === 0 ? k : e === 1 ? k * SIDE + N : e === 2 ? N * SIDE + N - k : (N - k) * SIDE);
function indexFor(step, open = null) {
  const out = [], tri = (a, b, c) => { if (!open || !(open[a] && open[b] && open[c])) out.push(a, b, c); };
  for (let j = 0; j < N; j += step) for (let i = 0; i < N; i += step) { const a = j * SIDE + i, b = a + step, c = a + step * SIDE, d = c + step; tri(a, c, b); tri(b, c, d); }
  for (let e = 0; e < 4; e++) for (let k = 0; k < N; k += step) { const o = e * SIDE + k, a = edges[o], b = edges[o + step]; out.push(a, b, EDGE + o, b, EDGE + o + step, EDGE + o); }
  return new THREE.BufferAttribute(new Uint16Array(out), 1);
}
const shared = [1, 2, 4].map(s => indexFor(s)), chunks = [];
for (let cj = 0; cj < (NZ - 1) / N; cj++) for (let ci = 0; ci < (NX - 1) / N; ci++) {
  const x0 = X0 + ci * N * CELL, z0 = Z0 + cj * N * CELL, count = EDGE + edges.length, pos = new Float32Array(count * 3), normal = new Float32Array(count * 3), color = new Float32Array(count * 3), snow = new Float32Array(count).fill(1), open = new Uint8Array(count);
  const mid = N * CELL / 2, outside = Math.max(BOUNDS.x0 - x0 - mid, x0 + mid - BOUNDS.x1, BOUNDS.z0 - z0 - mid, z0 + mid - BOUNDS.z1), mouth = FRAMES.some(f => f.x > x0 - 11 && f.x < x0 + N * CELL + 11 && f.z > z0 - 11 && f.z < z0 + N * CELL + 11);
  let wet = false;
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
    const v = j * SIDE + i, o = v * 3, x = x0 + i * CELL, z = z0 + j * CELL, gx = heightAt(x - 1, z) - heightAt(x + 1, z), gz = heightAt(x, z - 1) - heightAt(x, z + 1), l = Math.hypot(gx, 2, gz);
    pos[o] = x; pos[o + 1] = heightAt(x, z); pos[o + 2] = z;
    normal[o] = gx / l; normal[o + 1] = 2 / l; normal[o + 2] = gz / l;
    // Les montagnes lointaines n'ont pas besoin de couleurs précises
    if (outside < 90 || (i % 4 === 0 && j % 4 === 0)) color.set(outdoorColor(x, z).slice(0, 3), o);
    if (mouth) open[v] = holes(x, z) ? 1 : 0;
    wet ||= outside < 90 && i % 4 === 0 && j % 4 === 0 && (waterNear(x, z)?.d ?? 9) < 3;
  }
  edges.forEach((v, k) => { const o = (EDGE + k) * 3; for (const a of [pos, normal, color]) for (let c = 0; c < 3; c++) a[o + c] = a[v * 3 + c]; pos[o + 1] -= 2.5; });
  const attributes = { position: new THREE.BufferAttribute(pos, 3), normal: new THREE.BufferAttribute(normal, 3), color: new THREE.BufferAttribute(color, 3), snow: new THREE.BufferAttribute(snow, 1) };
  // Les trois finesses partagent les mêmes sommets : seul l'ordre des triangles change
  const levels = shared.map((index, k) => { const g = new THREE.BufferGeometry(); for (const [name, a] of Object.entries(attributes)) g.setAttribute(name, a); g.setIndex(mouth && !k ? indexFor(1, open) : index); return g; });
  levels[0].computeBoundingSphere();
  for (const g of levels) g.boundingSphere = levels[0].boundingSphere;
  const mesh = new THREE.Mesh(levels[2], MATERIALS.ground.material);
  mesh.receiveShadow = true;
  scene.add(mesh);
  chunks.push({ mesh, levels, x: x0 + mid, z: z0 + mid, level: 2, finest: outside > 90 ? 2 : 0, coarsest: mouth ? 0 : wet ? 1 : 2 });
}
const NEAR = Q.pick(85, 150, 230), FAR = Q.pick(190, 330, 480);
let ticks = 0;
function updateGround(p, deep) {
  if (ticks++ % 12) return;
  for (const c of chunks) {
    const d = Math.max(Math.abs(p.x - c.x), Math.abs(p.z - c.z)) - 32, level = Math.max(c.finest, Math.min(c.coarsest, d < NEAR ? 0 : d < FAR ? 1 : 2));
    if (level !== c.level) { c.level = level; c.mesh.geometry = c.levels[level]; }
    c.mesh.visible = deep < 0.97;
  }
}

/* ---------- Entrées des mines ---------- */
const mouths = FRAMES.map((f, i) => {
  const rock = new THREE.Color(MINES[i].rock);
  const g = makeGrid([-10.2, -1.8, -9.6], [10.2, 21, 9.6], 0.6, (x, y, z) => {
    const [wx, wz] = toWorld(f, x, z);
    return Math.max(terrainAir(wx, y + f.y, wz), caveAir(i, x, y, z));
  });
  const mesh = groundMesh(buildSurface(g, f, (x, y, z, lz) => {
    if (y > heightAt(x, z) - 0.35) return outdoorColor(x, z);
    const k = 1.5 - smooth(-lz, 0, 9) * 0.5, d = 1 / (1 + (x - f.x + f.sin * 7) ** 2 * 0.1 + (z - f.z + f.cos * 7) ** 2 * 0.1);
    return [rock.r * k, rock.g * k, rock.b * k, 0, 0.5 * d, 0.32 * d, 0.16 * d];
  }));
  mesh.castShadow = true;
  scene.add(mesh);
  return g;
});

const caves = MINES.map(() => null); // grilles de collision, remplies par caves.js quand une mine est prête
// Zone de chaque mine : hors de ces boîtes, seul le sol compte
const boxes = FRAMES.map(f => ({ f, r: 230 }));
function airAt(x, y, z) {
  let out = Math.min(terrainAir(x, y, z), x - BOUNDS.x0, BOUNDS.x1 - x, z - BOUNDS.z0, BOUNDS.z1 - z); // murs invisibles au bord de la carte
  if (out > 6) return out;
  for (let i = 0; i < 7; i++) {
    const { f, r } = boxes[i], dx = x - f.x, dz = z - f.z;
    if (dx > r || dx < -r || dz > r || dz < -r) continue;
    const lx = localX(f, x, z), lz = localZ(f, x, z);
    if (Math.abs(lx) < 9 && lz > -8.2 && lz < 8.4 && y < f.y + 19) return sample(mouths[i], lx, y - f.y, lz);
    if (lz < -7.2 && caves[i]) out = Math.max(out, sample(caves[i], lx, y - f.y, lz));
  }
  return out;
}
setField(airAt);

// Numéro de la mine (0 à 6), -1 chalet, -2 extérieur, -3 Staff Room
function placeOf(p) {
  if (rectDistance(LODGE, p.x, p.z) < 0.01 && p.y < 7.5 && p.y > -1) return -1;
  if (rectDistance(STAFF, p.x, p.z) < 0.01 && p.y < 4 && p.y > -1) return -3;
  const i = mineAt(p.x, p.y, p.z);
  return i >= 0 ? i : -2;
}
const caveDepth = p => { const i = mineAt(p.x, p.y, p.z); return i < 0 ? 0 : -localZ(FRAMES[i], p.x, p.z); };

export { smooth, heightAt, pathAmount, rectDistance, LODGE, STAFF, caves, groundMesh, updateGround, airAt, placeOf, caveDepth };
