// MINEAGO : menu pause en 3D, sur PC et en VR. Il n'existe que chez le joueur qui l'ouvre : les autres ne le voient pas.
import * as THREE from 'three';
import { V3, UP } from '../core/engine.js';
import { settings, setSettings, onSettings } from '../core/settings.js';
import { touch } from '../core/touch.js';
import { Q, qualityText } from '../core/quality.js';
import { calibrate, LIMITS, clamp } from '../../../shared/calibration.js';
import { BAGS } from '../../../shared/economy.js';
import { refusal, zoneAt, mineEntrance } from '../../../shared/access.js';
import { profile, access, onProfile } from '../game/profile.js';
import { player, state, respawn } from '../player/player.js';
import { tone } from '../audio/sounds.js';
import { net, on, send, retry } from '../net/net.js';
import { players, EMOTES, showEmote } from '../net/remote.js';
import { voice, toggleVoice } from '../net/voice.js';
import { hourText } from '../world/daylight.js';
import { adminView, toggleFly, things, row } from '../game/admin.js';
import { ride } from '../game/carts.js';
import { questsView } from '../game/quests.js';
import { mode, FORMS, myForm, chooseForm } from '../game/modes.js';
import { clock, timeOfDay } from '../world/daylight.js';
import { release } from '../world/items.js';
import { MODES, BEHAVIOURS, formOf } from '../../../shared/modes.js';
import { mapView, paintMap, onArrive, onMapDirty } from './map.js';
import { createPanel } from './panels.js';
import { askText } from './typing.js';
import { notify } from './notify.js';

const GOLD = { color: '#ffc94a', ink: '#2b1a08' }, GREEN = { color: '#2f6b4c' }, RED = { color: '#7a2f2a' }, SOFT = '#c9d6e6';
const TABS = ['Partie', 'Carte', 'Quêtes', 'Modes', 'Serveurs', 'Amis', 'Joueurs', 'Tchat', 'Réglages'], tabs = () => access.staff ? [...TABS, 'Admin'] : TABS, ROLES = { player: 'Joueur', moderator: 'Modérateur', owner: 'Créateur' };
const PHRASES = ['Salut !', 'Suivez-moi !', 'Gros cristal par ici', 'Je monte dans le wagon', 'Besoin d\'aide', 'Merci !', 'On prend le train ?', 'Je rentre au chalet'];
const chatLog = [];
let tab = 'Partie', chosen = null, page = 0, resume = () => {}, timer = -1, samples = [], message = '', asked = false, settle = 0, graphics = false, section = 'Général';
const change = (key, amount, limits) => () => setSettings({ [key]: Math.round(clamp(settings[key] + amount, limits) * 100) / 100, calibrated: true });
const chat = text => { if (!send('chat', { text })) notify('Le tchat fonctionne seulement en ligne.'); };
const emote = e => { showEmote(player.head, e); send('emote', { e }); };
const askChat = () => askText('Message aux joueurs proches', 140, chat);
function unstuck() {
  const zone = zoneAt(player.head.x, player.head.y, player.head.z);
  if (zone >= 0 && zone < 7 && !refusal(zone, access)) { player.head.set(...mineEntrance(zone)); player.vel.set(0, 0, 0); state.vrReady = false; } else respawn();
}

