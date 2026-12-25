// MINEAGO : physique des wagons, sur la voie de chaque mine.
import { MINES } from './mines.js';
import { getTrack, trackAt } from './caves.js';

const CART = { max: 15, push: 7, brake: 11, friction: 0.5, gravity: 9.8, wait: 25, gap: 2.4 };
const here = {};
const homes = i => [4, getTrack(i).length * 0.55];
const newCarts = () => MINES.map((_, i) => homes(i).map((s, k) => ({ mine: i, k, s, home: s, v: 0, driver: null, idle: 0 })));

// throttle : 1 = avancer, -1 = reculer, 0 = roue libre
function driveCart(c, throttle, dt, others = []) {
  const length = getTrack(c.mine).length, slope = trackAt(c.mine, c.s, here).slope;
  c.v -= Math.sin(slope) * CART.gravity * 0.45 * dt;
  if (throttle) c.v += throttle * (Math.sign(c.v) === -throttle ? CART.brake : CART.push) * dt;
  else c.v -= Math.sign(c.v) * Math.min(Math.abs(c.v), (CART.friction + Math.abs(c.v) * 0.12 + (Math.abs(c.v) < 1 ? 3 : 0)) * dt);
  c.v = Math.min(CART.max, Math.max(-CART.max, c.v));
  let s = c.s + c.v * dt, bump = 0;
  if (s < 1.4 || s > length - 1.4) { bump = Math.abs(c.v); s = Math.min(length - 1.4, Math.max(1.4, s)); c.v *= -0.15; }
  for (const o of others) if (o !== c && Math.abs(o.s - s) < CART.gap && Math.sign(o.s - c.s) === Math.sign(c.v)) { bump = Math.abs(c.v); s = c.s; c.v *= -0.2; }
  c.s = s;
  return bump;
}
// Sans passager, le wagon s'arrête puis rentre lentement à sa place
function idleCart(c, dt, others) {
  c.idle += dt;
  const gap = c.home - c.s;
  if (c.idle < CART.wait) {
    if (Math.abs(c.v) > 0.05) { c.v *= Math.exp(-1.6 * dt); c.s = Math.min(getTrack(c.mine).length - 1.4, Math.max(1.4, c.s + c.v * dt)); } else c.v = 0;
  } else if (Math.abs(gap) < 0.1) { c.s = c.home; c.v = 0; }
  else if (!others.some(o => o !== c && Math.abs(o.s - c.s) < CART.gap && Math.sign(o.s - c.s) === Math.sign(gap))) { c.v = Math.sign(gap) * Math.min(3, Math.abs(gap) + 0.3); c.s += c.v * dt; } else c.v = 0;
}

export { CART, newCarts, driveCart, idleCart };
