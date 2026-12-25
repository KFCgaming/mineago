// MINEAGO : trains, téléphériques et quad. Trains et cabines ne dépendent que de l'heure du serveur : aucun message réseau.
import * as THREE from 'three';
import { V3, UP, scene } from '../core/engine.js';
import { resolveSphere, contacts, contactCount } from '../core/physics.js';
import { inZone, bake, box, buildZones, eulerQ, glow } from '../world/builder.js';
import { cyl, ball, lantern, LAY } from '../world/props.js';
import { placeOf, heightAt } from '../world/terrain.js';
import { burst } from '../world/effects.js';
import { clock } from '../world/daylight.js';
import { player, state } from '../player/player.js';
import { tone, noiseHit } from '../audio/sounds.js';
import { notify } from '../ui/notify.js';
import { goal } from '../ui/goals.js';
import { on } from '../net/net.js';
import { TRAIN, stops, cables, trainAt, railPoint, cabinAt, waterNear } from '../../../shared/valley.js';
import { mode } from './modes.js';
import { ride, board, leave, addVehicles } from './carts.js';

const IRON = 0x767c88, DARK = 0x5e4029, PLANK = 0xa87848, flat = { solid: false };
const wheel = (r, w, x, y, z, color = 0x23262c) => bake('metal', cyl(r, r, w, 20), color, x, y, z, { q: LAY });