/* ---------- Joueurs : amis et outils du staff (repris dans la Staff Room) ---------- */
function playersView(ui, x, y, w) {
  const list = [...players.values()].map(p => p.card).filter(c => !c.bot), target = players.get(chosen)?.card, half = w * 0.42;
  if (!list.length) return ui.text(net.online ? 'Tu es seul sur ce serveur pour l\'instant.' : 'Pas de connexion au serveur.', x, y + 30, { size: 28, color: SOFT });
  list.slice(0, 11).forEach((c, i) => ui.button(c.name, x, y + i * 50, half, 44, () => { chosen = c.id; }, { size: 23, color: chosen === c.id ? '#55749a' : '#25344c', border: { owner: '#ff4a3d', moderator: '#4fe07f' }[c.role] }));
  const px = x + half + 24, pw = w - half - 24;
  if (!target) return ui.text('Choisis un joueur.', px, y + 26, { size: 27, color: SOFT });
  ui.text(target.name, px, y + 20, { size: 34, max: pw });
  ui.text(`${ROLES[target.role]}, niveau ${target.level}`, px, y + 58, { size: 23, color: SOFT });
  const admin = (a, v) => () => send('admin', { a, id: target.id, v });
  const grid = (top, items, cols = 3) => items.forEach(([label, fn, o], i) => ui.button(label, px + (i % cols) * pw / cols, y + top + Math.floor(i / cols) * 58, pw / cols - 10, 50, fn, { size: 21, ...o }));
  grid(84, [net.friends.some(f => f.code === target.code) ? ['Déjà ami', () => {}] : ['Ajouter en ami', () => send('friend', { code: target.code }), GREEN]], 1);
  if (!access.staff) return;
  grid(150, [['Aller le voir', admin('goto')], ['Faire venir', admin('bring')], ['Muet 5 min', admin('mute')], ['Expulser', () => { send('admin', { a: 'kick', id: target.id }); chosen = null; }, RED]], 2);
  if (!access.owner) return;
  grid(272, [['Bannir 1 h', admin('ban', 1), RED], ['24 h', admin('ban', 24), RED], ['7 jours', admin('ban', 168), RED], ['Définitif', admin('ban', 0), RED], ['Niveau +1', admin('level', 1)], ['Niveau +10', admin('level', 10)], ['Niveau −10', admin('level', -10)], ['+10 000 rouilles', admin('rust', 10000)], ['+1 000 pièces', admin('coins', 1000)]]);
  grid(452, target.role === 'player' ? [['Nommer modérateur', admin('role', 'moderator'), GREEN]] : [['Retirer son rôle', admin('role', 'player')]], 1);
}

