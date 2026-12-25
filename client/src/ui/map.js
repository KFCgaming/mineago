// MINEAGO : carte interactive du menu pause, dessinée depuis le vrai relief. La téléportation est accordée par le serveur.
import { Q } from '../core/quality.js';
import { player, state } from '../player/player.js';
import { ride, leave } from '../game/carts.js';
import { profile } from '../game/profile.js';
import { mode } from '../game/modes.js';
import { people, activeIds, trackedId } from '../game/quests.js';
import { net, on, send } from '../net/net.js';
import { players } from '../net/remote.js';
import { tone } from '../audio/sounds.js';
import { notify } from './notify.js';
import { goalOf, mark } from '../../../shared/quests.js';
import { KINDS, PLACES, TRAVEL_WAIT, placeById } from '../../../shared/places.js';
import { BOUNDS, HOUSES, SHOPS, LODGE, STAFF, MILL, CHAPEL, BARN, SAWMILL, heightAt, waterNear, pathAmount, railDistance, zones } from '../../../shared/valley.js';

const WIDE = BOUNDS.x1 - BOUNDS.x0, TALL = BOUNDS.z1 - BOUNDS.z0, CELL = Q.level ? 1 : 2, W = Math.round(WIDE / CELL), H = Math.round(TALL / CELL);
const canvas = document.createElement('canvas');
canvas.width = W; canvas.height = H;
const g = canvas.getContext('2d');
let row = 0, image = null, dirty = () => {};
// Le fond est peint quelques lignes à la fois, pour ne pas figer l'image
function paintMap() {
  if (row >= H) return;
  image ??= g.createImageData(W, H);
  const d = image.data, end = Math.min(H, row + (Q.level ? 14 : 8));
  for (; row < end; row++) for (let i = 0; i < W; i++) {
    const x = BOUNDS.x0 + (i + 0.5) * CELL, z = BOUNDS.z0 + (row + 0.5) * CELL, h = heightAt(x, z), light = Math.max(0.45, Math.min(1.5, 1 + (heightAt(x + 2, z + 2) - h) * -0.16)), w = waterNear(x, z), q = zones(x, z);
    let c = q.relief > 0 ? [150, 146, 142] : q.tall > 0 ? [62, 92, 70] : q.forest > 0 ? [88, 122, 84] : [150, 168, 112];
    if (q.relief > 0 && h > 45) c = [226, 232, 240];
    if (railDistance(x, z) < -0.6) c = [70, 58, 58]; else if (pathAmount(x, z) > 0.5) c = [222, 196, 142];
    const l = w && w.d < 0 ? 1 : light;
    if (w && w.d < 0 && pathAmount(x, z) <= 0.5 && railDistance(x, z) >= -0.6) c = [74, 142, 190];
    const o = (row * W + i) * 4;
    d[o] = c[0] * l; d[o + 1] = c[1] * l; d[o + 2] = c[2] * l; d[o + 3] = 255;
  }
  if (row < H) { if (row % 112 < 15) { g.putImageData(image, 0, 0); dirty(); } return; }
  g.putImageData(image, 0, 0);
  image = null;
  const block = (o, w, h, color) => { g.save(); g.translate((o.x - BOUNDS.x0) / CELL, (o.z - BOUNDS.z0) / CELL); g.rotate(-(o.a || 0)); g.fillStyle = '#2b1d16'; g.fillRect((-w / 2 - 1) / CELL, (-h / 2 - 1) / CELL, (w + 2) / CELL, (h + 2) / CELL); g.fillStyle = color; g.fillRect(-w / 2 / CELL, -h / 2 / CELL, w / CELL, h / CELL); g.restore(); };
  for (const h of HOUSES) block(h, 6.5, 6, '#a4533c');
  for (const s of SHOPS) block(s, 11, 6, '#3f8f6c');
  for (const s of [MILL, CHAPEL, BARN, SAWMILL]) block(s, 8, 8, '#8a6a4a');
  block(LODGE, LODGE.hx * 2, LODGE.hz * 2, '#d79a2b'); block(STAFF, STAFF.hx * 2, STAFF.hz * 2, '#7a3b30');
  dirty();
}

/* ---------- Téléportation ---------- */
let went = -1e9, close = () => {}, chosen = null, kind = 'village', zoom = 1, center = { x: 0, z: 0 };
const onArrive = fn => { close = fn; }, onMapDirty = fn => { dirty = fn; };
function arrive(p) {
  player.yaw = p.a || 0; player.pitch = 0;
  for (const h of player.hands) { h.touching = false; h.pos.copy(player.head); h.prev.copy(h.pos); }
  state.vrReady = false;
  close();
  notify(p.name);
  tone(300, 1200, 0.35, 0.25);
}
function travel(id) {
  const p = placeById(id);
  if (!p) return;
  if (ride.cart) { const why = ride.cart.busy?.(); if (why) return notify(why); leave(); }
  if (net.online) return send('go', { id });
  const wait = Math.ceil(TRAVEL_WAIT - (performance.now() - went) / 1000);
  if (wait > 0) return notify(`Prochaine téléportation dans ${wait} s.`);
  went = performance.now();
  player.head.set(p.x, p.y, p.z);
  player.vel.set(0, 0, 0);
  arrive(p);
}
on('arrived', m => { const p = placeById(m.id); if (p) arrive(p); });

