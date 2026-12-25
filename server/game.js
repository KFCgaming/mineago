// MINEAGO : serveur multijoueur. Le navigateur propose, le serveur vérifie et décide (niveau, monnaie, rôle, zones, minage).
import { WebSocketServer } from 'ws';
import { openStore, code } from './store.js';
import { CONFIG } from '../shared/config.js';
import { MINES, FRAMES, localZ } from '../shared/mines.js';
import { MAX_LEVEL, RULES, PICKS, CRYSTAL_HP } from '../shared/economy.js';
import { getNodes, getTrack } from '../shared/caves.js';
import { CART, newCarts, idleCart } from '../shared/carts.js';
import { refusal, zoneAt, atShop, outsideOf, mineEntrance, isStaffRole, STAFF_DOOR } from '../shared/access.js';
import { THEMES, isTheme, themeAllowed } from '../shared/themes.js';
import { TALK_RANGE, npcById, newQuests, questEvent } from '../shared/quests.js';
import { TRAVEL_WAIT, placeById, canTravel } from '../shared/places.js';
import { MODES } from '../shared/modes.js';
import { attachModes } from './modes.js';

const MAX_PLAYERS = 12, TICK = 80, CHAT_RANGE = 22, RESPAWN = 75000, DOORS = 10;
const RANK = { player: 0, moderator: 1, owner: 2 };
const cleanText = (t, max) => String(t ?? '').replace(/[\u0000-\u001f\u007f<>\u200b-\u200f\u202a-\u202e]/g, '').replace(/\s+/g, ' ').trim().slice(0, max);
const finite = v => typeof v === 'number' && Number.isFinite(v);
const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

