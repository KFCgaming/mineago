// MINEAGO : outils du staff, partagés par la Staff Room et par l'onglet Admin du menu pause. Le serveur revérifie toujours le rôle.
import { V3 } from '../core/engine.js';
import { player, state } from '../player/player.js';
import { addItem, items } from '../world/items.js';
import { clock, timeOfDay } from '../world/daylight.js';
import { theme } from '../world/theme.js';
import { CAMP } from '../world/spots.js';
import { notify } from '../ui/notify.js';
import { on, send } from '../net/net.js';
import { MINES, FRAMES, toWorld } from '../../../shared/mines.js';
import { SHOPS, STAFF, stops, cables, heightAt } from '../../../shared/valley.js';
import { THEMES, themeAllowed } from '../../../shared/themes.js';
import { ride, leave } from './carts.js';
import { mode } from './modes.js';
import { profile, access, onProfile } from './profile.js';
import { stick, equipStick } from './stick.js';

const GOLD = { color: '#ffc94a', ink: '#2b1a08' }, SOFT = '#c9d6e6';
const admin = (a, v) => () => { if (!send('admin', { a, v })) notify('Cette action demande une connexion au serveur.'); };
const setHour = t => () => admin('hour', clock.shift + t - timeOfDay())();
function teleport(x, y, z) { if (ride.cart) leave(); player.head.set(x, y, z); player.vel.set(0, 0, 0); state.vrReady = false; }
const inFront = (s, d) => [s.x - Math.sin(s.a) * d, s.y + 1.3, s.z - Math.cos(s.a) * d];
const places = [['Chalet', 0, 0.8, 7], ['Staff Room', STAFF.x, 1, STAFF.z - 7.5], ['Campement', CAMP.x + 5, heightAt(CAMP.x + 5, CAMP.z - 2) + 1, CAMP.z - 2],
  ...MINES.map((m, i) => { const [x, z] = toWorld(FRAMES[i], 0, 8); return [m.name, x, FRAMES[i].y + 1.2, z]; }),
  ...SHOPS.map(s => [s.name, ...inFront(s, 5)]), ...stops.map(s => ['Gare ' + s.name, s.platform.x, s.platform.y + 1.6, s.platform.z]), ...cables.map(c => [c.name, c.ends[0][0] + Math.sin(c.a) * 3, c.ends[0][1] + 1.4, c.ends[0][2] + Math.cos(c.a) * 3])];
function spawn(name) {
  const model = items.find(i => i.name === name);
  if (items.length > 60) return notify("Trop d'objets : recharge la page pour nettoyer.");
  const p = new V3(0, 0.2, -1).applyQuaternion(player.headQ).add(player.head);
  addItem(name, model.mesh.geometry, model.mesh.material, model.r, p.x, p.y, p.z, model.bounce);
}
function toggleFly() { if (ride.cart) leave(); state.fly = !state.fly; notify(state.fly ? 'Vol : Espace et C sur PC, stick gauche en VR' : 'Vol arrêté'); }
onProfile(() => { if (!access.owner && mode.name !== 'sandbox') state.fly = false; });

let bans = [];
on('bans', m => { bans = m.list; });
const row = (ui, x, y, w, h, list, size = 23) => list.forEach(([label, fn, options], i) => ui.button(label, x + i * w / list.length, y, w / list.length - 10, h, fn, { size, ...options }));
function placesGrid(ui, x, y, w, list, cols, h = 46, size = 20) { list.forEach(([label, ...p], i) => ui.button(label, x + (i % cols) * w / cols, y + Math.floor(i / cols) * (h + 8), w / cols - 8, h, () => teleport(...p), { size })); }
const sticks = () => [[stick.kind === 'moderator' ? 'Ranger le bâton feuillu' : 'Bâton feuillu : expulse', () => equipStick('moderator'), { color: '#2f6b4c' }], ...(access.owner ? [[stick.kind === 'owner' ? 'Ranger le sceptre' : 'Sceptre : bannit', () => equipStick('owner'), { color: '#7a3b30' }]] : [])];
const themeButtons = () => Object.entries(THEMES).map(([name, t]) => [t.label, admin('theme', name), { ...(theme.name === name ? GOLD : themeAllowed(name) ? {} : { color: '#2a3142' }), sub: theme.name === name ? 'actif' : themeAllowed(name) ? null : t.when }]);
const wealth = () => [[['+10 000 rouilles', admin('rust', 10000)], ['+1 000 000 rouilles', admin('rust', 1e6)], ['+1 000 pièces', admin('coins', 1000)]], [['Niveau −10', admin('level', -10)], ['Niveau −1', admin('level', -1)], ['Niveau +1', admin('level', 1)], ['Niveau +10', admin('level', 10)]]];
const things = [['Boule de neige', () => spawn('la boule de neige')], ['Caisse', () => spawn('la caisse')], ['Ballon', () => spawn('le ballon')]];
const hours = [['Lever du jour', setHour(0.27)], ['Midi', setHour(0.5)], ['Coucher', setHour(0.74)], ['Nuit', setHour(0.95)]];