/* ---------- Affichage ---------- */
function select(p) { chosen = p.id; kind = p.kind; if (zoom > 1) center = { x: p.x, z: p.z }; }
function mapView(ui, x, y, w) {
  const h = ui.H - y - 24, mw = Math.round(h * WIDE / TALL), scale = h / TALL * zoom, hw = WIDE / zoom / 2, hh = TALL / zoom / 2;
  const cx = Math.min(BOUNDS.x1 - hw, Math.max(BOUNDS.x0 + hw, center.x)), cz = Math.min(BOUNDS.z1 - hh, Math.max(BOUNDS.z0 + hh, center.z));
  const at = o => [x + (o.x - cx + hw) * scale, y + (o.z - cz + hh) * scale], inside = ([a, b], m = 8) => a > x + m && a < x + mw - m && b > y + m && b < y + h - m;
  ui.image(canvas, (cx - hw - BOUNDS.x0) / CELL, (cz - hh - BOUNDS.z0) / CELL, hw * 2 / CELL, hh * 2 / CELL, x, y, mw, h);
  if (row < H) ui.text('Dessin de la carte...', x + mw / 2, y + h / 2, { size: 26, align: 'center' });
  // Lieux : un bouton rond chacun. Le lieu choisi est dessiné en dernier
  const size = zoom > 1 ? 30 : 22;
  for (const p of [...PLACES].sort((a, b) => (a.id === chosen) - (b.id === chosen))) {
    const s = at(p), big = p.id === chosen ? 8 : 0;
    if (inside(s)) ui.button(p.kind === 'mine' ? String(p.mine + 1) : '', s[0] - (size + big) / 2, s[1] - (size + big) / 2, size + big, size + big, () => select(p), { round: true, color: KINDS[p.kind][1], ink: '#1a1420', size: 17, border: p.id === chosen ? '#ffffff' : '#1a1420', edge: 3 });
  }
  const day = new Date().toDateString();
  for (const n of people) { const m = mark(profile, n.id, day), s = at(n); if (m && inside(s)) ui.text(m, s[0], s[1] - (zoom > 1 ? 20 : 13), { size: zoom > 1 ? 34 : 24, align: 'center', bold: 900, color: m === '?' ? '#7be39a' : '#ffe08f' }); }
  for (const id of activeIds()) { const q = goalOf(profile, id), s = q && at(q); if (s && inside(s)) ui.ring(s[0], s[1], id === trackedId() ? 19 : 13, '#ffc94a'); }
  for (const p of players.values()) { const s = at(p.head); if (p.seen && inside(s)) { ui.swatch(s[0], s[1], 8, '#0c1018'); ui.swatch(s[0], s[1], 6, mode.monsters.has(p.id) ? '#ff4a3d' : p.card.bot ? '#b0b6c2' : '#5fc8ff'); } }
  const me = at(player.head);
  if (inside(me, 2)) ui.arrow(me[0], me[1], player.yaw, zoom > 1 ? 17 : 14, '#ffffff');
  // Toucher la carte ailleurs : la recentrer
  ui.button('', x, y, mw, h, (px, py) => { if (zoom === 1) { zoom = 2.6; } center = { x: (px - x) / scale + cx - hw, z: (py - y) / scale + cz - hh }; }, { ghost: true });

  const rx = x + mw + 18, rw = w - mw - 18, p = chosen && placeById(chosen);
  ui.button(zoom > 1 ? 'Toute la carte' : 'Zoomer sur moi', rx, y, rw, 50, () => { zoom = zoom > 1 ? 1 : 2.6; center = { x: player.head.x, z: player.head.z }; }, { size: 21 });
  Object.entries(KINDS).forEach(([k, [label, color]], i) => ui.button(label, rx + (i % 2) * rw / 2, y + 62 + Math.floor(i / 2) * 48, rw / 2 - 6, 42, () => { kind = k; }, { size: 18, color: k === kind ? color : '#25344c', ink: k === kind ? '#1a1420' : '#ffffff' }));
  PLACES.filter(o => o.kind === kind).forEach((o, i) => ui.button(o.name, rx, y + 214 + i * 44, rw - 6, 38, () => select(o), { size: 18, color: o.id === chosen ? '#55749a' : '#25344c' }));
  if (!p) return ui.text('Choisis un lieu', rx + rw / 2, y + h - 40, { size: 21, align: 'center', color: '#c9d6e6', max: rw });
  ui.text(p.name, rx + rw / 2, y + h - 88, { size: 20, align: 'center', color: '#ffc94a', max: rw - 8 });
  ui.button(mode.running ? 'Pas pendant la manche' : 'S\'y téléporter', rx, y + h - 66, rw - 6, 62, () => travel(p.id), { size: 24, color: mode.running ? '#4a4048' : '#ffc94a', ink: mode.running ? '#ffffff' : '#2b1a08' });
}

export { mapView, paintMap, travel, onArrive, onMapDirty };
