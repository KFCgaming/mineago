// MINEAGO : habitants de la vallée, dialogues et suivi des quêtes. Les récompenses sont décidées par le serveur.
import * as THREE from 'three';
import { V3, UP, scene } from '../core/engine.js';
import { $ } from '../core/settings.js';
import { addSphereCollider } from '../core/physics.js';
import { player, state } from '../player/player.js';
import { createAvatar } from '../player/avatar.js';
import { placeOf } from '../world/terrain.js';
import { tone } from '../audio/sounds.js';
import { notify } from '../ui/notify.js';
import { createPanel } from '../ui/panels.js';
import { sprite } from '../net/remote.js';
import { net } from '../net/net.js';
import { NPCS, npcById, questById, quests, current, dialogue, mark, objective, goalOf } from '../../../shared/quests.js';
import { profile, onProfile, questTalk, questDrop, questVisit } from './profile.js';

const EYE = 0.73, TALK = 2.8, today = () => new Date().toDateString();
const people = NPCS.map((n, i) => ({ ...n, i, head: new V3(n.x, n.y + EYE, n.z), avatar: null, tag: null, mark: null, posed: false }));
for (const n of people) addSphereCollider(n.x, n.y + 0.45, n.z, 0.3);

/* ---------- Étiquettes ---------- */
function drawName(n) {
  const g = n.tag.userData.g, W = g.canvas.width, H = g.canvas.height, m = mark(profile, n.id, today());
  if (n.mark === m) return;
  n.mark = m;
  g.clearRect(0, 0, W, H);
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.strokeStyle = 'rgba(5,8,14,.85)'; g.lineWidth = 10;
  const line = (t, y, size, color) => { g.font = `900 ${size}px "Trebuchet MS", sans-serif`; g.strokeText(t, W / 2, y, W - 16); g.fillStyle = color; g.fillText(t, W / 2, y, W - 16); };
  if (m) line(m, 62, 104, m === '?' ? '#7be39a' : '#ffc94a');
  line(n.name, 158, 40, '#ffffff');
  n.tag.material.map.needsUpdate = true;
}
const clearMarks = () => { for (const n of people) n.mark = null; };

/* ---------- Dialogue ---------- */
let near = null, speaker = null, talkText = '', view = null, lastTalk = 0;
const panel = createPanel({ name: 'dialogue', w: 1.16, h: 0.74, scale: 640, view(ui) {
  if (!speaker) return;
  ui.text(speaker.name, 30, 42, { size: 32, color: '#ffc94a', bold: 900, max: ui.W - 60 });
  if (view?.title) ui.text(view.title, 30, 82, { size: 22, color: '#9fe3b4', max: ui.W - 60 });
  ui.wrap(talkText, 30, view?.title ? 122 : 98, ui.W - 60, { size: 25 });
  if (view?.reward) ui.text(`Récompense : ${view.reward.rust} rouilles et ${view.reward.coins} pièces`, 30, 292, { size: 22, color: '#ffd98a' });
  const list = [...(view?.choices || []).slice(0, 2).map(c => [c.label, () => answer(c.q), { color: '#ffc94a', ink: '#2b1a08' }]), [view?.choices.length ? 'Plus tard' : 'Au revoir', endTalk, {}]];
  list.forEach(([label, fn, o], i) => ui.button(label, 30, ui.H - 62 * (list.length - i) - 8, ui.W - 60, 54, fn, { size: 23, ...o }));
} });
panel.mesh.visible = false;
const aside = new V3();
function talkTo(n = near) {
  if (!n) return;
  if (speaker === n && view?.choices.length) return answer(view.choices[0].q); // E une seconde fois : accepter
  if (speaker === n) return endTalk();
  speaker = n;
  view = dialogue(profile, n.id, today());
  talkText = view.text;
  // Le panneau se place à côté de l'habitant, tourné vers le joueur
  aside.subVectors(player.head, n.head).setY(0).normalize();
  const a = Math.atan2(aside.x, aside.z);
  panel.mesh.rotation.y = a;
  panel.mesh.position.copy(n.head).addScaledVector(aside, 0.5).add(new V3(0.86, 0.12, 0).applyAxisAngle(UP, a));
  panel.mesh.visible = panel.dirty = true;
  tone(360 + n.i * 12, 520 + n.i * 14, 0.12, 0.2, 'triangle');
}
function answer(q) {
  if (!speaker) return;
  const r = questTalk(q, speaker.id);
  lastTalk = performance.now();
  if (r.ok) { talkText = r.say; view = { choices: [] }; tone(560, 980, 0.2, 0.25); tracked = q; }
  notify(r.message);
  clearMarks();
  panel.dirty = true;
}
function endTalk() { speaker = null; view = null; panel.mesh.visible = false; }

