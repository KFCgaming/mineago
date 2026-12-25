// MINEAGO : aménagement des sept mines. Le creusement se fait hors de l'image, le décor par petites étapes.
import * as THREE from 'three';
import { V3, scene } from '../core/engine.js';
import { Q } from '../core/quality.js';
import { prepare } from '../core/post.js';
import { MINES, FRAMES, toWorld } from '../../../shared/mines.js';
import { layouts, caveFloor, caveAir, trackDistance, getTrack, getNodes, getPlanner } from '../../../shared/caves.js';
import { caves, groundMesh } from './terrain.js';
import { lightAt } from './carve.js';
import { makePools } from './water.js';
import { withFrame, withLight, setSeed, inZone, rand, between, bake, box, rock, collide, crystalCluster, sign, buildZones, eulerQ } from './builder.js';
import { cyl, lantern, barrel, crate, mushrooms, toolRack, cord, rope, bucket, bedroll } from './props.js';
import { rubbleSteps, makeMist } from './cavelife.js';
import { STYLE } from './portals.js';
import { addNodes } from '../game/mining.js';

const PLANK = 0xa87848, DARK = 0x5e4029, IRON = 0x767c88, VIEW = 82;
const groups = MINES.map(() => null), lanterns = MINES.map(() => []);

/* ---------- Plan d'aménagement : où vont les lampes, campements, étais... ---------- */
function planCave(i) {
  setSeed(1000 + i * 77);
  const L = layouts[i], mine = MINES[i], p = getPlanner(i), { points, length } = getTrack(i), lights = [], color = k => mine.colors[k % mine.colors.length];
  const air = (x, y, z) => caveAir(i, x, y, z), floor = (x, z) => caveFloor(i, x, z);
  const light = (x, y, z, c, power, range) => { const [wx, wz] = toWorld(FRAMES[i], x, z), k = new THREE.Color(c).multiplyScalar(power); lights.push([wx, y + FRAMES[i].y, wz, k.r, k.g, k.b, range]); };
  const lamp = (x, y, z) => { const [wx, wz] = toWorld(FRAMES[i], x, z); light(x, y, z, new THREE.Color(STYLE[i].lamp).lerp(new THREE.Color(0xff9a48), 0.35), 0.95, 11); lanterns[i].push(new V3(wx, y + FRAMES[i].y, wz)); };
  const side = k => { const a = points[Math.max(0, k - 2)], b = points[Math.min(points.length - 1, k + 2)], l = Math.hypot(b[0] - a[0], b[2] - a[2]); return { x: points[k][0], y: points[k][1], z: points[k][2], nx: -(b[2] - a[2]) / l, nz: (b[0] - a[0]) / l, a: Math.atan2(-(b[0] - a[0]), -(b[2] - a[2])) }; };

  // Lampes sur poteau : au bord de la voie, tous les 30 m environ, d'un côté puis de l'autre
  const posts = [], frames = [];
  for (let k = 14, s = 1; k < points.length - 4; k += 58, s = -s) {
    const q = side(k), x = q.x + q.nx * s * 1.75, z = q.z + q.nz * s * 1.75, y = floor(x, z);
    if (air(x, y + 2.4, z) < 0.35 || Math.abs(y - q.y) > 0.8) continue;
    posts.push({ x, y, z, a: Math.atan2(q.nz * s, -q.nx * s) });
    p.taken.push([x, z, 0.5]);
    lamp(x - q.nx * s * 0.42, y + 2.2, z - q.nz * s * 0.42);
  }
  // Étais : seulement là où la galerie est étroite
  for (const z of [-8, -11.5, -15]) frames.push({ x: 0, y: floor(0, z), z, a: 0, w: 1.8, h: 2.75, lamp: z === -11.5 });
  lamp(0, 2.4, -11.5);
  for (let k = 6; k < points.length - 6; k += 9) {
    const q = side(k), wide = s => { let d = 1; while (d < 4 && air(q.x + q.nx * s * d, q.y + 1.2, q.z + q.nz * s * d) > 0.1) d += 0.25; return d; };
    let top = 2; while (top < 5 && air(q.x, q.y + top, q.z) > 0.1) top += 0.2;
    if (wide(1) < 3 && wide(-1) < 3 && top < 4.6 && q.z < -17) frames.push({ ...q, w: 1.55, h: Math.min(3, top - 0.15) });
  }
  // Campements adossés à une paroi, dans une salle sur deux
  const camps = [], scaffolds = [], shrooms = [], spikes = [], stones = [], giants = [];
  L.rooms.forEach((r, k) => {
    if (k % 2 === 0) { const q = p.wall(k, { gap: 1.9, clear: 1.5, slope: 0.35 }); if (q) { camps.push(q); lamp(q.x - Math.sin(q.a) * 0.55, q.y + 0.95, q.z - Math.cos(q.a) * 0.55); } }
    else if (r.h >= 8) { const q = p.wall(k, { gap: 1.7, clear: 1.6, slope: 0.4 }); if (q && air(q.x, q.y + 4.4, q.z) > 0.4) scaffolds.push(q); }
    for (let n = 0; n < 2; n++) { const q = p.wall(k, { gap: 0.5, clear: 0.6 }); if (q) { shrooms.push(q); light(q.x, q.y + 0.5, q.z, color(1), 0.4, 6); } }
    for (let n = 0; n < Math.min(12, r.rx * r.rz / 28); n++) { const q = p.spot(k, { t0: 0.35, t1: 1, gap: 0.45, clear: 0.5, slope: 0.9 }); if (q) spikes.push(q); }
    for (let n = 0; n < 4; n++) { const q = p.wall(k, { gap: 0.7, clear: 0.6, slope: 1.2 }); if (q) stones.push({ ...q, r: between(0.35, 1) }); }
  });
  // Champignons sur les rives, cristal géant au milieu de l'eau, lueur de la lave
  for (const q of L.pools) {
    if (q.lava) { for (let n = 0; n < 7; n++) light(q.x + Math.cos(n * 0.9) * q.r * (n ? 0.8 : 0), q.y + 1.3, q.z + Math.sin(n * 0.9) * q.r * (n ? 0.8 : 0), 0xff4a12, q.r > 8 ? 1 : 0.8, 5 + q.r); continue; }
    for (let n = 0; n < 5; n++) {
      const a = rand() * 6.3, d = q.r + 1.9, x = q.x + Math.cos(a) * d, z = q.z + Math.sin(a) * d, y = floor(x, z);
      if (trackDistance(i, x, z) > 1.8 && air(x, y + 0.8, z) > 0.3) shrooms.push({ x, y, z, a });
    }
    if (q.r > 5 && trackDistance(i, q.x, q.z) > 3.5) { giants.push({ x: q.x, y: q.y - q.depth, z: q.z, size: q.depth + 2.2 }); light(q.x, q.y + 1.8, q.z, color(0), 1, 15); }
  }
  for (const n of getNodes(i)) if (n.size === 2) { const k = new THREE.Color(n.color).multiplyScalar(0.45); lights.push([n.x, n.y + 1, n.z, k.r, k.g, k.b, 6]); }
  return { points, length, lights, posts, frames, camps, scaffolds, shrooms, spikes, stones, giants, color, side };
}

