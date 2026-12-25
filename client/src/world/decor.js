// MINEAGO : assemble la vallée : village, hameaux, comptoirs, ponts, gares, téléphériques, entrées des mines et bord de la carte.
import * as THREE from 'three';
import { V3, scene } from '../core/engine.js';
import { Q } from '../core/quality.js';
import { MINES, FRAMES } from '../../../shared/mines.js';
import { X, Z, BOUNDS, HOUSES, SHOPS, BRIDGES, roads, rail, railLength, stops, cables, railPoint, heightAt, zones, waterNear, roadDistance, railDistance } from '../../../shared/valley.js';
import { rand, between, setSeed, inZone, bake, box, collide, pine, withFrame, buildZones, signs, themed, glow, sign } from './builder.js';
import { lodge } from './lodge.js';
import { staffRoom } from './staffroom.js';
import { lampPost, barrel, crate, logPile, snowman, campfire, tent, sled, fence, boulder, watchtower, signpost, cyl, cord, rope, bucket, bedroll, deadTree, lampSpots } from './props.js';
import { HOUSE, shop, windmill, sails, chapel, barn, sawmill, stationPlatform, cableStation, pylon, bridge, pumpkin, grave } from './buildings.js';
import { portals } from './portals.js';
import { CAMP, FIRE, MILL, CHAPEL, BARN, SAWMILL, TOWERS, room, slopeOf } from './spots.js';
import { MATERIALS } from './materials.js';

const PLANK = 0xa87848, DARK = 0x5e4029, IRON = 0x767c88;
// Pose un objet sur le sol, à la bonne hauteur
const put = (x, z, a, fn) => withFrame(x, heightAt(x, z), z, a, fn);
const at = (s, fn) => put(s.x, s.z, s.a, fn);
const heading = (x, z, px, pz) => Math.atan2(-(pz - z), px - x); // direction d'une flèche de panneau

