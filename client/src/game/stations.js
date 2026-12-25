// MINEAGO : Boutique, forge, recycleur et panneaux du staff.
import * as THREE from 'three';
import { V3, scene } from '../core/engine.js';
import { inZone, bake, box, collide, sign, withFrame, buildZones, eulerQ } from '../world/builder.js';
import { cyl, barrel, crate } from '../world/props.js';
import { STAFF, SHOPS } from '../../../shared/valley.js';
import { burst } from '../world/effects.js';
import { panels, createPanel, refreshPanels } from '../ui/panels.js';
import { notify } from '../ui/notify.js';
import { goal } from '../ui/goals.js';
import { tone } from '../audio/sounds.js';
import { player, state } from '../player/player.js';
import { createAvatar, avatar } from '../player/avatar.js';
import { gem } from '../player/wear.js';
import { MINES } from '../../../shared/mines.js';
import { COSMETICS, RARITY, SLOTS, findCosmetic } from '../../../shared/cosmetics.js';
import { PICKS, BAGS, MAX_LEVEL, levelPrice, bagValue } from '../../../shared/economy.js';
import { profile, access, onProfile, act } from './profile.js';
import { playersView } from '../ui/pause.js';
import { GOLD, admin, places, row, placesGrid, sticks, themeButtons, wealth, things, hours, toggleFly } from './admin.js';

const IRON = 0x767c88, BRASS = 0xd79a2b;
const fmt = n => Math.round(n).toLocaleString('fr-FR');
function run(rule, ...args) {
  const r = act(rule, ...args);
  notify(r.message);
  tone(r.ok ? 660 : 200, r.ok ? 990 : 110, 0.22, 0.3, r.ok ? 'sine' : 'square');
  return r.ok;
}

/* ---------- Mobilier du chalet ---------- */
const HOPPER = new V3(-7.4, 1.95, 8.6), dummyHead = new V3(7.6, 1.02, 9.3);
inZone('stations', () => {
  sign('BOUTIQUE', 8.66, 3, 6.3, 2.6, 0.55, { ry: -Math.PI / 2, size: 140 });
  sign('FORGE', 8.66, 3, 12.8, 2.6, 0.55, { ry: -Math.PI / 2, size: 140, fg: '#ff9d6b' });
  sign('RECYCLEUR', -8.66, 3, 5.9, 2.4, 0.55, { ry: Math.PI / 2, size: 130, fg: '#9af0c0' });
  bake('wood', cyl(0.5, 0.58, 0.28, 24), 0x5e4029, 7.6, 0.14, 9.3); // estrade du mannequin
  collide(7.6, 0.14, 9.3, 0.45, 0.14, 0.45);
  // Recycleur : cuve, entonnoir, tuyaux et voyant
  const { x, z } = HOPPER, flat = eulerQ(Math.PI / 2, 0, 0);
  bake('metal', cyl(0.72, 0.85, 1.4, 24), 0x4f8a72, x, 0.7, z);
  bake('metal', cyl(0.95, 0.45, 0.55, 24), IRON, x, 1.66, z);
  bake('metal', new THREE.TorusGeometry(0.95, 0.045, 8, 30), BRASS, x, 1.93, z, { q: flat });
  for (const y of [0.2, 0.75, 1.28]) bake('metal', new THREE.TorusGeometry(0.84 - y * 0.08, 0.04, 8, 28), BRASS, x, y, z, { q: flat });
  for (const s of [-1, 1]) bake('metal', cyl(0.09, 0.09, 3.6, 12), 0xa8683c, x - 0.75, 1.8, z + s * 0.75);
  bake('light', cyl(0.16, 0.16, 0.05, 20), 0x9af0c0, x + 0.79, 0.98, z, { q: eulerQ(0, 0, Math.PI / 2) });
  collide(x, 0.95, z, 0.65, 0.95, 0.65);
  // Enclume et bazar
  box('metal', 7, 0.62, 15.2, 0.5, 0.13, 0.2, 0x4d525c);
  box('metal', 7, 0.36, 15.2, 0.2, 0.16, 0.14, 0x4d525c);
  box('wood', 7, 0.12, 15.2, 0.36, 0.12, 0.3, 0x5e4029);
  withFrame(8.1, 0, 16.4, 0.3, () => barrel());
  withFrame(8, 0, 3.2, 0.2, () => { crate(0.38); withFrame(0, 0.76, 0, 0.5, () => crate(0.26)); });
  withFrame(-8.1, 0, 3.2, 0.5, () => barrel());
});
for (const g of Object.values(buildZones())) scene.add(g);

