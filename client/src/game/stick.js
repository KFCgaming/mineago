// MINEAGO : Bâtons du staff, attachés à l'avant-bras gauche et saisissables (Grip en VR, T sur PC).
import * as THREE from 'three';
import { V3, scene } from '../core/engine.js';
import { player, state } from '../player/player.js';
import { avatar } from '../player/avatar.js';
import { makeStick } from '../player/tools.js';
import { setHolding, look } from '../player/pc.js';
import { pulse } from '../player/haptics.js';
import { burst } from '../world/effects.js';
import { tone } from '../audio/sounds.js';
import { notify } from '../ui/notify.js';
import { send } from '../net/net.js';
import { players } from '../net/remote.js';
import { access, onProfile } from './profile.js';

const stick = { kind: null, mesh: null, holder: null };
const allowed = kind => kind === 'moderator' ? access.staff : access.owner;
function equipStick(kind) {
  const same = stick.kind === kind;
  if (stick.mesh) scene.remove(stick.mesh);
  stick.holder = stick.mesh = stick.kind = null;
  if (same || !allowed(kind)) return;
  stick.kind = kind;
  scene.add(stick.mesh = makeStick(kind === 'moderator'));
}
onProfile(() => { if (stick.kind && !allowed(stick.kind)) equipStick(stick.kind); });
function toggleStick() {
  if (!stick.kind) return access.staff ? notify('Équipe d\'abord un bâton : menu pause, onglet Admin.') : undefined;
  const h = player.main;
  stick.holder = stick.holder || h.held ? null : h;
}
/* ---------- Coup de bâton : le serveur vérifie tout, puis expulse (feuillu) ou bannit (sceptre) ---------- */
let swing = 0, struck = true, cooldown = 0, target = null;
const to = new V3(), tip = new V3(), tipBefore = new V3(), tilt = new THREE.Quaternion(), X = new V3(1, 0, 0);
function swingStick() { if (swing > 0 || cooldown > 0) return; swing = 1; struck = false; tone(260, 120, 0.12, 0.12, 'triangle'); }
function aimPlayer() {
  let best = null, close = 3;
  for (const p of players.values()) { if (!p.seen) continue; const d = to.subVectors(p.head, player.head).length(); if (d < close && to.dot(look) / d > 0.72) { close = d; best = p; } }
  return best;
}
const stickText = () => stick.holder && !state.inVR ? target ? `Clic gauche : ${stick.kind === 'owner' ? 'bannir' : 'expulser'} ${target.card.name}` : 'Bâton en main : approche-toi d\'un joueur. T : ranger' : '';
function strike(p) {
  cooldown = 0.9;
  burst(p.head, stick.kind === 'owner' ? 0xff3048 : 0x6fe08f, 30, 3.5);
  tone(700, 90, 0.3, 0.35, 'square');
  if (!send('stick', { id: p.id, k: stick.kind })) notify('Le bâton fonctionne seulement en ligne.');
}
const offset = new V3();
let gripBefore = false;
function updateStick(dt) {
  const m = stick.mesh, h = player.main;
  setHolding(!!stick.holder || holdingTool());
  cooldown -= dt;
  if (!m) { target = null; return; }
  if (state.inVR) {
    if (h.grip && !gripBefore && !h.held && h.pos.distanceTo(m.position) < 0.3) stick.holder = h;
    if (!h.grip) stick.holder = null; // lâché : il retourne sur le bras
    gripBefore = h.grip;
  }
  if (stick.holder) {
    swing = Math.max(0, swing - dt * 3.2);
    m.quaternion.copy(h.quat).multiply(tilt.setFromAxisAngle(X, state.inVR ? -0.35 : -0.25 - Math.sin(swing * Math.PI) * 1.35));
    m.position.set(0, 0.16, 0).applyQuaternion(m.quaternion).add(h.pos);
    tip.set(0, 0.42, 0).applyQuaternion(m.quaternion).add(m.position);
    target = state.inVR ? null : aimPlayer();
    if (!state.inVR && swing < 0.55 && !struck) { struck = true; if (target) strike(target); }
    // En VR, il faut vraiment toucher le joueur, avec un geste franc
    const speed = tip.distanceTo(tipBefore) / Math.max(dt, 0.001);
    if (state.inVR && cooldown <= 0 && speed > 1.6 && speed < 40) for (const p of players.values()) if (p.seen && Math.min(to.subVectors(p.head, tip).length(), to.copy(p.head).setY(p.head.y - 0.4).sub(tip).length()) < 0.36) { strike(p); pulse(h, 1, 90); break; }
    tipBefore.copy(tip);
    return;
  }
  target = null;
  const arm = avatar.arms[player.off === player.hands[0] ? 0 : 1].lower;
  m.quaternion.copy(arm.quaternion);
  m.position.copy(arm.position).add(offset.set(player.off.side * 0.075, 0, 0).applyQuaternion(arm.quaternion));
}

let holdingTool = () => false; // réglé par mining.js, qui connaît la pioche
const onTool = fn => { holdingTool = fn; };

export { swingStick, stickText, onTool, stick, equipStick, toggleStick, updateStick };
