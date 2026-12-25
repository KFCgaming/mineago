// Vérifie la version à mettre en ligne : npm run build, puis node outils/tester-production.mjs
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { WebSocket } from 'ws';

const base = 'http://localhost:8099', server = spawn(process.execPath, ['server/index.js'], { stdio: 'inherit', env: { ...process.env, PORT: '8099', MINEAGO_CODE_CREATEUR: 'X', MINEAGO_DONNEES: mkdtempSync(join(tmpdir(), 'mineago-prod-')) } });
let failed = false, socket = null;
const check = (ok, text) => { console.log(`${ok ? 'OK    ' : 'ECHEC '} ${text}`); failed ||= !ok; };
await new Promise(r => setTimeout(r, 1200));
try {
  const page = await fetch(base), html = await page.text();
  check(page.ok && html.includes('MINEAGO'), 'Page servie');
  const script = html.match(/src="\.?(\/assets\/[^"]+\.js)"/)?.[1];
  check(script && (await fetch(base + script)).headers.get('content-type') === 'text/javascript', 'Script servi');
  check((await fetch(base + '/..%2fserver%2fstore.js')).status >= 400, 'Fichiers du serveur inaccessibles');
  const ws = socket = new WebSocket('ws://localhost:8099/jeu', { origin: base });
  check(await new Promise(r => { ws.on('open', () => ws.send('{"t":"hello","name":"Test"}')); ws.on('message', m => { if (JSON.parse(m).t === 'enter') r(true); }); ws.on('error', () => r(false)); setTimeout(() => r(false), 3000); }), 'Multijoueur actif');
} catch (e) { check(false, e.message); }
// Tout fermer dans l'ordre, puis laisser Node s'arrêter seul
socket?.terminate();
if (server.exitCode === null) await new Promise(r => { server.once('exit', r); server.kill(); });
process.exitCode = failed ? 1 : 0;
