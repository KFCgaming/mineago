// MINEAGO : modes Monstre et Sandbox côté joueur. Le serveur décide de tout : ici, seulement l'affichage et les gestes.
import * as THREE from 'three';
import { V3, scene } from '../core/engine.js';
import { $ } from '../core/settings.js';
import { player, state } from '../player/player.js';
import { avatar } from '../player/avatar.js';
import { look } from '../player/pc.js';
import { pulse } from '../player/haptics.js';
import { makePick } from '../player/tools.js';
import { kit, wood, metal, gem, S, C, T } from '../player/wear.js';
import { burst } from '../world/effects.js';
import { tone, noiseHit } from '../audio/sounds.js';
import { notify } from '../ui/notify.js';
import { net, on, send } from '../net/net.js';
import { players, drawTag } from '../net/remote.js';
import { FORMS, ARENAS, formOf, bestForm, clearLine } from '../../../shared/modes.js';
import { heightAt } from '../../../shared/valley.js';
import { profile, access, onProfile } from './profile.js';
import { holdingPick } from './mining.js';
import { onTool } from './stick.js';

const MONSTER = { color: 'nuit', hat: 'cornes', arms: 'gantelets', extra: null };
const mode = { name: 'normal', phase: '', arena: null, end: 0, monsters: new Map(), alive: 0, catches: 0, first: 0, host: 0, bots: 0, behaviour: 'balade', result: '', wanted: null,
  get form() { return this.monsters.get(net.id) || null; }, get running() { return this.name === 'monstre' && this.phase === 'partie'; }, get hunting() { return this.running && !!this.form; }, get isHost() { return this.host === net.id; } };

/* ---------- Armes des monstres : manche vers +y, attaque vers -z ---------- */
const box = (x, y, z) => new THREE.BoxGeometry(x, y, z), cone = (r, h, n = 12) => new THREE.ConeGeometry(r, h, n), R = Math.PI / 2;
const handle = (add, l = 0.75, color = 0x4a2f22) => add(C(0.02, 0.026, l, 12), wood(color), 0, l / 2 - 0.2, 0);
const WEAPONS = {
  normal({ add }) { for (let k = -1; k <= 1; k++) add(cone(0.014, 0.17), gem(0xff3048), k * 0.036, 0, -0.17, -R); },
  pelle({ add }) { handle(add); add(box(0.2, 0.26, 0.018), metal(0x9aa4b2), 0, 0.62, -0.03, -0.25); add(T(0.05, 0.012), wood(0x4a2f22), 0, -0.24, 0); },
  grappin({ add }) { handle(add, 0.4); add(C(0.045, 0.045, 0.2), metal(0x5b606c), 0, 0.2, -0.06, R); for (let k = 0; k < 3; k++) add(T(0.09, 0.014, 2.4), metal(0xd79a2b), 0, 0.2, -0.24, 0, k * 2.09, 0); },
  marteau({ add }) { handle(add, 0.85); add(box(0.2, 0.2, 0.36), metal(0x6a717e, 0.4), 0, 0.6, 0); for (const s of [-1, 1]) add(box(0.23, 0.23, 0.04), metal(0xd79a2b), 0, 0.6, s * 0.18); },
  mangeur({ add }) { for (const s of [-1, 1]) { const j = add(new THREE.SphereGeometry(0.19, 20, 10, 0, 6.29, 0, R), metal(0x3a1f2c, 0.5), 0, s * 0.03, -0.2, s < 0 ? Math.PI - 0.35 : 0.35); j.scale.y = 0.7; for (let k = 0; k < 7; k++) { const a = (k / 6 - 0.5) * 2.6; add(cone(0.018, 0.07, 6), gem(0xf4f0e0), Math.sin(a) * 0.16, s * 0.015, -0.2 - Math.cos(a) * 0.16, s > 0 ? Math.PI : 0); } } },
  pioche: k => { k.root.add(makePick(5)); },
  perceuse({ add }) { add(box(0.12, 0.16, 0.26), metal(0xd7801f, 0.4), 0, 0.06, -0.08); add(C(0.05, 0.06, 0.1), metal(0x5b606c), 0, 0.06, -0.26, R); add(cone(0.062, 0.36, 7), metal(0xc6cedb, 0.15), 0, 0.06, -0.48, -R).name = 'foret'; for (let k = 0; k < 4; k++) add(T(0.054 - k * 0.012, 0.007), metal(0x767c88), 0, 0.06, -0.36 - k * 0.07); },
  couteaux({ add }) { for (let k = -1; k <= 1; k++) { add(box(0.012, 0.03, 0.26), metal(0xdfe8f4, 0.12), k * 0.05, 0.02, -0.22, 0, -k * 0.2); add(box(0.022, 0.036, 0.09), wood(0x2a1a1c), k * 0.035, 0.02, -0.06, 0, -k * 0.2); } }
};
function makeWeapon(form) { const k = kit(); WEAPONS[form](k); k.root.visible = false; scene.add(k.root); return k.root; }
let own = null, ownForm = null, swing = 0, wait = 0, target = null;
onTool(() => holdingPick() || !!own?.visible);
function dress() { // tenue du joueur : monstre pendant la manche, sinon ses cosmétiques
  const form = mode.running ? mode.form : null;
  if (form === ownForm) return;
  ownForm = form;
  if (own) scene.remove(own);
  own = form && makeWeapon(form);
  avatar.setLook(form ? MONSTER : profile.look);
}
onProfile(() => { if (ownForm) avatar.setLook(MONSTER); });

