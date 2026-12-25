// Vérifie la sauvegarde des comptes dans une vraie base PostgreSQL locale et temporaire. Utilisation : node outils/tester-base.mjs
import { createServer } from 'node:http';
import { WebSocket } from 'ws';
import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';
import { openDatabase } from '../server/database.js';

process.env.MINEAGO_CODE_CREATEUR = 'CODE-DE-TEST';
const { attachGame } = await import('../server/game.js');
let failed = false;
const check = (ok, text) => { console.log(`${ok ? 'OK    ' : 'ECHEC '} ${text}`); failed ||= !ok; }, wait = ms => new Promise(r => setTimeout(r, ms));
const PORT = 54329, url = `postgresql://postgres:postgres@127.0.0.1:${PORT}/postgres`, db = await PGlite.create();
const open = async () => { const s = new PGLiteSocketServer({ db, port: PORT, host: '127.0.0.1', maxConnections: 10 }); await s.start(); return s; };
let sql = await open();
async function serve(options = {}) {
  const http = createServer(), game = attachGame(http, '.', { base: await openDatabase(url), ...options });
  await new Promise(r => http.listen(0, r));
  return { game, port: http.address().port, async stop() { const ok = await game.close(); http.close(); return ok; } };
}
async function join(s, account = {}) {
  const ws = new WebSocket(`ws://localhost:${s.port}/jeu`, { origin: `http://localhost:${s.port}` }), log = [];
  ws.on('message', m => log.push(JSON.parse(m)));
  ws.on('error', () => {});
  let closed = 0;
  ws.on('close', c => { closed = c; });
  await new Promise(r => ws.on('open', r));
  ws.send(JSON.stringify({ t: 'hello', name: 'Alice', ...account }));
  for (let k = 0; k < 60 && !closed && !log.some(m => m.t === 'enter'); k++) await wait(50);
  return { ws, log, get closed() { return closed; }, send: (t, d = {}) => ws.send(JSON.stringify({ t, ...d })), last: t => log.findLast(m => m.t === t) };
}

const one = await serve({ version: 'v1' }), a = await join(one), account = a.last('welcome').account;
check(!!account && a.last('welcome').version === 'v1', 'Compte créé, version annoncée');
a.send('staff', { code: 'CODE-DE-TEST' }); await wait(80); a.send('admin', { a: 'coins', v: 777 }); a.send('admin', { a: 'level', v: 11 }); a.send('name', { name: 'Zoé l\'été' }); await wait(80);
check(a.last('save').save.coins === 1277, 'Progression modifiée');

// Mise à jour : le nouveau serveur démarre pendant que l'ancien tourne encore
const two = await serve();
a.send('admin', { a: 'coins', v: 23 }); await wait(80);
const late = await join(one, { name: 'Tard venu' }), lateAccount = late.last('welcome').account;
check(await one.stop(), "Arrêt de l'ancien serveur : tout est enregistré");
const b = await join(two, account);
check(!b.last('welcome').account && b.last('save').save.coins === 1300 && b.last('save').save.level === 12 && b.last('save').name === 'Zoé l\'été' && b.last('save').role === 'owner', 'Nouveau serveur : compte retrouvé avec les dernières pièces');
const c = await join(two, lateAccount);
check(!c.last('welcome').account && c.last('save').name === 'Tard venu', 'Un compte créé pendant la mise à jour est retrouvé');
check((await join(two, { id: account.id, token: 'faux' })).last('welcome').account?.id !== account.id, 'Un mauvais jeton ne donne pas accès au compte');

// Base coupée un moment
await wait(3500); // laisse passer les enregistrements en attente
await sql.stop(); await wait(300);
b.send('admin', { a: 'coins', v: 200 }); await wait(100);
const d = await join(two, { id: 'a'.repeat(18), token: 'x' });
check(d.closed === 1013 && !d.last('welcome'), 'Base coupée : le joueur doit réessayer, aucun compte vide à la place du sien');
check(b.last('save').save.coins === 1500, 'Base coupée : ceux qui jouent continuent');
await wait(3500); sql = await open(); await wait(11500);
check(await two.stop(), 'Base revenue : enregistrement réussi');
const three = await serve(), e = await join(three, account);
check(e.last('save').save.coins === 1500, 'Rien n\'a été perdu pendant la coupure');
await three.stop();
await sql.stop(); await db.close();
let refused = false; try { await openDatabase(url, 1); } catch (err) { refused = true; } check(refused, 'Adresse de base invalide : le serveur refuse de démarrer');
process.exit(failed ? 1 : 0);