/* ---------- Onglets ---------- */
const VIEWS = {
  Partie(ui, x, y, w) {
    const half = w / 2 - 10;
    ui.text(net.online ? `En ligne sur ${net.room?.name}` : net.reason || (net.status === 'hors ligne' ? 'Hors ligne : partie solo' : 'Connexion au serveur...'), x, y + 16, { size: 28, color: net.online ? '#7be39a' : '#ffb08a', max: w - 190 });
    ui.text(`Il est ${hourText()}`, x + w, y + 16, { size: 26, align: 'right', color: SOFT });
    ui.button('Reprendre', x, y + 48, w, 84, close, { ...GOLD, size: 36 });
    ui.button('Retour au départ', x, y + 148, half, 70, () => { respawn(); close(); });
    ui.button('Je suis bloqué', x + half + 20, y + 148, half, 70, () => { unstuck(); close(); });
    ui.button(voice.on ? 'Couper le micro' : 'Activer le micro', x, y + 232, half, 70, toggleVoice, voice.on ? RED : GREEN);
    ui.button(`Pseudo : ${net.name || '...'}`, x + half + 20, y + 232, half, 70, () => askText('Nouveau pseudo (3 à 16 caractères)', 16, name => send('name', { name }), { start: net.name }));
    ui.text('Réactions', x, y + 336, { size: 24, color: SOFT });
    EMOTES.forEach(([label], e) => ui.button(label, x + (e % 3) * w / 3, y + 358 + Math.floor(e / 3) * 62, w / 3 - 12, 54, () => emote(e), { size: 23 }));
    if (!net.online) ui.button('Réessayer la connexion', x, y + 500, w, 60, retry, GREEN);
    else if (access.role === 'player') ui.button('Entrer un code staff', x, y + 500, half, 60, () => askText('Code staff', 20, code => send('staff', { code }), { upper: true }), { size: 23 });
    else ui.text(`Rôle : ${ROLES[access.role]}`, x, y + 530, { size: 26, color: access.owner ? '#ff7a6b' : '#6fe08f' });
  },
  Carte: mapView,
  'Quêtes': questsView,
  Modes(ui, x, y, w) {
    if (!net.online) return ui.text('Les modes de jeu demandent une connexion au serveur.', x, y + 30, { size: 26, color: SOFT, max: w });
    const third = w / 3, play = (mode, how) => () => { send('join', { mode, ...how }); close(); }, small = { size: 21 };
    ui.text(`En ce moment : ${MODES[mode.name]}`, x, y + 14, { size: 26, color: '#ffc94a' });
    row(ui, x, y + 40, w, 58, [['Mode Monstre', play('monstre', { auto: 1 }), RED], ['Sandbox', play('sandbox', { auto: 1 }), GREEN], ['Exploration', play('normal', { auto: 1 })]], 25);
    row(ui, x, y + 106, w, 46, [['Monstre entre amis', play('monstre', { create: 'private' })], ['Sandbox privé', play('sandbox', { create: 'private' })], ['Mon code : ' + net.room.code, () => notify(`Donne ce code à tes amis : ${net.room.code}`)]], 20);
    if (mode.name === 'sandbox') {
      const set = (a, v) => () => send('mode', { a, v }), hour = t => () => send('mode', { a: 'hour', v: clock.shift + t - timeOfDay() });
      ui.text(mode.isHost ? `Robots : ${mode.bots} / 8. Tu es l'hôte de ce salon.` : `Robots : ${mode.bots} / 8. Seul l'hôte les règle.`, x, y + 190, { size: 23, color: SOFT, max: w });
      if (mode.isHost) {
 row(ui, x, y + 212, w, 56, [['Ajouter un robot', set('add'), GREEN], ['Retirer un robot', set('remove'), RED]], 23);
 row(ui, x, y + 276, w, 52, Object.entries(BEHAVIOURS).map(([k, label]) => [label, set('behaviour', k), mode.behaviour === k ? GOLD : {}]), 20);
        ui.text('Heure', x, y + 356, { size: 21, color: SOFT });
        row(ui, x, y + 374, w, 52, [['Matin', hour(0.3)], ['Midi', hour(0.5)], ['Coucher', hour(0.74)], ['Nuit', hour(0.95)]], 21);
      }
      ui.text('Pour toi : vol, et objets visibles seulement chez toi', x, y + 458, { size: 21, color: SOFT });
      return row(ui, x, y + 476, w, 56, [[state.fly ? 'Arrêter de voler' : 'Voler', toggleFly, state.fly ? GOLD : {}], ...things], 21);
    }
    ui.text('Forme de monstre, débloquée par ton niveau', x, y + 188, { size: 22, color: SOFT });
    FORMS.forEach((f, i) => { const locked = f.level > profile.level, on = myForm() === f.id; ui.button(f.name, x + (i % 4) * w / 4, y + 208 + Math.floor(i / 4) * 84, w / 4 - 8, 74, () => locked ? notify(`${f.name} : niveau ${f.level} nécessaire.`) : chooseForm(f.id), { size: 23, sub: locked ? `niveau ${f.level}` : on ? 'choisie' : ' ', ...(on ? GOLD : locked ? { color: '#2a3142' } : {}) }); });
    const f = formOf(myForm());
    ui.text(`${f.name} : ${f.text} Portée ${f.reach} m.`, x, y + 398, { size: 22, max: w });
    ui.wrap('Un joueur devient le monstre. S\'il t\'attrape, tu rejoins son camp. Tiens jusqu\'à la fin du chrono pour gagner ! S\'il manque du monde, des robots complètent la manche. Attaque : clic gauche, gros bouton sur mobile, gâchette ou contact en VR.', x, y + 446, w, { size: 21, color: SOFT });
  },
  Serveurs(ui, x, y, w) {
    const half = w / 2 - 10;
    if (!net.online) return ui.text('Pas de connexion au serveur.', x, y + 30, { size: 28, color: SOFT });
    ui.text(`${net.room.name} (${net.room.public ? 'public' : 'privé'})`, x, y + 16, { size: 28, max: w * 0.55 });
    ui.text(`Code : ${net.room.code}`, x + w, y + 16, { size: 32, align: 'right', color: '#ffc94a' });
    ui.button('Partie rapide', x, y + 48, half, 62, () => send('join', { auto: 1 }), { ...GREEN, size: 25 });
    ui.button("Entrer un code d'invitation", x + half + 20, y + 48, half, 62, () => askText("Code d'invitation", 5, code => send('join', { code }), { upper: true }), { size: 25 });
    ui.button('Créer un serveur public', x, y + 122, half, 62, () => send('join', { create: 'public' }), { size: 25 });
    ui.button('Créer un salon privé', x + half + 20, y + 122, half, 62, () => send('join', { create: 'private' }), { size: 25 });
    ui.text('Serveurs publics', x, y + 220, { size: 26, color: SOFT });
    ui.button('Actualiser', x + w - 170, y + 196, 170, 46, () => send('rooms'), { size: 22 });
    net.rooms.slice(0, 5).forEach((r, i) => ui.button(`${r.name}${r.mode === 'normal' ? '' : ` (${MODES[r.mode]})`}   ${r.n} / ${r.max}`, x, y + 256 + i * 62, w, 54, () => send('join', { code: r.code }), { size: 25, color: r.code === net.room.code ? '#55749a' : '#25344c' }));
  },
  Amis(ui, x, y, w) {
    if (!net.online) return ui.text('Pas de connexion au serveur.', x, y + 30, { size: 28, color: SOFT });
    ui.text('Ton code ami :', x, y + 24, { size: 27 });
    ui.text(net.code, x + 210, y + 24, { size: 38, color: '#ffc94a' });
    ui.button('Ajouter avec un code', x + w - 330, y, 330, 54, () => askText("Code de ton ami", 6, code => send('friend', { code }), { upper: true }), { ...GREEN, size: 24 });
    let row = 0;
    const line = (f, text, color, items) => {
      const top = y + 76 + row++ * 60;
      ui.swatch(x + 14, top + 26, 9, f.online ? '#5fd89a' : '#5a6880');
      ui.text(`${f.name}, niv. ${f.level}`, x + 36, top + 16, { size: 25, max: w * 0.45 });
      ui.text(text, x + 36, top + 42, { size: 18, color });
      items.forEach(([label, fn, o], i) => ui.button(label, x + w - (items.length - i) * 156, top, 146, 50, fn, { size: 21, ...o }));
    };
    net.requests.slice(0, 4).forEach(f => line(f, 'te demande en ami', '#ffd98a', [['Accepter', () => send('friend', { code: f.code }), GREEN], ['Refuser', () => send('friend', { code: f.code, remove: 1 }), RED]]));
    const free = 8 - row, pages = Math.max(1, Math.ceil(net.friends.length / free));
    page %= pages;
    [...net.friends].sort((a, b) => b.online - a.online).slice(page * free, page * free + free).forEach(f => line(f, f.online ? `en jeu : ${f.room}` : 'hors ligne', SOFT, [...(f.online ? [['Rejoindre', () => send('join', { friend: f.code }), GOLD]] : []), ['Retirer', () => send('friend', { code: f.code, remove: 1 })]]));
    if (!row) ui.text('Donne ton code à un ami, ou ajoute un joueur depuis l\'onglet Joueurs.', x, y + 110, { size: 24, color: SOFT, max: w });
    if (pages > 1) ui.button(`Page ${page + 1} / ${pages}`, x, y + 562, 180, 44, () => { page++; }, { size: 20 });
  },
  Joueurs: playersView,
  Admin: adminView,
  Tchat(ui, x, y, w) {
    ui.text('Entendu par les joueurs à moins de 22 m', x, y + 14, { size: 23, color: SOFT });
    chatLog.slice(-6).forEach((m, i) => { ui.text(`${m.name} :`, x, y + 52 + i * 36, { size: 24, color: { owner: '#ff7a6b', moderator: '#6fe08f' }[m.role] || '#8fc7ff', max: 210 }); ui.text(m.text, x + 220, y + 52 + i * 36, { size: 24, max: w - 220 }); });
    ui.button('Écrire un message', x, y + 268, w, 66, askChat, { ...GOLD, size: 28 });
    PHRASES.forEach((t, i) => ui.button(t, x + (i % 2) * w / 2, y + 350 + Math.floor(i / 2) * 60, w / 2 - 10, 52, () => chat(t), { size: 23 }));
  },
  'Réglages'(ui, x, y, w) {
    row(ui, x, y, w, 46, ['Général', 'Commandes'].map(s => [s, () => { section = s; }, section === s ? GOLD : { color: '#25344c' }]), 23);
    y += 62;
    const half = w / 2 - 10, percent = v => `${Math.round(v * 100)} %`;
    const lines = (rows, top) => rows.forEach(([label, value, key, amount, limits], i) => {
      const t = top + i * 66;
      ui.text(label, x, t + 28, { size: 26, max: w - 350 });
      ui.button('−', x + w - 330, t, 84, 56, change(key, -amount, limits), { size: 36 });
      ui.text(value, x + w - 165, t + 28, { size: 26, align: 'center' });
      ui.button('+', x + w - 84, t, 84, 56, change(key, amount, limits), { size: 36 });
    });
    if (section === 'Général') {
      lines([['Volume', percent(settings.vol), 'vol', 0.1, [0, 1]], ['Volume des voix', percent(settings.voice), 'voice', 0.1, [0, 1.5]], ...(state.inVR ? [] : [['Champ de vision', `${settings.fov}°`, 'fov', 5, [60, 110]]])], y);
      const t = y + (state.inVR ? 2 : 3) * 66 + 10;
      ui.button(settings.shadows ? 'Ombres : oui' : 'Ombres : non', x, t, half, 60, () => setSettings({ shadows: !settings.shadows }), { size: 25 });
      ui.button(`Graphismes : ${qualityText()}`, x + half + 20, t, half, 60, () => { graphics = true; setSettings({ quality: settings.quality >= 2 ? -1 : settings.quality + 1 }); }, { size: 23 });
      if (graphics) ui.button('Recharger pour appliquer', x, t + 72, w, 60, () => location.reload(), { ...GOLD, size: 24 });
      else ui.text(`Graphismes en ce moment : ${Q.name}`, x, t + 100, { size: 23, color: SOFT });
      if (state.inVR) ui.text('Le champ de vision en VR est fixé par le casque.', x, t + 150, { size: 21, color: SOFT });
      return;
    }
    const left = settings.hand === 'gauche', arms = settings.vrMove === 'bras';
    ui.text('Main principale', x, y + 28, { size: 26 });
    [['Gauche', 'gauche'], ['Droite', 'droite']].forEach(([label, v], i) => ui.button(label, x + w - 330 + i * 168, y, 162, 56, () => { for (const h of player.hands) release(h, 0); setSettings({ hand: v }); }, { size: 24, ...(settings.hand === v ? GOLD : {}) }));
    if (!state.inVR) {
      lines([[touch.on ? 'Sensibilité du regard' : 'Sensibilité de la souris', settings.sens.toFixed(1), 'sens', 0.1, [0.3, 3]]], y + 70);
      ui.text(touch.on ? `Joystick à ${left ? 'droite, boutons à gauche' : 'gauche, boutons à droite'}.` : `Pioche et objets dans la main ${left ? 'gauche' : 'droite'}.`, x, y + 168, { size: 22, color: SOFT });
      ui.text('En VR, cet onglet permet aussi de choisir entre les bras et le joystick.', x, y + 200, { size: 22, color: SOFT, max: w });
      return;
    }
    ui.text('Se déplacer', x, y + 96, { size: 26 });
    [['Avec les bras', 'bras'], ['Assis, joystick', 'joystick']].forEach(([label, v], i) => ui.button(label, x + w - 446 + i * 226, y + 68, 220, 56, () => { state.vrReady = false; setSettings({ vrMove: v }); }, { size: 22, ...(settings.vrMove === v ? GOLD : {}) }));
    ui.text(arms ? 'Pousse le sol et les murs avec tes mains.' : `Stick ${left ? 'droit' : 'gauche'} : avancer. Bouton ${left ? 'X' : 'A'} : sauter. Jouable assis ou debout sur place.`, x, y + 150, { size: 21, color: SOFT, max: w });
    ui.button('Estimer ma taille automatiquement', x, y + 172, w, 62, startCalibration, { ...GOLD, size: 27 });
    lines([['Taille du personnage', `${Math.round(settings.eye * 100)} cm`, 'eye', 0.05, LIMITS.eye], ['Longueur des bras', percent(settings.arm), 'arm', 0.05, LIMITS.arm], ['Angle de rotation', `${settings.snap}°`, 'snap', 15, [15, 90]]], y + 246);
    ui.button('Valeurs de départ', x, y + 450, half, 54, () => setSettings({ eye: 0.6, arm: 1, snap: 45 }), { size: 23 });
    ui.text(message, x + w / 2, y + 534, { size: 25, color: '#ffd9a0', align: 'center', max: w });
  }
};
const panel = createPanel({ name: 'pause', w: 1.24, h: 0.96, scale: 820, overlay: true, view(ui) {
  ui.text('MINEAGO', 34, 48, { size: 46, color: '#ffc94a', bold: 900 });
  ui.text(`Niv. ${profile.level}   Sac ${profile.bag.length}/${BAGS[profile.bagType].capacity}   ${profile.rust.toLocaleString('fr-FR')} rouilles   ${profile.coins.toLocaleString('fr-FR')} pièces`, ui.W - 34, 48, { size: 24, align: 'right', max: 700 });
  tabs().forEach((name, i) => ui.button(name === 'Amis' && net.requests.length ? `Amis (${net.requests.length})` : name, 34, 96 + i * 58, 190, 50, () => open(name), { size: 24, ...(tab === name ? GOLD : {}) }));
  ui.button('Fermer', 34, ui.H - 74, 190, 54, close, { size: 27, color: '#7a2f2a' });
  if (!tabs().includes(tab)) tab = 'Partie';
  VIEWS[tab](ui, 256, 104, ui.W - 290);
} });
panel.mesh.visible = false;
const dirty = () => { panel.dirty = true; };
for (const t of ['status', 'enter', 'friends', 'rooms', 'joined', 'left', 'card', 'save', 'lost', 'bye', 'bans', 'theme']) on(t, dirty);
on('chat', m => { chatLog.push(m); if (chatLog.length > 30) chatLog.shift(); dirty(); });
on('note', m => notify(m.text));
on('bye', m => { notify(m.reason); open('Partie'); });
onSettings(dirty);
onProfile(dirty);

