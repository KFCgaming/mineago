// MINEAGO : installation du jeu comme une application (PWA) et mises à jour.
import { $ } from './settings.js';
import { ios } from './touch.js';

const installed = matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches || navigator.standalone === true;
let invite = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); invite = e; $('install').hidden = false; });
addEventListener('appinstalled', () => { invite = null; $('install').hidden = true; });
// L'iPhone ne propose rien de lui-même : on explique la marche à suivre
if (ios && !installed && isSecureContext) $('install').hidden = false;
$('install').addEventListener('click', async () => {
  if (!invite) { $('status').textContent = 'Sur iPhone et iPad : dans Safari, touche Partager, puis « Sur l\'écran d\'accueil ».'; return; }
  invite.prompt();
  const { outcome } = await invite.userChoice;
  invite = null;
  if (outcome === 'accepted') $('install').hidden = true;
});

// ready() : appelé quand une nouvelle version est prête. Pas de cache pendant le développement.
function startPWA(ready) {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  const known = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('./sw.js').catch(e => console.warn('Mode hors ligne indisponible : ' + e.message));
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (known) ready(); });
}

export { startPWA };
