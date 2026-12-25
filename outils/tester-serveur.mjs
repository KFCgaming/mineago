// Vérifie les règles du serveur avec de faux joueurs, y compris des tricheurs. Utilisation : node outils/tester-serveur.mjs
import { createServer } from 'node:http';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { WebSocket } from 'ws';
import { getNodes } from '../shared/caves.js';
import { mineEntrance } from '../shared/access.js';
import { SHOPS } from '../shared/valley.js';

process.env.MINEAGO_CODE_CREATEUR = 'CODE-DE-TEST';
const { attachGame } = await import('../server/game.js');
let date = '2026-07-14T12:00:00'; // date vue par le serveur, pour tester les thèmes
const http = createServer(), game = attachGame(http, mkdtempSync(join(tmpdir(), 'mineago-serveur-')), { today: () => new Date(date), proxy: 1 });
await new Promise(r => http.listen(0, r));
const url = `ws://localhost:${http.address().port}/jeu`, origin = `http://localhost:${http.address().port}`;
const wait = ms => new Promise(r => setTimeout(r, ms));
let failed = false;
const check = (ok, text) => { console.log(`${ok ? 'OK    ' : 'ECHEC '} ${text}`); failed ||= !ok; };
async function player(name, account = {}, ip = '') {
  const ws = new WebSocket(url, { origin, headers: ip ? { 'x-forwarded-for': ip } : {} }), log = [];
  ws.on('message', m => log.push(JSON.parse(m)));
  ws.on('error', () => {});
  await new Promise(r => ws.on('open', r));
  const p = { ws, log, send: (t, d = {}) => ws.send(JSON.stringify({ t, ...d })), last: t => log.findLast(m => m.t === t), get save() { return p.last('save').save; },
    spot: [0, 1, 7], at: (x, y, z, f = 0) => { p.spot = [x, y, z]; p.send('s', { p: [x, y, z, 0, 0, 0, 1, x, y, z, 0, 0, 0, 1, x, y, z, 0, 0, 0, 1], f, e: 0.73 }); } };
  const start = Date.now();
  p.send('hello', { name, ...account });
  // Attend la vraie réponse : entrée ou refus
  while (Date.now() - start < 3000 && !p.last('enter') && !p.last('bye')) await wait(10);
  await wait(40);
  return p;
}

// Trajet à environ 26 m/s, la vitesse d'un train ou d'un téléphérique
async function travel(p, to) {
  const from = p.spot.slice(), n = Math.ceil(Math.hypot(...to.map((v, i) => v - from[i])) / 1.5);
  for (let k = 1; k <= n; k++) { p.at(...to.map((v, i) => from[i] + (v - from[i]) * k / n)); await wait(56); }
  await wait(80);
}

