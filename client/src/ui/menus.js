// MINEAGO : écran d'accueil, clavier, souris, pause et entrée en VR.
import * as THREE from 'three';
import { settings, $ } from '../core/settings.js';
import { touch, mobile } from '../core/touch.js';
import { renderer, camera } from '../core/engine.js';
import { unlockAudio } from '../audio/sounds.js';
import { player, state, respawn } from '../player/player.js';
import { keys } from '../player/pc.js';
import { release } from '../world/items.js';
import { toggleStick } from '../game/stick.js';
import { ride } from '../game/carts.js';
import { toggleQuad } from '../game/transport.js';
import { send } from '../net/net.js';
import { showEmote } from '../net/remote.js';
import { toggleVoice } from '../net/voice.js';
import { openPause, closePause, togglePause, isOpen, onResume, askChat } from './pause.js';
import { typing } from './typing.js';
import { startTouch } from './touch.js';
import { notify } from './notify.js';
import { primary, throwHeld, toggleLamp, interact } from './interactions.js';

const canvas = renderer.domElement;
let dragMode = false, everLocked = false;
const locked = () => document.pointerLockElement === canvas;

function showMenu(message = '') {
  state.playing = false;
  keys.clear();
  closeQuietly();
  $('menu').hidden = false; $('hud').hidden = true;
  $('status').textContent = message;
}
function startPC() {
  state.playing = true;
  $('menu').hidden = true; $('hud').hidden = false;
  document.activeElement?.blur();
}
let quiet = false;
function closeQuietly() { quiet = true; closePause(); quiet = false; }
function lock() {
  try { canvas.requestPointerLock()?.catch?.(lockFailed); } catch (e) { lockFailed(); }
}
function lockFailed() {
  if (locked() || dragMode || state.inVR) return;
  if (everLocked) { openPause(); return notify('Attends une seconde, puis clique à nouveau sur Reprendre.'); }
  // Certains aperçus intégrés interdisent la capture de la souris
  dragMode = true;
  startPC();
}
$('playPC').addEventListener('click', e => {
  unlockAudio();
  // Au doigt ou à la souris : les commandes suivent la façon d'appuyer
  touch.on = e.pointerType ? e.pointerType !== 'mouse' : mobile;
  document.body.classList.toggle('touch', touch.on);
  if (touch.on) { startPC(); return startTouch(); }
  dragMode ? startPC() : lock();
});
document.addEventListener('pointerlockerror', lockFailed);
document.addEventListener('pointerlockchange', () => {
  if (locked()) { everLocked = true; closeQuietly(); startPC(); }
  else if (!state.inVR && state.playing) { keys.clear(); openPause(); }
});
// Fermer la pause sur PC rend la souris au jeu
onResume(() => { if (!quiet && !state.inVR && !dragMode && !touch.on && state.playing) lock(); });
function pauseKey() {
  if (locked()) document.exitPointerLock(); // la pause s'ouvre quand la souris est libérée
  else { keys.clear(); togglePause(); }
}
const pointer = state.cursor = new THREE.Vector2();
document.addEventListener('mousemove', e => {
  pointer.set(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2);
  if (!state.playing || state.inVR || state.paused || !(locked() || (dragMode && e.buttons))) return;
  player.yaw -= e.movementX * 0.0022 * settings.sens;
  player.pitch = THREE.MathUtils.clamp(player.pitch - e.movementY * 0.0022 * settings.sens, -1.5, 1.5);
});
canvas.addEventListener('mousedown', e => {
  if (!state.playing || state.inVR || touch.on) return;
  if (e.button === 0) primary();
  if (e.button === 2 && !state.paused) throwHeld();
});
canvas.addEventListener('contextmenu', e => e.preventDefault());
addEventListener('keydown', e => {
  if (!state.playing || state.inVR || typing()) return;
  if (e.code === 'Space' || e.code === 'Tab' || e.code.startsWith('Arrow')) e.preventDefault();
  if (e.repeat) return;
  if (e.code === 'KeyP' || e.code === 'Tab') return pauseKey();
  if (e.code === 'Enter') { e.preventDefault(); return askChat(); }
  if (e.code === 'Escape' && (dragMode || isOpen())) return pauseKey();
  if (state.paused) return;
  keys.add(e.code);
  if (e.code === 'Space') state.jumpBuffer = 0.12;
  if (e.code === 'KeyE') interact();
  if (e.code === 'KeyB') toggleLamp();
  if (e.code === 'KeyT') toggleStick();
  if (e.code === 'KeyF') toggleQuad();
  if (e.code === 'KeyM') toggleVoice();
  if (e.code === 'KeyV') state.thirdPerson = !state.thirdPerson;
  if (e.code === 'KeyR' && !ride.cart) respawn();
  const emote = '123456'.indexOf(e.code.replace('Digit', ''));
  if (e.code.startsWith('Digit') && emote >= 0) { showEmote(player.head, emote); send('emote', { e: emote }); }
});
addEventListener('keyup', e => keys.delete(e.code));
addEventListener('blur', () => keys.clear());

$('playVR').addEventListener('click', async () => {
  unlockAudio();
  try {
    const session = await navigator.xr.requestSession('immersive-vr', { requiredFeatures: ['local-floor'] });
    for (const h of player.hands) release(h, 0);
    state.inVR = true; state.vrReady = false; state.playing = true;
    $('menu').hidden = true; $('hud').hidden = true;
    session.addEventListener('end', () => {
      for (const h of player.hands) { release(h, 0); h.grip = h.touching = h.tracked = false; }
      showMenu('Session VR terminée.');
      state.inVR = false;
      player.vel.set(0, 0, 0);
      camera.aspect = innerWidth / innerHeight;
      camera.fov = settings.fov;
      camera.updateProjectionMatrix();
    });
    await renderer.xr.setSession(session);
  } catch (e) {
    state.inVR = false;
    showMenu('Impossible de démarrer la VR : ' + e.message);
  }
});

export { dragMode };
