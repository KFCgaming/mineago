// MINEAGO : commandes tactiles : joystick à gauche, regard à droite, boutons d'action.
import * as THREE from 'three';
import { $, settings } from '../core/settings.js';
import { touch, mobile, ios } from '../core/touch.js';
import { audioContext } from '../audio/sounds.js';
import { player, state } from '../player/player.js';
import { keys } from '../player/pc.js';
import { placeOf } from '../world/terrain.js';
import { targetText, holdingPick } from '../game/mining.js';
import { stick, toggleStick } from '../game/stick.js';
import { ride } from '../game/carts.js';
import { toggleQuad } from '../game/transport.js';
import { voice, toggleVoice } from '../net/voice.js';
import { hints, primary, interact, throwHeld, toggleLamp } from './interactions.js';
import { tapPanel } from './panels.js';
import { openPause, askChat, isOpen } from './pause.js';
import { typing } from './typing.js';

const RADIUS = 52, DEAD = 0.14, LOOK = 0.0052, TAP = 12; // pixels, sauf LOOK (radians par pixel)
const turn = (dx, dy) => {
  player.yaw -= dx * LOOK * settings.sens;
  player.pitch = THREE.MathUtils.clamp(player.pitch - dy * LOOK * settings.sens, -1.5, 1.5);
};
// Suit un doigt sur un élément, même s'il en sort. Chaque doigt est indépendant.
function follow(element, { down = () => {}, move = () => {}, up = () => {} }) {
  let id = null, x = 0, y = 0;
  element.addEventListener('pointerdown', e => {
    e.preventDefault();
    if (id !== null) return;
    id = e.pointerId; x = e.clientX; y = e.clientY;
    try { element.setPointerCapture(id); } catch (error) {}
    down(e);
  });
  element.addEventListener('pointermove', e => { if (e.pointerId !== id) return; move(e.clientX - x, e.clientY - y, e); x = e.clientX; y = e.clientY; });
  const end = e => { if (e.pointerId !== id) return; id = null; up(e); };
  element.addEventListener('pointerup', end);
  element.addEventListener('pointercancel', end);
  return () => { id = null; };
}

/* ---------- Joystick : il se place sous le pouce ---------- */
const base = $('touchBase'), knob = $('touchKnob');
let cx = 0, cy = 0;
function moveStick(e) {
  const dx = e.clientX - cx, dy = e.clientY - cy, l = Math.hypot(dx, dy) || 1, k = Math.min(1, l / RADIUS), force = k < DEAD ? 0 : (k - DEAD) / (1 - DEAD);
  touch.x = dx / l * force; touch.z = dy / l * force;
  touch.run = l > RADIUS * 1.25; // pousser au-delà du cercle : courir
  knob.style.transform = `translate(${dx / l * k * RADIUS}px, ${dy / l * k * RADIUS}px)`;
  base.classList.toggle('run', touch.run);
}
function dropStick() {
  touch.x = touch.z = 0; touch.run = false;
  knob.style.transform = base.style.left = base.style.top = '';
  base.classList.remove('run', 'held');
}
const freeStick = follow($('touchMove'), {
  down(e) {
    cx = e.clientX; cy = e.clientY;
    const r = $('touchMove').getBoundingClientRect();
    base.style.left = `${cx - r.left}px`; base.style.top = `${cy - r.top}px`;
    base.classList.add('held');
    moveStick(e);
  },
  move: (dx, dy, e) => moveStick(e), up: dropStick
});

/* ---------- Regard, et appui direct sur les panneaux (boutique, menu pause) ---------- */
let travelled = 0;
const freeLook = follow($('touchLook'), {
  down() { travelled = 0; },
  move(dx, dy) { travelled += Math.hypot(dx, dy); if (!state.paused) turn(dx, dy); },
  up(e) { if (e.type === 'pointerup' && travelled < TAP) tapPanel(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2); }
});

