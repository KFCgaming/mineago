// MINEAGO : Objets physiques : saisir, pousser, lancer.
import * as THREE from 'three';
import { CONFIG } from '../../../shared/config.js';
import { V3, scene } from '../core/engine.js';
import { contacts, contactCount, resolveSphere, sweep } from '../core/physics.js';
import { hitPos, diff, invQ } from '../core/scratch.js';
import { tone } from '../audio/sounds.js';
import { goal } from '../ui/goals.js';
import { player, bodyP } from '../player/player.js';
import { pulse } from '../player/haptics.js';
import { MATERIALS } from './materials.js';

const items = [];
function addItem(name, geometry, material, r, x, y, z, bounce) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  scene.add(mesh);
  items.push({ name, mesh, r, bounce, pos: mesh.position, vel: new V3(), held: null, still: 0,
    home: new V3(x, y, z), grabQ: new THREE.Quaternion() });
}
{
  const textured = (name, color) => {
    const { map, normalMap } = MATERIALS[name].material;
    return new THREE.MeshLambertMaterial({ color, map, normalMap });
  };
  const snowball = new THREE.SphereGeometry(0.15, 18, 12), crate = new THREE.BoxGeometry(0.34, 0.34, 0.34), ball = new THREE.SphereGeometry(0.24, 24, 16);
  const gem = new THREE.OctahedronGeometry(0.17, 0);
  gem.scale(0.75, 1.15, 0.75);
  const white = textured('snow', 0xffffff), wood = textured('wood', 0xc08a55);
  for (let i = 0; i < 6; i++) addItem('la boule de neige', snowball, white, 0.15, 2 + (i % 3) * 0.4, 0.4, -2 - Math.floor(i / 3) * 0.4, 0.25);
  for (let i = 0; i < 4; i++) addItem('la caisse', crate, wood, 0.18, 4 + (i % 2) * 0.5, 0.4, 4 + Math.floor(i / 2) * 0.5, 0.12);
  addItem('le ballon', ball, textured('fur', 0xe2503f), 0.24, -3, 0.5, 6, 0.72);
  addItem('le ballon', ball, textured('fur', 0x3fae6c), 0.24, -5, 0.5, -3, 0.72);
}

const rollAxis = new V3(), rollQ = new THREE.Quaternion();
function grab(h, item) {
  if (item.held) item.held.held = null;
  item.held = h; h.held = item;
  item.grabQ.copy(invQ.copy(h.quat).invert()).multiply(item.mesh.quaternion);
  tone(320, 480, 0.08, 0.2);
  goal('grab');
}
function grabNear(h) {
  let best = null, bestD = CONFIG.vr.grabRadius;
  for (const it of items) {
    if (it.held) continue;
    const d = it.pos.distanceTo(h.pos) - it.r;
    if (d < bestD) { bestD = d; best = it; }
  }
  if (best) { grab(h, best); pulse(h, 0.5, 35); }
}
function release(h, boost = 1, velocity = null) {
  const it = h.held;
  if (!it) return;
  // L'objet repart depuis la tête : impossible de le poser derrière un mur
  if (sweep(player.head, diff.subVectors(it.pos, player.head), it.r, hitPos)) it.pos.copy(hitPos);
  it.vel.copy(velocity || h.vel);
  if (!velocity) it.vel.multiplyScalar(boost);
  it.vel.clampLength(0, 14);
  it.held = null; h.held = null; it.still = 0;
  if (it.vel.length() > 3) { goal('throw'); tone(420, 160, 0.14, 0.18); }
}
function pushItem(it, from, radius, velocity) {
  diff.subVectors(it.pos, from);
  const d = diff.length(), m = it.r + radius;
  if (d >= m || d < 1e-4) return;
  diff.divideScalar(d);
  it.pos.addScaledVector(diff, m - d);
  const rel = velocity.dot(diff) - it.vel.dot(diff);
  if (rel > 0) it.vel.addScaledVector(diff, Math.min(rel, 9));
  it.still = 0;
}
function updateItems(dt) {
  bodyP.copy(player.head); bodyP.y -= CONFIG.body.drop;
  for (const it of items) {
    if (it.held) {
      const h = it.held;
      it.pos.set(0, -0.02, -it.r - 0.05).applyQuaternion(h.quat).add(h.pos);
      it.mesh.quaternion.copy(h.quat).multiply(it.grabQ);
      continue;
    }
    for (const h of player.hands) if (!h.held) pushItem(it, h.pos, 0.06, h.vel);
    pushItem(it, bodyP, CONFIG.body.radius, player.vel);
    if (it.still > 0.6) continue;
    it.vel.y -= CONFIG.gravity * dt;
    const steps = Math.max(1, Math.ceil(it.vel.length() * dt / (it.r * 0.7)));
    let floor = false;
    for (let s = 0; s < steps; s++) {
      it.pos.addScaledVector(it.vel, dt / steps);
      if (!resolveSphere(it.pos, it.r)) continue;
      for (let i = 0; i < contactCount; i++) {
        const n = contacts[i], vn = it.vel.dot(n);
        if (n.y > 0.6) floor = true;
        if (vn < 0) {
          it.vel.addScaledVector(n, -vn * (1 + (vn < -0.7 ? it.bounce : 0)));
          if (vn < -2 && it.pos.distanceTo(player.head) < 14) tone(210, 90, 0.06, Math.min(0.2, -vn * 0.02), 'triangle');
        }
      }
    }
    if (floor) { const f = Math.exp(-1.8 * dt); it.vel.x *= f; it.vel.z *= f; }
    const sp = Math.hypot(it.vel.x, it.vel.z);
    if (sp > 0.05) {
      rollAxis.set(it.vel.z, 0, -it.vel.x).divideScalar(sp);
      it.mesh.quaternion.premultiply(rollQ.setFromAxisAngle(rollAxis, sp * dt / it.r));
    }
    it.still = floor && it.vel.length() < 0.25 ? it.still + dt : 0;
    if (it.pos.y < -90) { it.pos.copy(it.home); it.vel.set(0, 0, 0); }
  }
  // Collisions entre objets
  for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) {
    const a = items[i], b = items[j];
    if (a.held || b.held || (a.still > 0.6 && b.still > 0.6)) continue;
    diff.subVectors(b.pos, a.pos);
    const d = diff.length(), m = a.r + b.r;
    if (d >= m || d < 1e-4) continue;
    diff.divideScalar(d);
    a.pos.addScaledVector(diff, -(m - d) / 2); b.pos.addScaledVector(diff, (m - d) / 2);
    const rel = a.vel.dot(diff) - b.vel.dot(diff);
    if (rel > 0) {
      a.vel.addScaledVector(diff, -rel * 0.6); b.vel.addScaledVector(diff, rel * 0.6);
      if (rel > 0.3) a.still = b.still = 0;
    }
  }
}

export { items, addItem, grab, grabNear, release, updateItems };
