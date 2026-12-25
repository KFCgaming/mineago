// MINEAGO : comptes des joueurs. Un fichier sur ce PC, ou une base de données en ligne (voir database.js).
import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { isIP } from 'node:net';
import { join } from 'node:path';
import { newSave } from '../shared/economy.js';

const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const code = n => Array.from({ length: n }, () => LETTERS[randomInt(LETTERS.length)]).join('');
const digest = text => createHash('sha256').update(String(text)).digest();

// Adresse réduite à ce qui désigne une box internet. Vide pour une adresse locale : elle peut être celle d'un hébergeur, partagée par tous les joueurs
function publicAddress(ip) {
  const v4 = String(ip || '').trim().replace(/^::ffff:/i, '');
  if (isIP(v4) === 4) { const [a, b] = v4.split('.').map(Number); return a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b < 128) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b < 32) || (a === 192 && b === 168) ? '' : v4; }
  if (isIP(v4) !== 6 || /^(::1?$|f[cd]|fe[89ab])/i.test(v4)) return '';
  const [left, right = ''] = v4.toLowerCase().split('::'), l = left.split(':').filter(Boolean), r = right.split(':').filter(Boolean);
  const all = v4.includes('::') ? [...l, ...Array(Math.max(0, 8 - l.length - r.length)).fill('0'), ...r] : l;
  return all.slice(0, 4).map(x => parseInt(x, 16).toString(16)).join(':'); // une box reçoit un bloc entier en IPv6
}

function openStore(dir, base = null) {
  if (!base) mkdirSync(dir, { recursive: true });
  const file = join(dir, 'joueurs.json'), codeFile = join(dir, 'code-createur.txt'), settingsFile = join(dir, 'reglages.json'), players = new Map(), byCode = new Map();
  const remember = a => { players.set(a.id, a); byCode.set(a.code, a); };
  for (const a of base ? base.players : existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : []) remember(a);
  if (!base && !process.env.MINEAGO_CODE_CREATEUR && !existsSync(codeFile)) writeFileSync(codeFile, `${code(4)}-${code(4)}-${code(4)}\n`);
  // En ligne, un code absent ou trop court serait facile à deviner : personne ne peut alors devenir créateur
  const online = String(process.env.MINEAGO_CODE_CREATEUR || '').trim(), staffCode = base ? (online.length >= 10 ? online : randomBytes(32).toString('hex')) : online || readFileSync(codeFile, 'utf8').trim();
  if (base && online && online.length < 10) console.warn('MINEAGO_CODE_CREATEUR est trop court : 10 caractères au minimum. Il est ignoré.');

  let settings = { theme: 'classique' };
  if (base) settings = { ...settings, ...base.settings };
  else try { settings = { ...settings, ...JSON.parse(readFileSync(settingsFile, 'utf8')) }; } catch (e) {} // premier lancement
  settings.key ??= randomBytes(24).toString('hex'); // clé secrète : les adresses ne sont jamais gardées en clair
  let timer = null;
  // Base de données : seuls les comptes modifiés sont envoyés, l'un après l'autre
  const written = new Map(base ? base.players.map(a => [a.id, JSON.stringify(a)]) : []);
  let writtenSettings = base ? JSON.stringify(base.settings) : '', queue = Promise.resolve();
  async function send() {
    const list = [...players.values()].map(a => [a.id, JSON.stringify(a)]).filter(([id, text]) => written.get(id) !== text), text = JSON.stringify(settings);
    try {
      if (list.length) { await base.write(list); for (const [id, t] of list) written.set(id, t); }
      if (text !== writtenSettings) { await base.writeSettings(text); writtenSettings = text; }
      return true;
    } catch (e) {
      console.error('Enregistrement impossible, nouvel essai dans 10 s :', e.message);
      timer ??= setTimeout(flush, 10000);
      return false;
    }
  }
  function flush() {
    clearTimeout(timer);
    timer = null;
    if (base) return queue = queue.then(send);
    writeFileSync(file + '.tmp', JSON.stringify([...players.values()])); // écrit à côté puis remplace : jamais de fichier à moitié écrit
    renameSync(file + '.tmp', file);
    writeFileSync(settingsFile, JSON.stringify(settings));
  }
  if (base && JSON.stringify(settings) !== writtenSettings) flush();
  return {
    staffCode, codeFile, flush, settings,
    save() { timer ??= setTimeout(flush, base ? 3000 : 2000); },
    // Pendant une mise à jour, l'ancien et le nouveau serveur se croisent : le compte est relu à la connexion
    async refresh(id) {
      const changed = () => players.has(id) && JSON.stringify(players.get(id)) !== written.get(id);
      if (!base || !/^[0-9a-f]{18}$/.test(String(id)) || changed()) return;
      const fresh = await base.read(id);
      if (!fresh || changed()) return;
      const a = players.get(id);
      if (a) Object.assign(a, fresh); else remember(fresh);
      written.set(id, JSON.stringify(players.get(id)));
    },
    async close() { clearTimeout(timer); timer = null; const ok = await flush(); clearTimeout(timer); if (base) await base.close(); return ok; },
    get: id => players.get(id),
    find: c => byCode.get(String(c || '').trim().toUpperCase()),
    all: () => players.values(),
    network: ip => { const a = publicAddress(ip); return a && createHmac('sha256', settings.key).update(a).digest('hex'); },
    networkBan(net) { return net ? [...players.values()].map(a => a.ban).find(b => b && b.net === net && (!b.until || b.until > Date.now())) : null; },
    // Le jeton n'est jamais conservé en clair
    login(id, token) {
      const a = players.get(id);
      return a && token && timingSafeEqual(Buffer.from(a.hash, 'hex'), digest(token)) ? a : null;
    },
    create(name) {
      const token = randomBytes(24).toString('hex');
      let friendCode;
      do friendCode = code(6); while (byCode.has(friendCode));
      const a = { id: randomBytes(9).toString('hex'), hash: digest(token).toString('hex'), code: friendCode, name, role: 'player', save: newSave(), friends: [], requests: [], ban: null };
      remember(a);
      this.save();
      return { account: a, token };
    },
    isStaffCode: text => timingSafeEqual(digest(String(text).trim().toUpperCase()), digest(staffCode.toUpperCase()))
  };
}

export { openStore, code };