/* ---------- Limite de l'arène : un voile rouge qui suit le terrain ---------- */
let fence = null, fenced = null;
function showArena() {
  const a = mode.name === 'monstre' && mode.phase !== '' ? mode.arena : null;
  if (a === fenced) return;
  fenced = a;
  if (fence) { scene.remove(fence); fence.geometry.dispose(); fence = null; }
  if (!a) return;
  const n = 96, position = [], color = [], index = [];
  for (let k = 0; k <= n; k++) {
    const t = k / n * Math.PI * 2, x = a.x + Math.sin(t) * a.r, z = a.z + Math.cos(t) * a.r, y = heightAt(x, z);
    position.push(x, y - 0.6, z, x, y + 3.2, z); color.push(0.75, 0.07, 0.12, 0, 0, 0);
    if (k < n) index.push(k * 2, k * 2 + 2, k * 2 + 1, k * 2 + 1, k * 2 + 2, k * 2 + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3)); g.setIndex(index);
  fence = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  fence.name = 'arene';
  scene.add(fence);
}

/* ---------- Messages du serveur ---------- */
function reset(name) { Object.assign(mode, { name, phase: '', monsters: new Map(), alive: 0, first: 0, result: '' }); if (name !== 'sandbox' && !access.owner) state.fly = false; }
on('enter', m => { reset(m.room.mode || 'normal'); if (mode.name === 'monstre') notify('Mode Monstre : la manche va bientôt commencer.'); if (mode.name === 'sandbox') notify('Sandbox : menu pause, onglet Modes.'); });
on('lost', () => reset('normal'));
on('mode', m => {
  const before = mode.phase;
  mode.arena = ARENAS.find(a => a.id === m.arena) || null;
  Object.assign(mode, { name: m.mode, phase: m.phase, end: performance.now() + m.left * 1000, monsters: new Map(m.monsters), alive: m.alive, first: m.first, host: m.host, bots: m.bots, behaviour: m.behaviour, result: m.result });
  if (mode.name !== 'monstre' || before === m.phase) return;
  if (m.phase === 'partie') { mode.catches = 0; notify(`${mode.arena?.name || 'Arène'} : ${mode.form ? `tu es le monstre (${formOf(mode.form).name}) ! Attrape tout le monde.` : 'fuis ! Le monstre arrive dans 5 secondes.'}`); tone(220, 90, 0.7, 0.3, 'sawtooth'); }
  if (m.phase === 'fin') { notify(m.result); tone(520, 1040, 0.5, 0.3); }
});
on('caught', m => {
  if (m.by === net.id) mode.catches++;
  if (m.id === net.id) { notify('Attrapé ! Tu rejoins les monstres.'); tone(500, 60, 0.7, 0.4, 'sawtooth'); burst(player.head, 0xff3048, 40, 3.5); for (const h of player.hands) pulse(h, 1, 250); }
  else { notify(m.text); const p = players.get(m.id); if (p) burst(p.head, 0xff3048, 30, 3); }
});
on('swipe', m => { const p = players.get(m.id); if (!p || p.head.distanceTo(player.head) > 40) return; tone(200, 80, 0.15, 0.15, 'sawtooth'); if (m.form === 'marteau') { burst(p.head, 0xd79a2b, 26, 4); noiseHit(200, 0.3, 0.3, 0.7); } });