/* ---------- Village et hameaux ---------- */
function village() {
  HOUSES.forEach((h, i) => { setSeed(300 + i * 17); at(h, HOUSE[h.kind]); });
  SHOPS.forEach((s, i) => { setSeed(900 + i); at(s, () => shop(s.name)); });
  at(MILL, windmill); at(CHAPEL, chapel); at(BARN, barn); at(SAWMILL, sawmill);
  for (const t of TOWERS) at(t, watchtower);
  // Autour du chalet
  put(-11.8, 7, Math.PI / 2, logPile); put(-11.8, 10, Math.PI / 2, logPile); put(11.7, 14.5, Math.PI / 2, logPile);
  put(4.5, -9.5, 0.3, () => { barrel(); withFrame(0.8, 0, 0.1, 0.3, () => crate(0.32)); });
  // Campement
  put(CAMP.x, CAMP.z, 0, campfire);
  put(CAMP.x - 4.3, CAMP.z + 1.5, -1.35, () => tent(0xb5643c));
  put(CAMP.x + 1, CAMP.z + 4.6, 0.2, () => tent(0x4f7f8c));
  put(CAMP.x + 3.6, CAMP.z + 2.2, 0.8, () => { barrel(); withFrame(0.8, 0, 0.1, 0.3, () => crate(0.32)); });
  put(CAMP.x + 2.7, CAMP.z + 1.2, 0.5, rope); put(CAMP.x - 1.5, CAMP.z - 1.6, 0, bucket); put(CAMP.x - 2.5, CAMP.z + 2.3, -1.2, () => bedroll());
  // Guirlande de lampions sur la place
  const pole = [[-9, -5], [-3, -14], [7, -14], [12, -5]], tip = ([x, z]) => new V3(x, heightAt(x, z) + 3.7, z);
  for (const [x, z] of pole) put(x, z, 0, () => { bake('wood', cyl(0.07, 0.1, 3.9), DARK, 0, 1.9, 0); collide(0, 1.9, 0, 0.08, 1.9, 0.08); });
  pole.forEach((p, k) => cord(tip(p), tip(pole[(k + 1) % 4]), { sag: 0.7, bulbs: 12, colors: [0xffc872, 0xffb050] }));
}
/* ---------- Routes : lampadaires, clôtures, panneaux ---------- */
const mineLabel = (i, x, z) => [MINES[i].name, heading(x, z, FRAMES[i].x, FRAMES[i].z)];
function roadside() {
  setSeed(4100);
  const lamps = [];
  for (const r of roads) for (let k = 5, s = 1; k < r.points.length - 3; k += 13, s = -s) {
    const p = r.points[k], q = r.points[k + 1], l = Math.hypot(q[0] - p[0], q[2] - p[2]) || 1, nx = -(q[2] - p[2]) / l * s, nz = (q[0] - p[0]) / l * s, x = p[0] + nx * (r.half + 0.9), z = p[2] + nz * (r.half + 0.9);
    if ((waterNear(x, z)?.d ?? 9) < 1 || railDistance(x, z) < 1.2 || roadDistance(x, z) < 0.5 || lamps.some(o => Math.hypot(o[0] - x, o[1] - z) < 13) || Math.abs(x) < 11 && Math.abs(z - 10) < 11) continue;
    lamps.push([x, z]);
    put(x, z, Math.atan2(nz, -nx), () => lampPost());
    // Clôture de l'autre côté, dans les prés
    const fx = p[0] - nx * (r.half + 2.1), fz = p[2] - nz * (r.half + 2.1);
    if (k % 2 && zones(fx, fz).forest < 6 && room(fx, fz) > 1.6 && slopeOf(fx, fz) < 0.12) for (const e of [-1, 0, 1]) { const tx = (q[0] - p[0]) / l, tz = (q[2] - p[2]) / l, cx = fx + tx * e * 5.5, cz = fz + tz * e * 5.5; if (room(cx, cz) > 0.8 && slopeOf(cx, cz) < 0.14) put(cx, cz, Math.atan2(-tz, tx), () => fence(5.4)); }
  }
  // Panneaux aux carrefours : pixels du croquis, mines indiquées, puis lieux
  const near = [['CHALET', 0, 8], ...SHOPS.map(s => [s.name.replace('Comptoir ', 'COMPTOIR ').toUpperCase(), s.x, s.z]), ...stops.map(s => ['GARE ' + s.name.toUpperCase(), rail[s.k][0], rail[s.k][2]])];
  for (const [px, py, mines] of [[826, 478, [0, 1, 2, 3]], [648, 484, [1, 4]], [608, 668, [4, 5, 2]], [730, 940, [2, 5]], [944, 874, [3, 6]], [1056, 1276, [6, 5]], [742, 1346, [5, 6]], [1004, 1492, [6, 3]]]) {
    const x = X(px), z = Z(py), close = near.map(o => [o[0], heading(x, z, o[1], o[2]), Math.hypot(o[1] - x, o[2] - z)]).filter(o => o[2] > 12).sort((a, b) => a[2] - b[2]).slice(0, 5 - mines.length);
    put(x, z, 0, () => signpost([...mines.map(i => mineLabel(i, x, z)), ...close.map(o => [o[0], o[1]])]));
  }
  // Rochers à escalader et arbres morts dans les prés
  let placed = 0;
  for (let k = 0; k < 900 && placed < 70; k++) {
    const x = between(BOUNDS.x0 + 6, BOUNDS.x1 - 6), z = between(BOUNDS.z0 + 6, BOUNDS.z1 - 6), q = zones(x, z), big = q.relief > 0 ? between(1.6, 3.6) : between(0.5, 1.8);
    if (room(x, z) < big + 0.8 || slopeOf(x, z) > 1) continue;
    put(x, z, rand() * 6, () => rand() < 0.86 ? boulder(big) : deadTree(between(3.5, 6)));
    placed++;
  }
}
/* ---------- Fin de la carte ---------- */
function border() {
  const post = (x, z, a) => {
    if ((waterNear(x, z)?.d ?? 9) < 0.6) return;
    put(x, z, a, () => {
      for (const s of [-1, 1]) bake('wood', cyl(0.07, 0.09, 1.3), DARK, s * 1.35, 0.6, 0);
      for (let k = 0; k < 6; k++) box('wood', -1.25 + k * 0.5, 0.95, 0, 0.25, 0.13, 0.04, k % 2 ? 0xd8d4cc : 0xb8322c, { solid: false });
      box('wood', 0, 0.45, 0, 1.45, 0.06, 0.03, 0xb8322c, { solid: false });
    });
  };
  for (const [z, a] of [[BOUNDS.z0 + 0.6, 0], [BOUNDS.z1 - 0.6, 0]]) for (let x = BOUNDS.x0 + 4; x < BOUNDS.x1; x += 4) if (zones(x, z).forest < 14) post(x, z, a);
  for (const [x, z, a] of [[BOUNDS.x0 + 0.6, 0, Math.PI / 2], [BOUNDS.x1 - 0.6, 0, Math.PI / 2]]) for (let e = BOUNDS.z0 + 10; e < BOUNDS.z1; e += 26) if (slopeOf(x, e) < 1.1) post(x, z + e, a);
  for (const r of roads) for (const [p, s] of [[r.points[0], 1], [r.points[r.points.length - 1], -1]]) {
    const z = Math.abs(p[2] - BOUNDS.z0) < 45 ? BOUNDS.z0 + 1.4 : Math.abs(p[2] - BOUNDS.z1) < 55 ? BOUNDS.z1 - 1.4 : null;
    if (z === null) continue;
    const q = r.points.reduce((m, o) => Math.abs(o[2] - z) < Math.abs(m[2] - z) ? o : m);
    put(q[0], z, z > 0 ? 0 : Math.PI, () => sign('FIN DE LA VALLÉE', 0, 1.75, -0.1, 3.2, 0.6, { ry: Math.PI, size: 96, bg: '#4a1512', fg: '#ffffff' }));
  }
}
/* ---------- Transports ---------- */
const span = { x: 0, y: 0, z: 0 }, wires = [];
const cablePoint = (c, k, side) => { const [p, q] = c.ends, m = (a, b) => a + (b - a) * k; return new V3(m(p[0], q[0]) + Math.cos(c.a) * side, m(p[1], q[1]) + 0.45 + c.rise * Math.sin(Math.PI * k) ** 0.8 + 3.35, m(p[2], q[2]) - Math.sin(c.a) * side); };
function transports() {
  for (const b of BRIDGES) bridge(b);
  for (const s of stops) {
    const { x, y, z, a } = s.platform;
    withFrame(x, y, z, a, () => stationPlatform(s.name));
    lampSpots.push(new V3(x, y + 2.9, z));
  }
  for (const c of cables) {
    c.ends.forEach((e, k) => withFrame(e[0], e[1], e[2], c.a + (k ? Math.PI : 0), () => cableStation(c.name)));
    for (const k of [0.25, 0.5, 0.75]) { const p = cablePoint(c, k, 0), ground = heightAt(p.x, p.z); if (railDistance(p.x, p.z) > 1.5 && roadDistance(p.x, p.z) > 1 && (waterNear(p.x, p.z)?.d ?? 9) > 1) withFrame(p.x, ground, p.z, c.a, () => pylon(p.y - ground - 0.15)); }
    for (const side of [-2, 2]) wires.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 41 }, (_, k) => cablePoint(c, k / 40, side))), 60, 0.035, 5));
  }
}
// Voie ferrée : traverses instanciées et rails, par tronçons
function track() {
  const tie = new THREE.BoxGeometry(2.3, 0.12, 0.26), m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), one = new V3(1, 1, 1), pos = new V3(), LONG = 62, wood = new THREE.MeshLambertMaterial({ color: 0x4b382a }), steel = MATERIALS.metal.material, profile = [[-0.045, 0], [-0.045, 0.13], [0.045, 0.13], [0.045, 0]];
  for (let s0 = 0; s0 < railLength; s0 += LONG) {
    const long = Math.min(LONG, railLength - s0), n = Math.round(long / 0.72), ties = new THREE.InstancedMesh(tie, wood, n), position = [], color = [], index = [];
    for (let k = 0; k < n; k++) { railPoint(s0 + k * long / n, span); ties.setMatrixAt(k, m4.compose(pos.set(span.x, span.y - 0.13, span.z), q4.setFromEuler(new THREE.Euler(span.slope, span.a, 0, 'YXZ')), one)); }
    ties.computeBoundingSphere(); ties.receiveShadow = true;
    scene.add(ties);
    const rows = Math.round(long / 1.5);
    for (const side of [-0.72, 0.72]) for (let k = 0; k <= rows; k++) {
      railPoint(s0 + k * long / rows, span);
      const b = position.length / 3;
      for (const [x, y] of profile) { position.push(span.x + Math.cos(span.a) * (side + x), span.y - 0.07 + y, span.z - Math.sin(span.a) * (side + x)); color.push(0.42, 0.44, 0.5); }
      if (k < rows) for (let e = 0; e < 3; e++) index.push(b + e, b + e + 4, b + e + 1, b + e + 1, b + e + 4, b + e + 5);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(position.length / 3 * 2), 2));
    g.setIndex(index); g.computeVertexNormals();
    const rails = new THREE.Mesh(g, steel);
    rails.receiveShadow = true;
    scene.add(rails);
  }
  for (const g of wires) scene.add(new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: 0x1d2024 })));
}