/* ---------- Modèles : plancher à y = 0,75, avant vers -z ---------- */
inZone('t-loco', () => {
  box('metal', 0, 0.62, 0, 1.05, 0.14, 2.5, 0x2b2f38, flat);
  bake('metal', cyl(0.62, 0.62, 2.7, 24), 0x7a2a22, 0, 1.45, -0.75, { q: eulerQ(Math.PI / 2, 0, 0) });
  for (const z of [-2, -1.1, -0.2]) bake('metal', new THREE.TorusGeometry(0.63, 0.035, 8, 28), 0xd79a2b, 0, 1.45, z);
  bake('metal', cyl(0.5, 0.56, 0.12, 22), 0x23262c, 0, 1.45, -2.14, { q: eulerQ(Math.PI / 2, 0, 0) });
  bake('metal', cyl(0.24, 0.15, 0.85, 16), 0x23262c, 0, 2.4, -1.75); bake('metal', new THREE.TorusGeometry(0.24, 0.04, 8, 18), 0xd79a2b, 0, 2.82, -1.75, { q: eulerQ(Math.PI / 2, 0, 0) });
  bake('metal', ball(0.25, 14, 10), 0xd79a2b, 0, 2.08, -0.75);
  box('wood', 0, 1.55, 1.5, 1, 0.78, 0.9, 0x5a2a20, flat); box('wood', 0, 2.95, 1.45, 1.2, 0.07, 1.25, 0x3a2a22, flat);
  for (const x of [-0.95, 0.95]) for (const z of [0.65, 2.3]) box('wood', x, 2.6, z, 0.06, 0.35, 0.06, 0x3a2a22, flat);
  lantern(0, 2.05, -2.2); glow(0, 2.05, -2.4, 0xffd890, 1);
  for (const s of [-1, 1]) { for (const z of [-1.7, -0.75, 0.2]) wheel(0.42, 0.1, s * 0.72, 0.42, z); for (const z of [1.3, 2.1]) wheel(0.3, 0.1, s * 0.72, 0.3, z); box('metal', s * 0.84, 0.44, -0.75, 0.03, 0.05, 1.05, 0x9aa1ad, flat); }
  for (let k = 0; k < 5; k++) box('metal', (k - 2) * 0.32, 0.35, -2.75, 0.04, 0.3, 0.05, 0x7a2a22, { solid: false, q: eulerQ(-0.5, 0, 0) });
});
inZone('t-wagon', () => {
  box('wood', 0, 0.66, 0, 1.15, 0.09, 2.45, 0x7d5636, flat);
  for (const s of [-1, 1]) {
    for (const z of [-2.35, -0.8, 0.8, 2.35]) box('wood', s * 1.08, 1.75, z, 0.06, 1.05, 0.06, DARK, flat);
    for (const z of [-1.57, 1.57]) { box('wood', s * 1.1, 1.05, z, 0.04, 0.3, 0.76, 0x2f5a4a, flat); box('metal', s * 1.1, 1.38, z, 0.05, 0.03, 0.78, 0xd79a2b, flat); }
    for (const z of [-1.7, 1.7]) wheel(0.32, 0.1, s * 0.72, 0.32, z);
    box('wood', s * 0.62, 2.88, 0, 0.64, 0.045, 2.6, 0x3a2a22, { solid: false, q: eulerQ(0, 0, -s * 0.16) });
    box('snow', s * 0.63, 2.96, 0, 0.64, 0.05, 2.6, 0xf4f8ff, { solid: false, q: eulerQ(0, 0, -s * 0.16) });
  }
  for (const z of [-1.6, 0, 1.6]) { box('wood', 0, 1.1, z, 0.85, 0.05, 0.24, PLANK, flat); box('wood', 0, 1.42, z + 0.24, 0.85, 0.27, 0.04, PLANK, flat); }
  lantern(0, 2.5, 0);
  box('metal', 0, 0.5, 2.6, 0.06, 0.05, 0.35, IRON, flat);
});
inZone('t-cabin', () => { // plancher à y = 0
  box('metal', 0, 0.02, 0, 1, 0.07, 1.25, 0x59636f, flat); box('wood', 0, 0.1, 0, 0.94, 0.02, 1.2, PLANK, flat);
  for (const s of [-1, 1]) {
    box('metal', s * 0.98, 0.52, 0, 0.04, 0.45, 1.25, 0xb8322c, flat); box('metal', 0, 0.52, s * 1.23, 0.98, 0.45, 0.04, 0xb8322c, flat);
    box('metal', s * 0.98, 0.99, 0, 0.06, 0.03, 1.28, 0xe8e4da, flat); box('metal', 0, 0.99, s * 1.23, 1, 0.03, 0.06, 0xe8e4da, flat);
    for (const z of [-1.2, 1.2]) box('metal', s * 0.96, 1.6, z, 0.04, 0.62, 0.04, 0xe8e4da, flat);
  }
  box('metal', 0, 2.26, 0, 1.08, 0.07, 1.33, 0xb8322c, flat); box('snow', 0, 2.37, 0, 1.05, 0.06, 1.3, 0xf4f8ff, flat);
  box('metal', 0, 2.85, 0, 0.05, 0.55, 0.05, IRON, flat); box('metal', 0, 3.36, 0, 0.07, 0.08, 0.5, IRON, flat);
  lantern(0, 1.95, 0);
});
inZone('t-quad', () => {
  for (const x of [-0.52, 0.52]) for (const z of [-0.62, 0.62]) { wheel(0.33, 0.26, x, 0.33, z, 0x17181c); wheel(0.17, 0.28, x, 0.33, z, 0x9aa1ad); for (let k = 0; k < 9; k++) { const a = k / 9 * 6.283; box('metal', x, 0.33 + Math.sin(a) * 0.32, z + Math.cos(a) * 0.32, 0.12, 0.025, 0.035, 0x17181c, { solid: false, q: eulerQ(-a, 0, 0) }); } }
  box('metal', 0, 0.46, 0, 0.26, 0.09, 0.85, 0x2b2f38, flat);
  box('metal', 0, 0.68, -0.55, 0.27, 0.13, 0.34, 0xd7801f, flat); box('metal', 0, 0.62, 0.72, 0.42, 0.04, 0.24, 0x2b2f38, flat);
  for (const x of [-0.5, 0.5]) for (const z of [-0.62, 0.62]) box('metal', x, 0.72, z, 0.17, 0.035, 0.36, 0xd7801f, flat);
  bake('fur', new THREE.CapsuleGeometry(0.17, 0.5, 5, 14), 0x1c1e24, 0, 0.76, 0.18, { q: eulerQ(Math.PI / 2, 0, 0) });
  bake('metal', cyl(0.025, 0.03, 0.42, 10), IRON, 0, 0.95, -0.4, { q: eulerQ(0.45, 0, 0) }); bake('metal', cyl(0.02, 0.02, 0.7, 10), IRON, 0, 1.12, -0.32, { q: LAY });
  for (const s of [-1, 1]) { bake('fur', cyl(0.03, 0.03, 0.14, 10), 0x15161a, s * 0.32, 1.12, -0.32, { q: LAY }); bake('light', cyl(0.06, 0.06, 0.04, 14), 0xfff0c0, s * 0.15, 0.72, -0.9, { q: eulerQ(Math.PI / 2, 0, 0) }); }
});
const parts = buildZones(), copy = name => { const m = parts['t-' + name].clone(); m.visible = false; scene.add(m); return m; };
const serverTime = () => (Date.now() + clock.offset) / 1000;