/* ---------- Boutique ---------- */
const mannequin = createAvatar(0x2f9fb5);
scene.add(mannequin.root);
let tab = 'color', selected = null;
function preview() {
  const item = findCosmetic(selected);
  mannequin.setLook(item ? { ...profile.look, [item.slot]: item.id } : profile.look);
}
createPanel({ name: 'boutique', x: 8.62, y: 1.6, z: 6.3, ry: -Math.PI / 2, w: 3.2, h: 2.05, view(ui) {
  ui.text('Boutique', 36, 48, { size: 42, color: '#ffc94a', bold: 900 });
  ui.text(`${fmt(profile.coins)} pièces`, ui.W - 36, 48, { size: 34, align: 'right' });
  Object.entries(SLOTS).forEach(([slot, label], i) => ui.button(label, 36 + i * 256, 90, 240, 58, () => { tab = slot; selected = null; preview(); }, tab === slot ? GOLD : {}));
  COSMETICS.filter(c => c.slot === tab).forEach((c, i) => {
    const x = 40 + (i % 4) * 256, y = 176 + Math.floor(i / 4) * 144, owned = profile.owned.includes(c.id), on = profile.look[c.slot] === c.id;
    ui.button(c.name, x, y, 232, 120, () => { selected = c.id; preview(); }, { size: 24, border: RARITY[c.rarity], color: selected === c.id ? '#55749a' : '#25344c', sub: on ? 'Équipé' : owned ? 'Possédé' : `${fmt(c.price)} pièces` });
    if (c.color !== undefined) ui.swatch(x + 24, y + 24, 14, '#' + c.color.toString(16).padStart(6, '0'));
  });
  const item = findCosmetic(selected), y = ui.H - 200;
  if (item) {
    const owned = profile.owned.includes(item.id), on = profile.look[item.slot] === item.id;
    ui.text(`${item.name} (${item.rarity})`, 40, y + 45, { size: 30, color: RARITY[item.rarity] });
    ui.text('Regarde le mannequin pour voir le résultat.', 40, y + 86, { size: 22, color: '#c9d6e6' });
    ui.button(!owned ? `Acheter : ${fmt(item.price)} pièces` : on ? 'Retirer' : 'Équiper', ui.W - 430, y + 20, 390, 78, () => {
      if (run(owned ? 'equip' : 'buyCosmetic', item.id) && !owned) goal('shop');
      preview();
    }, { ...GOLD, size: 28 });
  } else ui.text("Choisis un objet pour l'essayer sur le mannequin.", 40, y + 58, { size: 28, color: '#c9d6e6' });
  ui.button('Bonus du jour : +100 pièces', 40, ui.H - 76, 420, 54, () => run('dailyBonus', new Date().toDateString()), { size: 24, color: '#2f6b4c' });
} });

/* ---------- Forge : niveaux, pioches et sacs ---------- */
createPanel({ name: 'forge', x: 8.62, y: 1.6, z: 12.8, ry: -Math.PI / 2, w: 2.7, h: 2.05, view(ui) {
  const max = profile.level >= MAX_LEVEL, price = levelPrice(profile.level), pick = PICKS[profile.pick + 1], bag = BAGS[profile.bagType + 1], W = ui.W - 72;
  ui.text(`Niveau ${profile.level} / ${MAX_LEVEL}`, 36, 50, { size: 42, color: '#ffc94a', bold: 900 });
  ui.text(`${fmt(profile.rust)} rouilles`, ui.W - 36, 50, { size: 32, align: 'right' });
  ui.text(`Mines accessibles : 1 à ${MINES.filter(m => profile.level >= m.levels[0]).length}`, 36, 104, { size: 26 });
  ui.bar(36, 134, W, 26, max ? 1 : profile.rust / price, '#ffc94a');
  ui.button(max ? 'Niveau maximum' : `Acheter le niveau ${profile.level + 1}`, 36, 182, W, 100, () => run('buyLevel'), { ...GOLD, size: 32, sub: max ? null : `${fmt(price)} rouilles` });
  ui.text(`Pioche : ${PICKS[profile.pick].name}`, 36, 328, { size: 26 });
  ui.button(pick ? pick.name : 'Meilleure pioche obtenue', 36, 354, W, 96, () => run('buyPick'), { size: 29, sub: pick ? `${fmt(pick.price)} rouilles, niveau ${pick.level}` : null });
  ui.text(`Sac : ${BAGS[profile.bagType].name}, ${BAGS[profile.bagType].capacity} cristaux`, 36, 500, { size: 26 });
  ui.button(bag ? bag.name : 'Plus grand sac obtenu', 36, 526, W, 96, () => run('buyBag'), { size: 29, sub: bag ? `${fmt(bag.price)} rouilles, ${bag.capacity} cristaux` : null });
} });

