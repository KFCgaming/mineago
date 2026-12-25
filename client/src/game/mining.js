// MINEAGO : Minage : cristaux à casser, éclats à ramasser et pioche en main.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { V3, scene } from '../core/engine.js';
import { addSphereCollider, resolveSphere, contacts, contactCount } from '../core/physics.js';
import { MATERIALS } from '../world/materials.js';
import { placeOf } from '../world/terrain.js';
import { burst } from '../world/effects.js';
import { player, state } from '../player/player.js';
import { look } from '../player/pc.js';
import { pulse } from '../player/haptics.js';
import { gem } from '../player/wear.js';
import { makePick } from '../player/tools.js';
import { tone } from '../audio/sounds.js';
import { goal } from '../ui/goals.js';
import { notify } from '../ui/notify.js';
import { net, on, send } from '../net/net.js';
import { CRYSTAL_HP, PICKS, BAGS } from '../../../shared/economy.js';
import { profile, onProfile, act } from './profile.js';
import { stick, onTool } from './stick.js';

const SCALE = [0.42, 0.75, 1.3], NAMES = ['petit cristal', 'cristal moyen', 'gros cristal'], RESPAWN = 75;
const mines = [];

/* ---------- Cristaux ---------- */
let shared = null;
function cluster() {
  if (shared) return shared;
  const points = [[0, 0], [0.2, 0], [0.26, 0.72], [0, 1]].map(p => new THREE.Vector2(p[0], p[1])), list = [];
  for (const [s, x, z, a, b] of [[1, 0, 0, 0.05, 0.08], [0.7, 0.2, 0.05, 0, -0.55], [0.62, -0.19, 0.08, 0.1, 0.6], [0.55, 0.02, -0.2, -0.65, 0], [0.45, 0.05, 0.22, 0.7, -0.1]]) {
    const g = new THREE.LatheGeometry(points, 6).toNonIndexed(), p = g.attributes.position, c = [];
    for (let i = 0; i < p.count; i++) { const k = 0.4 + 0.9 * p.getY(i); c.push(k, k, k); }
    g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
    g.computeVertexNormals();
    g.applyMatrix4(new THREE.Matrix4().compose(new V3(x, -0.06, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(a, s * 7, b)), new V3(s, s, s)));
    list.push(g);
  }
  return shared = mergeGeometries(list);
}
const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), e4 = new THREE.Euler(), s4 = new V3(), p4 = new V3();
function place(node, scale) {
  p4.copy(node.pos).y -= node.r * 0.75;
  node.mesh.setMatrixAt(node.index, m4.compose(p4, q4.setFromEuler(e4.set(0, node.turn, 0)), s4.setScalar(Math.max(0.0001, SCALE[node.size] * scale))));
  node.mesh.instanceMatrix.needsUpdate = true;
}
// Les cristaux proches les uns des autres partagent un seul appel de rendu
const broken = new Set();
function addNodes(mine, list) {
  const chunks = new Map(), color = new THREE.Color(), out = [];
  list.forEach((n, i) => { const k = Math.floor(n.x / 42) + ',' + Math.floor(n.z / 42); if (!chunks.has(k)) chunks.set(k, []); chunks.get(k).push(i); });
  mines[mine] = [];
  for (const ids of chunks.values()) {
    const mesh = new THREE.InstancedMesh(cluster(), MATERIALS.crystal.material, ids.length);
    ids.forEach((id, index) => {
      const n = list[id], r = SCALE[n.size] * 0.5, pos = new V3(n.x, n.y + r * 0.75, n.z);
      const node = mines[mine][id] = { mine, id, index, mesh, r, size: n.size, color: n.color, turn: n.turn, pos, hp: CRYSTAL_HP[n.size], dead: 0, shake: 0, collider: addSphereCollider(pos.x, pos.y, pos.z, r * 0.75) };
      mesh.setColorAt(index, color.set(n.color));
      place(node, 1);
      if (broken.has(mine + ':' + id)) hide(node);
    });
    mesh.computeBoundingSphere();
    out.push(mesh);
  }
  return out;
}
function hide(node) { node.dead = net.online ? Infinity : RESPAWN; node.collider.off = true; place(node, 0); }
function revive(node) { node.dead = 0; node.hp = CRYSTAL_HP[node.size]; node.collider.off = false; place(node, 1); }

