// MINEAGO : Locomotion VR : le corps avance en poussant avec les bras.
import * as THREE from 'three';
import { CONFIG } from '../../../shared/config.js';
import { settings } from '../core/settings.js';
import { V3, UP, renderer, rig } from '../core/engine.js';
import { sweep } from '../core/physics.js';
import { delta, hitPos, tmp } from '../core/scratch.js';
import { tone, noiseHit } from '../audio/sounds.js';
import { stampHand } from '../world/details.js';
import { goal } from '../ui/goals.js';
import { toggleLamp } from '../ui/interactions.js';
import { grabNear, release } from '../world/items.js';
import { buttons, pressDoor } from '../world/door.js';
import { togglePause, updatePause } from '../ui/pause.js';
import { ride, updateRide, nearest, board, leave } from '../game/carts.js';
import { toggleQuad } from '../game/transport.js';
import { applyMedium } from './swim.js';
import { pulse } from './haptics.js';
import { player, state, yawQ, moveBody } from './player.js';

const headLocal = new V3(), headLocalQ = new THREE.Quaternion(), rigPrev = new V3(), move = new V3(),
  target = new V3(), average = new V3();
const history = Array.from({ length: CONFIG.vr.history }, () => new V3());
const aimQ = new THREE.Quaternion();
let historyIndex = 0, snapReady = true, lampButton = false, menuButton = false, menuAsked = false, leaveButton = false, jumpAsked = false, quadButton = false, cartTurn = 0;
const seat = new V3();

function placeRig() { rig.position.copy(headLocal).applyQuaternion(yawQ).negate().add(player.head); }