const X = new V3(1, 0, 0), slopeQ = new THREE.Quaternion(), side = new V3(), near = (a, b, r) => (a.x - b.x) ** 2 + (a.z - b.z) ** 2 < r * r;
const angle = v => Math.atan2(Math.sin(v), Math.cos(v));
// Prépare un véhicule utilisable par carts.js : seat() donne { x, y, z, a }
const vehicle = o => ({ custom: true, pos: new V3(), driver: null, v: 0, heading: 0, ...o });

/* ---------- Trains ---------- */
const trains = Array.from({ length: TRAIN.count }, (_, n) => ({ n, cars: ['loco', 'wagon', 'wagon'].map((name, k) => ({ mesh: copy(name), back: k ? 0.4 + k * 5.3 : 0, at: {} })), now: null, puff: 0 }));
const seats = trains.flatMap(t => [1, 2].map(k => vehicle({
  train: t, car: t.cars[k], prompt: 'E : monter dans le train', help: 'Prochain arrêt annoncé. E : descendre',
  start() { notify('En voiture ! Le train fait le tour de la vallée.'); this.told = t.now.stop; goal('train'); },
  drive() {
    const a = this.car.at;
    player.head.set(a.x, a.y + 2.02, a.z);
    if (t.now.stop && t.now.stop !== this.told) { this.told = t.now.stop; notify(`Gare : ${t.now.stop}`); tone(880, 660, 0.5, 0.2); }
    const turn = angle(a.a - this.heading);
    this.heading = a.a;
    return turn;
  },
  exit() { // du côté du quai en gare, sinon du côté du sol le plus proche
    const a = this.car.at, stop = t.now.stop && stops.find(s => s.name === t.now.stop);
    let best = null;
    for (const s of [1, -1]) { const x = a.x + Math.cos(a.a) * s * 2.5, z = a.z - Math.sin(a.a) * s * 2.5, y = stop?.platform && near({ x, z }, stop.platform, 10) && Math.hypot(x - stop.platform.x, z - stop.platform.z) < Math.hypot(a.x - stop.platform.x, a.z - stop.platform.z) ? stop.platform.y + 0.6 : heightAt(x, z), gap = Math.abs(y - a.y) - (stop && s === stop.side ? 5 : 0); if (!best || gap < best.gap) best = { x, y, z, gap }; }
    player.head.set(best.x, best.y + 1, best.z);
  }
})));
function moveTrains(time, dt) {
  for (const t of trains) {
    t.now = trainAt(t.n, time);
    railPoint(t.now.s, t.cars[0].at);
    const shown = state.mineBlend < 0.95 && near(t.cars[0].at, player.head, 420);
    for (const c of t.cars) {
      const a = railPoint(t.now.s - c.back, c.at);
      c.mesh.visible = shown;
      c.mesh.position.set(a.x, a.y, a.z);
      c.mesh.quaternion.setFromAxisAngle(UP, a.a).multiply(slopeQ.setFromAxisAngle(X, a.slope));
      // Le train écarte les joueurs de la voie
      if (Math.abs(t.now.v) > 0.5 && !ride.cart && near(a, player.head, 3.4) && Math.abs(player.head.y - a.y - 1.2) < 1.7) {
 side.set(player.head.x - a.x, 0, player.head.z - a.z).applyAxisAngle(UP, -a.a);
        if (Math.abs(side.x) < 1.35) { side.set((Math.sign(side.x) || 1) * 5, 2.5, 0).applyAxisAngle(UP, a.a); player.vel.copy(side); }
      }
    }
    if (!shown) continue;
    const loco = t.cars[0].at, d = Math.hypot(loco.x - player.head.x, loco.z - player.head.z);
    t.puff -= dt * (0.4 + t.now.v * 0.35);
    if (t.puff <= 0 && d < 90) { t.puff = 1; side.set(0, 2.9, -1.75).applyAxisAngle(UP, loco.a); burst({ x: loco.x + side.x, y: loco.y + side.y, z: loco.z + side.z }, 0x3a3d44, 7, 0.8, -1.6, 1.7); if (d < 45 && t.now.v > 0.5) noiseHit(260, 0.12, 0.16 * (1 - d / 45), 0.8); }
  }
  for (const s of seats) { const a = s.car.at; s.pos.set(a.x, a.y + 1.6, a.z); s.v = s.train.now.v; }
}