/* ---------- Décors de saison ---------- */
const porch = (h, fn, x = 1.5, z = -4.3) => { const c = Math.cos(h.a), s = Math.sin(h.a); put(h.x + x * c + z * s, h.z - x * s + z * c, h.a + between(-0.4, 0.4), fn); };
function seasons() {
  setSeed(7700);
  const spots = [...HOUSES, ...SHOPS], top = (x, z) => new V3(x, heightAt(x, z) + 3.6, z);
  themed('noel', () => {
    put(1.5, -8.6, 0, () => { pine(0, 0, 8.5, { lights: true, y: -0.2 }); bake('light', new THREE.OctahedronGeometry(0.34), 0xffe27a, 0, 8.5, 0); glow(0, 8.5, 0, 0xffd860, 1); });
    put(-5, -4.6, 0.4, snowman); put(5.4, -5.4, -0.5, snowman); put(7.4, -3, 0.6, sled); put(-12.6, 14, 1.2, sled);
    spots.forEach((h, i) => { if (i % 3 === 0) porch(h, snowman, 2.4, -5); else if (i % 3 === 1) porch(h, sled, 2.2, -5); else porch(h, () => pine(0, 0, 2.6, { lights: true, solid: false, y: -0.1 }), 2.5, -4.8); });
    for (const [a, b] of [[[-9, -5], [7, -14]], [[-3, -14], [12, -5]]]) cord(top(...a), top(...b), { sag: 0.9, bulbs: 22, colors: [0xff4a3d, 0xffc53d, 0x4fd08a, 0x58a8ff] });
  });
  themed('halloween', () => {
    for (const [x, z, s] of [[-3.6, 0.4, 0.42], [3.6, 0.4, 0.36], [4.3, 0.1, 0.24], [-4.4, 0, 0.27], [-24.3, -15.6, 0.34], [-17.7, -15.6, 0.34]]) put(x, z, between(-0.4, 0.4), () => pumpkin(s));
    spots.forEach((h, i) => { porch(h, () => { pumpkin(between(0.24, 0.42)); if (i % 2) withFrame(0.62, 0, 0.15, -0.4, () => pumpkin(0.2)); }, 1.6, -3.9); });
    for (let k = 0; k < 9; k++) { const c = Math.cos(CHAPEL.a), s = Math.sin(CHAPEL.a), x = 5 + (k % 3) * 1.7, z = -2 + Math.floor(k / 3) * 2.6; put(CHAPEL.x + x * c + z * s, CHAPEL.z - x * s + z * c, CHAPEL.a + between(-0.15, 0.15), grave); }
    for (const [x, z] of [[-13.5, -20], [15, -20], [-14, 28]]) put(x, z, rand() * 6, () => deadTree(5));
    for (const [a, b] of [[[-9, -5], [7, -14]], [[-3, -14], [12, -5]]]) cord(top(...a), top(...b), { sag: 0.9, bulbs: 16, colors: [0xff8a1a, 0x9a4aff] });
  });
}

