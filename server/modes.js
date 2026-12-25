// MINEAGO : déroulement des modes Monstre et Sandbox. Le serveur tire le monstre au sort, bouge les robots et valide chaque capture.
import { FORMS, PHASES, CROWD, ARENAS, BEHAVIOURS, MAX_BOTS, BOT_NAMES, formOf, bestForm, floorAt, makeBot, moveBot, botState, freeSpot, clearLine } from '../shared/modes.js';

const RUN = 5.6, HUNT = 5.2, REWARD = { survive: 60, catch: 15, play: 10 };

function attachModes({ send, note, toRoom, teleport, newId, reward }) {
  const cardOf = b => ({ id: b.id, name: b.name, role: 'player', level: 1, bot: true, look: { color: ['turquoise', 'mandarine', 'foret', 'lavande'][b.id % 4], hat: 'casque', arms: null, extra: null }, pick: 0, bagType: 0, code: '' });
  function addBot(room, at = null) {
    if (room.bots.size >= MAX_BOTS) return null;
    const used = new Set([...room.bots.values()].map(b => b.name)), name = 'Robot ' + BOT_NAMES.find(n => !used.has('Robot ' + n)), [x, z] = at || freeSpot(room.mode === 'monstre' ? room.game.arena : { x: 0, z: -12, r: 14 }), b = makeBot(newId(), name, x, z);
    room.bots.set(b.id, b);
    toRoom(room, 'joined', { card: cardOf(b) });
    return b;
  }
  function removeBot(room, b) { room.bots.delete(b.id); toRoom(room, 'left', { id: b.id }); }
  function setup(room, host) {
    room.bots = new Map();
    room.host = host;
    room.behaviour = 'balade';
    room.game = { arena: ARENAS[Math.floor(Math.random() * ARENAS.length)], phase: 'attente', until: Date.now() + PHASES.attente * 1000, monsters: new Map(), players: new Set(), first: 0, round: 0, frozen: 0, result: '' };
  }
  const view = room => ({ mode: room.mode, arena: room.game.arena.id, host: room.host, bots: room.bots.size, behaviour: room.behaviour, phase: room.game.phase, left: Math.max(0, Math.round((room.game.until - Date.now()) / 1000)), monsters: [...room.game.monsters].map(([id, m]) => [id, m.form]), alive: [...room.game.players].filter(id => !room.game.monsters.has(id)).length, first: room.game.first, result: room.game.result });
  const tell = room => toRoom(room, 'mode', view(room));
  const nameOf = (room, id) => room.players.get(id)?.acc.name || room.bots.get(id)?.name || 'Un joueur';
  const position = (room, id) => { const b = room.bots.get(id); return b ? [b.x, b.y + 0.73, b.z] : room.players.get(id)?.pos; };
  const formFor = p => { const level = p.acc.save.level, f = formOf(p.form); return p.form && f.level <= level ? f.id : bestForm(level).id; };
  const drop = (p, min = 0) => { const [x, z] = freeSpot(p.room.game.arena, min); teleport(p, [x, floorAt(x, z) + 1.2, z]); };

  /* ---------- Mode Monstre ---------- */
  function start(room) {
    const g = room.game;
    if (g.round) { const others = ARENAS.filter(a => a !== g.arena); g.arena = others[Math.floor(Math.random() * others.length)]; } // jamais deux fois la même de suite
    const ARENA = g.arena;
    g.monsters.clear();
    g.players.clear();
    for (const b of [...room.bots.values()]) if (room.players.size + room.bots.size > CROWD && room.bots.size) removeBot(room, b);
    while (room.players.size + room.bots.size < CROWD) if (!addBot(room)) break;
    for (const id of [...room.players.keys(), ...room.bots.keys()]) g.players.add(id);
    // Seul avec des robots : un robot chasse une manche sur deux. À plusieurs, un vrai joueur est tiré au sort
    const real = [...room.players.keys()], pool = real.length === 1 ? (g.round % 2 ? real : [...room.bots.keys()]) : real.filter(id => id !== g.first);
    g.round++;
    g.first = pool[Math.floor(Math.random() * pool.length)];
    g.monsters.set(g.first, { form: room.players.has(g.first) ? formFor(room.players.get(g.first)) : 'normal', last: 0, catches: 0 });
    g.phase = 'partie';
    g.until = Date.now() + PHASES.partie * 1000;
    g.frozen = Date.now() + 5000;
    g.result = '';
    for (const p of room.players.values()) { p.zone = true; if (p.id === g.first) teleport(p, [ARENA.x, floorAt(ARENA.x, ARENA.z) + 1.2, ARENA.z]); else drop(p, 22); }
    for (const b of room.bots.values()) { const [x, z] = b.id === g.first ? [ARENA.x, ARENA.z] : freeSpot(ARENA, 22); b.x = x; b.z = z; b.y = floorAt(x, z); b.goal = null; }
    tell(room);
  }
  function finish(room, text) {
    const g = room.game, real = [...room.players.values()].filter(p => g.players.has(p.id)), share = real.length > 1 ? 1 : 0.25; // contre des robots, la prime est réduite
    for (const p of real) { const m = g.monsters.get(p.id); reward(p, Math.ceil((REWARD.play + (m ? m.catches * REWARD.catch : REWARD.survive)) * share)); }
    g.phase = 'fin';
    g.until = Date.now() + PHASES.fin * 1000;
    g.result = text;
    tell(room);
  }
  function infect(room, id, by) {
    const g = room.game, p = room.players.get(id);
    g.monsters.set(id, { form: p ? formFor(p) : 'normal', last: Date.now() + 1500, catches: 0 });
    const m = g.monsters.get(by);
    if (m) m.catches++;
    toRoom(room, 'caught', { id, by, text: `${nameOf(room, by)} a attrapé ${nameOf(room, id)}` });
    if ([...g.players].every(o => g.monsters.has(o))) return finish(room, 'Les monstres ont gagné !');
    tell(room);
  }
  function hunt(p) {
    const room = p.room, g = room.game, m = g.monsters.get(p.id), now = Date.now();
    if (room.mode !== 'monstre' || g.phase !== 'partie' || !m || now < g.frozen || !p.state || p.state[1] & 32) return;
    const f = formOf(m.form);
    if (now - m.last < f.wait * 1000) return;
    m.last = now;
    const [, , , qx, qy, qz, qw] = p.state[0], look = [-2 * (qx * qz + qw * qy), -2 * (qy * qz - qw * qx), -(1 - 2 * (qx * qx + qy * qy))], found = [];
    let hidden = false;
    for (const id of g.players) {
      const o = !g.monsters.has(id) && position(room, id);
      if (!o) continue;
      const d = [0, 1, 2].map(k => o[k] - p.pos[k]), l = Math.hypot(...d) || 0.01;
      if (l > f.reach + 0.4 || (l >= 1 && (d[0] * look[0] + d[1] * look[1] + d[2] * look[2]) / l < f.wide)) continue;
      if (clearLine(p.pos, o)) found.push([l, id]); else hidden = true;
    }
    found.sort((a, b) => a[0] - b[0]);
    toRoom(room, 'swipe', { id: p.id, form: m.form });
    if (hidden && !found.length) note(p, 'Un obstacle protège ce survivant.');
    for (const [, id] of f.all ? found : found.slice(0, 1)) if (g.phase === 'partie') infect(room, id, p.id);
  }
  function huntBots(room, dt, now) {
    const g = room.game, ARENA = g.arena;
    for (const b of room.bots.values()) {
      if (g.phase !== 'partie' || !g.players.has(b.id)) { b.v = 0; continue; }
      const m = g.monsters.get(b.id);
      let best = null, d = Infinity;
      for (const id of g.players) if (id !== b.id && g.monsters.has(id) !== !!m) { const o = position(room, id); if (!o) continue; const l = Math.hypot(o[0] - b.x, o[2] - b.z); if (l < d) { d = l; best = [o, id]; } }
      if (!best || (m && now < Math.max(g.frozen, m.last))) { b.v = 0; continue; }
      if (m) { moveBot(b, best[0][0], best[0][2], HUNT, dt, ARENA); if (d < 1.7 && Math.abs(best[0][1] - b.y - 0.73) < 1.8 && now - m.last > 1200 && clearLine([b.x, b.y + 0.73, b.z], best[0])) { m.last = now; toRoom(room, 'swipe', { id: b.id, form: 'normal' }); infect(room, best[1], b.id); if (g.phase !== 'partie') return; } continue; }
      // Fuite : à l'opposé du monstre s'il est proche, sinon promenade
      if (d < 16) { if (!b.goal || b.flee < now) { b.flee = now + 700; let far = -1; for (let k = 0; k < 8; k++) { const s = freeSpot(ARENA), l = Math.hypot(s[0] - best[0][0], s[1] - best[0][2]) - Math.hypot(s[0] - b.x, s[1] - b.z) * 0.4; if (l > far) { far = l; b.goal = s; } } } moveBot(b, ...b.goal, RUN * 0.88, dt, ARENA); }
      else stroll(b, dt, ARENA, 2.6);
    }
  }
  function stroll(b, dt, area, speed) {
    if ((b.rest -= dt) > 0) { b.v = 0; return; }
    if (!b.goal || moveBot(b, ...b.goal, speed, dt) < 1.2 || (b.stuck = b.v ? 0 : b.stuck + dt) > 1) { b.goal = freeSpot(area); b.stuck = 0; b.rest = Math.random() * 3; }
  }
  /* ---------- Sandbox ---------- */
  function sandboxBots(room, dt) {
    const host = room.players.get(room.host) || room.players.values().next().value;
    let n = 0;
    for (const b of room.bots.values()) {
      const p = host?.pos, k = n++, d = p ? Math.hypot(p[0] - b.x, p[2] - b.z) : 99;
      if (room.behaviour === 'statue' || !p) { b.v = 0; continue; }
      if (room.behaviour === 'suivre' && Math.abs(p[1] - b.y) < 12) { if (d > 2.5 + k * 0.5) moveBot(b, p[0] + Math.sin(k * 2.1) * 1.6, p[2] + Math.cos(k * 2.1) * 1.6, d > 9 ? 9 : 4.6, dt); else b.v = 0; if (d > 70) { const [x, z] = freeSpot({ x: p[0], z: p[2], r: 9 }, 4); b.x = x; b.z = z; b.y = floorAt(x, z); } continue; }
      if (room.behaviour === 'fuir' && d < 9) { moveBot(b, b.x + (b.x - p[0]) * 3, b.z + (b.z - p[2]) * 3, 5, dt); b.goal = null; continue; }
      stroll(b, dt, { x: b.home?.[0] ?? (b.home = [b.x, b.z])[0], z: b.home[1], r: 26 }, 1.9);
    }
  }
  function update(room, dt, now) {
    if (room.mode === 'normal') return;
    if (room.mode === 'sandbox') return sandboxBots(room, dt);
    const g = room.game, ARENA = g.arena;
    huntBots(room, dt, now);
    if (g.phase === 'partie') {
      for (const p of room.players.values()) { // personne ne sort de l'arène
        if (!g.players.has(p.id)) continue;
        const dx = p.pos[0] - ARENA.x, dz = p.pos[2] - ARENA.z, d = Math.hypot(dx, dz);
        if (d > ARENA.r + 4) { note(p, 'Tu sors de l\'arène : retour en jeu.'); if (d > ARENA.r + 40) drop(p, 30); else { const k = (ARENA.r - 4) / d, x = ARENA.x + dx * k, z = ARENA.z + dz * k; teleport(p, [x, floorAt(x, z) + 1.4, z]); } }
      }
      const alive = [...g.players].some(id => !g.monsters.has(id)), hunters = [...g.monsters.keys()].some(id => room.players.has(id) || room.bots.has(id));
      if (!hunters) finish(room, 'Le monstre est parti : manche terminée.');
      else if (!alive) finish(room, 'Les monstres ont gagné !');
      else if (now > g.until) finish(room, 'Temps écoulé : les survivants ont gagné !');
    } else if (now > g.until) { if (g.phase === 'attente' || g.phase === 'fin') start(room); }
  }
  const joined = (room, p) => { // en cours de manche, on rejoint les monstres
    if (room.mode === 'normal') return;
    if (!room.players.has(room.host)) room.host = p.id;
    if (room.mode === 'monstre' && room.game.phase === 'partie') { room.game.players.add(p.id); room.game.monsters.set(p.id, { form: formFor(p), last: Date.now(), catches: 0 }); drop(p); }
    tell(room);
  };
  const left = (room, p) => {
    if (room.mode === 'normal') return;
    room.game.players.delete(p.id); room.game.monsters.delete(p.id);
    if (room.host === p.id) room.host = room.players.keys().next().value || 0;
    tell(room);
  };
  function command(p, m) {
    const room = p.room;
    if (m.a === 'form') { // forme voulue pour les prochaines manches
      const f = FORMS.find(f => f.id === m.v);
      if (!f) return;
      if (f.level > p.acc.save.level) return note(p, `${f.name} : niveau ${f.level} nécessaire.`);
      p.form = f.id;
      return note(p, `Forme choisie : ${f.name}`);
    }
    if (room.mode !== 'sandbox') return note(p, 'Cette commande demande un salon Sandbox.');
    if (room.host !== p.id) return note(p, 'Seul l\'hôte du salon peut régler le Sandbox.');
    if (m.a === 'add') { const [x, z] = freeSpot({ x: p.pos[0], z: p.pos[2], r: 9 }, 2); if (!addBot(room, [x, z])) return note(p, `Maximum : ${MAX_BOTS} robots.`); }
    else if (m.a === 'remove') { const b = [...room.bots.values()].pop(); if (b) removeBot(room, b); }
    else if (m.a === 'behaviour' && Object.hasOwn(BEHAVIOURS, m.v)) { room.behaviour = m.v; for (const b of room.bots.values()) { b.goal = b.home = null; } }
    else if (m.a === 'hour' && typeof m.v === 'number' && Number.isFinite(m.v)) { room.shift = ((m.v % 1) + 1) % 1; toRoom(room, 'hour', { shift: room.shift }); }
    else return;
    tell(room);
  }
  return { setup, view, joined, left, update, hunt, command, cards: room => [...room.bots.values()].map(cardOf), states: room => [...room.bots.values()].map(b => [b.id, botState(b), 0, 0.73]), busy: p => p.room.mode === 'monstre' && p.room.game.phase === 'partie' && p.room.game.players.has(p.id) };
}

export { attachModes };
