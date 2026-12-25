// Vérifie côté serveur les quêtes, la carte et les modes de jeu, tricheurs compris. Utilisation : node outils/tester-modes.mjs
import { createServer } from 'node:http';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { WebSocket } from 'ws';
import { getNodes } from '../shared/caves.js';
import { NPCS, QUESTS, npcById, questById, questTalk, questEvent, current } from '../shared/quests.js';
import { PLACES, placeById } from '../shared/places.js';
import { PHASES, ARENAS, FORMS, blocked, floorAt, clearLine, makeBot, moveBot, freeSpot } from '../shared/modes.js';
import { heightAt, waterNear, roadDistance, railDistance } from '../shared/valley.js';
import { TREES } from '../shared/trees.js';
import { HOUSES } from '../shared/valley.js';
import { newSave } from '../shared/economy.js';
import { zoneAt } from '../shared/access.js';

process.env.MINEAGO_CODE_CREATEUR = 'CODE-DE-TEST';
Object.assign(PHASES, { attente: 1, partie: 14, fin: 1 });
const { attachGame } = await import('../server/game.js');
const http = createServer(), game = attachGame(http, mkdtempSync(join(tmpdir(), 'mineago-modes-')));
await new Promise(r => http.listen(0, r));
const url = `ws://localhost:${http.address().port}/jeu`, origin = `http://localhost:${http.address().port}`, wait = ms => new Promise(r => setTimeout(r, ms));
let failed = false;
const check = (ok, text) => { console.log(`${ok ? 'OK    ' : 'ECHEC '} ${text}`); failed ||= !ok; };
async function player(name) {
  const ws = new WebSocket(url, { origin }), log = [];
  ws.on('message', m => { m = JSON.parse(m); log.push(m); if (m.t === 'tp') p.spot = m.p; if (m.t === 'enter') p.world.clear(); if (m.t === 'w') for (const l of m.l) p.world.set(l[0], l); });
  await new Promise(r => ws.on('open', r));
  const p = { ws, log, world: new Map(), spot: [0, 1.2, 7], send: (t, d = {}) => ws.send(JSON.stringify({ t, ...d })), last: t => log.findLast(m => m.t === t), get save() { return p.last('save').save; }, get id() { return p.last('enter').id; },
    at(x, y, z, yaw = 0, f = 0) { p.spot = [x, y, z]; const q = [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)]; p.send('s', { p: [x, y, z, ...q, x, y, z, ...q, x, y, z, ...q], f, e: 0.73 }); },
    async walk(to) { const from = p.spot.slice(), n = Math.ceil(Math.hypot(...to.map((v, i) => v - from[i])) / 1.5); for (let k = 1; k <= n; k++) { p.at(...to.map((v, i) => from[i] + (v - from[i]) * k / n)); await wait(56); } await wait(70); } };
  p.send('hello', { name });
  await wait(90);
  return p;
}
const until = async (fn, ms) => { for (const end = Date.now() + ms; Date.now() < end; await wait(40)) if (fn()) return true; return false; };

/* ---------- Données ---------- */
const lost = NPCS.filter(n => { const w = waterNear(n.x, n.z); return (w && w.d < 0.4) || railDistance(n.x, n.z) < 0.4 || (!n.id.startsWith('anatole') && Math.abs(heightAt(n.x, n.z) - n.y) > 0.3); });
check(lost.length === 0, `${NPCS.length} habitants bien placés ${lost.map(n => n.id)}`);
check(NPCS.every(n => zoneAt(n.x, n.y + 0.7, n.z) < 0), 'Aucun habitant dans une zone interdite');
check(PLACES.every(p => zoneAt(p.x, p.y, p.z) < 0 && p.y > heightAt(p.x, p.z) - 0.2 && p.y < heightAt(p.x, p.z) + 4), `${PLACES.length} lieux de téléportation, tous au-dessus du sol et hors des zones interdites`);
{ // toutes les quêtes se terminent, dans un ordre possible
  const s = newSave(), day = 'jour 1', left = new Set(QUESTS.map(q => q.id));
  s.level = 70;
  for (let turn = 0; turn < 5 && left.size; turn++) for (const id of [...left]) {
    const q = questById(id);
    if (!questTalk(s, id, q.giver, day).ok) continue;
    for (let k = 0; k < 40 && current(s, id); k++) { const st = current(s, id); if (st.t === 'talk') questTalk(s, id, st.npc, day); else if (st.t === 'mine') questEvent(s, { mine: st.mine }); else { const p = placeById(st.place); questEvent(s, { at: [p.x, p.y, p.z] }); } }
    if (s.quests.done[id]) left.delete(id);
  }
  check(left.size === 0, `Les ${QUESTS.length} quêtes peuvent être terminées ${[...left]}`);
  check(!questTalk(s, 'farine', 'marcelline', 'jour 2').ok && questTalk(s, 'baguette', 'gaston', 'jour 2').ok, 'Une quête unique ne revient pas, une quête du jour revient le lendemain');
}

