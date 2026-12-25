// MINEAGO : modes de jeu. Formes du monstre, arène et robots simples. Le serveur fait tourner la partie.
import { X, Z, HOUSES, SHOPS, LODGE, STAFF, MILL, CHAPEL, BARN, SAWMILL, FALLS, heightAt, waterNear, rectDistance } from './valley.js';
import { someTree } from './trees.js';
import { FRAMES, localX, localZ } from './mines.js';

const MODES = { normal: 'Exploration', monstre: 'Mode Monstre', sandbox: 'Sandbox' };
/* reach : portée en mètres ; wide : demi-ouverture du geste (cosinus) ; wait : secondes entre deux coups ; all : touche tout le monde à portée */
const FORMS = [
  { id: 'normal', name: 'Monstre', level: 1, reach: 2, wide: 0.5, wait: 0.8, text: 'Attrape à mains nues.' },
  { id: 'pelle', name: 'Pelle', level: 10, reach: 2.8, wide: 0.45, wait: 0.9, text: 'Un peu plus de portée.' },
  { id: 'grappin', name: 'Grappin', level: 20, reach: 8, wide: 0.96, wait: 4, text: 'Attrape de loin, mais lent à recharger.' },
  { id: 'marteau', name: 'Marteau', level: 30, reach: 3.6, wide: -1, wait: 2.2, all: true, text: 'Frappe le sol : touche tout autour.' },
  { id: 'mangeur', name: 'Mangeur', level: 40, reach: 3, wide: 0.1, wait: 1, text: 'Une bouche immense : pas besoin de viser.' },
  { id: 'pioche', name: 'Pioche', level: 50, reach: 3, wide: 0.5, wait: 0.45, text: 'Des coups très rapides.' },
  { id: 'perceuse', name: 'Perceuse', level: 60, reach: 4.2, wide: 0.75, wait: 0.7, text: 'Longue et rapide.' },
  { id: 'couteaux', name: 'Couteaux', level: 70, reach: 12, wide: 0.985, wait: 2.5, text: 'La plus longue portée.' }
];
const formOf = id => FORMS.find(f => f.id === id) || FORMS[0];
const bestForm = level => FORMS.findLast(f => f.level <= level);
const PHASES = { attente: 10, partie: 150, fin: 9 }, CROWD = 5; // secondes ; nombre minimal de participants, complété par des robots
const ARENAS = [
  { id: 'prairie', name: 'Grande Prairie', x: X(960), z: Z(885), r: 62 },
  { id: 'confluence', name: 'Hameau de la Confluence', x: X(1075), z: Z(1300), r: 50 },
  { id: 'ouest', name: 'Hameau de l\'Ouest', x: X(590), z: Z(570), r: 50 },
  { id: 'scierie', name: 'Bois de la Scierie', x: X(600), z: Z(1275), r: 50 }
];
const BEHAVIOURS = { balade: 'Se promener', suivre: 'Me suivre', fuir: 'Me fuir', statue: 'Rester sur place' };
const MAX_BOTS = 8, BOT_NAMES = ['Boulon', 'Rivet', 'Piston', 'Écrou', 'Gyro', 'Turbine', 'Ressort', 'Vapeur'];