/* ---------- Éclats à ramasser ---------- */
const loot = [], lootGeometry = new THREE.OctahedronGeometry(0.1), lootMaterials = new Map();
lootGeometry.scale(0.75, 1.25, 0.75);
let fullWarning = 0;
function dropLoot(node, id = 0) {
  if (!lootMaterials.has(node.color)) lootMaterials.set(node.color, gem(node.color));
  const mesh = new THREE.Mesh(lootGeometry, lootMaterials.get(node.color));
  mesh.scale.setScalar(1 + node.size * 0.45);
  mesh.position.copy(node.pos).y += node.r * 0.6;
  scene.add(mesh);
  loot.push({ id, mesh, mine: node.mine, size: node.size, vel: new V3((Math.random() - 0.5) * 1.2, 3, (Math.random() - 0.5) * 1.2), age: 0 });
  if (loot.length > 40) scene.remove(loot.shift().mesh);
}
function updateLoot(dt) {
  fullWarning -= dt;
  for (let i = loot.length - 1; i >= 0; i--) {
    const l = loot[i], p = l.mesh.position, d = Math.min(p.distanceTo(player.head) - 0.55, p.distanceTo(player.hands[0].pos), p.distanceTo(player.hands[1].pos));
    l.age += dt;
    l.mesh.rotation.y += dt * 2.5;
    if (l.age > 0.45 && d < 1.3) {
      if (profile.bag.length >= BAGS[profile.bagType].capacity) {
 if (d < 0.6 && fullWarning <= 0) { fullWarning = 4; notify('Ton sac est plein : va au recycleur le plus proche (chalet ou comptoir).'); }
      } else if (d < 0.35) {
 if (l.id) send('take', { id: l.id }); else act('collect', l.mine, l.size);
        tone(700, 1300, 0.12, 0.25);
 scene.remove(l.mesh);
        loot.splice(i, 1);
        goal('bag');
        continue;
      } else { p.lerp(player.head, 1 - Math.exp(-6 * dt)); l.vel.set(0, 0, 0); continue; } // attiré par le joueur
    }
    l.vel.y -= 9 * dt;
    p.addScaledVector(l.vel, dt);
    if (resolveSphere(p, 0.12)) for (let k = 0; k < contactCount; k++) {
      const vn = l.vel.dot(contacts[k]);
      if (vn < 0) l.vel.addScaledVector(contacts[k], -vn * 1.35).multiplyScalar(0.8);
    }
  }
}