// Modèles réutilisés par les portes et les boutons
inZone('door', () => {
  for (let i = 0; i < 5; i++) box('wood', -1.6 + i * 0.8, 0, 0, 0.385, 1.68, 0.09, i % 2 ? PLANK : 0x9a6a42, { solid: false });
  for (const y of [-1.1, 0.95]) {
    box('metal', 0, y, 0, 1.99, 0.12, 0.13, IRON, { solid: false });
    for (let i = 0; i < 5; i++) for (const z of [-0.14, 0.14]) bake('metal', new THREE.SphereGeometry(0.045, 8, 6), 0xb0b6c2, -1.6 + i * 0.8, y, z);
  }
});
inZone('button', () => {
  bake('metal', cyl(0.1, 0.17, 0.8, 14), 0x8a7a4a, 0, 0.4, 0);
  bake('metal', cyl(0.17, 0.17, 0.05, 18), IRON, 0, 0.81, 0);
});
inZone('sails', sails);
inZone('lodge', lodge);
inZone('staff', staffRoom);
portals(); village(); roadside(); border(); transports(); track(); seasons();
const groups = buildZones(), tiles = [];
for (const [name, group] of Object.entries(groups)) {
  if (name === 'door' || name === 'button') continue;
  scene.add(group);
  // Rayon de chaque tuile, pour ne dessiner que ce qui est assez proche
  if (name !== 'sails') { const b = new THREE.Box3().setFromObject(group).getBoundingSphere(new THREE.Sphere()); tiles.push({ group, x: b.center.x, z: b.center.z, r: b.radius, theme: name.includes('~'), on: true }); }
}
{ const c = Math.cos(MILL.a), s = Math.sin(MILL.a); groups.sails.position.set(MILL.x - 3.05 * s, heightAt(MILL.x, MILL.z) + 5.6, MILL.z - 3.05 * c); }
const turn = new THREE.Quaternion(), yaw = new THREE.Quaternion().setFromAxisAngle(new V3(0, 1, 0), MILL.a), FORWARD = new V3(0, 0, 1), REACH = Q.pick(170, 300, 420);
let time = 0, ticks = 0;
function updateDecor(dt, p, deep) {
  time += dt;
  groups.sails.quaternion.copy(yaw).multiply(turn.setFromAxisAngle(FORWARD, time * 0.45));
  if (ticks++ % 15) return;
  for (const s of signs) s.visible = deep < 0.97 && Math.hypot(s.position.x - p.x, s.position.z - p.z) < 60 + s.geometry.parameters.width * 14;
  for (const t of tiles) { const near = deep < 0.97 && Math.hypot(t.x - p.x, t.z - p.z) < t.r + REACH; t.group.visible = near && t.shown !== false; }
}
const hideTheme = (group, off) => { const t = tiles.find(o => o.group === group); if (t) t.shown = !off; group.visible = !off; };

export { groups, FIRE, updateDecor, hideTheme };
