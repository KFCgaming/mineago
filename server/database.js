// MINEAGO : comptes gardés dans une base PostgreSQL (Neon, par exemple), pour les hébergeurs qui effacent leur disque à chaque redémarrage.
import pg from 'pg';

const pause = ms => new Promise(r => setTimeout(r, ms));

async function openDatabase(url, tries = 5) {
  const pool = new pg.Pool({ connectionString: url, max: 2, connectionTimeoutMillis: 15000, idleTimeoutMillis: 10000 });
  pool.on('error', () => {}); // la base s'endort et coupe les connexions inutilisées : une nouvelle s'ouvrira au besoin
  // Une base endormie met quelques secondes à répondre
  for (let k = 1; ; k++) {
    try {
      await pool.query('CREATE TABLE IF NOT EXISTS mineago_joueurs (id text PRIMARY KEY, data jsonb NOT NULL)');
      await pool.query('CREATE TABLE IF NOT EXISTS mineago_reglages (id text PRIMARY KEY, data jsonb NOT NULL)');
      break;
    } catch (e) {
      if (k >= tries) { await pool.end().catch(() => {}); throw e; }
      await pause(2000 * k);
    }
  }
  const players = (await pool.query('SELECT data FROM mineago_joueurs')).rows.map(r => r.data);
  const settings = (await pool.query("SELECT data FROM mineago_reglages WHERE id = 'reglages'")).rows[0]?.data || {};
  return {
    players, settings,
    async read(id) { return (await pool.query('SELECT data FROM mineago_joueurs WHERE id = $1', [id])).rows[0]?.data || null; },
    // Une seule requête : les comptes sont tous enregistrés, ou aucun
    async write(list) { // [[id, texte JSON]]
      await pool.query('INSERT INTO mineago_joueurs (id, data) SELECT i, d::jsonb FROM unnest($1::text[], $2::text[]) AS t(i, d) ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data', [list.map(l => l[0]), list.map(l => l[1])]);
    },
    async writeSettings(text) { await pool.query("INSERT INTO mineago_reglages (id, data) VALUES ('reglages', $1::jsonb) ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data", [text]); },
    close: () => pool.end()
  };
}

export { openDatabase };