/* ---------- Arènes, murs et robots ---------- */
check(PLACES.length > 20 && FORMS.length === 8 && ARENAS.every(o => !blocked(o.x, o.z) && (waterNear(o.x, o.z)?.d ?? 9) > 1 && Number.isFinite(floorAt(o.x, o.z)) && roadDistance(o.x, o.z) !== undefined), `${ARENAS.length} arènes valides`);
{ // de part et d'autre de chaque maison, puis devant sa façade
  const side = (h, d, s = 0) => [h.x - Math.sin(h.a) * d + Math.cos(h.a) * s, heightAt(h.x, h.z) + 0.9, h.z - Math.cos(h.a) * d - Math.sin(h.a) * s];
  check(HOUSES.every(h => !clearLine(side(h, 4), side(h, -4))), 'Aucune maison ne laisse passer un coup');
  check(HOUSES.filter(h => clearLine(side(h, 4, -1), side(h, 4, 1))).length >= HOUSES.length - 2, 'Devant la maison, le coup passe');
  const t = TREES.find(t => t.inside && Math.hypot(t.x - ARENAS[0].x, t.z - ARENAS[0].z) < 50); check(!clearLine([t.x - 1.5, t.y + 1, t.z], [t.x + 1.5, t.y + 1, t.z]) && clearLine([t.x - 1.5, t.y + 1.2, t.z + 1], [t.x + 1.5, t.y + 1.2, t.z + 1]), 'Un tronc arrête un coup, pas l\'air à côté');
}
{ // trajets au hasard dans chaque arène
  let done = 0, total = 0, hits = 0;
  for (const o of ARENAS) for (let n = 0; n < 60; n++) {
    const [x, z] = freeSpot(o), [gx, gz] = freeSpot(o), r = makeBot(1, 'R', x, z), far = Math.hypot(gx - x, gz - z);
    total++;
    for (let k = 0; k < (far / 4 * 2.5 + 8) / 0.08; k++) { if (moveBot(r, gx, gz, 4, 0.08, o) < 1) { done++; break; } if (TREES.some(t => Math.abs(t.x - r.x) < 1 && Math.hypot(t.x - r.x, t.z - r.z) < t.trunk)) hits++; }
  }
  check(done / total > 0.95 && hits === 0, `Robots : ${done} trajets réussis sur ${total}, ${hits} passage dans un tronc`);
}

/* ---------- Quête de la baguette, en ligne ---------- */
const a = await player('Alice'), gaston = npcById('gaston'), marcelline = npcById('marcelline'), beside = n => [n.x - Math.sin(n.a) * 1.5, n.y + 0.8, n.z - Math.cos(n.a) * 1.5];
a.send('quest', { q: 'baguette', n: 'gaston' }); await wait(60);
check(!a.save.quests.active.baguette && /Approche/.test(a.last('note')?.text), 'Impossible de prendre une quête de loin');
const above = p => [p.spot[0], 25, p.spot[2]], fly = async (p, n) => { const t = beside(n); await p.walk(above(p)); await p.walk([t[0], 25, t[2]]); await p.walk(t); };
await fly(a, gaston); a.send('quest', { q: 'baguette', n: 'gaston' }); await wait(60);
check(a.save.quests.active.baguette?.k === 0, 'Papi Gaston demande une baguette');
const coins = a.save.coins; a.send('quest', { q: 'baguette', n: 'gaston' }); a.send('quest', { q: 'baguette', n: 'marcelline' }); a.send('act', { rule: 'questTalk', id: 'baguette' }); await wait(80);
check(a.save.coins === coins && a.save.quests.active.baguette.k === 0, 'Pas de récompense sans passer par la boulangerie');
await fly(a, marcelline); a.send('quest', { q: 'baguette', n: 'marcelline' }); await wait(60);
check(a.save.quests.active.baguette.k === 1, 'La boulangère donne la baguette');
await fly(a, gaston); a.send('quest', { q: 'baguette', n: 'gaston' }); await wait(60);
check(a.save.coins === coins + 60 && a.save.rust === 200 && a.save.quests.done.baguette, 'Baguette livrée : +60 pièces et +200 rouilles');
a.send('quest', { q: 'baguette', n: 'gaston' }); await wait(60); check(!a.save.quests.active.baguette, 'Pas deux fois le même jour');

