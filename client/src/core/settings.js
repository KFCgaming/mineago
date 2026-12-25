// MINEAGO : Paramètres du joueur, conservés dans le navigateur.

const settings = { sens: 1, vol: 0.6, voice: 1, snap: 45, eye: 0.6, arm: 1, shadows: true, quality: -1, calibrated: false,
  fov: 75, hand: 'droite', vrMove: 'bras' }; // vrMove : 'bras' (pousser avec les bras) ou 'joystick' (assis ou debout sur place)
try { Object.assign(settings, JSON.parse(localStorage.getItem('mineago.settings') || '{}')); } catch (e) {}
const $ = id => document.getElementById(id);
const sliders = ['sens', 'vol', 'snap', 'eye', 'arm', 'fov'], lists = ['hand', 'vrMove'];
const listeners = [];

// Applique des changements, les enregistre et met à jour tous les menus (PC et VR).
function setSettings(changes) {
  Object.assign(settings, changes);
  try { localStorage.setItem('mineago.settings', JSON.stringify(settings)); } catch (e) {}
  refresh();
}
function onSettings(fn) { listeners.push(fn); fn(); }
function refresh() {
  for (const k of sliders) $(k).value = settings[k];
  for (const k of lists) $(k).value = settings[k];
  $('fovText').textContent = `${settings.fov}°`;
  $('shadows').checked = settings.shadows;
  $('eyeText').textContent = `${Math.round(settings.eye * 100)} cm`;
  $('armText').textContent = `${Math.round(settings.arm * 100)} %`;
  listeners.forEach(fn => fn());
}
for (const k of sliders) $(k).addEventListener('input', () => setSettings({ [k]: +$(k).value }));
for (const k of lists) $(k).addEventListener('change', () => setSettings({ [k]: $(k).value }));
$('shadows').addEventListener('change', () => setSettings({ shadows: $('shadows').checked }));
refresh();

export { settings, setSettings, onSettings, $ };