function updateVR(dt, frame) {
  const C = CONFIG.vr, ref = renderer.xr.getReferenceSpace(), session = renderer.xr.getSession();
  const viewer = ref && frame.getViewerPose(ref);
  if (!viewer) return;
  headLocal.copy(viewer.transform.position);
  headLocalQ.copy(viewer.transform.orientation);
  yawQ.setFromAxisAngle(UP, player.yaw);
  // La taille choisie fixe la hauteur des yeux quand le corps touche le sol
  CONFIG.body.drop = settings.eye - CONFIG.body.radius;

  let resetHands = false;
  if (!state.vrReady) {
    placeRig();
    player.vel.set(0, 0, 0);
    history.forEach(v => v.set(0, 0, 0));
    resetHands = state.vrReady = true;
    seat.copy(headLocal);
  }
  // Dans un wagon, la pièce entière suit la voie. La vue tourne par crans, plus confortable qu'une rotation continue.
  if (ride.cart) {
    cartTurn += updateRide(dt, state.paused ? 0 : player.main.trigger - player.off.trigger, player.main.pad?.axes?.[2] || 0);
    if (Math.abs(cartTurn) > 0.4) { player.yaw += cartTurn; cartTurn = 0; yawQ.setFromAxisAngle(UP, player.yaw); resetHands = true; }
    rig.position.copy(seat).applyQuaternion(yawQ).negate().add(player.head);
  } else cartTurn = 0;
  player.head.copy(headLocal).applyQuaternion(yawQ).add(rig.position);

  // Lecture des contrôleurs
  for (const h of player.hands) h.tracked = false;
  for (const src of session.inputSources) {
    if (!src.gripSpace || (src.handedness !== 'left' && src.handedness !== 'right')) continue;
    const pose = frame.getPose(src.gripSpace, ref);
    if (!pose) continue;
    const h = player.hands[src.handedness === 'left' ? 0 : 1];
    h.tracked = true;
    h.pad = src.gamepad;
    h.local.copy(pose.transform.position);
    h.quat.copy(pose.transform.orientation).premultiply(yawQ);
    const b = src.gamepad?.buttons || [], grip = !!b[1]?.pressed;
    if (grip && !h.grip) { grabNear(h); if (!h.held && !ride.cart) board(nearest(h.pos, 0.95)); }
    if (!grip && h.grip) release(h, 1.25);
    h.grip = grip;
    const aim = frame.getPose(src.targetRaySpace, ref), trigger = !!b[0]?.pressed;
    h.ray.set(0, 0, -1);
    if (aim) h.ray.applyQuaternion(aimQ.copy(aim.transform.orientation)).applyQuaternion(yawQ);
    h.triggerDown = trigger && !h.trigger;
    h.trigger = trigger;
    if (h === player.off) {
      const pressed = !!b[4]?.pressed;
      if (pressed && !menuButton) menuAsked = true;
      menuButton = pressed;
      const click = !!b[3]?.pressed; // clic du stick de la main secondaire : quad
      if (click && !quadButton) { quadButton = true; toggleQuad(); return; }
      quadButton = click;
    }
    if (h === player.main) {
      const out = !!b[4]?.pressed;
      if (out && !leaveButton && ride.cart) { leave(); leaveButton = out; return; }
      if (out && !leaveButton) jumpAsked = true;
      leaveButton = out;
      const pressed = !!b[5]?.pressed;
      if (pressed && !lampButton) toggleLamp();
      lampButton = pressed;
      const stick = src.gamepad?.axes?.[2] || 0;
      if (Math.abs(stick) < 0.3) snapReady = true;
      else if (snapReady && Math.abs(stick) > 0.7 && !ride.cart?.steers) {
        snapReady = false;
        player.yaw -= Math.sign(stick) * settings.snap * Math.PI / 180;
        yawQ.setFromAxisAngle(UP, player.yaw);
        placeRig();
        resetHands = true;
      }
    }
  }
  player.headQ.copy(yawQ).multiply(headLocalQ);
  rigPrev.copy(rig.position);

  if (ride.cart) {
    for (const h of player.hands) {
      if (!h.tracked) { resetHand(h); continue; }
      h.prev.copy(h.pos);
      h.pos.copy(player.head).add(h.offset.subVectors(h.local, headLocal).applyQuaternion(yawQ).multiplyScalar(settings.arm).clampLength(0, C.maxArm));
      h.vel.set(0, 0, 0);
      h.touching = false;
    }
    if (menuAsked) { menuAsked = false; togglePause(); }
    return updatePause(dt);
  }
  // Position voulue de chaque main par rapport à la tête
  for (const h of player.hands) {
    if (!h.tracked) { h.touching = h.hit = false; resetHand(h); continue; }
    h.offset.subVectors(h.local, headLocal).applyQuaternion(yawQ).multiplyScalar(settings.arm).clampLength(0, C.maxArm);
    if (resetHands) resetHand(h);
    h.prev.copy(h.pos);
  }

  // Passe 1 : une main bloquée par le décor déplace le corps en sens inverse
  move.set(0, 0, 0);
  let anyHit = false, active = 0;
  const sticks = settings.vrMove === 'joystick' && !state.fly; // assis ou sur place : les bras ne poussent plus
  if (sticks) for (const h of player.hands) h.hit = false;
  else for (const h of player.hands) {
    h.hit = false;
    if (!h.tracked) continue;
    target.addVectors(player.head, h.offset);
    delta.subVectors(target, h.pos);
    delta.y -= 2 * CONFIG.gravity * dt * dt;
    if (sweep(h.pos, delta, C.handRadius, hitPos)) {
      move.add(tmp.subVectors(h.touching ? h.pos : hitPos, target));
      h.hit = anyHit = true;
    }
    if (h.hit || h.touching) active++;
  }
  if (active === 2) move.multiplyScalar(0.5);
  if (anyHit) player.vel.set(0, 0, 0);
  else {
    if (state.fly) {
      const axes = player.off.pad?.axes || [];
      player.vel.set(axes[2] || 0, 0, axes[3] || 0).multiplyScalar(9).applyQuaternion(player.headQ);
    } else if (sticks) stickMove(dt);
    else applyMedium(dt, 0, player.hands);
    move.addScaledVector(player.vel, dt);
  }
  moveBody(move);
  if (player.grounded && !anyHit && !sticks) {
    const f = Math.exp(-5 * dt);
    player.vel.x *= f; player.vel.z *= f;
  }

  // Passe 2 : position finale des mains, sans traverser les murs
  let touching = false;
  for (const h of player.hands) {
    if (!h.tracked) continue;
    target.addVectors(player.head, h.offset);
    const blocked = sweep(h.pos, delta.subVectors(target, h.pos), C.handRadius, hitPos);
    h.pos.copy(blocked ? hitPos : target);
    let contact = h.hit || blocked;
    if (contact && h.pos.distanceTo(target) > C.unstick) { resetHand(h); contact = false; }
    if (contact && !h.touching) {
      pulse(h, 0.35, 25);
      tone(170, 75, 0.07, Math.min(0.3, 0.08 + h.vel.length() * 0.03), 'triangle');
      noiseHit(stampHand(h.pos, h.side, player.yaw) ? 1500 : 450, 0.1, 0.12, 0.9);
    }
    h.touching = contact;
    touching ||= contact;
    tmp.subVectors(h.pos, h.prev).divideScalar(dt);
    h.vel.lerp(tmp, 0.45);
  }

  // Élan : moyenne des derniers mouvements du corps
  placeRig();
  history[historyIndex++ % history.length].subVectors(rig.position, rigPrev).divideScalar(dt);
  average.set(0, 0, 0);
  for (const v of history) average.add(v);
  average.divideScalar(history.length);
  jumpAsked = false;
  if (touching && !sticks) {
    if (average.length() > C.minPush) {
      player.vel.copy(average).multiplyScalar(C.jumpMultiplier).clampLength(0, C.maxSpeed);
      goal('move');
      if (player.vel.y > 2) goal('jump');
    } else player.vel.set(0, 0, 0);
  }

  for (const h of player.hands) if (h.tracked) for (const b of buttons) {
    if (h.pos.distanceTo(b.pos) < 0.2 && b.door.cooldown <= 0) { pressDoor(b); pulse(h, 0.8, 60); }
  }
  if (menuAsked) { menuAsked = false; togglePause(); }
  updatePause(dt);
}
// Déplacement au joystick de la main secondaire, dans la direction du regard. A (ou X) : sauter, ou remonter dans l'eau
const wish = new V3(), flat = new THREE.Euler();
function stickMove(dt) {
  const axes = player.off.pad?.axes || [], x = axes[2] || 0, z = axes[3] || 0, dead = Math.hypot(x, z) < 0.15 || state.paused;
  flat.setFromQuaternion(player.headQ, 'YXZ');
  wish.set(dead ? 0 : x, 0, dead ? 0 : z).applyAxisAngle(UP, flat.y).multiplyScalar(player.swimming ? 2.6 : CONFIG.vr.walk).add(player.flow);
  const k = 1 - Math.exp(-(player.grounded || player.swimming ? 10 : 2.5) * dt);
  player.vel.x += (wish.x - player.vel.x) * k; player.vel.z += (wish.z - player.vel.z) * k;
  if (!dead) goal('move');
  if (jumpAsked && player.grounded && !state.paused) { player.vel.y = CONFIG.pc.jump; tone(190, 360, 0.13, 0.2, 'triangle'); goal('jump'); }
  applyMedium(dt, player.main.pad?.buttons?.[4]?.pressed ? 1 : 0);
}
// Replace la main en partant de la tête : elle ne peut jamais finir derrière un mur
function resetHand(h) {
  if (!h.tracked) h.offset.set(h.side * 0.3, -0.45, -0.15).applyQuaternion(yawQ);
  sweep(player.head, h.offset, CONFIG.vr.handRadius, hitPos);
  h.pos.copy(hitPos); h.prev.copy(hitPos);
  h.vel.set(0, 0, 0);
  h.touching = false;
}

export { updateVR };