const a = await player('Alice'), b = await player('Bob');
check(a.last('enter').room.code === b.last('enter').room.code, 'Deux joueurs arrivent sur le même serveur');
check(a.last('joined')?.card.name === 'Bob', "L'arrivée d'un joueur est annoncée");
a.at(1, 1, 7); await wait(150);
check(b.log.some(m => m.t === 'w' && m.l.some(l => l[1][0] === 1)), 'Les positions sont transmises'); // seuls les changements sont envoyés
a.send('chat', { text: 'Salut <b>toi</b>' }); await wait(60);
check(b.last('chat')?.text === 'Salut btoi/b', 'Tchat proche reçu, balises retirées');
// Triche : téléportation, mine interdite, commandes du staff, gains inventés
a.at(40, 1, 40); await wait(60);
check(a.last('tp')?.p[0] === 1, 'Déplacement impossible annulé');
const far = mineEntrance(6);
a.spot = [1, 1, 7];
const jumps = a.log.filter(m => m.t === 'tp').length, shop = SHOPS.reduce((m, s) => Math.hypot(s.x, s.z) > Math.hypot(m.x, m.z) ? s : m);
await travel(a, [1, 90, 7]); a.send('act', { rule: 'recycle' }); await wait(60);
check(/comptoir/.test(a.last('note')?.text), 'Recycler loin des comptoirs est refusé');
await travel(a, [shop.x, 90, shop.z]); await travel(a, [shop.x, shop.y + 1.2, shop.z]);
const notes = a.log.length; a.send('act', { rule: 'dailyBonus' }); await wait(60);
check(a.save.coins > 0 && !a.log.slice(notes).some(m => /comptoir pour/.test(m.text || '')), `Le ${shop.name} sert aussi les joueurs`);
check(a.log.filter(m => m.t === 'tp').length === jumps, 'Un long trajet à la vitesse des transports est accepté');
await travel(a, [shop.x, 90, shop.z]); await travel(a, [far[0], 90, far[2]]); await travel(a, far);
await wait(60);
check(/niveau 60/.test(a.last('note')?.text), 'Un niveau 1 est repoussé de la mine 7');
b.send('chat', { text: 'loin' }); await wait(60);
check(a.last('chat')?.text !== 'loin', 'Tchat inaudible de loin');
a.send('admin', { a: 'rust', v: 1e6 }); a.send('act', { rule: 'collect', id: 1 }); a.send('take', { id: 1 }); await wait(60);
check(a.save.rust === 0 && a.save.bag.length === 0, "Un joueur ne peut pas s'attribuer de monnaie ni de cristaux");
a.send('constructor'); a.send('s', { p: 'x' }); a.ws.send('{'); await wait(40);
check(a.ws.readyState === 1, 'Messages invalides ignorés');
// Staff
b.send('staff', { code: 'faux' }); await wait(40);
check(b.last('save').role === 'player', 'Mauvais code refusé');
b.send('staff', { code: 'code-de-test' }); await wait(40);
check(b.last('save').role === 'owner', 'Code créateur accepté');
const node = getNodes(6).findIndex(n => n.size === 0), n = getNodes(6)[node];
b.at(n.x, n.y + 1, n.z); await wait(60);
check(/niveau 60/.test(b.last('note').text), 'Un créateur niveau 1 est aussi refusé en mine 7');
b.send('admin', { a: 'level', v: 69 }); await wait(40);
b.at(n.x, n.y + 1, n.z); await wait(40);
for (let k = 0; k < 3; k++) { b.send('hit', { m: 6, n: node }); await wait(170); }
const loot = b.log.findLast(m => m.t === 'node' && m.loot)?.loot;
b.send('take', { id: loot }); b.send('take', { id: loot }); await wait(50);
check(loot && b.save.bag.length === 1, 'Cristal miné, ramassé une seule fois');
check(a.last('node')?.hp === 0, 'Les autres joueurs voient le cristal cassé');
b.send('cart', { m: 6, k: 0, board: 1 }); await wait(20); b.send('cart', { m: 6, k: 0, s: 30, v: 5 }); await wait(140);
check(a.last('w').c.some(c => c[0] === 6 && c[2] === 30), 'Wagon synchronisé');
b.send('cart', { m: 6, k: 0, leave: 1 });
// Amis
a.send('friend', { code: b.last('save').code }); await wait(40);
b.send('friend', { code: a.last('save').code }); await wait(60);
check(a.last('friends').list[0]?.name === 'Bob' && a.last('friends').list[0].online, 'Demande d\'ami acceptée');
b.send('join', { create: 'private', name: 'Secret' }); await wait(60);
a.send('rooms'); await wait(40);
check(!a.last('rooms').list.some(r => r.name === 'Secret'), 'Un salon privé reste invisible');
a.send('join', { code: b.last('enter').room.code.toLowerCase() }); await wait(60);
check(a.last('enter').room.name === 'Secret', "Rejoindre avec un code d'invitation");
// Reconnexion puis bannissement
const account = a.last('welcome').account;
a.ws.close(); await wait(60);
const a2 = await player('Autre', account);
check(a2.last('save').name === 'Alice', 'Le compte est retrouvé à la reconnexion');
a2.send('join', { friend: b.last('save').code }); await wait(60);
check(a2.last('enter').room.name === 'Secret', 'Rejoindre un ami');
b.send('admin', { a: 'ban', id: a2.last('enter').id, v: 2 }); await wait(80);
const a3 = await player('Alice', account);
check(/banni jusqu/.test(a3.last('bye')?.reason), 'Le bannissement temporaire bloque la reconnexion');
// Bâtons : rôle, bâton en main, distance, expulsion et bannissement
{
  b.send('join', { create: 'private', name: 'Bâton' }); await wait(60);
  const room = b.last('enter').room.code, join = async (name, account) => { const p = await player(name, account); p.send('join', { code: room }); await wait(60); return p; };
  let c = await join('Chloé'); const id = p => p.last('enter').id, gone = p => p.last('bye')?.reason || '';
  b.at(0, 1, 7); c.at(1, 1, 7); await wait(60);
  c.send('stick', { id: id(b), k: 'owner' }); await wait(60);
  check(!gone(b), 'Un joueur normal ne peut pas utiliser un bâton');
  b.send('stick', { id: id(c), k: 'moderator' }); await wait(60);
  check(!gone(c), 'Sans bâton en main, rien ne se passe'); await wait(620);
  b.at(0, 1, 7, 16); c.at(8, 1, 7); await wait(60); b.send('stick', { id: id(c), k: 'moderator' }); await wait(60);
  check(!gone(c), 'De trop loin, le bâton ne touche pas'); await wait(620);
  c.at(1.5, 1, 7); await wait(60); b.send('stick', { id: id(c), k: 'moderator' }); await wait(80);
  check(/expuls/.test(gone(c)), 'Bâton feuillu : expulsion');
  const chloe = c.last('welcome').account; await wait(620);
  c = await join('Chloé', chloe); check(!gone(c), "Un joueur expulsé peut revenir");
  b.send('admin', { a: 'role', id: id(c), v: 'moderator' }); await wait(50);
  const d = await join('David'); d.at(1, 1, 7); c.at(0, 1, 7, 16); await wait(60);
  c.send('stick', { id: id(b), k: 'moderator' }); await wait(80); check(!gone(b), 'Un modérateur ne peut pas frapper un créateur'); await wait(620);
  c.send('stick', { id: id(d), k: 'owner' }); await wait(80); check(/expuls/.test(gone(d)), "Un modérateur ne peut pas bannir avec un faux sceptre : c'est une expulsion");
  const e = await join('Emma'); e.at(1, 1, 7); await wait(60); b.send('stick', { id: id(e), k: 'owner' }); await wait(80);
  check(/définitivement/.test(gone(e)), 'Sceptre des créateurs : bannissement définitif');
  const emma = e.last('welcome').account, e2 = await player('Emma', emma);
  check(/définitivement/.test(gone(e2)), 'Le joueur banni ne peut pas revenir');
  b.send('admin', { a: 'bans' }); await wait(50); const line = b.last('bans').list.find(x => x.name === 'Emma');
  b.send('admin', { a: 'unban', code: line?.code }); await wait(50);
  const e3 = await player('Emma', emma); check(line && !gone(e3) && e3.last('enter'), 'Débanni depuis le menu, il revient');
  // Thèmes : décembre pour Noël, octobre pour Halloween, staff seulement
  const themeAt = async (day, v, p = b) => { date = day; p.send('admin', { a: 'theme', v }); await wait(50); const z = await player('Témoin'), t = z.last('enter').theme; z.ws.close(); return t; };
  check(await themeAt('2026-07-14T12:00:00', 'noel') === 'classique' && await themeAt('2026-07-14T12:00:00', 'halloween') === 'classique', 'En juillet, Noël et Halloween sont refusés');
  check(await themeAt('2026-12-05T12:00:00', 'noel', e3) === 'classique', 'Un joueur normal ne change pas le thème');
  check(await themeAt('2026-12-05T12:00:00', 'noel') === 'noel' && b.last('theme')?.name === 'noel', 'En décembre, le staff active Noël pour tout le monde');
  check(await themeAt('2026-12-05T12:00:00', 'halloween') === 'noel', 'Halloween est refusé en décembre');
  date = '2027-01-01T00:01:00'; const z = await player('Janvier'); check(z.last('enter').theme === 'classique', 'Le 1er janvier, la vallée redevient classique');
  check(await themeAt('2027-10-10T12:00:00', 'halloween') === 'halloween', 'En octobre, le staff active Halloween');
}
{ // Bannissement par adresse IP
  const staff = await player('Chef', {}, '203.0.113.9'); staff.send('staff', { code: 'CODE-DE-TEST' }); await wait(50); staff.send('join', { create: 'private', name: 'IP' }); await wait(60);
  const code = staff.last('enter').room.code, ban = async (name, ip, v) => { const p = await player(name, {}, ip); p.send('join', { code }); await wait(60); staff.send('admin', { a: 'ban', id: p.last('enter').id, v }); await wait(80); return p.last('welcome').account; }, out = async ip => { const p = await player('Nouveau', {}, ip), r = !!p.last('bye') && !p.last('enter'); p.ws.close(); await wait(30); return r; };
  await ban('Tricheur', '198.51.100.7', 0);
  check(await out('198.51.100.7'), 'IP bannie : un nouveau compte est refusé');
  check(await out('1.2.3.4, 198.51.100.7'), 'Une fausse adresse ajoutée par le tricheur ne sert à rien');
  check(!await out('198.51.100.8'), 'Une autre connexion entre normalement');
  staff.send('admin', { a: 'bans' }); await wait(50); staff.send('admin', { a: 'unban', code: staff.last('bans').list.find(x => x.name === 'Tricheur').code }); await wait(50);
  check(!await out('198.51.100.7'), 'Débannir le joueur libère aussi sa connexion');
  await ban('Local', '10.0.0.4', 0); check(!await out('10.0.0.4'), 'Une adresse locale ou d\'hébergeur n\'est jamais bannie');
  await ban('Six', '2001:db8:1:2::5', 0); check(await out('2001:db8:1:2:aaaa::9') && !await out('2001:db8:1:3::5'), 'IPv6 : toute la box est bannie, pas la voisine');
  await ban('Colocataire', '203.0.113.9', 0); const again = await player('Chef', staff.last('welcome').account, '203.0.113.9'); check(!again.last('bye') && !!again.last('enter'), 'Le staff n\'est pas bloqué par sa propre connexion');
}
const bad = new WebSocket(url, { origin: 'http://autre-site.example' });
check(await new Promise(r => { bad.on('error', () => r(true)); bad.on('open', () => r(false)); }), 'Connexion refusée depuis un autre site');
game.close(); http.close();
process.exit(failed ? 1 : 0);