/* ---------- Recycleur ---------- */
let feed = [], feedTime = 0;
const feedMeshes = Array.from({ length: 10 }, () => { const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.1), gem(0xffffff)); m.visible = false; scene.add(m); return m; });
function recycle() {
  const colors = profile.bag.slice(0, 10).map(([m, s]) => MINES[m].colors[s % MINES[m].colors.length]);
  if (!run('recycle')) return;
  feed = colors;
  feedTime = 0;
  colors.forEach((c, i) => { feedMeshes[i].material.color.set(c); feedMeshes[i].material.emissive.set(c); });
  goal('recycle');
}
createPanel({ name: 'recycleur', x: -8.62, y: 1.6, z: 5.9, ry: Math.PI / 2, w: 2.4, h: 1.9, view(ui) {
  const count = profile.bag.length, cap = BAGS[profile.bagType].capacity;
  ui.text('Ton sac', 36, 50, { size: 42, color: '#9af0c0', bold: 900 });
  ui.text(`${count} / ${cap}`, ui.W - 36, 50, { size: 36, align: 'right' });
  ui.bar(36, 88, ui.W - 72, 28, count / cap, '#5fd89a');
  ['Petits', 'Moyens', 'Gros'].forEach((label, size) => {
    ui.text(label, 36, 164 + size * 48, { size: 28 });
    ui.text(String(profile.bag.filter(c => c[1] === size).length), ui.W - 36, 164 + size * 48, { size: 28, align: 'right' });
  });
  ui.text(`Valeur : ${fmt(bagValue(profile))} rouilles`, 36, 330, { size: 32, color: '#ffc94a' });
  ui.button('Recycler les cristaux', 36, 376, ui.W - 72, 108, recycle, { ...GOLD, size: 34 });
  ui.text(`Rouille : ${fmt(profile.rust)}`, 36, 550, { size: 28 });
  ui.text(`Pièces : ${fmt(profile.coins)}`, ui.W - 36, 550, { size: 28, align: 'right' });
} });

/* ---------- Comptoirs : les mêmes panneaux rejoignent celui dont le joueur s'approche ---------- */
const moving = ['recycleur', 'forge', 'boutique'].map((name, i) => { const { mesh } = panels.find(p => p.name === name); return { mesh, home: mesh.position.clone(), ry: mesh.rotation.y, x: [-3.45, -0.6, 2.65][i] }; });
const homeHopper = HOPPER.clone(), homeDummy = new V3(7.6, 1.02, 9.3);
let counter = null;
function visitShop() {
  const s = SHOPS.find(o => Math.hypot(o.x - player.head.x, o.z - player.head.z) < 32) || null;
  if (s === counter) return;
  counter = s;
  const at = (v, x, y, z) => s && v.set(s.x + x * Math.cos(s.a) + z * Math.sin(s.a), s.y + y, s.z - x * Math.sin(s.a) + z * Math.cos(s.a));
  for (const m of moving) { if (!at(m.mesh.position, m.x, 1.92, 2.36)) m.mesh.position.copy(m.home); m.mesh.rotation.y = s ? s.a + Math.PI : m.ry; }
  if (!at(HOPPER, -4.35, 1.5, -1.1)) HOPPER.copy(homeHopper);
  if (!at(dummyHead, 4.45, 0.92, 1.45)) dummyHead.copy(homeDummy);
}