/* ---------- Décor : une liste de petites étapes ---------- */
function decorSteps(i, plan) {
  const mine = MINES[i], st = STYLE[i], { points, color } = plan, steps = [];
  const each = (list, size, fn) => { for (let k = 0; k < list.length; k += size) steps.push(() => list.slice(k, k + size).forEach(fn)); };
  const at = (q, fn) => withFrame(q.x, q.y, q.z, q.a || 0, fn);
  const ceiling = (x, y, z) => { let h = 1; while (h < 40 && caveAir(i, x, y + h, z) > 0.05) h += 0.4; return h; };

  // Voie ferrée : traverses, puis rails
  const tie = new THREE.BoxGeometry(1.5, 0.09, 0.24), ties = points.map((_, k) => k).filter(k => k % 2 === 0);
  each(ties, 30, k => { const q = plan.side(k); withFrame(q.x, q.y + 0.03, q.z, q.a, () => bake('wood', tie, DARK, 0, 0, 0)); });
  each(ties.slice(0, -1), 24, k => {
    const a = plan.side(k), b = plan.side(Math.min(points.length - 1, k + 2));
    for (const s of [-0.48, 0.48]) {
      const p = new V3(a.x + a.nx * s, a.y + 0.13, a.z + a.nz * s), d = new V3(b.x + b.nx * s, b.y + 0.13, b.z + b.nz * s).sub(p), len = d.length();
      bake('metal', new THREE.BoxGeometry(0.07, 0.11, len + 0.03), 0x9aa1ad, p.x + d.x / 2, p.y + d.y / 2, p.z + d.z / 2, { q: new THREE.Quaternion().setFromUnitVectors(new V3(0, 0, 1), d.divideScalar(len)) });
    }
  });
  // Butoirs aux deux bouts et panneau de gare
  steps.push(() => {
    for (const k of [0, points.length - 1]) at(plan.side(k), () => { box('wood', 0, 0.55, 0, 0.75, 0.14, 0.14, PLANK); for (const s of [-0.55, 0.55]) box('wood', s, 0.35, 0, 0.09, 0.4, 0.11, DARK, { solid: false }); });
  });
  each(plan.posts, 3, q => at(q, () => {
    bake('wood', cyl(0.07, 0.1, 2.7), DARK, 0, 1.3, 0);
    collide(0, 1.3, 0, 0.08, 1.3, 0.08);
    bake('wood', cyl(0.035, 0.045, 0.6, 8), DARK, 0.2, 2.6, 0, { q: eulerQ(0, 0, Math.PI / 2) });
    lantern(0.42, 2.25, 0, st.lamp);
  }));
  each(plan.frames, 4, q => at(q, () => {
    for (const s of [-1, 1]) box(st.mat, s * q.w, q.h / 2 - 0.1, 0, st.mat === 'metal' ? 0.08 : st.mat === 'rock' ? 0.19 : 0.12, q.h / 2 + 0.1, st.mat === 'metal' ? 0.1 : st.mat === 'rock' ? 0.24 : 0.13, st.post, { q: eulerQ(0, 0, s * 0.05) });
    box(st.mat, 0, q.h, 0, q.w + 0.3, st.mat === 'metal' ? 0.08 : 0.15, st.mat === 'rock' ? 0.27 : 0.15, st.beam);
    if (st.mat === 'metal') for (const s of [-1, 1]) box('metal', s * (q.w - 0.3), q.h - 0.3, 0, 0.05, 0.42, 0.06, st.beam, { q: eulerQ(0, 0, s * 0.78), solid: false });
    if (i === 5) for (let k = 0; k < 5; k++) bake('fur', cyl(0.015, 0.025, 0.3 + rand() * 0.6, 5), 0x3f6b35, between(-q.w, q.w), q.h - 0.35, between(-0.1, 0.1));
    if (q.lamp) lantern(0, q.h - 0.35, 0, st.lamp);
  }));
  each(plan.camps, 1, q => at(q, () => {
    withFrame(0, 0, 0.35, Math.PI, toolRack);
    withFrame(-1.25, 0, 0.1, 0.2, () => crate(0.36));
    withFrame(-1.2, 0.72, 0.1, 0.7, () => crate(0.2));
    withFrame(1.25, 0, 0.1, 0, () => barrel());
    withFrame(0, 0, -0.75, 0.3, () => { crate(0.24); lantern(0, 0.68, 0, st.lamp); });
    withFrame(-0.62, 0, -0.35, 0.8, rope);
    withFrame(0.72, 0, -0.4, 0.3, bucket);
    withFrame(1.15, 0, -0.95, 0.5, () => bedroll(0x46586e));
  }));
  // Câbles électriques tendus d'un étai à l'autre
  each(plan.frames.slice(1).map((b, k) => [plan.frames[k], b]).filter(([a, b]) => Math.hypot(a.x - b.x, a.z - b.z) < 7 && Math.abs(a.y - b.y) < 1.2), 4, ([a, b]) => {
    for (const s of [-0.7, 0.55]) { const at = q => new V3(q.x + Math.cos(q.a) * s * q.w, q.y + q.h - 0.17, q.z - Math.sin(q.a) * s * q.w); cord(at(a), at(b), { sag: s < 0 ? 0.32 : 0.2, r: 0.016 }); }
  });
  each(plan.scaffolds, 1, q => at(q, () => {
    for (let s = 0; s < 2; s++) {
      const y = 1.5 + s * 1.4, x = s * 1.9 - 0.9;
      for (const a of [-0.85, 0.85]) for (const b of [-0.6, 0.6]) box('wood', x + a, y / 2 - 0.4, b, 0.07, y / 2 + 0.4, 0.07, DARK);
      for (let k = 0; k < 4; k++) box('wood', x - 0.69 + k * 0.46, y, 0, 0.215, 0.05, 0.75, PLANK);
      box('wood', x, y / 2, 0.6, 0.04, y * 0.55, 0.04, DARK, { q: eulerQ(0, 0, 0.9), solid: false });
    }
    for (let k = 0; k < 3; k++) box('wood', -1.85, 0.35 + k * 0.42, 0, 0.05, 0.04, 0.4, PLANK);
    crystalCluster(1.2, 2.95, 0.1, color(1), 0.6, 5);
  }));
  each(plan.shrooms, 3, q => at(q, () => mushrooms(color(1))));
  each(plan.stones, 4, q => rock(q.x, q.y + q.r * 0.15, q.z, q.r, mine.rock));
  // Stalactites, avec une stalagmite dessous quand l'eau a eu le temps de goutter
  each(plan.spikes, 6, q => {
    const top = ceiling(q.x, q.y, q.z), hang = between(0.7, 1.4) * Math.min(3, top * 0.22), grow = between(0.4, 0.9) * hang;
    bake('rock', new THREE.ConeGeometry(hang * 0.17, hang, 9, 4), mine.rock, q.x, q.y + top - hang / 2 + 0.3, q.z, { q: eulerQ(Math.PI, 0, 0), warp: 0.1, freq: 1.6 });
    if (top > 11 || rand() < 0.35) return;
    bake('rock', new THREE.ConeGeometry(grow * 0.26, grow, 10, 4), mine.rock, q.x, q.y + grow / 2 - 0.12, q.z, { warp: 0.1, freq: 1.6 });
    collide(q.x, q.y + grow * 0.35, q.z, grow * 0.1, grow * 0.35, grow * 0.1);
  });
  each(plan.giants, 1, q => { crystalCluster(q.x, q.y, q.z, color(0), q.size, 9); collide(q.x, q.y + q.size * 0.4, q.z, q.size * 0.15, q.size * 0.45, q.size * 0.15); });
  return steps;
}

