// MINEAGO : maisons et bâtiments de la vallée. Chaque modèle est dessiné à l'origine du repère courant, façade vers -z.
import * as THREE from 'three';
import { bake, box, glow, sign, collide, withFrame, eulerQ, rand } from './builder.js';
import { cyl, ball, LAY, lantern, barrel, crate, logPile, icicles, bucket } from './props.js';

const PLANK = 0xa87848, DARK = 0x5e4029, IRON = 0x767c88, SNOW = 0xf4f8ff, STONE = 0x83868c, GLASS = 0xb87a38;
const flat = { solid: false };

// Toit à deux pans, faîtage le long de z. w, d : murs ; y : bas du toit ; rise : hauteur du faîtage
function roof(w, d, y, rise, color, { over = 0.6, gable = null, thick = 0.08 } = {}) {
  const slope = rise / (w / 2), W = w / 2 + over, half = Math.hypot(W, W * slope) / 2, angle = Math.atan(slope), depth = d / 2 + over;
  for (const s of [-1, 1]) {
    const q = eulerQ(0, 0, -s * angle), cy = y + rise - slope * W / 2 + 0.08;
    box('wood', s * W / 2, cy, 0, half, thick, depth, color, { q });
    // Lattes du toit
    for (let k = 0; k < 5; k++) { const t = (k + 0.5) / 5; box('wood', s * W * t + s * Math.sin(angle) * 0.1, y + rise - slope * W * t + 0.08 + Math.cos(angle) * 0.1, 0, half / 5 - 0.03, 0.03, depth + 0.02, color, { q, solid: false, shade: c => { c.multiplyScalar(0.82 + (k % 2) * 0.24); } }); }
    box('snow', s * W / 2 + s * Math.sin(angle) * 0.2, cy + Math.cos(angle) * 0.2, 0, half + 0.03, 0.11, depth + 0.04, SNOW, { q, warp: 0.05, solid: false });
    icicles(s * W, y - slope * over + 0.02, -depth, depth);
  }
  bake('wood', cyl(0.1, 0.1, depth * 2 + 0.1, 8), color, 0, y + rise + 0.16, 0, { q: eulerQ(Math.PI / 2, 0, 0) });
  if (gable === null) return;
  const shape = new THREE.Shape([[-w / 2, y], [w / 2, y], [0, y + rise]].map(p => new THREE.Vector2(p[0], p[1])));
  for (const z of [-d / 2, d / 2 - 0.16]) bake('wood', new THREE.ExtrudeGeometry(shape, { depth: 0.16, bevelEnabled: false }), gable, 0, 0, z);
}
function windowAt(x, y, z, ry, { w = 0.42, h = 0.52, shutters = 0x3f5f4c, flowers = false } = {}) {
  withFrame(x, y, z, ry, () => { // le dehors est vers -z
    box('light', 0, 0, 0.01, w, h, 0.02, GLASS, flat);
    for (const s of [-1, 1]) { box('wood', s * w, 0, -0.03, 0.045, h + 0.06, 0.05, DARK, flat); box('wood', 0, s * h, -0.03, w + 0.06, 0.045, 0.05, DARK, flat); if (shutters !== null) for (let k = 0; k < 3; k++) box('wood', s * (w + 0.13 + k * 0.13), 0, -0.05, 0.058, h, 0.02, shutters, flat); }
    box('wood', 0, 0, -0.02, 0.022, h, 0.03, DARK, flat); box('wood', 0, 0.08, -0.02, w, 0.02, 0.03, DARK, flat);
    if (flowers) { box('wood', 0, -h - 0.16, -0.18, w + 0.06, 0.09, 0.11, DARK, flat); for (let k = 0; k < 7; k++) bake('fur', ball(0.08, 7, 5), [0xc8413a, 0xe2b13c, 0x4f7a31][k % 3], (k / 6 - 0.5) * w * 1.9, -h - 0.02 + (k % 2) * 0.05, -0.19); }
  });
}
function door(x, z, ry, color = 0x6b4a30) {
  withFrame(x, 0, z, ry, () => {
    for (let k = 0; k < 4; k++) box('wood', (k - 1.5) * 0.25, 1.02, -0.04, 0.12, 1, 0.04, color, flat);
    for (const s of [-1, 1]) box('wood', s * 0.58, 1.05, -0.05, 0.07, 1.1, 0.08, DARK, flat);
    box('wood', 0, 2.12, -0.05, 0.66, 0.08, 0.09, DARK, flat);
    bake('metal', ball(0.045, 8, 6), 0xc9a24a, 0.36, 1, -0.11);
    box('rock', 0, 0.02, -0.55, 0.75, 0.09, 0.4, STONE);
    lantern(0.95, 1.95, -0.2);
  });
}
function chimney(x, z, top, color = STONE) { box('rock', x, top / 2 + 0.2, z, 0.34, top / 2 + 0.2, 0.34, color, { warp: 0.03, freq: 2, snowcap: true }); box('rock', x, top + 0.42, z, 0.42, 0.07, 0.42, color, flat); }
// Murs en rondins, ou lisses
function logs(w, d, y0, y1, color) {
  for (let y = y0 + 0.16; y < y1; y += 0.32) for (const s of [-1, 1]) {
    const tone = rand() < 0.5 ? color : 0x8a5d39;
    bake('wood', cyl(0.17, 0.17, w + 0.6, 7), tone, 0, y, s * d / 2, { q: LAY });
    bake('wood', cyl(0.17, 0.17, d + 0.6, 7), tone, s * w / 2, y + 0.16, 0, { q: eulerQ(Math.PI / 2, 0, 0) });
  }
}
const base = (w, d, h = 0.5) => box('rock', 0, h / 2 - 0.5, 0, w / 2 + 0.12, h / 2 + 0.5, d / 2 + 0.12, STONE, { warp: 0.03, freq: 1.6 });