/* ---------- Téléphériques ---------- */
const cabins = cables.flatMap((c, k) => [0, 1].map(n => vehicle({
  line: c, n, mesh: copy('cabin'), at: {}, prompt: `E : monter (${c.name})`, help: 'Profite de la vue ! E à l\'arrivée : descendre',
  start() { this.from = this.at.end; this.rang = false; notify(`${c.name} : départ dans quelques secondes.`); goal('cable'); },
  drive() {
    const a = this.at;
    player.head.set(a.x, a.y + 1.05, a.z);
    if (!a.moving && a.end !== this.from && !this.rang) { this.rang = true; notify('Arrivée. E ou A : descendre.'); tone(880, 660, 0.5, 0.2); }
    return 0;
  },
  busy() { return this.at.moving ? 'Attends l\'arrivée pour descendre.' : ''; },
  exit() { const e = c.ends[this.at.k > 0.5 ? 1 : 0], s = this.at.k > 0.5 ? -1 : 1; player.head.set(e[0] + Math.sin(c.a) * s * 2.9, e[1] + 1.35, e[2] + Math.cos(c.a) * s * 2.9); }
})));
function moveCabins(time) {
  for (const o of cabins) {
    const a = cabinAt(o.line, o.n, time, o.at);
    o.v = a.moving ? 6 : 0;
    o.pos.set(a.x, a.y + 1.1, a.z);
    o.mesh.visible = state.mineBlend < 0.95 && near(a, player.head, 380);
    o.mesh.position.set(a.x, a.y, a.z);
    o.mesh.rotation.set(0, o.line.a, a.moving ? Math.sin(time * 1.1 + o.n) * 0.025 : 0);
  }
}