function attachGame(http, dir, options = {}) {
  const store = openStore(dir, options.base), rooms = new Map(), online = new Map();
  const wss = new WebSocketServer({ noServer: true, maxPayload: 16384 });
  let nextId = 1, nextLoot = 1;

  http.on('upgrade', (req, socket, head) => {
    if (new URL(req.url, 'http://x').pathname !== '/jeu') return; // les autres connexions appartiennent à Vite
    let origin = null;
    try { origin = new URL(req.headers.origin).host; } catch (e) {}
    if (origin !== req.headers.host) return socket.destroy();
    wss.handleUpgrade(req, socket, head, ws => connect(ws, addressOf(req)));
  });

  // Derrière un hébergeur, la vraie adresse est dans un en-tête : MINEAGO_PROXY donne le nombre de relais de confiance
  const relays = Math.floor(Number(options.proxy ?? process.env.MINEAGO_PROXY) || 0);
  // Les adresses internes de l'hébergeur ne comptent pas comme des relais
  const inside = ip => /^(::ffff:)?(10\.|127\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)|^(::1$|f[cd])/i.test(ip);
  const addressOf = req => relays > 0 ? String(req.headers['x-forwarded-for'] || '').split(',').map(a => a.trim()).filter(a => !inside(a)).at(-relays) : req.socket.remoteAddress;

  /* ---------- Envois ---------- */
  const send = (p, t, data) => { if (p.ws.readyState === 1) p.ws.send(JSON.stringify({ t, ...data })); };
  const note = (p, text) => send(p, 'note', { text });
  const toRoom = (room, t, data, except = null) => { const m = JSON.stringify({ t, ...data }); for (const p of room.players.values()) if (p !== except && p.ws.readyState === 1) p.ws.send(m); };
  const card = p => ({ id: p.id, name: p.acc.name, role: p.acc.role, level: p.acc.save.level, look: p.acc.save.look, pick: p.acc.save.pick, bagType: p.acc.save.bagType, code: p.acc.code });
  const sendSave = p => send(p, 'save', { save: p.acc.save, role: p.acc.role, name: p.acc.name, code: p.acc.code });
  const refreshCard = p => { if (p.room) toRoom(p.room, 'card', { card: card(p) }, p); };
  function sendFriends(acc) {
    const p = online.get(acc.id);
    if (!p) return;
    const line = id => { const a = store.get(id), o = online.get(id); return a && { code: a.code, name: a.name, level: a.save.level, online: !!o, room: o?.room ? o.room.name : '' }; };
    send(p, 'friends', { list: acc.friends.map(line).filter(Boolean), requests: acc.requests.map(line).filter(Boolean) });
  }
  const tellFriends = acc => acc.friends.forEach(id => { const a = store.get(id); if (a) sendFriends(a); });
  function teleport(p, pos) { p.pos = pos.slice(); p.budget = 6; send(p, 'tp', { p: pos, pass: p.pass }); }

  const modes = attachModes({ send, note, toRoom, teleport, newId: () => nextId++, reward(p, coins) { p.acc.save.coins += coins; store.save(); sendSave(p); note(p, `Manche terminée : +${coins} pièces`); } });

  /* ---------- Thème de la vallée, le même sur tous les serveurs ---------- */
  const today = () => options.today ? options.today() : new Date();
  const theme = () => themeAllowed(store.settings.theme, today()) ? store.settings.theme : 'classique';
  let shownTheme = theme();
  function refreshTheme() {
    if (theme() === shownTheme) return;
    shownTheme = theme();
    for (const room of rooms.values()) toRoom(room, 'theme', { name: shownTheme });
  }

  /* ---------- Serveurs (salons) ---------- */
  function makeRoom(isPublic, name, mode = 'normal') {
    let c;
    do c = code(5); while (rooms.has(c));
    const room = { code: c, name, public: isPublic, players: new Map(), doors: Array(DOORS).fill(0), hits: new Map(), dead: new Map(), carts: newCarts(), shift: 0, empty: 0, mode };
    modes.setup(room, 0);
    rooms.set(c, room);
    return room;
  }
  const roomList = () => [...rooms.values()].filter(r => r.public).map(r => ({ code: r.code, name: r.name, mode: r.mode, n: r.players.size, max: MAX_PLAYERS }));
  function publicRoom(mode = 'normal') {
    const open = [...rooms.values()].filter(r => r.public && r.mode === mode && r.players.size < MAX_PLAYERS).sort((a, b) => b.players.size - a.players.size)[0];
    if (open) return open;
    for (let n = 1; ; n++) { const name = `${{ normal: 'Vallée', monstre: 'Chasse', sandbox: 'Sandbox' }[mode]} ${n}`; if (![...rooms.values()].some(r => r.name === name)) return makeRoom(true, name, mode); }
  }
  function leave(p) {
    const room = p.room;
    if (!room) return;
    for (const list of room.carts) for (const c of list) if (c.driver === p.id) { c.driver = null; c.idle = 0; }
    room.players.delete(p.id);
    room.empty = Date.now();
    p.room = null;
    toRoom(room, 'left', { id: p.id });
    modes.left(room, p);
  }
  function enter(p, room) {
    if (room === p.room) return note(p, 'Tu es déjà sur ce serveur.');
    if (room.players.size >= MAX_PLAYERS) return note(p, 'Ce serveur est complet.');
    leave(p);
    p.room = room;
    p.state = null;
    p.pos = CONFIG.spawn.slice();
    p.budget = 6;
    p.pass = -1;
    p.loot.clear();
    send(p, 'enter', { id: p.id, room: { code: room.code, name: room.name, public: room.public, mode: room.mode }, players: [...[...room.players.values()].map(card), ...modes.cards(room)], doors: room.doors, shift: room.shift, theme: theme(),
      dead: [...room.dead.keys()].map(k => k.split(':').map(Number)), carts: room.carts.map(l => l.map(c => [c.s, c.v, c.driver])) });
    toRoom(room, 'joined', { card: card(p) });
    room.players.set(p.id, p);
    modes.joined(room, p);
    tellFriends(p.acc);
  }

  /* ---------- Connexion ---------- */
  function connect(ws, ip) {
    const p = { ws, net: store.network(ip), id: nextId++, acc: null, room: null, state: null, pos: CONFIG.spawn.slice(), budget: 6, moved: Date.now(), pass: -1, loot: new Map(), tries: 0, count: 0, chat: [], hit: 0, muted: 0, alive: true };
    ws.on('pong', () => { p.alive = true; });
    ws.on('error', () => {});
    ws.on('message', raw => {
      if (closing) return;
      if (++p.count > 60) return ws.close(4008, 'Trop de messages');
      let m;
      try { m = JSON.parse(raw); } catch (e) { return; }
      if (!m || typeof m !== 'object') return;
      if (!p.acc) { if (m.t === 'hello') hello(p, m); return; }
      if (Object.hasOwn(HANDLERS, m.t) && (p.room || FREE.has(m.t))) HANDLERS[m.t](p, m);
    });
    ws.on('close', () => {
      clients.delete(p);
      leave(p);
      if (p.acc && online.get(p.acc.id) === p) { online.delete(p.acc.id); tellFriends(p.acc); }
    });
    clients.add(p);
  }
  const clients = new Set();
  let closing = false;
  async function hello(p, m) {
    if (p.busy) return;
    p.busy = true;
    // Base injoignable : mieux vaut réessayer que créer un nouveau compte à la place de l'ancien
    try { if (!online.has(m.id)) await store.refresh(m.id); } catch (e) { return p.ws.close(1013); }
    if (closing || p.ws.readyState !== 1) return;
    let acc = store.login(m.id, m.token), token = null;
    // Nouveau compte depuis la connexion d'un joueur banni : refusé aussi. Le staff n'est jamais bloqué par un voisin de connexion
    const shared = !isStaffRole(acc?.role) && store.networkBan(p.net);
    if (shared) { send(p, 'bye', { reason: shared.until ? `Cette connexion est bannie jusqu'au ${new Date(shared.until).toLocaleString('fr-FR')}.` : 'Cette connexion est bannie.' }); return p.ws.close(4003); }
    if (!acc) ({ account: acc, token } = store.create(cleanText(m.name, 16) || 'Mineur ' + code(3)));
    if (acc.ban && acc.ban.until && acc.ban.until < Date.now()) acc.ban = null;
    if (acc.ban) { send(p, 'bye', { reason: acc.ban.until ? `Tu es banni jusqu'au ${new Date(acc.ban.until).toLocaleString('fr-FR')}.` : 'Tu es banni définitivement.' }); return p.ws.close(4003); }
    const before = online.get(acc.id);
    if (before) { send(before, 'bye', { reason: 'Ton compte vient de se connecter ailleurs.' }); before.ws.close(4001); leave(before); }
    p.acc = acc;
    acc.save.quests ??= newQuests(); // comptes créés avant les quêtes
    online.set(acc.id, p);
    send(p, 'welcome', { id: p.id, account: token ? { id: acc.id, token } : null, now: Date.now(), version: options.version || '' });
    sendSave(p);
    sendFriends(acc);
    const wanted = m.room && rooms.get(m.room);
    enter(p, wanted && wanted.players.size < MAX_PLAYERS ? wanted : publicRoom());
  }

  /* ---------- Vérifications ---------- */
  const who = p => ({ level: p.acc.save.level, role: p.acc.role, pass: p.pass });
  function move(p, h) {
    const now = Date.now(), d = distance(h, p.pos), staff = isStaffRole(p.acc.role);
    p.budget = Math.min(14, p.budget + (now - p.moved) / 1000 * 32);
    p.moved = now;
    const zone = zoneAt(...h);
    // Revenir au départ ou à l'entrée de sa mine est toujours permis
    const respawn = distance(h, CONFIG.spawn) < 3 || (zone >= 0 && zone < STAFF_DOOR && zone === zoneAt(...p.pos) && distance(h, mineEntrance(zone)) < 3);
    if (refusal(zone, who(p))) { note(p, refusal(zone, who(p))); return teleport(p, outsideOf(zone, who(p))), false; }
    if (!staff && !respawn && d > p.budget) return teleport(p, p.pos), false;
    if (!respawn) p.budget = Math.max(0, p.budget - d);
    if (p.pass >= 0 && zone !== p.pass && distance(h, p.pos) > 0.01) p.pass = -1;
    p.pos = h;
    if (now - (p.seen || 0) > 500) { p.seen = now; if (questEvent(p.acc.save, { at: h })) { store.save(); sendSave(p); } }
    return true;
  }

  const FREE = new Set(['rooms', 'join', 'name', 'staff', 'friend']);
  const HANDLERS = {
    s(p, m) { // position : tête et mains, 7 nombres chacune
      if (!Array.isArray(m.p) || m.p.length !== 21 || !m.p.every(finite)) return;
      if (!move(p, m.p.slice(0, 3))) return;
      p.state = [m.p.map((v, i) => Math.round(v * 1000) / 1000), m.f & 127, Math.min(1.2, Math.max(0.4, +m.e || 0.73))];
    },
    rooms(p) { send(p, 'rooms', { list: roomList() }); },
    join(p, m) {
      const mode = Object.hasOwn(MODES, m.mode) ? m.mode : 'normal';
      if (m.create) return enter(p, makeRoom(m.create === 'public', cleanText(m.name, 24) || `${mode === 'normal' ? 'Serveur' : MODES[mode]} de ${p.acc.name}`, mode));
      if (m.friend) {
        const a = store.find(m.friend), o = a && p.acc.friends.includes(a.id) && online.get(a.id);
 return o?.room ? enter(p, o.room) : note(p, "Cet ami n'est pas en jeu.");
      }
      if (m.auto) return enter(p, publicRoom(mode));
      const room = rooms.get(cleanText(m.code, 8).toUpperCase());
      room ? enter(p, room) : note(p, 'Aucun serveur avec ce code.');
    },
    name(p, m) {
      const name = cleanText(m.name, 16);
      if (name.length < 3) return note(p, 'Le pseudo doit contenir 3 à 16 caractères.');
      if (/owner|mod[eé]rat|cr[eé]ateur|admin|staff/i.test(name) && !isStaffRole(p.acc.role)) return note(p, 'Ce pseudo est réservé au staff.');
      p.acc.name = name;
      store.save();
      sendSave(p); refreshCard(p); tellFriends(p.acc);
    },
    staff(p, m) {
      if (++p.tries > 5) return note(p, "Trop d'essais : reconnecte-toi plus tard.");
      if (!store.isStaffCode(m.code)) return note(p, 'Code incorrect.');
      p.tries = 0;
      setRole(p.acc, 'owner');
      note(p, 'Tu es maintenant créateur.');
    },
    friend(p, m) {
      const a = store.find(m.code);
      if (!a || a === p.acc) return note(p, 'Aucun joueur avec ce code ami.');
      const mine = p.acc.requests.indexOf(a.id), known = p.acc.friends.includes(a.id);
      if (m.remove) {
        for (const [x, y] of [[p.acc, a], [a, p.acc]]) for (const k of ['friends', 'requests']) x[k] = x[k].filter(id => id !== y.id);
      } else if (known) return note(p, `${a.name} est déjà ton ami.`);
      else if (mine >= 0) {
        p.acc.requests.splice(mine, 1);
 p.acc.friends.push(a.id); a.friends.push(p.acc.id);
        note(p, `${a.name} est maintenant ton ami.`);
        if (online.get(a.id)) note(online.get(a.id), `${p.acc.name} a accepté ta demande.`);
      } else {
        if (p.acc.friends.length >= 100 || a.requests.length >= 50) return note(p, "Impossible d'envoyer la demande.");
 if (!a.requests.includes(p.acc.id)) a.requests.push(p.acc.id);
        note(p, `Demande envoyée à ${a.name}.`);
        if (online.get(a.id)) note(online.get(a.id), `${p.acc.name} te demande en ami.`);
      }
      store.save();
      sendFriends(p.acc); sendFriends(a);
    },
    chat(p, m) {
      const text = cleanText(m.text, 140), now = Date.now();
      if (!text) return;
      if (p.muted > now) return note(p, `Tu es réduit au silence encore ${Math.ceil((p.muted - now) / 1000)} s.`);
      p.chat = p.chat.filter(t => now - t < 10000);
      if (p.chat.length >= 5) return note(p, 'Tu écris trop vite.');
      p.chat.push(now);
      for (const o of p.room.players.values()) if (distance(o.pos, p.pos) < CHAT_RANGE) send(o, 'chat', { id: p.id, name: p.acc.name, role: p.acc.role, text });
    },
    emote(p, m) { if (Number.isInteger(m.e) && m.e >= 0 && m.e < 6) for (const o of p.room.players.values()) if (o !== p && distance(o.pos, p.pos) < 40) send(o, 'emote', { id: p.id, e: m.e }); },
    door(p, m) {
      if (!Number.isInteger(m.d) || m.d < 0 || m.d >= DOORS) return;
      const why = refusal(m.d, who(p)), at = outsideOf(m.d);
      if (why || Math.hypot(at[0] - p.pos[0], at[2] - p.pos[2]) > 16) return note(p, why || 'Tu es trop loin de la porte.');
      p.room.doors[m.d] = m.open ? 1 : 0;
      toRoom(p.room, 'door', { d: m.d, open: p.room.doors[m.d] });
    },
    hit(p, m) {
      const now = Date.now(), node = MINES[m.m] && getNodes(m.m)[m.n], key = m.m + ':' + m.n;
      if (!node || now - p.hit < 150 || p.room.dead.has(key) || distance([node.x, node.y, node.z], p.pos) > 5 || refusal(m.m, who(p))) return;
      p.hit = now;
      const hp = (p.room.hits.get(key) ?? CRYSTAL_HP[node.size]) - PICKS[p.acc.save.pick].power;
      if (hp > 0) { p.room.hits.set(key, hp); return toRoom(p.room, 'node', { m: m.m, n: m.n, hp, by: p.id }, p); }
      p.room.hits.delete(key);
      p.room.dead.set(key, now + RESPAWN);
      const id = nextLoot++;
      p.loot.set(id, { m: m.m, size: node.size, pos: [node.x, node.y, node.z], until: now + 120000 });
      if (p.loot.size > 40) p.loot.delete(p.loot.keys().next().value);
      toRoom(p.room, 'node', { m: m.m, n: m.n, hp: 0, by: p.id }, p);
      send(p, 'node', { m: m.m, n: m.n, hp: 0, by: p.id, loot: id });
    },
    take(p, m) {
      const l = p.loot.get(m.id);
      if (!l || l.until < Date.now() || distance(l.pos, p.pos) > 14) return;
      p.loot.delete(m.id);
      const r = RULES.collect(p.acc.save, l.m, l.size);
      if (!r.ok) note(p, r.message);
      store.save();
      sendSave(p);
    },
    act(p, m) {
      const allowed = ['recycle', 'buyLevel', 'buyPick', 'buyBag', 'buyCosmetic', 'equip', 'dailyBonus'];
      if (!allowed.includes(m.rule)) return;
      const r = m.rule !== 'equip' && !atShop(...p.pos) ? { ok: false, message: 'Va au chalet ou à un comptoir pour cela.' }
        : m.rule === 'dailyBonus' ? RULES.dailyBonus(p.acc.save, new Date().toDateString()) : RULES[m.rule](p.acc.save, ...(m.id ? [String(m.id)] : []));
      if (!r.ok) note(p, r.message);
      store.save();
      sendSave(p); refreshCard(p);
    },
    quest(p, m) { // accepter une quête, valider un dialogue ou abandonner
      const n = npcById(m.n), s = p.acc.save;
      if (m.drop) RULES.questDrop(s, String(m.q));
      else {
        if (!n || distance([n.x, n.y + 0.7, n.z], p.pos) > TALK_RANGE) return note(p, 'Approche-toi pour parler.');
 const r = RULES.questTalk(s, String(m.q), n.id, new Date().toDateString());
 if (!r.ok) note(p, r.message);
      }
      store.save();
      sendSave(p);
    },
    go(p, m) { // carte interactive : lieux autorisés seulement
      const now = Date.now(), at = canTravel(m.id) && placeById(m.id), wait = Math.ceil(TRAVEL_WAIT - (now - (p.went || 0)) / 1000);
      if (!at) return note(p, 'Lieu inconnu.');
      if (modes.busy(p)) return note(p, 'Pas de téléportation pendant une manche.');
      if (p.room.carts.some(l => l.some(c => c.driver === p.id))) return note(p, 'Descends d\'abord du wagon.');
      if (wait > 0) return note(p, `Prochaine téléportation dans ${wait} s.`);
      p.went = now;
      p.pass = -1;
      teleport(p, [at.x, at.y, at.z]);
      send(p, 'arrived', { id: at.id });
    },
    mode(p, m) { modes.command(p, m); },
    hunt(p) { modes.hunt(p); },
    cart(p, m) {
      const c = p.room.carts[m.m]?.[m.k];
      if (!c) return;
      if (m.leave) { if (c.driver === p.id) { c.driver = null; c.idle = 0; } return; }
      if (m.board) {
        if (c.driver || refusal(c.mine, who(p)) || zoneAt(...p.pos) !== c.mine) return send(p, 'cartRefused', {});
 for (const l of p.room.carts) for (const o of l) if (o.driver === p.id) o.driver = null;
 c.driver = p.id;
        return;
      }
      if (c.driver !== p.id || !finite(m.s) || !finite(m.v)) return;
      c.s = Math.min(getTrack(c.mine).length - 1.4, Math.max(1.4, m.s));
      c.v = Math.min(CART.max, Math.max(-CART.max, m.v));
    },
    stick(p, m) { // coup de bâton : feuillu = expulsion, sceptre des créateurs = bannissement
      const role = p.acc.role, o = p.room.players.get(m.id), now = Date.now();
      if (!isStaffRole(role)) return note(p, 'Action réservée au staff.');
      if (now - (p.struck || 0) < 600) return;
      p.struck = now;
      if (!o || o === p) return;
      if (!p.state || !(p.state[1] & 16)) return note(p, 'Prends d\'abord le bâton en main.');
      if (distance(o.pos, p.pos) > 4.5) return note(p, 'Trop loin pour toucher ce joueur.');
      if (RANK[o.acc.role] >= RANK[role]) return note(p, 'Tu ne peux pas agir sur ce joueur.');
      HANDLERS.admin(p, { a: m.k === 'owner' && role === 'owner' ? 'ban' : 'kick', id: o.id, v: 0 });
    },
    voice(p, m) { // mise en relation des micros, le son ne passe pas par le serveur
      const o = p.room.players.get(m.to);
      if (o && p.muted < Date.now() && JSON.stringify(m.data ?? null).length < 12000) send(o, 'voice', { from: p.id, data: m.data });
    },
    admin(p, m) {
      const role = p.acc.role;
      if (!isStaffRole(role)) return note(p, 'Action réservée au staff.');
      const owner = role === 'owner', self = !m.id || m.id === p.id, o = self ? p : p.room.players.get(m.id);
      const log = text => { console.log(`[staff] ${p.acc.name} : ${text}`); note(p, text); };
      if (m.a === 'bans' && owner) return send(p, 'bans', { list: [...store.all()].filter(a => a.ban).slice(0, 50).map(a => ({ code: a.code, name: a.name, until: a.ban.until })) });
      if (m.a === 'unban' && owner) { const a = store.find(m.code); if (a) { a.ban = null; store.save(); log(`${a.name} n'est plus banni.`); } return; }
      if (m.a === 'hour' && owner) { p.room.shift = finite(m.v) ? ((m.v % 1) + 1) % 1 : 0; return toRoom(p.room, 'hour', { shift: p.room.shift }); }
      if (m.a === 'theme') {
 if (!isTheme(m.v)) return;
 if (!themeAllowed(m.v, today())) return note(p, `Le thème ${THEMES[m.v].label} est disponible seulement ${THEMES[m.v].when}.`);
        store.settings.theme = m.v;
 store.save();
        refreshTheme();
 return log(`Thème de la vallée : ${THEMES[m.v].label}.`);
      }
      if (!o) return note(p, 'Ce joueur est parti.');
      if (!self && RANK[o.acc.role] >= RANK[role]) return note(p, 'Tu ne peux pas agir sur ce joueur.');
      const name = o.acc.name, amount = Math.round(+m.v || 0);
      switch (m.a) {
        case 'goto': if (self) return; { const z = zoneAt(...o.pos); p.pass = z < STAFF_DOOR ? z : -1; teleport(p, [o.pos[0] + 0.8, o.pos[1] + 0.3, o.pos[2]]); } return;
        case 'bring': if (self) return; { const z = zoneAt(...p.pos); if (refusal(z, who(o))) return note(p, `${name} n'a pas accès à cette zone.`); teleport(o, [p.pos[0] + 0.8, p.pos[1] + 0.3, p.pos[2]]); } return log(`${name} a été téléporté.`);
        case 'mute': if (self) return; o.muted = Date.now() + 300000; note(o, 'Tu es réduit au silence pour 5 minutes.'); send(o, 'muted', { until: 300 }); return log(`${name} est muet pour 5 minutes.`);
 case 'kick': if (self) return; send(o, 'bye', { reason: 'Tu as été expulsé par un modérateur.' }); o.ws.close(4002); return log(`${name} a été expulsé.`);
      }
      if (!owner) return note(p, 'Action réservée aux créateurs.');
      const s = o.acc.save;
      switch (m.a) {
 case 'ban': if (self) return; // v : durée en heures, 0 = définitif
   o.acc.ban = { until: amount > 0 ? Date.now() + amount * 3600000 : 0, by: p.acc.name, net: o.net };
   store.save();
          send(o, 'bye', { reason: amount > 0 ? `Tu es banni pour ${amount} heure${amount > 1 ? 's' : ''}.` : 'Tu es banni définitivement.' });
          o.ws.close(4003);
          return log(`${name} est banni ${amount > 0 ? `pour ${amount} h` : 'définitivement'}.`);
        case 'role': if (self || !Object.hasOwn(RANK, m.v)) return; setRole(o.acc, m.v); note(o, `Ton rôle a changé : ${{ player: 'joueur', moderator: 'modérateur', owner: 'créateur' }[m.v]}.`); return log(`Rôle de ${name} modifié.`);
        case 'rust': case 'coins': s[m.a] = Math.max(0, Math.min(1e9, s[m.a] + amount)); break;
 case 'level': s.level = Math.max(1, Math.min(MAX_LEVEL, s.level + amount)); break;
        case 'fill': while (RULES.collect(s, Math.floor(Math.random() * 7), Math.floor(Math.random() * 3)).ok); break;
        default: return;
      }
      store.save();
      sendSave(o); refreshCard(o);
      if (!self) log(`${name} : modification appliquée.`);
    }
  };
  function setRole(acc, role) {
    acc.role = role;
    store.save();
    const o = online.get(acc.id);
    if (o) { sendSave(o); refreshCard(o); }
  }

  /* ---------- Boucles ---------- */
  let last = Date.now();
  const loop = setInterval(() => {
    const now = Date.now(), dt = Math.min(0.3, (now - last) / 1000);
    last = now;
    for (const room of rooms.values()) {
      if (!room.players.size) { if (now - room.empty > 60000 && room.empty) rooms.delete(room.code); continue; }
      for (const [key, until] of room.dead) if (until < now) { room.dead.delete(key); const [m, n] = key.split(':').map(Number); toRoom(room, 'node', { m, n, hp: -1 }); }
      modes.update(room, dt, now);
      const moving = [];
      for (const list of room.carts) for (const c of list) {
        const before = c.s;
        if (!c.driver) idleCart(c, dt, list);
 if (c.s !== before || c.driver || c.sent !== c.driver) moving.push([c.mine, c.k, Math.round(c.s * 100) / 100, Math.round(c.v * 100) / 100, c.driver || 0]);
        c.sent = c.driver;
      }
      // Pour économiser la connexion : chacun reçoit seulement les joueurs proches qui ont bougé, et tout le monde une fois par seconde
      const before = room.sent, list = [];
      room.sent = new Map();
      room.turn = (room.turn || 0) + 1;
      for (const s of [...[...room.players.values()].filter(p => p.state).map(p => [p.id, ...p.state]), ...modes.states(room)]) {
        const text = JSON.stringify(s);
        room.sent.set(s[0], text);
        list.push({ id: s[0], pos: s[1], text, moved: before?.get(s[0]) !== text, all: (room.turn + s[0]) % 12 === 0 });
      }
      const carts = JSON.stringify(moving);
      for (const p of room.players.values()) {
        const l = list.filter(e => e.id !== p.id && (e.all || (e.moved && Math.hypot(e.pos[0] - p.pos[0], e.pos[2] - p.pos[2]) < 120))).map(e => e.text);
        if ((l.length || moving.length) && p.ws.readyState === 1) p.ws.send(`{"t":"w","l":[${l}],"c":${carts}}`);
      }
    }
  }, TICK);
  const calm = setInterval(() => { for (const p of clients) p.count = 0; }, 1000);
  const heartbeat = setInterval(() => { refreshTheme(); for (const p of clients) { if (!p.alive) { p.ws.terminate(); continue; } p.alive = false; p.ws.ping(); } }, 15000);

  return {
    store, rooms,
    // Les comptes sont enregistrés avant de couper : un joueur qui se reconnecte ailleurs retrouve tout
    async close() {
      closing = true;
      [loop, calm, heartbeat].forEach(clearInterval);
      await store.flush();
      for (const p of clients) p.ws.terminate();
      return store.close();
    }
  };
}

export { attachGame };
