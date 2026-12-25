// MINEAGO : serveur de jeu complet (fichiers de dist/ + multijoueur). Utilisation : npm run build puis npm start
import { createServer } from 'node:http';
import { createReadStream, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { attachGame } from './game.js';

const dist = fileURLToPath(new URL('../dist', import.meta.url)), port = +process.env.PORT || 8080;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
const isFile = f => { try { return statSync(f).isFile(); } catch (e) { return false; } };

// Avec DATABASE_URL, les comptes sont dans une base de données ; sinon dans un dossier de ce PC
let base = null;
if (process.env.DATABASE_URL) {
  const { openDatabase } = await import('./database.js');
  try { base = await openDatabase(process.env.DATABASE_URL); } catch (e) { console.error(`Base de données injoignable, vérifie DATABASE_URL : ${e.message}`); process.exit(1); }
  console.log(`Base de données : ${base.players.length} compte(s)`);
} else if (process.env.RENDER) console.warn('ATTENTION : DATABASE_URL est vide. Les comptes seront effacés à chaque redémarrage.');
const version = isFile(join(dist, 'sw.js')) ? readFileSync(join(dist, 'sw.js'), 'utf8').match(/VERSION = '(\w+)'/)?.[1] : '';

const http = createServer((req, res) => {
  if (req.url === '/sante') return res.writeHead(200, { 'Content-Type': 'text/plain' }).end('ok'); // l'hébergeur vérifie ainsi que le jeu tourne
  let file;
  try { file = normalize(join(dist, decodeURIComponent(new URL(req.url, 'http://x').pathname))); } catch (e) { return res.writeHead(400).end(); }
  if (file !== dist && !file.startsWith(dist + sep)) return res.writeHead(403).end();
  try { if (statSync(file).isDirectory()) file = join(file, 'index.html'); statSync(file); } catch (e) { return res.writeHead(404).end('Introuvable'); }
  const headers = { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream', 'Cache-Control': file.includes('assets') ? 'max-age=31536000, immutable' : 'no-cache', 'X-Content-Type-Options': 'nosniff', Vary: 'Accept-Encoding' };
  // Versions compressées, écrites par npm run build
  const accepted = String(req.headers['accept-encoding'] || '');
  for (const [name, ext] of [['br', '.br'], ['gzip', '.gz']]) if (accepted.includes(name) && isFile(file + ext)) { headers['Content-Encoding'] = name; file += ext; break; }
  res.writeHead(200, headers);
  createReadStream(file).on('error', () => res.destroy()).pipe(res);
});
const game = attachGame(http, process.env.MINEAGO_DONNEES || fileURLToPath(new URL('./donnees', import.meta.url)), { base, version });
http.listen(port, () => {
  console.log(`MINEAGO en ligne : http://localhost:${port}`);
  if (!process.env.MINEAGO_CODE_CREATEUR) console.log(base ? 'Aucun code créateur : ajoute la variable MINEAGO_CODE_CREATEUR.' : `Code créateur : voir ${game.store.codeFile}`);
});
// Tout est enregistré avant l'arrêt, par exemple quand une nouvelle version arrive
let closing = false;
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, async () => {
  if (closing) return;
  closing = true;
  await game.close();
  process.exit(0);
});