const facing = new THREE.Euler();
let turned = 0; // cap du menu par rapport au corps, gardé quand un véhicule tourne
// Plus le champ de vision est large, plus le menu s'approche : il garde la même taille à l'écran
const reach = () => state.inVR ? 0.9 : 0.86 * Math.tan(37.5 * Math.PI / 180) / Math.tan(settings.fov * Math.PI / 360);
function stick() {
  const a = player.yaw + turned;
  panel.mesh.rotation.set(0, a, 0);
  panel.mesh.position.set(0, state.inVR ? -0.04 : 0, -reach()).applyAxisAngle(UP, a).add(player.head);
}
function place() {
  facing.setFromQuaternion(player.headQ, 'YXZ');
  turned = state.inVR ? facing.y - player.yaw : 0;
  stick();
}
function open(name = 'Partie') {
  if (!panel.mesh.visible) { place(); player.pitch = 0; tone(420, 640, 0.09, 0.2); }
  tab = name;
  if (name === 'Serveurs') send('rooms');
  panel.mesh.visible = panel.dirty = true;
  state.paused = true;
}
function close() {
  if (!panel.mesh.visible) return;
  panel.mesh.visible = false;
  state.paused = false;
  timer = -1;
  asked = true;
  message = '';
  resume();
}
const isOpen = () => panel.mesh.visible;
const togglePause = () => isOpen() ? close() : open();
const onResume = fn => { resume = fn; };