function chalet() { // grand chalet de montagne avec balcon
  base(6.6, 5.6, 0.4);
  logs(6.4, 5.4, 0.3, 5, 0x9a6a42);
  collide(0, 2.5, 0, 3.3, 2.5, 2.8);
  roof(6.6, 5.8, 4.9, 2.3, 0x6b4630, { over: 1.05, gable: 0x8a5d39 });
  door(-1.5, -2.88, 0);
  for (const x of [0.5, 2]) windowAt(x, 1.5, -2.9, 0, { flowers: true });
  for (const x of [-1.7, 0, 1.7]) windowAt(x, 3.9, -2.9, 0, {});
  windowAt(0, 5.8, -3.02, 0, { w: 0.3, h: 0.34, shutters: null });
  for (const s of [-1, 1]) for (const z of [-1.2, 1.2]) windowAt(s * 3.4, 1.6, z, -s * Math.PI / 2);
  box('wood', 0, 2.95, -3.5, 3.2, 0.06, 0.62, PLANK);
  for (let k = 0; k <= 10; k++) box('wood', -3.1 + k * 0.62, 3.4, -4.05, 0.05, 0.42, 0.03, DARK, flat);
  box('wood', 0, 3.84, -4.05, 3.2, 0.05, 0.06, DARK);
  for (const s of [-1, 1]) bake('wood', cyl(0.09, 0.1, 3), DARK, s * 3, 1.45, -4);
  chimney(1.6, 1.2, 7);
  withFrame(-3.95, 0, 0.6, Math.PI / 2, logPile);
}
function cottage() { // maison de pierre
  box('rock', 0, 1.3, 0, 2.8, 1.8, 2.3, 0x9a958a, { warp: 0.035, freq: 1.8 });
  for (const x of [-1, 1]) for (const z of [-1, 1]) box('rock', x * 2.8, 1.3, z * 2.3, 0.2, 1.8, 0.2, 0x77736b, { warp: 0.03, solid: false });
  withFrame(0, 0, 0, Math.PI / 2, () => roof(4.9, 5.8, 3, 2.2, 0x54453c, { over: 0.5, gable: 0x9a958a }));
  door(0.1, -2.36, 0, 0x3f5f6c);
  for (const s of [-1, 1]) { windowAt(s * 1.7, 1.5, -2.37, 0, { shutters: 0x3f5f6c, flowers: true }); windowAt(s * 2.88, 1.55, 0, -s * Math.PI / 2, { shutters: 0x3f5f6c }); }
  chimney(-2, 0.6, 5.3, 0x8d877c);
  withFrame(2.4, 0, -3.1, 0.4, () => barrel());
}
function timbered() { // colombages
  base(6, 5, 0.9);
  for (const [y, w, d] of [[1.9, 2.9, 2.4], [4.1, 3.1, 2.6]]) {
    box('fur', 0, y, 0, w, 1.1, d, 0xd8c9a8);
    for (const s of [-1, 1]) {
      for (const h of [-1.05, 1.05]) { box('wood', 0, y + h, s * d, w + 0.05, 0.09, 0.07, DARK, flat); box('wood', s * w, y + h, 0, 0.07, 0.09, d + 0.05, DARK, flat); }
      for (const k of [-1, -0.36, 0.36, 1]) { box('wood', k * w, y, s * d, 0.09, 1.1, 0.06, DARK, flat); box('wood', s * w, y, k * d, 0.06, 1.1, 0.09, DARK, flat); }
      for (const k of [-1, 1]) box('wood', k * w * 0.68, y, s * d, 0.07, 1.22, 0.05, DARK, { solid: false, q: eulerQ(0, 0, k * 0.62) });
    }
  }
  roof(6.3, 5.3, 5.15, 2.9, 0x7a3f30, { over: 0.65, gable: 0xd0c0a0 });
  withFrame(0, 0.5, 0, 0, () => door(0, -2.46, 0, 0x8a3b30));
  box('rock', 0, 0.05, -3.5, 0.9, 0.18, 0.5, STONE);
  for (const s of [-1, 1]) { windowAt(s * 1.95, 2, -2.48, 0, { shutters: 0x8a3b30, flowers: true }); windowAt(s * 1.9, 4.2, -2.68, 0, { shutters: 0x8a3b30 }); windowAt(s * 2.98, 2, 0.8, -s * Math.PI / 2, { shutters: 0x8a3b30 }); windowAt(s * 3.18, 4.2, -0.8, -s * Math.PI / 2, { shutters: 0x8a3b30 }); }
  windowAt(0, 4.2, -2.68, 0, { shutters: null });
  chimney(-1.9, 1, 8);
}
function cabin() { // cabane de mineur avec auvent
  base(4.6, 4, 0.3);
  logs(4.4, 3.8, 0.2, 2.7, 0x8f6844);
  collide(0, 1.35, 0, 2.35, 1.4, 2.05);
  roof(4.7, 5.2, 2.65, 1.5, 0x5a4a3c, { over: 0.6, gable: 0x7d5636 });
  door(-0.8, -2.08, 0);
  windowAt(1, 1.5, -2.1, 0, {});
  for (const s of [-1, 1]) windowAt(s * 2.4, 1.5, 0, -s * Math.PI / 2, { shutters: null });
  chimney(1.2, 1, 4.6);
  withFrame(2.9, 0, 0.9, 0.2, () => crate(0.34));
  withFrame(-2.7, 0, -1.4, 0, bucket);
  bake('metal', new THREE.TorusGeometry(0.32, 0.03, 6, 14, 1.8), IRON, 1.9, 1.9, -2.15, { q: eulerQ(0, 0, 0.67) });
}
function bakery() { // boulangerie : maison à colombages, auvent rayé, étal de pains et enseigne
  timbered();
  for (let k = 0; k < 10; k++) box('fur', -2.61 + k * 0.58, 3, -3.2, 0.29, 0.03, 0.72, k % 2 ? 0xf1e6cf : 0xc2552d, { solid: false, q: eulerQ(-0.32, 0, 0) });
  for (const s of [-1, 1]) box('wood', s * 2.8, 1.45, -3.75, 0.05, 1.45, 0.05, DARK);
  box('wood', 1.95, 0.5, -3.5, 0.95, 0.5, 0.36, 0x8a5d39); box('wood', 1.95, 1.03, -3.5, 1.02, 0.04, 0.43, PLANK);
  for (let k = 0; k < 6; k++) bake('fur', new THREE.CapsuleGeometry(0.05, 0.5, 4, 8), 0xc98a3c, 1.3 + k * 0.13, 1.12, -3.5, { q: eulerQ(Math.PI / 2, 0, 0.06 * (k % 3)) });
  for (const [x, z] of [[2.3, -3.65], [2.6, -3.4], [2.32, -3.3]]) bake('fur', ball(0.15, 12, 8), 0xb8742c, x, 1.16, z, { warp: 0.02 });
  sign('BOULANGERIE', 0, 3.72, -3.05, 3.4, 0.56, { ry: Math.PI, size: 84 });
  withFrame(-3.4, 0, -2.6, 0.3, () => crate(0.3));
}
const HOUSE = [chalet, cottage, timbered, cabin, bakery];

