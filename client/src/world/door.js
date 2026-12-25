// MINEAGO : portes des mines et de la Staff Room, protégées par des barrières laser.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { V3, scene, sun, UP } from '../core/engine.js';
import { addBoxCollider } from '../core/physics.js';
import { tone } from '../audio/sounds.js';
import { goal } from '../ui/goals.js';
import { notify } from '../ui/notify.js';
import { player, state } from '../player/player.js';
import { access, onProfile } from '../game/profile.js';
import { net, on, send } from '../net/net.js';
import { MINES, FRAMES } from '../../../shared/mines.js';
import { STAFF, refusal, zoneAt, outsideOf } from '../../../shared/access.js';
import { placeOf } from './terrain.js';
import { caveGroups, requestCave, cullCave } from './caves.js';
import { groups } from './decor.js';

const doors = [], buttons = [];
const capGeometry = new THREE.CylinderGeometry(0.11, 0.13, 0.12, 18);
const cap = color => new THREE.MeshLambertMaterial({ color, emissive: new THREE.Color(color).multiplyScalar(0.45) });
const red = cap(0xff4335), green = cap(0x3fd07a), blue = cap(0x4da3ff);

/* ---------- Barrières laser ---------- */
const beamMaterial = new THREE.MeshBasicMaterial({ color: 0xff2a1a, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
const metal = new THREE.MeshLambertMaterial({ color: 0x2c313c }), lightNo = new THREE.MeshBasicMaterial({ color: 0xff3020 }), lightYes = new THREE.MeshBasicMaterial({ color: 0x39e07a });
function makeLaser(w, h) {
  const root = new THREE.Group(), n = Math.round(h / 0.38), beams = [], lamps = [];
  for (let i = 0; i < n; i++) {
    const y = -h / 2 + (i + 0.5) * h / n;
    for (const r of [0.012, 0.045]) { const g = new THREE.CylinderGeometry(r, r, w, 6, 1, true); g.rotateZ(Math.PI / 2); g.translate(0, y, 0); beams.push(g); }
    for (const s of [-1, 1]) { const g = new THREE.SphereGeometry(0.035, 8, 6); g.translate(s * (w / 2 - 0.05), y, 0); lamps.push(g); }
  }
  const posts = [-1, 1].map(s => { const g = new THREE.BoxGeometry(0.12, h, 0.12); g.translate(s * w / 2, 0, 0); return g; });
  const rays = new THREE.Mesh(mergeGeometries(beams), beamMaterial), dots = new THREE.Mesh(mergeGeometries(lamps), lightNo);
  root.add(new THREE.Mesh(mergeGeometries(posts), metal), rays, dots);
  return { root, rays, dots };
}

// slide : déplacement local à l'ouverture ; spots : boutons [x, z] ; laser : distance de la barrière derrière la porte
function addDoor({ x, y = 0, z, a, w, h, slide, spots, material, mine = -1, name, laser }) {
  const id = doors.length, q = new THREE.Quaternion().setFromAxisAngle(UP, a), mesh = groups.door.clone();
  mesh.scale.set(w / 4, h / 3.36, 1);
  mesh.quaternion.copy(q);
  const home = new V3(x, y + h / 2, z), shift = new V3(...slide).applyQuaternion(q), gate = makeLaser(w - 0.1, h - 0.1), place = new V3(0, 0, laser).applyQuaternion(q).add(home);
  gate.root.position.copy(place);
  gate.root.quaternion.copy(q);
  gate.collider = addBoxCollider(place.x, place.y, place.z, w / 2, h / 2 + 0.3, 0.1, q);
  scene.add(gate.root);
  const door = { id, name, mine, mesh, home, shift, w, open: false, t: 0, cooldown: 0, gate, check: () => refusal(id, access), collider: addBoxCollider(x, y + h / 2, z, w / 2, h / 2, 0.13, q, 3) };
  mesh.position.copy(home);
  scene.add(mesh);
  doors.push(door);
  for (const [bx, bz] of spots) {
    const pos = new V3(bx, 0.88, bz).applyQuaternion(q).add(new V3(x, y, z)), base = groups.button.clone(), top = new THREE.Mesh(capGeometry, material);
    base.position.set(pos.x, y, pos.z);
    top.position.copy(pos);
    scene.add(base, top);
    addBoxCollider(pos.x, y + 0.4, pos.z, 0.13, 0.4, 0.13);
    buttons.push({ door, cap: top, pos, press: 0 });
  }
}
MINES.forEach((mine, i) => {
  const f = FRAMES[i];
  addDoor({ name: mine.name, mine: i, x: f.x - f.sin * 4.5, y: f.y, z: f.z - f.cos * 4.5, a: f.a, w: 4.6, h: 3.95, slide: [0, 3.8, 0], spots: [[1.6, 1.5], [1.6, -1.5]], material: red, laser: -0.45 });
});
const staffDoor = (name, x, z, dir, material) => addDoor({ name, x: STAFF.x + x, z: STAFF.z + z, a: 0, w: 2.1, h: 2.5, slide: [dir * 2.05, 0, 0], spots: [[-dir * 1.45, -0.6], [-dir * 1.45, 0.6]], material, laser: 0.35 });
staffDoor('la Staff Room', 0, -5.24, 1, blue);
staffDoor('la salle des modérateurs', -3.5, -0.74, 1, green);
staffDoor('la salle des créateurs', 3.5, -0.74, 1, red);

function refreshLasers() {
  for (const d of doors) {
    const free = !d.check();
    d.gate.collider.off = free;
    d.gate.rays.visible = !free;
    d.gate.dots.material = free ? lightYes : lightNo;
  }
}
onProfile(refreshLasers);

const loading = 'La mine se prépare encore, réessaie dans un instant.';
function pressDoor(button) {
  const door = button.door;
  if (door.cooldown > 0) return;
  door.cooldown = 0.8;
  button.press = 1;
  tone(520, 260, 0.12, 0.35, 'square');
  const why = door.open ? '' : door.check() || (door.mine >= 0 && !requestCave(door.mine) ? loading : '');
  if (why) { tone(160, 90, 0.3, 0.3, 'square'); return notify(why); }
  if (door.mine >= 0) goal('door');
  setDoor(door, !door.open);
  send('door', { d: door.id, open: door.open });
}
function setDoor(door, open) { if (door.open === open) return; door.open = open; tone(75, 48, 0.9, 0.35 * Math.max(0, 1 - door.home.distanceTo(player.head) / 40) + 0.001, 'sawtooth'); }
on('door', m => setDoor(doors[m.d], !!m.open));
on('enter', m => { m.doors.forEach((o, i) => { doors[i].open = !!o; }); refreshLasers(); });

const local = new V3();
let alarm = 0, flicker = 0;
function warn(text) {
  if (alarm > 0) return;
  alarm = 1.6;
  notify(text);
  tone(880, 620, 0.22, 0.35, 'square');
  setTimeout(() => tone(880, 620, 0.22, 0.35, 'square'), 260);
}
function updateDoor(dt) {
  const place = placeOf(player.head);
  alarm -= dt;
  flicker += dt;
  beamMaterial.opacity = (alarm > 0 ? 0.65 + 0.35 * Math.sin(flicker * 40) : 0.8 + 0.1 * Math.sin(flicker * 9)) * 0.9;
  for (const d of doors) {
    d.cooldown -= dt;
    // La porte se rouvre si le joueur se trouve dessous
    local.subVectors(player.head, d.home).applyQuaternion(d.collider.iq);
    if (!d.open && d.t > 0.02 && Math.abs(local.z) < 0.6 && Math.abs(local.x) < d.w / 2 && Math.abs(local.y) < 3) { d.open = true; if (!d.check()) send('door', { d: d.id, open: true }); }
    const target = d.open && (d.mine < 0 || caveGroups[d.mine]) ? 1 : 0;
    if (d.t !== target) {
      d.t = THREE.MathUtils.clamp(d.t + Math.sign(target - d.t) * dt * 0.75, 0, 1);
      d.mesh.position.copy(d.home).addScaledVector(d.shift, d.t);
      d.collider.center.copy(d.mesh.position);
      if (d.t === target && state.mineBlend < 0.5) sun.shadow.needsUpdate = true;
    }
    const near = d.home.distanceTo(player.head);
    d.gate.root.visible = d.t > 0 && near < 60;
    if (d.gate.rays.visible && d.t > 0.3 && near < 5 && Math.abs(local.x) < d.w / 2 && Math.abs(local.z - (d.mine < 0 ? 0.35 : -0.45)) < 0.55) warn(d.check());
    // Une grotte n'est dessinée que si elle peut être vue
    if (d.mine >= 0 && caveGroups[d.mine]) {
      const seen = place === d.mine || (d.t > 0 && near < 60);
      caveGroups[d.mine].visible = seen;
      if (seen) cullCave(d.mine, player.head);
    }
  }
  // Dernière sécurité : une zone interdite repousse le joueur, quelle que soit la façon dont il y est entré
  const zone = zoneAt(player.head.x, player.head.y, player.head.z), why = refusal(zone, access);
  if (why) { warn(why); player.head.set(...outsideOf(zone, access)); player.vel.set(0, 0, 0); state.vrReady = false; }
  else if (access.pass >= 0 && zone !== access.pass) access.pass = -1;
  for (const b of buttons) {
    b.press = Math.max(0, b.press - dt * 3);
    b.cap.position.y = b.pos.y - b.press * 0.06;
  }
}
on('tp', m => { access.pass = m.pass ?? -1; player.head.set(...m.p); player.vel.set(0, 0, 0); state.vrReady = false; });

export { doors, buttons, pressDoor, updateDoor, net };