/* ---------- Réglage automatique de la taille en VR ---------- */
function startCalibration() {
  if (timer >= 0) return;
  timer = 4;
  samples = [];
  message = 'Tends les bras de chaque côté, en T...';
}
const span = new V3(), wanted = new V3();
let refresh = 0;
function updatePause(dt) {
  // Première ouverture : on attend que le personnage soit posé au sol
  if (state.inVR && !asked && !settings.calibrated && (settle += dt) > 0.8) { asked = true; section = 'Commandes'; open('Réglages'); message = 'Vise un bouton et appuie sur la gâchette, ou touche-le.'; }
  if (!isOpen()) return;
  if ((refresh += dt) > 1) { refresh = 0; dirty(); }
  if (tab === 'Carte') paintMap();
  // Sur PC et mobile, et dans tout véhicule en VR, le menu reste collé au joueur : on peut toujours cliquer dessus
  if (!state.inVR || ride.cart) stick();
  // Sinon il accompagne doucement les déplacements (chute, eau)
  else {
    wanted.set(0, 0, -0.9).applyQuaternion(panel.mesh.quaternion).add(player.head);
    if (wanted.distanceTo(panel.mesh.position) > 0.35) panel.mesh.position.lerp(wanted, 1 - Math.exp(-4 * dt));
  }
  if (timer < 0) return;
  const before = Math.ceil(timer), [a, b] = player.hands;
  timer -= dt;
  if (timer < 1 && a.tracked && b.tracked) samples.push(span.subVectors(a.local, b.local).length());
  if (timer <= 0) {
    timer = -1;
    samples.sort((p, q) => p - q);
    const result = calibrate(samples[samples.length >> 1]);
    if (result) {
      setSettings({ eye: result.eye, arm: result.arm, calibrated: true });
      message = `Réglé ! Taille réelle estimée : ${Math.round(result.height * 100)} cm`;
      tone(660, 990, 0.25, 0.3);
    } else message = 'Mesure impossible. Tends bien les deux bras et recommence.';
    dirty();
  } else if (Math.ceil(timer) !== before) {
    message = timer > 1 ? `Bras tendus en T... ${Math.ceil(timer) - 1}` : 'Ne bouge plus !';
    tone(520, 520, 0.08, 0.2);
    dirty();
  }
}

onArrive(close);
onMapDirty(dirty);
on('mode', dirty);
export { panel as pausePanel, open as openPause, close as closePause, isOpen, togglePause, updatePause, onResume, playersView, askChat, chatLog };