/* ---------- Pioche ---------- */
let pick = null, pickLevel = -1, swing = 0, swingHit = false, target = null;
onProfile(p => {
  if (p.pick === pickLevel) return;
  if (pick) scene.remove(pick);
  pick = makePick(pickLevel = p.pick);
  pick.visible = false;
  scene.add(pick);
});
function strike(node) {
  node.shake = 1;
  burst(node.pos, node.color, 9, 2.6);
  tone(900 + Math.random() * 500, 300, 0.09, 0.3, 'triangle');
  tone(180, 70, 0.08, 0.25, 'square');
  node.hp = Math.max(net.online ? 0.01 : 0, node.hp - PICKS[profile.pick].power);
  if (net.online) send('hit', { m: node.mine, n: node.id });
  else if (node.hp <= 0) shatter(node, true);
}
function shatter(node, mine, id = 0) {
  hide(node);
  burst(node.pos, node.color, 34, 4.5, 9, 1);
  const volume = Math.max(0.001, 0.35 * (1 - node.pos.distanceTo(player.head) / 25));
  tone(1500, 350, 0.35, volume);
  tone(110, 40, 0.3, volume, 'sawtooth');
  if (!mine) return;
  dropLoot(node, id);
  goal('mine');
}
// En ligne, c'est le serveur qui dit quand un cristal casse ou repousse
on('node', m => {
  const key = m.m + ':' + m.n, node = mines[m.m]?.[m.n];
  if (m.hp === 0) broken.add(key); else broken.delete(key);
  if (!node) return;
  if (m.hp === 0) shatter(node, m.by === net.id, m.loot);
  else if (m.hp < 0) revive(node);
  else { node.hp = m.hp; node.shake = 1; }
});
const reset = keys => {
  broken.clear();
  for (const k of keys) broken.add(k);
  for (const list of mines) if (list) for (const n of list) { const gone = broken.has(n.mine + ':' + n.id); if (gone && !n.dead) hide(n); else if (!gone) revive(n); }
  for (const l of loot.splice(0)) scene.remove(l.mesh);
};
on('enter', m => reset(m.dead.map(d => d.join(':'))));
on('lost', () => reset([]));
function swingPick() {
  if (swing > 0 || !pick.visible) return;
  swing = 1;
  swingHit = false;
  tone(260, 120, 0.12, 0.1, 'triangle');
}
const tip = new V3(), tipBefore = [new V3(), new V3()], turnQ = new THREE.Quaternion(), X = new V3(1, 0, 0), toNode = new V3(), cooldown = [0, 0];
function updateMining(dt) {
  const mine = placeOf(player.head), nodes = mines[mine];
  for (const list of mines) if (list) for (const n of list) {
    if (n.dead > 0) {
      n.dead -= dt;
      if (n.dead <= 0) revive(n);
    } else if (n.shake > 0) { n.shake = Math.max(0, n.shake - dt * 5); place(n, 1 + Math.sin(n.shake * 18) * 0.07 * n.shake); }
  }
  target = null;
  let holder = null;
  if (state.inVR) holder = player.hands.find(h => h.tracked && h.grip && !h.held && stick.holder !== h) || null;
  else if (mine >= 0 && !player.main.held && stick.holder !== player.main) {
    holder = player.main;
    let best = 0.86;
    if (nodes) for (const n of nodes) {
      if (n.dead > 0) continue;
      const d = toNode.subVectors(n.pos, player.head).length(), c = toNode.dot(look) / d;
      if (d - n.r < 2.3 && c > best) { best = c; target = n; }
    }
  }
  pick.visible = !!holder;
  if (holder) {
    const k = holder.side > 0 ? 1 : 0, angle = state.inVR ? -0.25 : 0.35 - (swing > 0 ? Math.sin(Math.min(1, swing * 1.4) * Math.PI) * 1.5 : 0);
    if (!state.inVR && swing > 0) holder.pos.addScaledVector(look, Math.sin(swing * Math.PI) * 0.1);
    pick.position.copy(holder.pos);
    pick.quaternion.copy(holder.quat).multiply(turnQ.setFromAxisAngle(X, angle));
    tip.set(0, 0.46, -0.3).applyQuaternion(pick.quaternion).add(pick.position);
    const speed = tip.distanceTo(tipBefore[k]) / dt;
    cooldown[k] -= dt;
    // En VR, il faut vraiment frapper le cristal avec la pointe
    if (state.inVR && nodes && cooldown[k] <= 0 && speed > 1.5 && speed < 40) for (const n of nodes) {
      if (n.dead > 0 || n.pos.distanceTo(tip) > n.r + 0.1) continue;
      strike(n);
      pulse(holder, 0.9, 45);
      cooldown[k] = 0.28;
      break;
    }
    tipBefore[k].copy(tip);
  }
  if (swing > 0) {
    swing -= dt * 3;
    if (swing < 0.5 && !swingHit) { swingHit = true; if (target) strike(target); }
  }
  updateLoot(dt);
}
const targetText = () => target ? `Clic gauche : miner le ${NAMES[target.size]} (${Math.max(1, Math.ceil(target.hp / PICKS[profile.pick].power))} coups)` : '';

const holdingPick = () => pick.visible;
onTool(() => !!pick?.visible);

export { mines, loot, holdingPick, addNodes, updateMining, swingPick, targetText };
