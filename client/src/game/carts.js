// MINEAGO : wagons conduisibles, synchronisés entre les joueurs.
import * as THREE from 'three';
import { V3, UP, scene } from '../core/engine.js';
import { inZone, bake, box, buildZones, eulerQ } from '../world/builder.js';
import { cyl, lantern } from '../world/props.js';
import { placeOf } from '../world/terrain.js';
import { burst } from '../world/effects.js';
import { player, state } from '../player/player.js';
import { pulse } from '../player/haptics.js';
import { tone } from '../audio/sounds.js';
import { notify } from '../ui/notify.js';
import { goal } from '../ui/goals.js';
import { net, on, send } from '../net/net.js';
import { newCarts, driveCart, idleCart } from '../../../shared/carts.js';
import { trackAt, caveAir } from '../../../shared/caves.js';
import { FRAMES, localX, localZ } from '../../../shared/mines.js';

const IRON = 0x767c88, SEAT = 1.42;
inZone('wagon', () => {
  box('metal', 0, 0.42, 0, 0.6, 0.05, 0.92, 0x6d4632, { solid: false });
  for (const s of [-1, 1]) {
    box('metal', s * 0.62, 0.76, 0, 0.045, 0.34, 0.95, 0x8a4a35, { solid: false });
    box('metal', 0, 0.76, s * 0.93, 0.62, 0.34, 0.045, 0x8a4a35, { solid: false });
    box('metal', s * 0.64, 1.1, 0, 0.055, 0.04, 1, IRON, { solid: false });
    box('metal', 0, 1.1, s * 0.95, 0.66, 0.04, 0.055, IRON, { solid: false });
    for (const z of [-0.6, 0.6]) bake('metal', cyl(0.2, 0.2, 0.08, 18), 0x4d525c, s * 0.48, 0.32, z, { q: eulerQ(0, 0, Math.PI / 2) });
  }
  lantern(0, 1.3, -1.02);
});
const model = Object.values(buildZones())[0];
const carts = newCarts(), all = carts.flat();
for (const c of all) { c.mesh = model.clone(); c.mesh.visible = false; c.pos = new V3(); scene.add(c.mesh); c.target = c.s; }