// Comptoir : étal couvert. Les panneaux (recycleur, forge, boutique) sont placés par stations.js
function shop(name) {
  box('wood', 0, 0.02, 0, 5.4, 0.12, 2.9, PLANK);
  for (let k = 0; k < 12; k++) box('wood', -4.95 + k * 0.9, 0.15, 0, 0.44, 0.02, 2.88, k % 3 ? PLANK : 0x94683f, flat);
  box('wood', 0, 1.75, 2.6, 5.3, 1.75, 0.1, 0x7d5636);
  for (let k = 0; k < 14; k++) box('wood', -4.92 + k * 0.757, 1.75, 2.47, 0.35, 1.72, 0.03, k % 2 ? 0x8f6844 : 0x7d5636, flat);
  for (const s of [-1, 1]) {
    box('wood', s * 5.2, 1.75, 1.1, 0.1, 1.75, 1.5, 0x7d5636);
    for (const z of [-2.6, 2.5]) box('wood', s * 5.1, 1.8, z, 0.13, 1.8, 0.13, DARK);
    lantern(s * 3.4, 2.75, -2.6); lantern(s * 1.75, 3, 1.7);
  }
  withFrame(0, 0, 0, Math.PI / 2, () => roof(5.6, 10.6, 3.55, 1.7, 0x6b4630, { over: 0.55, gable: 0x8a5d39 }));
  box('wood', 0, 3.62, -2.72, 5.2, 0.13, 0.13, DARK);
  sign(name.toUpperCase(), 0, 4.15, -3.52, 5.2, 0.72, { ry: Math.PI, size: 78 });
  for (const s of [0, 1]) sign(['RECYCLER   VENDRE   AMÉLIORER', 'Regarde les panneaux du fond'][s], 0, 3.42 - s * 0.1, -2.9 + s * 5.33, 3.6, 0.3, { ry: Math.PI, size: 42, fg: '#9af0c0' });
  // Petite cuve de recyclage et marchandises
  withFrame(-4.35, 0.14, -1.1, 0, () => { bake('metal', cyl(0.5, 0.58, 0.95, 20), 0x4f8a72, 0, 0.47, 0); bake('metal', cyl(0.64, 0.3, 0.4, 20), IRON, 0, 1.12, 0); bake('metal', new THREE.TorusGeometry(0.64, 0.035, 8, 26), 0xd79a2b, 0, 1.32, 0, { q: eulerQ(Math.PI / 2, 0, 0) }); collide(0, 0.65, 0, 0.45, 0.65, 0.45); });
  withFrame(4.4, 0.14, -0.9, 0.3, () => { crate(0.36); withFrame(0, 0.72, 0, 0.4, () => crate(0.24)); });
  withFrame(4.5, 0.14, 0.6, 0, () => barrel());
}