/* ---------- Gestes ---------- */
const to = new V3();
function strike() {
  if (!mode.hunting) return false;
  if (wait > 0) return true;
  const f = formOf(mode.form);
  wait = f.wait;
  swing = 1;
  send('hunt');
  tone(260, 90, 0.18, 0.2, 'sawtooth');
  if (f.id === 'marteau') { burst(player.head, 0xd79a2b, 26, 4); noiseHit(200, 0.3, 0.3, 0.7); }
  if (f.reach > 6) { to.copy(look).multiplyScalar(state.inVR ? 0 : 1); if (state.inVR) to.set(0, 0, -1).applyQuaternion(player.headQ); for (let k = 1; k < 6; k++) burst(to.clone().multiplyScalar(k * f.reach / 6).add(player.head), f.id === 'grappin' ? 0xd79a2b : 0xdfe8f4, 3, 0.4, 0, 0.4); }
  return true;
}
const huntText = () => mode.hunting ? target ? `Clic gauche : attraper ${target.card.name}` : 'Trouve un survivant. Clic gauche : attaquer' : '';
const tilt = new THREE.Quaternion(), X = new V3(1, 0, 0);
function hold(mesh, h, angle) { mesh.position.copy(h.pos); mesh.quaternion.copy(h.quat).multiply(tilt.setFromAxisAngle(X, angle)); }
let line = '';
function updateModes(dt) {
  dress();
  showArena();
  wait -= dt; swing = Math.max(0, swing - dt * 3);
  target = null;
  if (mode.hunting) {
    const f = formOf(mode.form), view = state.inVR ? to.set(0, 0, -1).applyQuaternion(player.headQ).clone() : look;
    let best = f.reach;
    for (const p of players.values()) {
      if (!p.seen || mode.monsters.has(p.id)) continue;
      const d = to.subVectors(p.head, player.head).length();
      if (d < best && (d < 1 || to.dot(view) / d >= f.wide) && clearLine(player.head.toArray(), p.head.toArray())) { best = d; target = p; }
      if (state.inVR && wait <= 0) for (const h of player.hands) if (h.tracked && Math.min(h.pos.distanceTo(p.head), to.copy(p.head).setY(p.head.y - 0.4).distanceTo(h.pos)) < 0.42) { strike(); pulse(h, 1, 60); break; }
    }
    if (state.inVR && !state.paused && player.main.triggerDown) strike();
  }
  if (own) {
    own.visible = state.playing && !(state.inVR && !player.main.tracked);
    hold(own, player.main, (state.inVR ? -0.2 : 0.1) - Math.sin(swing * Math.PI) * 1.1);
    const drill = own.getObjectByName('foret');
    if (drill) drill.rotation.y += dt * (swing > 0 ? 30 : 6);
  }
  for (const p of players.values()) {
    const form = mode.running ? mode.monsters.get(p.id) || null : null;
    if (p.form !== form) {
      if (p.weapon) { scene.remove(p.weapon); p.weapon = null; }
      if (form) { p.avatar.setLook(MONSTER); p.weapon = makeWeapon(form); } else p.avatar.setLook(p.card.look);
      drawTag(p.tag, p.card, form ? 'MONSTRE' : '');
      p.form = form;
    }
    if (p.weapon) { p.weapon.visible = p.avatar.root.visible && p.seen; hold(p.weapon, p.hands[p.main ?? 1], 0.1); }
  }
  const left = Math.max(0, Math.ceil((mode.end - performance.now()) / 1000)), time = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
  const text = mode.name === 'monstre' ? mode.phase === 'partie' ? `${mode.form ? 'Tu es un MONSTRE' : 'Survis !'}   ${time}   Survivants : ${mode.alive}${mode.form ? `   Captures : ${mode.catches}` : ''}` : mode.phase === 'fin' ? `${mode.result}   Prochaine manche : ${time}` : `La manche commence dans ${time}` : mode.name === 'sandbox' ? `Sandbox   Robots : ${mode.bots}` : '';
  if (text !== line) { line = text; $('mode').textContent = text; $('mode').hidden = !text; $('mode').classList.toggle('danger', mode.hunting); }
}
const myForm = () => mode.wanted || bestForm(profile.level).id;
const chooseForm = id => { mode.wanted = id; send('mode', { a: 'form', v: id }); };

export { mode, FORMS, strike, huntText, updateModes, myForm, chooseForm };