/* ---------- Carte ---------- */
a.send('go', { id: 'mine6' }); await wait(60);
const m6 = placeById('mine6'); check(a.last('tp')?.p[0] === m6.x && a.last('arrived')?.id === 'mine6', 'Carte : téléportation devant la mine 7, même au niveau 1');
a.send('go', { id: 'chalet' }); await wait(60); check(a.last('arrived').id === 'mine6' && /Prochaine/.test(a.last('note').text), 'Délai entre deux téléportations');
const b = await player('Bob'); for (const id of ['cascade', '__proto__', 'nimporte', 12]) b.send('go', { id }); await wait(80);
check(!b.last('arrived') && !b.last('tp'), 'Un lieu inventé est refusé');
b.send('go', { id: 'mine0' }); await wait(60);

/* ---------- Quête de minage ---------- */
await b.walk(beside(npcById('mineur0'))); b.send('quest', { q: 'filon0', n: 'mineur0' }); await wait(60);
b.send('staff', { code: 'CODE-DE-TEST' }); await wait(60);
let taken = 0;
for (const [i, n] of getNodes(0).entries()) { if (n.size) continue; b.at(n.x, n.y + 1, n.z); await wait(30); const before = b.last('node')?.loot; for (let k = 0; k < 3; k++) { b.send('hit', { m: 0, n: i }); await wait(165); } const loot = b.last('node')?.loot; if (loot && loot !== before) b.send('take', { id: loot }); await wait(40); if (++taken === 8) break; }
check(b.save.quests.active.filon0?.k === 1 && b.save.bag.length === 8, 'Mine 1 : 8 cristaux comptés par le serveur');
const gain = b.save.rust; b.at(...beside(npcById('mineur0'))); await wait(80); b.send('quest', { q: 'filon0', n: 'mineur0' }); await wait(60); check(b.save.rust > gain, 'Prime du contremaître reçue');

/* ---------- Sandbox ---------- */
b.send('join', { create: 'private', mode: 'sandbox' }); await wait(80);
check(b.last('enter').room.mode === 'sandbox' && b.last('mode').host === b.id, 'Salon Sandbox créé, son créateur est l\'hôte');
for (let k = 0; k < 11; k++) b.send('mode', { a: 'add' }); await wait(120);
check(b.last('mode').bots === 8 && b.log.filter(m => m.t === 'joined' && m.card.bot).length === 8, 'Robots : 8 au maximum');
a.send('join', { code: b.last('enter').room.code }); await wait(80); a.send('mode', { a: 'remove' }); await wait(60);
check(b.last('mode').bots === 8 && a.last('enter').players.filter(c => c.bot).length === 8, 'Un invité voit les robots mais ne les règle pas');
const spots = p => [...p.world.values()].filter(l => a.last('enter').players.some(c => c.bot && c.id === l[0])), from = JSON.stringify(spots(a)); await wait(5000);
check(JSON.stringify(spots(a)) !== from && spots(a).every(l => l[1].every(Number.isFinite)), 'Les robots se promènent');
b.send('mode', { a: 'behaviour', v: 'suivre' }); await b.walk([0, 25, 7]); await b.walk([0, 25, -20]); await b.walk([0, 0.8, -20]); const far = () => Math.max(...spots(a).map(l => Math.hypot(l[1][0] - b.spot[0], l[1][2] - b.spot[2]))); await until(() => far() < 9, 9000);
check(far() < 9, `Les robots suivent l'hôte (le plus loin est à ${far().toFixed(1)} m)`);
b.send('join', { auto: 1 }); await wait(80); check(a.last('mode').host === a.id && b.last('enter').room.mode === 'normal', 'L\'hôte part : un autre joueur le devient');

