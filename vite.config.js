import { defineConfig } from 'vite';
import basicSsl from '@vitejs/plugin-basic-ssl';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { brotliCompressSync, gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { attachGame } from './server/game.js';

const at = path => fileURLToPath(new URL(path, import.meta.url));

// Le serveur multijoueur démarre avec le jeu, sur la même adresse
const multiplayer = {
  name: 'mineago-serveur',
  configureServer(vite) {
    if (!vite.httpServer) return;
    const game = attachGame(vite.httpServer, process.env.MINEAGO_DONNEES || at('./server/donnees'));
    vite.httpServer.once('close', () => game.close());
    if (!process.env.MINEAGO_CODE_CREATEUR) setTimeout(() => console.log(`\n  Code créateur (menu pause, onglet Partie) : ${game.store.staffCode}\n`), 600);
  }
};

// Application installable : écrit dist/sw.js avec la liste exacte des fichiers du jeu
const offline = {
  name: 'mineago-hors-ligne',
  apply: 'build',
  closeBundle() {
    const dist = at('./dist/'), hash = createHash('sha256'), source = readFileSync(at('./client/sw.js'), 'utf8');
    const files = readdirSync(dist, { recursive: true, withFileTypes: true }).filter(f => f.isFile() && f.name !== 'sw.js').map(f => (f.parentPath + '/' + f.name).replaceAll('\\', '/').slice(dist.replaceAll('\\', '/').length).replace(/^\//, '')).sort();
    for (const f of files) hash.update(f).update(readFileSync(dist + f));
    hash.update(source);
    writeFileSync(dist + 'sw.js', source.replace('__VERSION__', hash.digest('hex').slice(0, 12)).replace("['__FILES__']", JSON.stringify(files.map(f => './' + f))));
    // Copies compressées : le jeu se télécharge plus vite et consomme moins
    for (const f of [...files, 'sw.js']) if (/\.(html|js|css|webmanifest)$/.test(f)) { const data = readFileSync(dist + f); writeFileSync(dist + f + '.br', brotliCompressSync(data)); writeFileSync(dist + f + '.gz', gzipSync(data, { level: 9 })); }
  }
};

export default defineConfig(({ mode }) => ({
  root: 'client',
  base: './',
  // Le casque exige HTTPS : "npm run quest" crée un certificat de test local.
  plugins: [multiplayer, offline, ...(mode === 'quest' ? [basicSsl()] : [])],
  // Seuls ces dossiers sont lisibles depuis le navigateur : jamais les comptes des joueurs
  server: { port: 5173, fs: { strict: true, allow: ['./client', './shared', './node_modules'].map(at) } },
  worker: { format: 'es' },
  build: { outDir: '../dist', emptyOutDir: true, chunkSizeWarningLimit: 900 }
}));