const ride = { cart: null, heading: 0, distance: 0 }, spot = {}, turnQ = new THREE.Quaternion(), slopeQ = new THREE.Quaternion(), X = new V3(1, 0, 0), side = new V3();
let clock = 0;
let findVehicle = () => null; // trains, téléphériques et quad : voir transport.js
const addVehicles = fn => { findVehicle = fn; };
const nearest = (p, reach) => { let best = null, d = reach; for (const c of all) if (c.mesh.visible && !c.driver && c !== ride.cart) { const l = c.pos.distanceTo(p); if (l < d) { d = l; best = c; } } return best || findVehicle(p, reach); };
const nearCart = () => ride.cart ? null : nearest(player.head, 2.4);
function board(c) {
  if (!c || ride.cart) return;
  ride.cart = c;
  if (c.custom) { player.vel.set(0, 0, 0); state.vrReady = state.fly = false; c.heading = player.yaw; c.start(); return; }
  ride.heading = trackAt(c.mine, c.s, spot).a;
  c.driver = net.id || -1;
  player.vel.set(0, 0, 0);
  state.vrReady = false;
  send('cart', { m: c.mine, k: c.k, board: 1 });
  tone(240, 120, 0.15, 0.3, 'square');
  notify(state.inVR ? 'Gâchette droite : avancer. Gauche : reculer. A : descendre.' : 'Avancer et reculer avec Z et S. E : descendre.');
  goal('cart');
}
function leave() {
  const c = ride.cart;
  if (!c) return;
  if (c.custom) {
    const why = c.busy?.();
    if (why) return notify(why);
    ride.cart = null;
    c.exit();
    player.vel.set(0, 0, 0);
    state.vrReady = false;
    return;
  }
  ride.cart = null;
  c.driver = null;
  c.idle = 0;
  send('cart', { m: c.mine, k: c.k, leave: 1 });
  // On descend du côté où il y a de la place
  const f = FRAMES[c.mine];
  trackAt(c.mine, c.s, spot);
  let best = -9, x = 0, z = 0;
  for (const s of [-1, 1]) {
    side.set(s * 1.5, 0, 0).applyAxisAngle(UP, spot.a);
    const wx = spot.x + side.x, wz = spot.z + side.z, air = caveAir(c.mine, localX(f, wx, wz), spot.y + 1 - f.y, localZ(f, wx, wz));
    if (air > best) { best = air; x = wx; z = wz; }
  }
  if (best < 0.35) { x = spot.x; z = spot.z; }
  player.head.set(x, spot.y + 1.15, z);
  player.vel.set(0, 0, 0);
  state.vrReady = false;
}
// Place la tête du passager. Renvoie la rotation du wagon depuis la dernière image.
function updateRide(dt, throttle, steer = 0) {
  if (ride.cart.custom) { player.vel.set(0, 0, 0); player.grounded = true; player.swimming = false; return ride.cart.drive(dt, throttle, steer); }
  const c = ride.cart, bump = driveCart(c, throttle, dt, carts[c.mine]);
  if (bump > 2) { tone(120, 40, 0.3, Math.min(0.5, bump * 0.05), 'square'); for (const h of player.hands) pulse(h, 0.8, 80); }
  trackAt(c.mine, c.s, spot);
  const turn = Math.atan2(Math.sin(spot.a - ride.heading), Math.cos(spot.a - ride.heading));
  ride.heading = spot.a;
  player.head.set(spot.x, spot.y + SEAT, spot.z);
  player.vel.set(0, 0, 0);
  player.grounded = true;
  // Claquement des rails
  ride.distance += Math.abs(c.v) * dt;
  if (ride.distance > 1.6) { ride.distance = 0; tone(170, 70, 0.045, 0.05 + Math.abs(c.v) * 0.012, 'square'); }
  // Étincelles sous les roues à grande vitesse
  if (Math.abs(c.v) > 7 && Math.random() < dt * 26) { side.set(Math.random() < 0.5 ? -0.48 : 0.48, 0.15, -0.6).applyAxisAngle(UP, spot.a).add(spot); burst(side, 0xffb040, 5, 2.4, 7, 0.4); }
  return turn;
}
function updateCarts(dt) {
  const mine = placeOf(player.head), c = ride.cart;
  for (const o of all) {
    if (o !== c) {
      if (!net.online) idleCart(o, dt, carts[o.mine]);
      else { o.target += o.v * dt; o.s += (o.target - o.s) * (1 - Math.exp(-10 * dt)); }
    }
    o.mesh.visible = o.mine === mine;
    if (!o.mesh.visible) continue;
    trackAt(o.mine, o.s, spot);
    o.pos.set(spot.x, spot.y + 0.9, spot.z);
    o.mesh.position.set(spot.x, spot.y + 0.08, spot.z);
    o.mesh.quaternion.setFromAxisAngle(UP, spot.a).multiply(slopeQ.setFromAxisAngle(X, spot.slope));
    // Un wagon qui roule écarte les joueurs de la voie
    if (o !== c && Math.abs(o.v) > 0.5) {
      side.subVectors(player.head, o.pos).applyQuaternion(turnQ.setFromAxisAngle(UP, -spot.a));
      if (Math.abs(side.x) < 1 && Math.abs(side.z) < 1.5 && Math.abs(side.y) < 1.2) { side.set((Math.sign(side.x) || 1) * 4, 2, 0).applyAxisAngle(UP, spot.a); player.vel.copy(side); }
    }
  }
  if (c && !c.custom && net.online && (clock += dt) > 0.09) { clock = 0; send('cart', { m: c.mine, k: c.k, s: Math.round(c.s * 100) / 100, v: Math.round(c.v * 100) / 100 }); }
}
on('w', m => { for (const [mine, k, s, v, driver] of m.c) { const o = carts[mine][k]; if (o === ride.cart) continue; if (Math.abs(o.s - s) > 8) o.s = s; o.target = s; o.v = v; o.driver = driver || null; } });
on('enter', m => { if (!ride.cart?.custom) ride.cart = null; m.carts.forEach((l, i) => l.forEach(([s, v, driver], k) => { const o = carts[i][k]; o.s = o.target = s; o.v = v; o.driver = driver; })); });
on('cartRefused', () => { leave(); notify('Ce wagon est déjà occupé.'); });
on('tp', () => { if (ride.cart) { ride.cart.driver = null; ride.cart = null; } });
on('lost', () => { for (const o of all) if (o !== ride.cart) { o.driver = null; o.idle = 0; } });

export { ride, carts, addVehicles, nearCart, nearest, board, leave, updateRide, updateCarts };