/* ---------- Mode Monstre ---------- */
a.send('join', { create: 'private', mode: 'monstre' }); await wait(80); b.send('join', { code: a.last('enter').room.code });
check(await until(() => a.last('mode')?.phase === 'partie' && b.last('mode')?.phase === 'partie', 5000), 'La manche démarre');
const round = a.last('mode'), hunter = [a, b].find(p => p.id === round.first), prey = hunter === a ? b : a;
check(!!hunter && round.monsters.length === 1 && round.bots === 3, 'Un vrai joueur est le monstre, trois robots complètent la manche');
const ARENA = ARENAS.find(o => o.id === round.arena); check([a, b].every(p => Math.hypot(p.spot[0] - ARENA.x, p.spot[2] - ARENA.z) <= ARENA.r), 'Tout le monde est dans l\'arène');
hunter.send('go', { id: 'chalet' }); prey.send('hunt'); await wait(80);
check(!hunter.last('arrived') || hunter.last('arrived').id !== 'chalet', 'Pas de téléportation pendant une manche'); check(a.last('mode').monsters.length === 1, 'Un survivant ne peut pas attaquer');
hunter.send('mode', { a: 'form', v: 'couteaux' }); await wait(60); const level = hunter.save.level; check(level >= 70 || /niveau 70/.test(hunter.last('note').text), 'Une forme trop forte est refusée');
prey.at(...prey.spot); await wait(60); hunter.at(prey.spot[0], prey.spot[1], prey.spot[2] + 1.2, 0); hunter.send('hunt'); await wait(80);
check(!a.last('mode').monsters.some(m => m[0] === prey.id), 'Le monstre est bloqué pendant les 5 premières secondes'); await wait(5200);
{ // cible ramenée près du monstre, à la vitesse d'un joueur
  await hunter.walk([prey.spot[0], prey.spot[1], prey.spot[2] + 9]); hunter.at(...hunter.spot, 0); hunter.send('hunt'); await wait(80); const farHit = a.last('mode').monsters.some(m => m[0] === prey.id);
  await hunter.walk([prey.spot[0], prey.spot[1], prey.spot[2] + 1.2]); hunter.at(...hunter.spot, Math.PI); hunter.send('hunt'); await wait(80); const back = a.last('mode').monsters.some(m => m[0] === prey.id) && !a.log.some(m => m.t === 'caught' && m.id === prey.id && m.by !== hunter.id);
  check(!farHit && !back, 'Trop loin ou de dos : pas de capture'); await wait(900);
  hunter.at(...hunter.spot, 0); hunter.send('hunt'); await wait(90); check(a.last('mode').monsters.some(m => m[0] === prey.id), 'De près et en face : capturé, il devient monstre');
}
const money = a.save.coins; check(await until(() => a.log.some(m => m.t === 'mode' && m.phase === 'fin'), 16000), `Fin de manche : « ${a.log.findLast(m => m.t === 'mode' && m.phase === 'fin')?.result} »`);
await wait(80); check(a.save.coins > money && a.save.coins - money < 200, `Récompense donnée par le serveur : +${a.save.coins - money} pièces`);
b.ws.close(); await wait(100);
// Seul contre des robots : un robot finit par chasser
const n0 = a.log.length; await until(() => a.log.slice(n0).some(m => m.t === 'mode' && m.phase === 'partie' && m.first !== a.id), 40000);
const solo = a.log.slice(n0).findLast(m => m.t === 'mode' && m.phase === 'partie'); check(solo && solo.first !== a.id, 'Seul : un robot est le monstre'); for (let k = 0; k < 9; k++) { a.at(...a.spot); await wait(1000); if (a.log.slice(n0).some(m => m.t === 'caught')) break; }
check(a.log.slice(n0).some(m => m.t === 'caught') || a.world.size === 4, 'Le robot monstre poursuit les autres');
check(new Set(a.log.filter(m => m.t === 'mode' && m.phase === 'partie').map(m => m.arena)).size > 1, 'L\'arène change à chaque manche');
game.close(); http.close();
process.exit(failed ? 1 : 0);
