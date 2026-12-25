// MINEAGO : Bibliothèque d'objets de décor. Chaque objet est dessiné à l'origine du repère courant (voir withFrame).
import * as THREE from 'three';
import { P, rand, between, bake, box, rock, glow, sign, collide, withFrame, eulerQ } from './builder.js';

const LOG = 0x9a6a42, PLANK = 0xa87848, DARK = 0x5e4029, IRON = 0x767c88, SNOW = 0xf4f8ff;
const cyl = (top, bottom, h, seg = 12) => new THREE.CylinderGeometry(top, bottom, h, seg);
const ball = (r, a = 16, b = 11) => new THREE.SphereGeometry(r, a, b);
const LAY = eulerQ(0, 0, Math.PI / 2);

function lantern(x, y, z, color = 0xffb45a) {
  bake('metal', new THREE.ConeGeometry(0.13, 0.1, 10), IRON, x, y + 0.18, z);
  bake('light', cyl(0.065, 0.075, 0.24, 10), color, x, y, z);
  bake('metal', cyl(0.09, 0.1, 0.05, 10), IRON, x, y - 0.14, z);
  bake('metal', new THREE.TorusGeometry(0.05, 0.01, 5, 12), IRON, x, y + 0.26, z);
  glow(x, y, z, color, 0.7);
}
const lampSpots = []; // positions des lampadaires, pour éclairer le joueur la nuit
function lampPost(h = 2.8) {
  lampSpots.push(P(0.56, h - 0.45, 0));
  bake('wood', cyl(0.07, 0.1, h), DARK, 0, h / 2, 0);
  bake('wood', cyl(0.04, 0.05, 0.75, 8), DARK, 0.28, h - 0.12, 0, { q: eulerQ(0, 0, Math.PI / 2 + 0.12) });
  bake('snow', ball(0.13, 10, 7), SNOW, 0, h + 0.02, 0);
  lantern(0.56, h - 0.45, 0);
  collide(0, h / 2, 0, 0.08, h / 2, 0.08);
}
function icicles(x, y, z0, z1) {
  for (let z = z0; z < z1; z += between(0.18, 0.5)) {
    const h = between(0.15, 0.6);
    bake('ice', new THREE.ConeGeometry(0.035, h, 6), 0xa9cfe8, x, y - h / 2, z, { q: eulerQ(Math.PI, 0, 0) });
  }
}
function barrel(color = LOG) {
  const shape = [[0.001, 0], [0.24, 0], [0.31, 0.22], [0.33, 0.42], [0.31, 0.62], [0.24, 0.84], [0.22, 0.82], [0.001, 0.8]].map(p => new THREE.Vector2(p[0], p[1]));
  bake('wood', new THREE.LatheGeometry(shape, 16), color, 0, 0, 0);
  for (const y of [0.16, 0.68]) bake('metal', new THREE.TorusGeometry(0.295, 0.018, 6, 20), IRON, 0, y, 0, { q: eulerQ(Math.PI / 2, 0, 0) });
  collide(0, 0.42, 0, 0.25, 0.42, 0.25);
}
function crate(s = 0.36) {
  box('wood', 0, s, 0, s, s, s, PLANK);
  for (const a of [-1, 1]) for (const b of [-1, 1]) {
    box('wood', a * s * 0.92, s, b * s * 0.92, 0.05, s * 1.04, 0.05, DARK, { solid: false });
    box('wood', 0, s + a * s * 0.92, b * s, s, 0.05, 0.025, DARK, { solid: false });
  }
}
function logPile() {
  for (let r = 0; r < 3; r++) for (let i = 0; i < 4 - r; i++)
    bake('wood', cyl(0.17, 0.18, 1.7, 10), rand() > 0.5 ? LOG : 0x7a5133, 0, 0.18 + r * 0.31, (i - (3 - r) / 2) * 0.37, { q: LAY });
  const g = ball(0.8);
  g.scale(1.1, 0.16, 0.45);
  bake('snow', g, SNOW, 0, 0.98, 0, { warp: 0.05 });
  collide(0, 0.45, 0, 0.85, 0.45, 0.5);
}
function snowman() {
  bake('snow', ball(0.58, 20, 14), SNOW, 0, 0.45, 0, { warp: 0.04, freq: 2 });
  bake('snow', ball(0.42, 20, 14), SNOW, 0, 1.2, 0, { warp: 0.03, freq: 2 });
  bake('snow', ball(0.29, 18, 12), SNOW, 0, 1.75, 0, { warp: 0.02, freq: 2 });
  bake('fur', new THREE.ConeGeometry(0.045, 0.3, 8), 0xf07a24, 0, 1.75, -0.4, { q: eulerQ(-Math.PI / 2, 0, 0) });
  for (const [x, y, z] of [[-0.1, 1.83, -0.25], [0.1, 1.83, -0.25], [0, 1.32, -0.39], [0, 1.15, -0.41]]) bake('fur', ball(0.032, 8, 6), 0x15161c, x, y, z);
  bake('fur', new THREE.TorusGeometry(0.27, 0.07, 8, 20), 0xb8322c, 0, 1.52, 0, { q: eulerQ(Math.PI / 2, 0, 0) });
  bake('fur', cyl(0.2, 0.21, 0.34, 18), 0x22242c, 0, 2.14, 0);
  bake('fur', cyl(0.34, 0.34, 0.03, 20), 0x22242c, 0, 1.98, 0);
  for (const s of [-1, 1]) bake('wood', cyl(0.015, 0.03, 0.85, 6), DARK, s * 0.72, 1.4, 0, { q: eulerQ(0, 0, -s * 1.05) });
  collide(0, 0.9, 0, 0.42, 0.9, 0.42);
}
function campfire() {
  for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2; rock(Math.cos(a) * 0.68, 0.08, Math.sin(a) * 0.68, between(0.15, 0.22), 0x6f7480); }
  for (let i = 0; i < 5; i++) { const a = i * 1.26; bake('wood', cyl(0.06, 0.08, 0.95, 8), 0x3b2a20, Math.cos(a) * 0.2, 0.26, Math.sin(a) * 0.2, { q: eulerQ(Math.sin(a) * -0.7, 0, Math.cos(a) * 0.7) }); }
  // Braises : les flammes animées sont dans details.js
  for (let i = 0; i < 9; i++) bake('light', ball(between(0.03, 0.06), 6, 4), i % 2 ? 0xc22a06 : 0xff6a1a, between(-0.28, 0.28), 0.12, between(-0.28, 0.28));
  lampSpots.push(Object.assign(P(0, 0.95, 0), { fire: true }));
  glow(0, 0.6, 0, 0xff7a24, 1);
  glow(0, 0.4, 0, 0xffb050, 0.7);
  for (let i = 0; i < 3; i++) withFrame(0, 0, 0, i * 2.1 + 0.4, () => {
    bake('wood', cyl(0.21, 0.23, 1.5), LOG, 1.9, 0.2, 0, { q: eulerQ(Math.PI / 2, 0, 0) });
    collide(1.9, 0.2, 0, 0.2, 0.2, 0.75);
  });
}
function tent(color = 0xb5643c) {
  const outline = points => new THREE.Shape(points.map(p => new THREE.Vector2(p[0], p[1])));
  bake('fur', new THREE.ExtrudeGeometry(outline([[-1.4, 0], [1.4, 0], [0.08, 1.9], [-0.08, 1.9]]), { depth: 2.8, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 2 }), color, 0, 0, -1.4, { warp: 0.06, freq: 1.5 });
  bake('fur', new THREE.ShapeGeometry(outline([[-0.5, 0], [0.5, 0], [0, 1.45]])), 0x1d1712, 0, 0, -1.53, { q: eulerQ(0, Math.PI, 0) });
  for (const s of [-1, 1]) {
    bake('snow', new THREE.BoxGeometry(0.9, 0.09, 2.7, 5, 1, 8), SNOW, s * 0.48, 1.36, 0, { q: eulerQ(0, 0, -s * 0.96), warp: 0.05 });
    collide(s * 0.72, 0.9, 0, 0.12, 1.1, 1.4, eulerQ(0, 0, s * 0.61));
  }
}
function sled() {
  for (let i = 0; i < 4; i++) box('wood', (i - 1.5) * 0.17, 0.34, 0, 0.075, 0.025, 0.75, 0xa8442e, { solid: false });
  for (const s of [-1, 1]) {
    box('metal', s * 0.3, 0.05, 0, 0.02, 0.025, 0.75, IRON, { solid: false });
    bake('metal', new THREE.TorusGeometry(0.17, 0.02, 6, 12, Math.PI / 1.5), IRON, s * 0.3, 0.2, -0.75, { q: eulerQ(0, Math.PI / 2, 0) });
    for (const z of [-0.45, 0.45]) box('wood', s * 0.3, 0.19, z, 0.03, 0.13, 0.03, DARK, { solid: false });
  }
  collide(0, 0.2, 0, 0.34, 0.18, 0.75);
}
function fence(length) {
  const n = Math.max(1, Math.round(length / 1.8));
  for (let i = 0; i <= n; i++) {
    const x = (i / n - 0.5) * length;
    bake('wood', cyl(0.06, 0.075, 1.1, 8), DARK, x, 0.5, 0, { q: eulerQ(between(-0.06, 0.06), 0, between(-0.06, 0.06)) });
    bake('snow', ball(0.09, 8, 6), SNOW, x, 1.06, 0);
  }
  for (const y of [0.45, 0.82]) bake('wood', cyl(0.04, 0.045, length, 8), LOG, 0, y, 0, { q: eulerQ(0, 0, Math.PI / 2 + between(-0.015, 0.015)) });
  collide(0, 0.5, 0, length / 2, 0.5, 0.06);
}
function bush() {
  for (let i = 0; i < 4; i++) bake('fur', ball(between(0.25, 0.45), 12, 8), 0x3d5c46, between(-0.4, 0.4), 0.2, between(-0.4, 0.4), { warp: 0.12, freq: 3, snowcap: true });
}
function deadTree(h = 4) {
  const limb = (p, len, r, tilt, turn, depth) => {
    const q = eulerQ(0, turn, 0).multiply(eulerQ(0, 0, tilt)), up = new THREE.Vector3(0, len, 0).applyQuaternion(q), at = t => p.clone().addScaledVector(up, t), mid = at(0.5);
    bake('wood', cyl(r * 0.6, r, len, 7), 0x6a5a50, mid.x, mid.y, mid.z, { q });
    if (depth) for (let i = 0; i < 3; i++) limb(at(0.6 + i * 0.18), len * 0.52, r * 0.5, tilt + between(0.4, 0.9), turn + i * 2.1 + rand(), depth - 1);
  };
  limb(new THREE.Vector3(0, -0.1, 0), h * 0.6, h * 0.045, 0.06, rand() * 6, 2);
  collide(0, h * 0.3, 0, h * 0.04, h * 0.3, h * 0.04);
}
function boulder(r, color = 0x7d8596) {
  rock(0, r * 0.25, 0, r, color, true);
  rock(r * 0.95, r * 0.05, r * 0.4, r * 0.45, color, true);
}
function watchtower() {
  for (const x of [-1, 1]) for (const z of [-1, 1]) {
    bake('wood', cyl(0.11, 0.14, 5.4), LOG, x * 1.15, 2.6, z * 1.15, { q: eulerQ(z * 0.05, 0, -x * 0.05) });
    collide(x * 1.15, 2.6, z * 1.15, 0.12, 2.6, 0.12);
    bake('wood', cyl(0.06, 0.06, 2.4, 8), LOG, x * 1.05, 5.9, z * 1.05);
  }
  box('wood', 0, 4.6, 0, 1.7, 0.08, 1.7, PLANK);
  for (const s of [-1, 1]) {
    box('wood', s * 1.6, 5.35, 0, 0.05, 0.06, 1.6, DARK);
    bake('wood', cyl(0.05, 0.05, 3.2, 8), DARK, 0, 2.3, s * 1.2, { q: eulerQ(0, 0, 0.75) });
  }
  box('wood', 0, 5.35, 1.6, 1.6, 0.06, 0.05, DARK);
  for (let i = 0; i < 9; i++) box('wood', 0, 0.4 + i * 0.5, -1.8, 0.38, 0.045, 0.06, PLANK);
  for (const s of [-1, 1]) box('wood', s * 0.42, 2.35, -1.8, 0.05, 2.35, 0.05, DARK, { solid: false });
  bake('wood', new THREE.ConeGeometry(2.5, 1.3, 4), DARK, 0, 7.6, 0, { q: eulerQ(0, Math.PI / 4, 0) });
  bake('snow', new THREE.ConeGeometry(2.5, 1.25, 4, 6), SNOW, 0, 7.75, 0, { q: eulerQ(0, Math.PI / 4, 0), warp: 0.05 });
  lantern(0, 6.6, 0);
}
function wagon(color, fill) {
  box('metal', 0, 0.72, 0, 0.62, 0.36, 0.95, color);
  box('metal', 0, 1.1, 0, 0.7, 0.05, 1.03, IRON, { solid: false });
  for (const x of [-0.5, 0.5]) for (const z of [-0.6, 0.6]) bake('metal', cyl(0.19, 0.19, 0.08, 16), 0x4d525c, x, 0.27, z, { q: LAY });
  if (fill) fill(0, 1.05, 0);
}
function signpost(labels) {
  bake('wood', cyl(0.08, 0.1, 2.9), DARK, 0, 1.4, 0);
  collide(0, 1.4, 0, 0.09, 1.4, 0.09);
  labels.forEach(([text, angle], i) => {
    const y = 2.65 - i * 0.42, x = Math.cos(angle) * 0.62, z = -Math.sin(angle) * 0.62;
    box('wood', x, y, z, 0.72, 0.17, 0.03, PLANK, { q: eulerQ(0, angle, 0), solid: false });
    for (const s of [0, Math.PI]) sign(text, x + Math.sin(angle + s) * 0.045, y, z + Math.cos(angle + s) * 0.045, 1.3, 0.28, { ry: angle + s, size: 120 });
  });
}
// Câble ou guirlande qui pend entre deux points
function cord(a, b, { sag = 0.4, r = 0.012, color = 0x1c1713, bulbs = 0, colors = [0xffc872] } = {}) {
  const mid = a.clone().add(b).multiplyScalar(0.5), at = t => { const p = a.clone().lerp(b, t).sub(mid); p.y -= sag * 4 * t * (1 - t); return p; };
  bake('fur', new THREE.TubeGeometry(new THREE.CatmullRomCurve3([0, 0.2, 0.4, 0.6, 0.8, 1].map(at)), 12, r, 5), color, mid.x, mid.y, mid.z);
  for (let i = 0; i < bulbs; i++) {
    const p = at((i + 0.5) / bulbs).add(mid), tint = colors[i % colors.length];
    bake('metal', cyl(0.014, 0.018, 0.05, 6), IRON, p.x, p.y - 0.035, p.z);
    bake('light', ball(0.036, 8, 6), tint, p.x, p.y - 0.085, p.z);
    if (i % 2 === 0) glow(p.x, p.y - 0.085, p.z, tint, 0.16);
  }
}
function rope() {
  for (let i = 0; i < 4; i++) bake('fur', new THREE.TorusGeometry(0.17 - (i % 2) * 0.02, 0.024, 6, 18), 0xb59a6a, 0.01 * i, 0.03 + i * 0.042, 0, { q: eulerQ(Math.PI / 2 + between(-0.06, 0.06), 0, 0) });
  bake('fur', new THREE.CapsuleGeometry(0.022, 0.3, 3, 6), 0xb59a6a, 0.24, 0.025, 0.06, { q: eulerQ(Math.PI / 2, 0, 0.7) });
}
function bucket() {
  const shape = [[0.001, 0.015], [0.11, 0.015], [0.15, 0.28], [0.158, 0.285], [0.158, 0.27], [0.12, 0]].map(p => new THREE.Vector2(p[0], p[1]));
  bake('metal', new THREE.LatheGeometry(shape, 18), IRON, 0, 0, 0);
  bake('metal', new THREE.TorusGeometry(0.152, 0.007, 5, 16, Math.PI), 0x4d525c, 0, 0.27, 0, { q: eulerQ(0.9, 0, 0) });
}
function bedroll(color = 0x7a3b32) {
  bake('fur', new THREE.CapsuleGeometry(0.15, 0.62, 5, 14), color, 0, 0.15, 0, { q: LAY });
  for (const s of [-0.22, 0.22]) bake('fur', new THREE.TorusGeometry(0.153, 0.014, 5, 16), DARK, s, 0.15, 0, { q: eulerQ(0, Math.PI / 2, 0) });
}
function mushrooms(color) {
  for (let i = 0; i < 4; i++) {
    const h = between(0.15, 0.5), x = between(-0.35, 0.35), z = between(-0.35, 0.35), cap = new THREE.SphereGeometry(h * 0.55, 14, 7, 0, Math.PI * 2, 0, Math.PI / 2);
    cap.scale(1, 0.65, 1);
    bake('fur', cyl(h * 0.1, h * 0.16, h, 8), 0xd8cdb8, x, h / 2, z);
    bake('crystal', cap, color, x, h * 0.92, z);
  }
  glow(0, 0.35, 0, color, 0.35);
}
function toolRack() {
  box('wood', 0, 0.95, 0, 0.85, 0.05, 0.06, PLANK);
  for (const s of [-1, 1]) box('wood', s * 0.8, 0.55, 0, 0.05, 0.55, 0.08, DARK);
  for (let i = 0; i < 3; i++) {
    const x = (i - 1) * 0.45;
    bake('wood', cyl(0.022, 0.026, 1.15, 8), LOG, x, 0.6, -0.12, { q: eulerQ(0.14, 0, 0) });
    if (i === 1) box('metal', x, 0.16, -0.2, 0.12, 0.15, 0.02, IRON, { solid: false });
    else bake('metal', new THREE.TorusGeometry(0.32, 0.03, 6, 14, 1.8), IRON, x, 0.86, -0.06, { q: eulerQ(0, 0, 0.67) });
  }
}

export { lampSpots, cyl, ball, LAY, lantern, lampPost, icicles, barrel, crate, logPile, snowman, campfire, tent, sled, fence, bush, deadTree, boulder, watchtower, wagon, signpost, mushrooms, toolRack, cord, rope, bucket, bedroll };