/* ---------- Onglet Admin du menu pause ---------- */
let section = 'Lieux';
function adminView(ui, x, y, w) {
  if (!access.staff) return ui.text('Réservé au staff.', x, y + 30, { size: 28, color: SOFT });
  const sections = ['Lieux', 'Outils', ...(access.owner ? ['Mon compte', 'Bannis'] : [])];
  if (!sections.includes(section)) section = 'Lieux';
  row(ui, x, y, w, 50, sections.map(s => [s, () => { section = s; if (s === 'Bannis') send('admin', { a: 'bans' }); }, section === s ? GOLD : { color: '#25344c' }]), 24);
  const top = y + 74;
  if (section === 'Lieux') { ui.text('Se téléporter', x, top + 8, { size: 24, color: SOFT }); return placesGrid(ui, x, top + 34, w, places, 3, 50, 21); }
  if (section === 'Outils') {
    ui.text('Bâtons : équipe-le, prends-le en main (T sur PC, Grip en VR) et tape un joueur', x, top + 8, { size: 22, color: SOFT, max: w });
    row(ui, x, top + 32, w, 66, sticks());
    ui.text('Thème de la vallée, pour tous les joueurs', x, top + 134, { size: 22, color: SOFT });
    row(ui, x, top + 158, w, 72, themeButtons(), 25);
    ui.text('Expulser, bannir, rendre muet, donner un rôle : onglet Joueurs', x, top + 264, { size: 22, color: SOFT, max: w });
    if (!access.owner) return;
    ui.text('Heure', x, top + 306, { size: 22, color: SOFT }); row(ui, x, top + 328, w, 60, hours, 22);
    ui.text('Faire apparaître', x, top + 420, { size: 22, color: SOFT }); row(ui, x, top + 442, w, 60, things, 22);
    return;
  }
  if (section === 'Mon compte') {
    const [a, b] = wealth();
    ui.text(`Niveau ${profile.level}, ${profile.rust.toLocaleString('fr-FR')} rouilles, ${profile.coins.toLocaleString('fr-FR')} pièces`, x, top + 12, { size: 25, max: w });
    row(ui, x, top + 44, w, 72, a); row(ui, x, top + 130, w, 72, b);
    row(ui, x, top + 216, w, 72, [['Remplir mon sac de cristaux', admin('fill')], [state.fly ? 'Arrêter de voler' : 'Voler', toggleFly, state.fly ? GOLD : {}]]);
    return;
  }
  ui.button('Actualiser', x + w - 180, top - 6, 172, 44, () => send('admin', { a: 'bans' }), { size: 21 });
  ui.text(bans.length ? 'Joueurs bannis' : 'Aucun joueur banni.', x, top + 14, { size: 25, color: SOFT });
  bans.slice(0, 9).forEach((b, i) => { const t = top + 54 + i * 56; ui.text(b.name, x, t + 24, { size: 25, max: w * 0.35 }); ui.text(b.until ? `jusqu'au ${new Date(b.until).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}` : 'définitif', x + w * 0.38, t + 24, { size: 21, color: SOFT, max: w * 0.34 }); ui.button('Débannir', x + w - 180, t, 172, 48, () => { send('admin', { a: 'unban', code: b.code }); send('admin', { a: 'bans' }); }, { size: 22, color: '#2f6b4c' }); });
}

export { GOLD, admin, places, teleport, row, placesGrid, sticks, themeButtons, wealth, things, hours, toggleFly, adminView };