// Bâtiments connus du serveur : boîtes tournées comme le décor. hx, hz : demi-tailles ; h : hauteur ; dx, dz : décalage dans le repère du bâtiment
const wall = (o, hx, hz, h, dx = 0, dz = 0) => { const c = Math.cos(o.a), s = Math.sin(o.a), x = o.x + dx * c + dz * s, z = o.z - dx * s + dz * c; return { x, z, c, s, hx, hz, y0: o.y - 1, y1: o.y + h, r: Math.hypot(hx, hz) }; };
const SIZES = [[3.3, 2.8, 7], [2.8, 2.3, 5], [3.1, 2.6, 7.5], [2.35, 2.05, 4], [3.1, 2.6, 7.5]];
const WALLS = [...HOUSES.map(h => wall(h, ...SIZES[h.kind])), wall(MILL, 1.8, 1.8, 7), wall(CHAPEL, 2.6, 4.2, 7, 0, 0.8), wall(CHAPEL, 1.45, 1.45, 11, 0, -3.6), wall(BARN, 4.4, 3.4, 7), ...SHOPS.flatMap(s => [wall(s, 5.3, 0.1, 3.5, 0, 2.6), wall(s, 0.1, 1.5, 3.5, -5.2, 1.1), wall(s, 0.1, 1.5, 3.5, 5.2, 1.1)])];
const cluttered = [...SHOPS, SAWMILL].map(s => [s.x, s.z, 6]), buildings = [...HOUSES.map(h => [h.x, h.z, 4.8]), ...[MILL, CHAPEL, BARN].map(s => [s.x, s.z, 6.5])];
const within = list => (x, z) => list.some(s => (s[0] - x) ** 2 + (s[1] - z) ** 2 < s[2] ** 2), inClutter = within(cluttered), nearBuilding = within(buildings);
function blocked(x, z, y = null) {
  if (rectDistance(LODGE, x, z) < 1 || rectDistance(STAFF, x, z) < 1 || inClutter(x, z)) return true;
  if (WALLS.some(w => { const dx = x - w.x, dz = z - w.z; return Math.abs(dx * w.c - dz * w.s) < w.hx + 0.6 && Math.abs(dx * w.s + dz * w.c) < w.hz + 0.6; })) return true;
  if (someTree(x, z, t => (t.x - x) ** 2 + (t.z - z) ** 2 < (t.trunk + 0.4) ** 2)) return true;
  if (FRAMES.some(f => Math.hypot(f.x - x, f.z - z) < 60 && localZ(f, x, z) < 1 && Math.abs(localX(f, x, z)) < 30)) return true;
  if (FALLS.some(f => Math.hypot(f.x - x, f.z - z) < 5)) return true;
  return y !== null && Math.abs(heightAt(x, z) - y) > 0.9;
}
// Rien entre deux points [x, y, z] ? Terrain, murs et troncs arrêtent un coup
function clearLine(a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], flat = dx * dx + dz * dz, n = Math.ceil(Math.hypot(dx, dy, dz) / 0.5);
  for (let k = 1; k < n; k++) { const t = k / n; if (heightAt(a[0] + dx * t, a[2] + dz * t) > a[1] + dy * t) return false; }
  for (const w of WALLS) {
    if (Math.hypot((a[0] + b[0]) / 2 - w.x, (a[2] + b[2]) / 2 - w.z) > w.r + Math.sqrt(flat) / 2) continue;
    // Entrée et sortie du segment dans la boîte, axe par axe
    const px = a[0] - w.x, pz = a[2] - w.z;
    let t0 = 0, t1 = 1;
    for (const [p, d, lo, hi] of [[px * w.c - pz * w.s, dx * w.c - dz * w.s, -w.hx, w.hx], [px * w.s + pz * w.c, dx * w.s + dz * w.c, -w.hz, w.hz], [a[1], dy, w.y0, w.y1]]) {
      if (Math.abs(d) < 1e-6) { if (p < lo || p > hi) t0 = 2; continue; }
      const u = (lo - p) / d, v = (hi - p) / d;
      t0 = Math.max(t0, Math.min(u, v)); t1 = Math.min(t1, Math.max(u, v));
    }
    if (t0 <= t1) return false;
  }
  if (flat < 0.01) return true;
  return !someTree((a[0] + b[0]) / 2, (a[2] + b[2]) / 2, o => { const t = ((o.x - a[0]) * dx + (o.z - a[2]) * dz) / flat; return t > 0 && t < 1 && Math.hypot(a[0] + dx * t - o.x, a[2] + dz * t - o.z) < o.trunk * 0.7; });
}
// Sol, ou surface de l'eau quand il nage
const floorAt = (x, z) => { const w = waterNear(x, z), h = heightAt(x, z); return w && w.d < 0 ? Math.max(h, w.y - 0.35) : h; };
function makeBot(id, name, x, z) { return { id, name, x, z, y: floorAt(x, z), a: Math.random() * 6.28, v: 0, step: 0, goal: null, rest: 0, side: Math.random() < 0.5 ? 1 : -1, stuck: 0 }; }
// Avance vers une cible en contournant les obstacles. Un détour garde le même côté un moment, pour ne pas hésiter devant un mur
const TURNS = [0.5, 1, 1.6, 2.4], inTrunk = (x, z) => someTree(x, z, t => (t.x - x) ** 2 + (t.z - z) ** 2 < (t.trunk + 0.2) ** 2);
function moveBot(b, tx, tz, speed, dt, area = null) {
  const want = Math.atan2(-(tx - b.x), -(tz - b.z)), far = Math.hypot(tx - b.x, tz - b.z), trapped = blocked(b.x, b.z);
  b.lock = Math.max(0, (b.lock || 0) - dt);
  if (speed <= 0 || far < 0.3) { b.v = 0; return far; }
  const turns = [0, ...(b.lock > 0 ? [...TURNS, ...TURNS.map(t => -t)] : TURNS.flatMap(t => [t, -t]))];
  for (const turn of turns) {
    const a = want + turn * b.side, probe = Math.min(1.1, Math.max(0.5, far)), x = b.x - Math.sin(a) * probe, z = b.z - Math.cos(a) * probe;
    const mx = b.x - Math.sin(a) * 0.45, mz = b.z - Math.cos(a) * 0.45; // tout près : un tronc fin peut se cacher avant le point visé
    if (inTrunk(mx, mz) || !trapped && (blocked(mx, mz) || blocked(x, z, heightAt(b.x, b.z))) || (area && Math.hypot(x - area.x, z - area.z) > area.r)) continue;
    if (Math.abs(turn) >= 1) { b.side *= Math.sign(turn); b.lock = 1.5; }
    const swim = (waterNear(b.x, b.z)?.d ?? 9) < 0 ? 0.55 : 1, d = Math.min(far, speed * swim * dt);
    b.a += Math.atan2(Math.sin(a - b.a), Math.cos(a - b.a)) * Math.min(1, dt * 9);
    b.x -= Math.sin(a) * d; b.z -= Math.cos(a) * d; b.v = speed * swim; b.step += d * 2.3;
    b.y = floorAt(b.x, b.z);
    return far;
  }
  b.side = -b.side; b.lock = 0; b.v = 0;
  return far;
}
// Même format que les joueurs : tête, main gauche, main droite (position et rotation)
function botState(b) {
  const q = [0, Math.sin(b.a / 2), 0, Math.cos(b.a / 2)], c = Math.cos(b.a), s = Math.sin(b.a), y = b.y + 0.73, swing = Math.min(1, b.v / 3);
  const hand = (side, phase) => { const x = side * 0.34, z = -0.36 + Math.cos(b.step + phase) * 0.24 * swing, h = -0.6 + Math.max(0, Math.sin(b.step + phase)) * 0.2 * swing; return [b.x + x * c + z * s, y + h, b.z - x * s + z * c, ...q]; };
  return [b.x, y, b.z, ...q, ...hand(-1, 0), ...hand(1, Math.PI)].map(v => Math.round(v * 1000) / 1000);
}
// Point libre au hasard dans un cercle
function freeSpot(area, min = 0) {
  for (let k = 0; k < 120; k++) { const a = Math.random() * 6.283, r = (min + Math.random() * (area.r - min) * 0.85) * (k < 40 ? 1 : 1 + (k - 40) / 20), x = area.x + Math.sin(a) * r, z = area.z + Math.cos(a) * r; if (!blocked(x, z) && !nearBuilding(x, z) && (waterNear(x, z)?.d ?? 9) > 2) return [x, z]; }
  return [area.x, area.z];
}

export { MODES, FORMS, PHASES, CROWD, ARENAS, BEHAVIOURS, MAX_BOTS, BOT_NAMES, formOf, bestForm, blocked, clearLine, floorAt, makeBot, moveBot, botState, freeSpot };