/* ---------- Quad personnel ---------- */
const SPEED = 16, R = 0.42, step = new V3(), before = new V3();
const quad = vehicle({
  mesh: copy('quad'), steers: true, fall: 0, help: 'Z, S : rouler. Q, D : tourner. F ou E : descendre',
  start() {
    this.heading = player.yaw; this.v = this.fall = 0;
    this.pos.set(player.head.x, player.head.y - 0.2, player.head.z);
    this.mesh.visible = true;
    tone(90, 180, 0.5, 0.25, 'sawtooth');
    notify(state.inVR ? 'Gâchettes : rouler et reculer. Stick droit : tourner. A : descendre.' : 'Quad : Z et S pour rouler, Q et D pour tourner, F pour descendre.');
    goal('quad');
  },
  drive(dt, throttle, steer) {
    if (state.paused) { throttle = steer = 0; this.v *= Math.exp(-5 * dt); } // menu ouvert : le quad s'arrête
    const p = this.pos, turn = -steer * dt * 1.9 * Math.min(1, Math.abs(this.v) / 5) * (this.v < 0 ? -1 : 1);
    this.heading += turn;
    const want = throttle > 0 ? SPEED * throttle : throttle < 0 ? 6 * throttle : 0, pull = throttle && Math.sign(want) === Math.sign(this.v || want) ? 9 : throttle ? 24 : 7;
    this.v += Math.min(pull * dt, Math.max(-pull * dt, want - this.v));
    before.copy(p);
    this.fall = Math.max(-18, this.fall - 16 * dt);
    let ground = false;
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(this.v), -this.fall) * dt / 0.2));
    step.set(-Math.sin(this.heading) * this.v * dt / n, this.fall * dt / n, -Math.cos(this.heading) * this.v * dt / n);
    for (let k = 0; k < n; k++) { p.add(step); if (resolveSphere(p, R)) for (let c = 0; c < contactCount; c++) if (contacts[c].y > 0.45) ground = true; }
    if (ground) this.fall = 0;
    const w = waterNear(p.x, p.z), done = Math.hypot(p.x - before.x, p.z - before.z) / dt;
    // Ni dans l'eau profonde, ni dans les mines et les bâtiments
    if ((w && w.half > 3 && w.d < -0.2 && p.y < w.y + 0.9) || placeOf(p) !== -2) { p.copy(before); this.v *= -0.35; }
    else if (Math.abs(this.v) > 2 && done < Math.abs(this.v) * 0.45) this.v *= 0.8;
    player.head.set(p.x, p.y + 1.02, p.z);
    this.show(dt);
    if ((this.motor = (this.motor || 0) - dt) < 0) { this.motor = 0.085; tone(58 + Math.abs(this.v) * 7, 50 + Math.abs(this.v) * 6, 0.09, 0.055 + Math.abs(this.v) * 0.002, 'sawtooth'); }
    if (ground && Math.abs(this.v) > 6 && Math.random() < dt * 14) burst({ x: p.x + Math.sin(this.heading) * 0.8, y: p.y - 0.3, z: p.z + Math.cos(this.heading) * 0.8 }, 0x4a4034, 3, 1.1, 3, 0.6);
    return turn;
  },
  show() {
    const p = this.pos, s = Math.sin(this.heading), c = Math.cos(this.heading), h = (x, z) => heightAt(p.x + x, p.z + z), flatGround = Math.abs(p.y - R - h(0, 0)) < 0.7;
    const pitch = flatGround ? Math.atan2(h(-s * 0.7, -c * 0.7) - h(s * 0.7, c * 0.7), 1.4) : 0, roll = flatGround ? Math.atan2(h(c * 0.6, -s * 0.6) - h(-c * 0.6, s * 0.6), 1.2) : 0;
    this.mesh.position.set(p.x, p.y - R, p.z);
    this.mesh.quaternion.slerp(side4.setFromEuler(euler.set(pitch, this.heading, roll, 'YXZ')), 0.3);
  },
  exit() { this.mesh.visible = false; player.head.set(this.pos.x, this.pos.y + 0.9, this.pos.z); }
});
const side4 = new THREE.Quaternion(), euler = new THREE.Euler();
function toggleQuad() {
  if (ride.cart === quad) return leave();
  if (ride.cart) return;
  if (mode.running) return notify('Pas de quad pendant la manche.');
  if (placeOf(player.head) !== -2) return notify('Le quad se conduit seulement dehors.');
  if (player.swimming) return notify('Sors de l\'eau pour prendre ton quad.');
  board(quad);
}
const quadModel = () => { const m = parts['t-quad'].clone(); scene.add(m); return m; };
const onQuad = () => ride.cart === quad;

addVehicles((p, reach) => {
  let best = null, d = reach + 1.6;
  for (const o of seats) if (o.v < 2.5) { const l = o.pos.distanceTo(p) - 1; if (l < d) { d = l; best = o; } }
  for (const o of cabins) if (!o.v) { const l = o.pos.distanceTo(p); if (l < d) { d = l; best = o; } }
  return best;
});
function updateTransport(dt) {
  const time = serverTime();
  moveTrains(time, dt);
  moveCabins(time);
  if (ride.cart !== quad) quad.mesh.visible = false;
}
moveTrains(serverTime(), 0.01);
on('tp', () => { quad.mesh.visible = false; });

export { trains, cabins, seats, quad, toggleQuad, quadModel, onQuad, updateTransport };
