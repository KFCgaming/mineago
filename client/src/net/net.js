// MINEAGO : liaison avec le serveur. Sans serveur, le jeu continue en solo.
import { player, state } from '../player/player.js';

const net = { status: 'connexion', online: false, id: 0, room: null, code: '', name: '', friends: [], requests: [], rooms: [], bans: [], reason: '' };
const listeners = new Map();
function on(type, fn) { if (!listeners.has(type)) listeners.set(type, []); listeners.get(type).push(fn); }
const emit = (type, data) => listeners.get(type)?.forEach(fn => fn(data));

// ?compte=2 permet d'ouvrir un second joueur dans le même navigateur
const slot = new URLSearchParams(location.search).get('compte') || '', KEY = 'mineago.compte' + slot;
let ws = null, tries = 0, wait = 0, blocked = false, clock = 0, idle = 0, before = '';
const saved = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) { return {}; } };

function connect() {
  if (ws || blocked) return;
  net.status = tries ? 'reconnexion' : 'connexion';
  emit('status');
  try { ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/jeu`); } catch (e) { return lost(); }
  const mine = ws;
  ws.onopen = () => mine.send(JSON.stringify({ t: 'hello', ...saved(), room: net.room?.code }));
  ws.onmessage = e => {
    if (mine !== ws) return;
    let m;
    try { m = JSON.parse(e.data); } catch (err) { return; }
    if (m.t === 'welcome') {
      tries = 0;
      net.online = true;
      net.status = 'en ligne';
      if (m.account) try { localStorage.setItem(KEY, JSON.stringify(m.account)); } catch (err) {}
    } else if (m.t === 'enter') { net.id = m.id; net.room = m.room; }
    else if (m.t === 'save') { net.code = m.code; net.name = m.name; }
    else if (m.t === 'friends') { net.friends = m.list; net.requests = m.requests; }
    else if (m.t === 'rooms') net.rooms = m.list;
    else if (m.t === 'bans') net.bans = m.list;
    else if (m.t === 'bye') { blocked = true; net.reason = m.reason; }
    emit(m.t, m);
  };
  ws.onclose = () => { if (mine === ws) lost(); };
  ws.onerror = () => {};
}
function lost() {
  const was = net.online;
  ws = null;
  net.online = false;
  net.status = blocked ? 'déconnecté' : 'hors ligne';
  if (was) emit('lost');
  emit('status');
  wait = Math.min(20, 1 + tries++ * 2);
}
function retry() { blocked = false; net.reason = ''; wait = 0; tries = 0; connect(); }
function send(type, data = {}) {
  if (!net.online || ws?.readyState !== 1) return false;
  ws.send(JSON.stringify({ t: type, ...data }));
  return true;
}
const r3 = v => Math.round(v * 1000) / 1000;
// Envoie la position 12 fois par seconde, ou une fois par seconde à l'arrêt
function updateNet(dt, flags, eye) {
  if (!net.online) { if (!ws && !blocked && (wait -= dt) <= 0) connect(); return; }
  if ((clock += dt) < 0.08 || !state.playing) return;
  idle += clock;
  clock = 0;
  const p = [player.head, player.headQ, player.hands[0].pos, player.hands[0].quat, player.hands[1].pos, player.hands[1].quat].flatMap(v => v.toArray().map(r3)), key = p.map(v => Math.round(v * 100)).join() + flags;
  if (key === before && idle < 1) return;
  before = key;
  idle = 0;
  send('s', { p, f: flags, e: r3(eye) });
}
connect();

export { net, on, emit, send, retry, updateNet };
