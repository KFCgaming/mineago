// MINEAGO : Visée, prise en main, minage sur PC et lampe torche.
import { CONFIG } from '../../../shared/config.js';
import { $ } from '../core/settings.js';
import { say } from '../core/touch.js';
import { UP } from '../core/engine.js';
import { diff, tmp } from '../core/scratch.js';
import { tone } from '../audio/sounds.js';
import { player, state } from '../player/player.js';
import { avatar } from '../player/avatar.js';
import { look } from '../player/pc.js';
import { items, grab, release } from '../world/items.js';
import { swingPick, targetText } from '../game/mining.js';
import { nearCart, board, leave, ride } from '../game/carts.js';
import { stick, swingStick, stickText } from '../game/stick.js';
import { buttons, pressDoor } from '../world/door.js';
import { strike, huntText, mode } from '../game/modes.js';
import { talkTo, talkHint, talkPrompt } from '../game/quests.js';
import { clickPanel, pointed } from './panels.js';

const hints = { main: '', use: '' }; // noms des boutons tactiles
let aimed = null, nearButton = null, cart = null;
function updateAim() {
  aimed = nearButton = null;
  const h = player.main;
  let best = 0.93, near = 2.2;
  for (const it of items) {
    if (it.held) continue;
    diff.subVectors(it.pos, player.head);
    const d = diff.length();
    if (d > CONFIG.pc.reach) continue;
    const c = diff.dot(look) / d;
    if (c > best) { best = c; aimed = it; }
  }
  for (const b of buttons) {
    const d = b.pos.distanceTo(player.head);
    if (d < near) { near = d; nearButton = b; }
  }
  cart = nearButton ? null : nearCart();
  const door = nearButton?.door;
  hints.use = ride.cart ? 'Descendre' : door ? (door.open ? 'Fermer' : 'Ouvrir') : cart ? 'Monter' : talkHint();
  hints.main = mode.hunting ? 'Attraper' : targetText() ? 'Miner' : aimed ? 'Prendre' : '';
  const text = say(pointed ? (pointed.index >= 0 ? 'Clic gauche : choisir' : '')
    : ride.cart ? ride.cart.help || 'Z et S : avancer, freiner, reculer. E : descendre' : stickText() || huntText() || targetText() || (door ? `E : ${door.open ? 'fermer' : 'ouvrir'} ${door.mine >= 0 ? 'la porte' : door.name}`
    : cart ? cart.prompt || 'E : monter dans le wagon'
    : talkPrompt() ? talkPrompt()
    : h.held ? 'Clic gauche : poser, clic droit : lancer'
    : aimed ? `Clic gauche : prendre ${aimed.name}` : ''));
  if ($('prompt').textContent !== text) $('prompt').textContent = text;
  $('prompt').hidden = !text || state.paused;
  $('cross').classList.toggle('on', !!text);
}
function primary() {
  const h = player.main;
  if (clickPanel() || state.paused || ride.cart) return;
  if (stick.holder) return swingStick();
  if (strike()) return;
  if (h.held) release(h, 1, tmp.copy(player.vel).multiplyScalar(0.5));
  else if (!targetText() && aimed) grab(h, aimed);
  else swingPick();
}
function interact() {
  if (ride.cart) leave();
  else if (nearButton) pressDoor(nearButton);
  else if (cart) board(cart);
  else if (talkHint()) talkTo();
  else primary();
}
function throwHeld() {
  const h = player.main;
  if (h.held) release(h, 1, tmp.copy(look).multiplyScalar(CONFIG.pc.throwSpeed).add(player.vel).add(UP));
}
function toggleLamp() {
  player.lamp = !player.lamp;
  avatar.bulb.material.color.set(player.lamp ? 0xfff2c0 : 0x777777);
  tone(player.lamp ? 900 : 600, player.lamp ? 1200 : 400, 0.04, 0.15, 'square');
}

export { hints, updateAim, primary, interact, throwHeld, toggleLamp };