/* ---------- Construction ---------- */
let worker = null, job = null, urgent = -1;
const cameraSpot = new V3();
function startWorker() {
  worker = new Worker(new URL('./cave.worker.js', import.meta.url), { type: 'module' });
  worker.onmessage = ({ data }) => { if (job && data.i === job.i) job.rock = data; };
  worker.onerror = e => { console.error('Creusement impossible : ' + e.message); };
}
function buildNextCave() {
  if (!job) {
    const i = urgent >= 0 && !groups[urgent] ? urgent : groups.findIndex(g => !g);
    if (i < 0) { worker?.terminate(); worker = null; return; }
    if (!worker) startWorker();
    const plan = planCave(i);
    const extra = [];
    job = { i, plan, extra, steps: [...decorSteps(i, plan), ...rubbleSteps(i, plan.lights, extra)], rock: null };
    worker.postMessage({ i, rock: new THREE.Color(MINES[i].rock).toArray(), lights: plan.lights });
    return;
  }
  const { i, plan, steps } = job, f = FRAMES[i], start = Date.now();
  if (steps.length) {
    inZone('cave' + i, () => withLight(p => lightAt(plan.lights, p.x, p.y, p.z), () => withFrame(f.x, f.y, f.z, f.a, () => {
      while (steps.length && Date.now() - start < 4) steps.shift()();
    })));
    return;
  }
  if (!job.rock) return;
  const group = new THREE.Group();
  for (const part of job.rock.parts) { const m = groundMesh(part); m.castShadow = Q.high; group.add(m); }
  for (const m of job.extra) group.add(m);
  const mist = makeMist(i);
  if (mist) group.add(mist);
  for (const g of Object.values(buildZones())) group.add(g);
  const pools = makePools(i);
  if (pools) group.add(pools);
  for (const m of addNodes(i, getNodes(i))) group.add(m);
  const q = plan.side(8), [sx, sz] = toWorld(f, q.x + q.nx * 2.2, q.z + q.nz * 2.2);
  (sign('GARE', sx, q.y + f.y + 2, sz, 1.5, 0.5, { ry: f.a, size: 150, group }));
  // Sphère englobante de chaque morceau, pour ne dessiner que ce qui est assez proche
  for (const c of group.children) { const b = new THREE.Box3().setFromObject(c).getBoundingSphere(new THREE.Sphere()); c.userData.far = b; }
  group.visible = false;
  caves[i] = job.rock.grid;
  groups[i] = group;
  scene.add(group);
  prepare(group);
  job = null;
}
const requestCave = i => { urgent = i; return !!groups[i]; };
function cullCave(i, eye) {
  cameraSpot.copy(eye);
  for (const c of groups[i].children) c.visible = c.userData.far.center.distanceTo(cameraSpot) < c.userData.far.radius + VIEW;
}

export { groups as caveGroups, lanterns, buildNextCave, requestCave, cullCave };