/* ---------- Suivi ---------- */
let tracked = null, before = {};
const activeIds = () => Object.keys(quests(profile).active);
const track = id => { tracked = id; };
const trackedId = () => { const list = activeIds(); if (!list.includes(tracked)) tracked = list[0] || null; return tracked; };
onProfile(p => {
  const now = Object.fromEntries(Object.entries(quests(p).active).map(([id, a]) => [id, `${a.k}:${a.n}`]));
  for (const id in now) if (before[id] && before[id] !== now[id] && performance.now() - lastTalk > 1500) { notify(`${questById(id).title} : ${objective(p, id)}`); tone(620, 930, 0.12, 0.2); }
  before = now;
  clearMarks();
});
const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 70, 14, 1, true), new THREE.MeshBasicMaterial({ color: 0xffc94a, transparent: true, opacity: 0.22, depthWrite: false, fog: false, toneMapped: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
beacon.visible = false;
beacon.userData.noAO = true;
scene.add(beacon);

// Une pose fixe, calculée une seule fois : les habitants ne bougent pas
const yaw = new THREE.Quaternion(), to = new V3(), hands = [-1, 1].map(() => ({ pos: new V3(), quat: new THREE.Quaternion(), grip: false, held: null }));
function pose(n) {
  yaw.setFromAxisAngle(UP, n.a);
  hands.forEach((h, i) => { h.pos.set(i ? 0.34 : -0.34, -0.62, -0.16).applyQuaternion(yaw).add(n.head); h.quat.copy(yaw); });
  n.avatar.pose(n.head, yaw, hands, EYE);
  n.posed = true;
}
let clock = 0, build = 0, text = '';
function updateQuests(dt) {
  clock += dt; build -= dt;
  const outside = placeOf(player.head) === -2;
  near = null;
  let close = TALK;
  for (const n of people) {
    const d = n.head.distanceTo(player.head), shown = outside && d < 60;
    if (shown && !n.avatar && build <= 0) { // un personnage à la fois, pour ne pas saccader
      build = 0.25;
      n.avatar = createAvatar(0x8a6a4a, 0.6);
      n.avatar.setLook(n.look);
      n.tag = sprite(1.3, 0.5, 512);
      n.tag.position.copy(n.head).y += 0.66;
      scene.add(n.avatar.root, n.tag);
    }
    if (!n.avatar) continue;
    n.avatar.root.visible = shown;
    n.tag.visible = shown && d < 34;
    if (!shown) continue;
    if (!n.posed) pose(n);
    n.avatar.setFur(d < 7);
    if (n.tag.visible) drawName(n);
    if (d < close && state.playing) { close = d; near = n; }
  }
  if (speaker && (speaker.head.distanceTo(player.head) > 5 || !outside)) endTalk();
  // VR : toucher l'habitant, ou le viser et appuyer sur la gâchette
  if (state.inVR && near && speaker !== near && !state.paused) for (const h of player.hands) {
    if (!h.tracked) continue;
    to.subVectors(near.head, h.pos).y -= 0.2;
    if (to.length() < 0.42 || (h.triggerDown && to.normalize().dot(h.ray) > 0.9)) { talkTo(near); break; }
  }
  const id = trackedId(), goal = id && goalOf(profile, id);
  beacon.visible = !!goal && outside && state.playing && Math.hypot(goal.x - player.head.x, goal.z - player.head.z) > 14;
  if (beacon.visible) { beacon.position.set(goal.x, goal.y + 30, goal.z); beacon.material.opacity = 0.16 + Math.sin(clock * 2.5) * 0.05; }
  if (clock % 0.5 < dt) {
    if (!net.online && state.playing) questVisit([player.head.x, player.head.y, player.head.z]);
    const item = id && current(profile, id)?.item, line = id ? `${objective(profile, id)}${item ? ` (tu portes : ${item})` : ''}${goal ? `, à ${Math.round(Math.hypot(goal.x - player.head.x, goal.z - player.head.z))} m` : ''}` : '';
    if (line !== text) { text = line; $('quest').textContent = line; $('quest').hidden = !line; }
  }
}
const talkHint = () => speaker ? view?.choices.length ? 'Répondre' : 'Au revoir' : near ? 'Parler' : '';
const talkPrompt = () => speaker ? `E : ${view?.choices.length ? view.choices[0].label : 'au revoir'}` : near ? `E : parler à ${near.name}` : '';

/* ---------- Journal, dans le menu pause ---------- */
function questsView(ui, x, y, w) {
  const ids = activeIds(), shown = trackedId();
  ui.text(ids.length ? 'Quêtes en cours' : 'Aucune quête en cours', x, y + 14, { size: 26, color: '#c9d6e6' });
  ids.slice(0, 6).forEach((id, i) => {
    const t = y + 42 + i * 76, item = current(profile, id)?.item;
    ui.text(questById(id).title, x, t + 18, { size: 24, color: id === shown ? '#ffc94a' : '#ffffff', max: w - 300 });
    ui.text(objective(profile, id) + (item ? `. Tu portes : ${item}` : ''), x, t + 48, { size: 20, color: '#c9d6e6', max: w - 300 });
    ui.button(id === shown ? 'Suivie' : 'Suivre', x + w - 286, t + 6, 130, 50, () => track(id), { size: 21, ...(id === shown ? { color: '#ffc94a', ink: '#2b1a08' } : {}) });
    ui.button('Abandonner', x + w - 146, t + 6, 146, 50, () => notify(questDrop(id).message), { size: 21, color: '#7a2f2a' });
  });
  const waiting = people.filter(n => mark(profile, n.id, today()) === '!'), top = y + 60 + Math.max(1, ids.length) * 76;
  const d = n => Math.hypot(n.x - player.head.x, n.z - player.head.z);
  ui.text(waiting.length ? 'Ils ont besoin de toi' : 'Personne n\'a besoin d\'aide pour l\'instant. Certaines quêtes reviennent chaque jour.', x, top, { size: 22, color: '#c9d6e6', max: w });
  waiting.sort((a, b) => d(a) - d(b)).slice(0, Math.max(1, Math.floor((y + 640 - top) / 34))).forEach((n, i) => { ui.text(`!  ${n.name}`, x, top + 36 + i * 34, { size: 22, color: '#ffc94a' }); ui.text(`à ${Math.round(d(n))} m`, x + w, top + 36 + i * 34, { size: 21, align: 'right' }); });
}

export { people, updateQuests, talkTo, talkHint, talkPrompt, questsView, activeIds, trackedId, npcById };