/* ---------- Boutons ---------- */
let striking = 0; // minage continu tant que le bouton reste appuyé
const freeButtons = [];
function button(id, down, up = () => {}) { const e = $(id); freeButtons.push(follow(e, { down() { e.classList.add('held'); down(); }, move: turn, up() { e.classList.remove('held'); up(); } })); return e; }
button('touchMain', () => { primary(); striking = 0.4; }, () => { striking = 0; });
button('touchJump', () => { keys.add('Space'); state.jumpBuffer = 0.12; }, () => keys.delete('Space'));
button('touchDive', () => keys.add('KeyC'), () => keys.delete('KeyC'));
button('touchUse', interact);
button('touchThrow', throwHeld);
button('touchLamp', toggleLamp);
button('touchQuad', toggleQuad);
button('touchStaff', toggleStick);
// Ces boutons agissent quand le doigt se lève : l'iPhone exige ce geste pour ouvrir le clavier ou le micro
button('touchPause', () => {}, () => { release(); openPause(); });
button('touchChat', () => {}, askChat);
button('touchVoice', () => {}, toggleVoice);
button('touchView', () => {}, () => { state.thirdPerson = !state.thirdPerson; });

function release() {
  dropStick();
  striking = 0;
  for (const code of ['Space', 'KeyC']) keys.delete(code);
  for (const e of document.querySelectorAll('#touch .held')) e.classList.remove('held');
  for (const free of [freeStick, freeLook, ...freeButtons]) free();
}
const shown = new Map();
function set(id, visible, text) {
  const key = `${visible}${text ?? ''}`;
  if (shown.get(id) === key) return;
  shown.set(id, key);
  $(id).hidden = !visible;
  if (text !== undefined) $(id).textContent = text;
}
let outside = true, ticks = 0, active = false;
function updateTouch(dt) {
  const on = touch.on && state.playing && !state.inVR;
  if (on !== active) { active = on; $('touch').hidden = !on; document.body.classList.toggle('touch', touch.on); if (!on) release(); }
  if (!on) return;
  const play = !state.paused && !typing(), riding = !!ride.cart, held = !!player.main.held;
  $('touch').classList.toggle('paused', !play);
  if (ticks++ % 12 === 0) {
    outside = placeOf(player.head) === -2;
    if (play && history.state !== 'jeu') history.pushState('jeu', ''); // pour que Retour rouvre la pause
  }
  set('touchMain', !riding, stick.holder ? 'Frapper' : held ? 'Poser' : hints.main || (holdingPick() ? 'Miner' : 'Agir'));
  set('touchUse', !!hints.use, hints.use);
  set('touchJump', !riding, player.swimming || state.fly ? 'Monter' : 'Sauter');
  set('touchDive', !riding && (player.swimming || state.fly), state.fly ? 'Descendre' : 'Plonger');
  set('touchThrow', held);
  set('touchQuad', !riding && outside && !player.swimming);
  set('touchStaff', !riding && !!stick.kind, stick.holder ? 'Ranger' : 'Bâton');
  set('touchVoice', true, voice.on ? 'Micro ouvert' : 'Micro');
  $('touchLamp').classList.toggle('on', player.lamp);
  $('touchVoice').classList.toggle('on', voice.on);
  if (striking > 0 && play && (striking -= dt) <= 0) { striking = 0.4; if (holdingPick() && targetText()) primary(); }
}

/* ---------- Écran du téléphone ---------- */
let awake = null;
async function keepAwake() { try { awake = await navigator.wakeLock?.request('screen'); } catch (e) {} }
function startTouch() {
  document.body.classList.add('touch');
  // Plein écran et paysage si le navigateur l'accepte (pas sur iPhone, sauf jeu installé)
  document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).then(() => screen.orientation?.lock?.('landscape')).catch(() => {});
  keepAwake();
  if (history.state !== 'jeu') history.pushState('jeu', '');
}
// Le bouton Retour d'Android ouvre la pause ; un second appui quitte le jeu
addEventListener('popstate', () => { if (!touch.on || !state.playing || isOpen()) return; release(); openPause(); });
document.addEventListener('visibilitychange', () => {
  if (!touch.on || !state.playing) return;
  if (document.hidden) { release(); audioContext()?.suspend(); awake?.release?.(); } else { audioContext()?.resume(); keepAwake(); }
});
addEventListener('blur', () => { if (active) release(); });
for (const type of ['contextmenu', 'gesturestart', 'dblclick']) $('touch').addEventListener(type, e => e.preventDefault());
// Empêche le navigateur d'envoyer un faux clic de souris après chaque appui
for (const type of ['touchstart', 'touchend']) $('touch').addEventListener(type, e => e.preventDefault(), { passive: false });

if (mobile) {
  document.body.classList.add('touch');
  $('playPC').textContent = 'Jouer';
  $('playVR').hidden = true;
  $('mobileHelp').open = true;
}

export { updateTouch, startTouch, ios };