function windmill() {
  bake('rock', cyl(1.9, 2.7, 6.2, 18), 0xb9b2a2, 0, 3, 0, { warp: 0.04, freq: 1.5 });
  collide(0, 3, 0, 1.75, 3.1, 1.75);
  bake('wood', new THREE.ConeGeometry(2.3, 2, 18), 0x6b4630, 0, 7.1, 0);
  bake('snow', new THREE.ConeGeometry(2.32, 1.95, 18), SNOW, 0, 7.24, 0, { warp: 0.05 });
  bake('wood', new THREE.TorusGeometry(2.05, 0.1, 6, 24), DARK, 0, 6.05, 0, { q: eulerQ(Math.PI / 2, 0, 0) });
  withFrame(0, 0, 0.15, 0, () => door(0, -2.7, 0, 0x3f5f4c));
  windowAt(0, 3.5, -2.36, 0, { w: 0.32, h: 0.4, shutters: null }); windowAt(2.3, 2.6, 0, -Math.PI / 2, { w: 0.3, h: 0.4, shutters: null });
  bake('wood', cyl(0.14, 0.18, 1.5), DARK, 0, 5.6, -2.3, { q: eulerQ(Math.PI / 2, 0, 0) });
  withFrame(2.6, 0, -1.6, 0.5, () => { for (const [x, z] of [[0, 0], [0.5, 0.2], [0.2, 0.55]]) bake('fur', ball(0.3, 10, 8), 0xcdb98a, x, 0.25, z, { warp: 0.05 }); });
}
// Ailes du moulin, animées à part (zone séparée)
function sails() {
  for (let k = 0; k < 4; k++) withFrame(0, 0, 0, 0, () => {
    const q = eulerQ(0, 0, k * Math.PI / 2), at = (x, y) => new THREE.Vector3(x, y, 0).applyQuaternion(q);
    const put = (mat, x, y, z, hx, hy, hz, color) => { const p = at(x, y); box(mat, p.x, p.y, z, hx, hy, hz, color, { q, solid: false }); };
    put('wood', 0, 2, 0, 0.06, 2, 0.05, DARK);
    for (let j = 0; j < 6; j++) put('wood', 0.42, 1 + j * 0.56, 0, 0.44, 0.025, 0.02, DARK);
    put('wood', 0.86, 2.4, 0, 0.025, 1.45, 0.02, DARK);
    put('fur', 0.43, 2.4, 0.03, 0.4, 1.42, 0.01, 0xd8cdb8);
  });
  bake('metal', ball(0.2, 12, 9), IRON, 0, 0, -0.05);
}
function chapel() {
  box('rock', 0, 2, 0.8, 2.6, 2.4, 4.2, 0xc2bba9, { warp: 0.03, freq: 1.4 });
  withFrame(0, 0, 0.8, 0, () => roof(5.3, 8.5, 4.3, 3, 0x4a4f5a, { over: 0.35, gable: 0xc2bba9 }));
  box('rock', 0, 4.2, -3.6, 1.45, 4.6, 1.45, 0xb8b09d, { warp: 0.03, freq: 1.4 });
  bake('wood', new THREE.ConeGeometry(2.15, 4.4, 4), 0x4a4f5a, 0, 11, -3.6, { q: eulerQ(0, Math.PI / 4, 0) });
  bake('snow', new THREE.ConeGeometry(2.18, 4.3, 4, 5), SNOW, 0, 11.14, -3.6, { q: eulerQ(0, Math.PI / 4, 0), warp: 0.05 });
  bake('metal', cyl(0.03, 0.04, 1.1, 6), 0xc9a24a, 0, 13.6, -3.6);
  for (const [x, z] of [[0, -5.08], [1.48, -3.6], [-1.48, -3.6]]) box('fur', x, 7.5, z, x ? 0.03 : 0.42, 0.7, x ? 0.42 : 0.03, 0x15171c, flat);
  bake('metal', cyl(0.1, 0.36, 0.55, 14), 0xb8862e, 0, 7.5, -5.05);
  withFrame(0, 0, -2.4, 0, () => door(0, -2.68, 0, 0x5a3a28));
  bake('light', new THREE.CircleGeometry(0.5, 20), 0x6a7fc0, 0, 4.2, -5.09, { q: eulerQ(0, Math.PI, 0) });
  for (const s of [-1, 1]) for (const z of [-0.8, 1.4, 3.6]) windowAt(s * 2.64, 2.4, z, -s * Math.PI / 2, { w: 0.3, h: 0.85, shutters: null });
}
function barn() {
  base(9, 7, 0.3);
  box('wood', 0, 2.3, 0, 4.4, 2.2, 3.4, 0x8a3b30);
  for (let k = 0; k < 16; k++) for (const s of [-1, 1]) box('wood', -4.3 + k * 0.573, 2.3, s * 3.43, 0.265, 2.2, 0.03, k % 2 ? 0x8a3b30 : 0x7a3329, flat);
  roof(9, 7.1, 4.45, 2.8, 0x55483e, { over: 0.6, gable: 0x8a3b30 });
  for (const s of [-1, 1]) { box('wood', s * 0.95, 1.65, -3.5, 0.9, 1.6, 0.05, 0x7a3329, flat); box('wood', s * 0.95, 1.65, -3.57, 0.06, 1.95, 0.03, 0xe0d6c2, { solid: false, q: eulerQ(0, 0, s * 0.52) }); for (const y of [0.1, 3.2]) box('wood', s * 0.95, y, -3.57, 0.92, 0.07, 0.03, 0xe0d6c2, flat); }
  box('fur', 0, 5.6, -3.68, 0.5, 0.5, 0.03, 0x15110d, flat);
  for (const [x, z, a] of [[5.6, -1.5, 0.3], [5.7, 0.4, 0.1], [6.9, -0.7, 1.2], [-5.7, 1, 0]]) withFrame(x, 0, z, a, () => { bake('fur', cyl(0.62, 0.62, 1.1, 18), 0xc9a550, 0, 0.6, 0, { q: LAY, snowcap: true }); collide(0, 0.6, 0, 0.55, 0.58, 0.55); });
}
function sawmill() {
  for (const x of [-4, 0, 4]) for (const z of [-2.4, 2.4]) { bake('wood', cyl(0.15, 0.18, 3.6), DARK, x, 1.7, z); collide(x, 1.7, z, 0.14, 1.8, 0.14); }
  withFrame(0, 0, 0, Math.PI / 2, () => roof(5.4, 9, 3.4, 1.5, 0x5a4a3c, { over: 0.7, gable: 0x7d5636 }));
  box('wood', 0, 0.75, 0, 3.2, 0.08, 0.55, PLANK);
  for (const x of [-2.8, 2.8]) box('wood', x, 0.35, 0, 0.1, 0.35, 0.45, DARK);
  bake('metal', cyl(0.62, 0.62, 0.03, 28), 0xb0b6c2, 0.4, 0.95, 0, { q: eulerQ(Math.PI / 2, 0, 0) });
  bake('wood', cyl(0.3, 0.33, 3.4, 12), 0x8a5d39, -1.2, 1.12, 0, { q: LAY });
  for (let r = 0; r < 3; r++) for (let i = 0; i < 4 - r; i++) { bake('wood', cyl(0.3, 0.34, 6, 10), r % 2 ? 0x7a5133 : 0x8a5d39, 0, 0.32 + r * 0.55, 5.2 + (i - (3 - r) / 2) * 0.66, { q: LAY, snowcap: true }); }
  collide(0, 0.8, 5.2, 3, 0.8, 1);
  for (let k = 0; k < 5; k++) box('wood', 6, 0.12 + k * 0.17, 0.4, 0.5, 0.06, 1.7, k % 2 ? 0xc79a62 : PLANK, { solid: k === 4 });
  bake('fur', new THREE.ConeGeometry(1, 0.7, 14), 0xc9a368, 2.6, 0.3, -1.2, { warp: 0.05 });
}
/* ---------- Transports ---------- */
function stationPlatform(name) { // quai le long de z, bord à x = -1.6, voie du côté de -x
  box('rock', 0, -0.3, 0, 1.6, 0.85, 9, 0x8d8a84, { warp: 0.02 });
  for (let k = 0; k < 20; k++) box('wood', 0, 0.58, -8.55 + k * 0.9, 1.6, 0.035, 0.43, k % 3 ? PLANK : 0x94683f, { solid: false });
  box('fur', -1.45, 0.62, 0, 0.09, 0.012, 9, 0xe8d28a, flat);
  collide(0, 0.55, 0, 1.6, 0.06, 9);
  for (const s of [-1, 1]) box('wood', 0.3, 0.18, s * 9.9, 1.2, 0.07, 1.1, PLANK, { q: eulerQ(s * 0.4, 0, 0) });
  withFrame(0.35, 0.6, 0, Math.PI / 2, () => {
    for (const x of [-2.6, 2.6]) for (const z of [-0.95, 0.95]) box('wood', x, 1.4, z, 0.09, 1.4, 0.09, DARK);
    box('wood', 0, 1.3, 1, 2.6, 1.3, 0.06, 0x7d5636);
    box('wood', 0, 0.42, 0.62, 1.8, 0.05, 0.24, PLANK); for (const x of [-1.4, 1.4]) box('wood', x, 0.2, 0.62, 0.07, 0.2, 0.2, DARK);
  });
  withFrame(0.35, 0.6, 0, 0, () => roof(2.6, 6, 2.75, 0.8, 0x6b4630, { over: 0.45, gable: 0x8a5d39 }));
  sign(name.toUpperCase(), -1.5, 3.25, 0, 3.6, 0.5, { ry: -Math.PI / 2, size: 84 });
  for (const z of [-7, 7]) { bake('wood', cyl(0.07, 0.09, 3), DARK, 1.2, 2, z); lantern(1.2, 3.35, z); }
  sign('GARE  ' + name, 1.75, 1.7, 0, 3, 0.4, { ry: Math.PI / 2, size: 62 });
}
function cableStation(name) { // quai de téléphérique, départ vers -z
  box('wood', 0, 0.1, 1.2, 3.8, 0.28, 2.4, PLANK);
  for (const s of [-1, 1]) {
    box('metal', s * 3.6, 2.4, 2.6, 0.14, 2.8, 0.14, 0x4d5866); box('metal', s * 3.6, 2.4, -0.4, 0.14, 2.8, 0.14, 0x4d5866);
    box('wood', s * 3.7, 0.9, 1.1, 0.05, 0.06, 1.5, DARK);
  }
  box('metal', 0, 4.95, -0.4, 3.9, 0.13, 0.13, 0x4d5866, flat); box('metal', 0, 4.95, 2.6, 3.9, 0.13, 0.13, 0x4d5866, flat);
  bake('metal', new THREE.TorusGeometry(2, 0.11, 8, 36), 0x9aa1ad, 0, 4.35, 1.5, { q: eulerQ(Math.PI / 2, 0, 0) });
  for (let k = 0; k < 3; k++) bake('metal', cyl(0.05, 0.05, 4, 8), 0x9aa1ad, 0, 4.35, 1.5, { q: eulerQ(0, k * Math.PI / 3, 0).multiply(LAY) });
  withFrame(0, 0, 1.1, Math.PI / 2, () => roof(5, 7.9, 5.1, 1.1, 0x8a3b30, { over: 0.4, gable: 0x7d5636 }));
  sign(name.toUpperCase(), 0, 3.4, 2.75, 4.6, 0.55, { ry: 0, size: 62 }); sign(name.toUpperCase(), 0, 5.55, -1.95, 4.6, 0.5, { ry: Math.PI, size: 62 });
  for (const s of [-1, 1]) lantern(s * 3.1, 3.6, 2.2);
}
function pylon(h) { // mât de téléphérique, sommet à la hauteur h
  for (const s of [-1, 1]) { box('metal', s * 0.55, h / 2 - 0.6, 0, 0.12, h / 2 + 0.9, 0.12, 0x59636f); for (let y = 1; y < h - 1; y += 2) box('metal', 0, y + 0.6, 0, 0.72, 0.045, 0.04, 0x59636f, { solid: false, q: eulerQ(0, 0, s * 0.75) }); }
  box('metal', 0, h, 0, 2.8, 0.12, 0.14, 0x59636f, flat);
  for (const s of [-1, 1]) bake('metal', cyl(0.2, 0.2, 0.12, 14), IRON, s * 2, h + 0.14, 0, { q: LAY });
  box('rock', 0, 0.1, 0, 1.1, 0.5, 0.7, STONE, { warp: 0.03 });
}
/* ---------- Ponts ---------- */
function bridge({ kind, half, points }) {
  const rail = kind === 'rail', wide = rail ? 1.9 : half + 0.35, wood = rail ? 0x59636f : PLANK;
  for (let k = 0; k < points.length - 1; k++) {
    const a = points[k], b = points[k + 1], len = Math.hypot(b[0] - a[0], b[2] - a[2]), yaw = Math.atan2(-(b[0] - a[0]), -(b[2] - a[2])), pitch = Math.atan2(b[1] - a[1], len);
    withFrame((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - (rail ? 0.3 : 0.1), (a[2] + b[2]) / 2, yaw, () => {
      const q = eulerQ(pitch, 0, 0), l = len / 2 + 0.08;
      if (rail) { for (const s of [-1, 1]) box('metal', s * 0.85, 0, 0, 0.12, 0.2, l, wood, { q, solid: false }); collide(0, 0, 0, wide, 0.2, l, q); for (const s of [-1, 1]) box('wood', s * 1.45, 0.12, 0, 0.4, 0.05, l, PLANK, { q, solid: false }); }
      else { const n = Math.max(2, Math.round(len / 0.34)); for (let i = 0; i < n; i++) box('wood', 0, Math.sin(pitch) * (0.5 - (i + 0.5) / n) * len, (((i + 0.5) / n) - 0.5) * len, wide, 0.06, len / n / 2 - 0.012, i % 3 ? wood : 0x94683f, flat); collide(0, -0.09, 0, wide, 0.15, l, q); for (const s of [-1, 1]) box('wood', s * wide * 0.7, -0.24, 0, 0.13, 0.17, l, DARK, { q, solid: false }); }
      for (const s of [-1, 1]) {
        const mat = rail ? 'metal' : 'wood', tone = rail ? wood : DARK, h = rail ? 0.95 : 0.82;
        box(mat, s * wide, h, 0, 0.05, 0.05, l, tone, { q, solid: false });
        box(mat, s * wide, h * 0.52, 0, 0.035, 0.035, l, tone, { q, solid: false });
        if (k % (rail ? 3 : 1) === 0) box(mat, s * wide, h / 2, l, 0.06, h / 2 + 0.06, 0.06, tone, flat);
 collide(s * wide, h / 2, 0, 0.06, h / 2, l, q);
      }
    });
  }
  // Piles de pierre au quart et aux trois quarts
  if (points.length > 8) for (const t of [0.3, 0.7]) { const p = points[Math.round(t * (points.length - 1))]; box('rock', p[0], p[1] - 2.3, p[2], 0.9, 1.9, 0.9, STONE, { warp: 0.06 }); }
}
/* ---------- Halloween et Noël ---------- */
function pumpkin(s = 0.3) {
  const g = new THREE.SphereGeometry(s, 24, 14), p = g.attributes.position;
  for (let k = 0; k < p.count; k++) { const a = Math.atan2(p.getZ(k), p.getX(k)), r = 1 - 0.09 * Math.abs(Math.cos(a * 5)); p.setXYZ(k, p.getX(k) * r, p.getY(k) * 0.82, p.getZ(k) * r); }
  bake('fur', g, 0xd8691c, 0, s * 0.76, 0);
  bake('wood', cyl(s * 0.07, s * 0.12, s * 0.35, 7), 0x4f6a2a, 0, s * 1.65, 0, { q: eulerQ(0.2, 0, 0.15) });
  const tri = (w, h, down) => new THREE.ShapeGeometry(new THREE.Shape([[-w, down ? h : 0], [w, down ? h : 0], [0, down ? 0 : h]].map(q => new THREE.Vector2(q[0], q[1]))));
  for (const e of [-1, 1]) bake('light', tri(s * 0.17, s * 0.28), 0xffa928, e * s * 0.33, s * 0.85, -s * 0.93, { q: eulerQ(0.12, Math.PI, 0) });
  for (let k = -2; k <= 2; k++) bake('light', tri(s * 0.12, s * 0.2, k % 2 === 0), 0xffa928, k * s * 0.17, s * 0.46 + Math.abs(k) * s * 0.05, -s * (0.965 - Math.abs(k) * 0.03), { q: eulerQ(-0.1, Math.PI, 0) });
  glow(0, s, -s, 0xff8a1a, 0.5);
}
function grave() { box('rock', 0, 0.45, 0, 0.32, 0.5, 0.08, 0x7c8088, { warp: 0.02, solid: false }); bake('rock', cyl(0.32, 0.32, 0.16, 18), 0x7c8088, 0, 0.92, 0, { q: eulerQ(Math.PI / 2, 0, 0) }); box('rock', 0, 0.02, -0.75, 0.4, 0.06, 0.7, 0x5c5046, flat); }

export { roof, windowAt, HOUSE, shop, windmill, sails, chapel, barn, sawmill, stationPlatform, cableStation, pylon, bridge, pumpkin, grave };