/* ---------- Staff : mêmes outils que l'onglet Admin du menu pause ---------- */
createPanel({ name: 'moderateur', x: STAFF.x - 3.5, y: 1.5, z: STAFF.z + 5.36, ry: Math.PI, w: 2.35, h: 1.95, view(ui) {
  if (!access.staff) return ui.text('Réservé au staff', ui.W / 2, ui.H / 2, { size: 36, align: 'center' });
  ui.text('Outils modérateur', 32, 40, { size: 34, color: '#6fe08f', bold: 900 });
  placesGrid(ui, 32, 68, ui.W - 56, places, 3, 42, 18);
  row(ui, 32, 482, ui.W - 56, 62, sticks(), 21);
  row(ui, 32, 560, ui.W - 56, 72, themeButtons(), 23);
} });
for (const [name, s, allowed] of [['joueurs-moderateur', -1, 'staff'], ['joueurs-createur', 1, 'owner']]) createPanel({ name, x: STAFF.x + s * 0.18, y: 1.5, z: STAFF.z + 2.5, ry: s * Math.PI / 2, w: 2.5, h: 1.85, view(ui) {
  ui.text('Joueurs de ce serveur', 32, 44, { size: 34, color: '#8fc7ff', bold: 900 });
  if (access[allowed]) playersView(ui, 32, 84, ui.W - 64);
} });
createPanel({ name: 'createur', x: STAFF.x + 3.5, y: 1.5, z: STAFF.z + 5.36, ry: Math.PI, w: 2.35, h: 1.95, view(ui) {
  if (!access.owner) return ui.text('Réservé aux créateurs', ui.W / 2, ui.H / 2, { size: 36, align: 'center' });
  const [a, b] = wealth(), line = (y, list) => row(ui, 32, y, ui.W - 56, 66, list, 22);
  ui.text('Outils créateur', 32, 42, { size: 34, color: '#ff8a6b', bold: 900 });
  ui.text(`Niveau ${profile.level}`, ui.W - 32, 42, { size: 28, align: 'right' });
  line(76, a); line(152, b);
  line(228, [[state.fly ? 'Arrêter de voler' : 'Voler', toggleFly, state.fly ? GOLD : {}], ...sticks().slice(1)]);
  line(304, themeButtons());
  ui.text('Faire apparaître', 32, 396, { size: 23 });
  line(414, things); line(490, hours); line(566, [['Remplir mon sac de cristaux', admin('fill')]]);
} });

onProfile(p => {
  const last = p.bag[p.bag.length - 1];
  avatar.setLook(p.look);
  avatar.setBag(p.bagType, p.bag.length / BAGS[p.bagType].capacity, last ? MINES[last[0]].colors[0] : 0xffffff);
  preview();
  refreshPanels();
});

const dummyQ = new THREE.Quaternion(), up = new V3(0, 1, 0), dummyHands = [-1, 1].map(() => ({ pos: new V3(), quat: new THREE.Quaternion(), grip: false, held: null }));
let time = 0;
function updateStations(dt) {
  time += dt;
  visitShop();
  mannequin.root.visible = player.head.distanceTo(dummyHead) < 22;
  if (mannequin.root.visible) {
    dummyQ.setFromAxisAngle(up, (counter ? counter.a : Math.PI / 2) + Math.sin(time * 0.5) * 0.9);
    dummyHands.forEach((h, i) => { h.pos.set((i ? 1 : -1) * 0.38, -0.5 + Math.sin(time * 1.6 + i) * 0.03, -0.12).applyQuaternion(dummyQ).add(dummyHead); h.quat.copy(dummyQ); });
    mannequin.pose(dummyHead, dummyQ, dummyHands);
  }
  if (!feed.length) return;
  feedTime += dt; // les cristaux volent du joueur vers l'entonnoir
  feed.forEach((color, i) => {
    const m = feedMeshes[i], t = (feedTime - i * 0.11) / 0.6, before = m.visible;
    m.visible = t > 0 && t < 1;
    if (m.visible) { m.position.lerpVectors(player.head, HOPPER, t); m.position.y += Math.sin(t * Math.PI) * 0.7; m.rotation.set(t * 7, t * 5, 0); }
    else if (before) { burst(HOPPER, color, 12, 2.4); tone(300 + i * 70, 620 + i * 90, 0.1, 0.22); }
  });
  if (feedTime > 2.2) feed = [];
}

export { updateStations };
