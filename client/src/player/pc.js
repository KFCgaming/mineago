// MINEAGO : Déplacements au clavier et à la souris.
import { CONFIG } from '../../../shared/config.js';
import { V3, UP } from '../core/engine.js';
import { touch } from '../core/touch.js';
import { resolveSphere } from '../core/physics.js';
import { delta } from '../core/scratch.js';
import { tone, noiseHit } from '../audio/sounds.js';
import { heightAt } from '../world/terrain.js';
import { stampHand } from '../world/details.js';
import { goal } from '../ui/goals.js';
import { ride, updateRide } from '../game/carts.js';
import { applyMedium } from './swim.js';
import { player, state, yawQ, pitchQ, RIGHT, moveBody } from './player.js';

const keys = new Set();
let walkPhase = 0;
const wish = new V3(), look = new V3(), handTarget = new V3();

function updatePC(dt) {
  const C = CONFIG.pc;
  CONFIG.body.drop = CONFIG.body.pcDrop;
  yawQ.setFromAxisAngle(UP, player.yaw);
  player.headQ.copy(yawQ).multiply(pitchQ.setFromAxisAngle(RIGHT, player.pitch));
  look.set(0, 0, -1).applyQuaternion(player.headQ);

  // Les codes physiques couvrent ZQSD (AZERTY) et WASD (QWERTY)
  let x = (keys.has('KeyD') || keys.has('ArrowRight')) - (keys.has('KeyA') || keys.has('ArrowLeft'));
  let z = (keys.has('KeyS') || keys.has('ArrowDown')) - (keys.has('KeyW') || keys.has('ArrowUp'));
  if (touch.on && !x && !z) { x = touch.x; z = touch.z; }
  if (ride.cart) {
    // Un wagon avance ou freine franchement ; le quad suit la force du joystick
    if (!ride.cart.custom) z = Math.abs(z) > 0.25 ? Math.sign(z) : 0;
    player.yaw += updateRide(dt, -z, x);
    yawQ.setFromAxisAngle(UP, player.yaw);
    player.headQ.copy(yawQ).multiply(pitchQ);
    return moveHands(dt);
  }
  wish.set(x, 0, z);
  if (x || z) { if (wish.lengthSq() > 1) wish.normalize(); wish.applyQuaternion(yawQ); goal('move'); }
  wish.multiplyScalar(keys.has('ShiftLeft') || keys.has('ShiftRight') || touch.run ? C.sprint : C.speed).multiplyScalar(player.swimming ? 0.6 : 1).add(player.flow);
  const k = 1 - Math.exp(-(player.grounded || player.swimming ? C.accelGround : C.accelAir) * dt);
  player.vel.x += (wish.x - player.vel.x) * k;
  player.vel.z += (wish.z - player.vel.z) * k;

  player.coyote = player.grounded ? 0.12 : player.coyote - dt;
  player.wallTime -= dt;
  state.jumpBuffer -= dt;
  if (state.jumpBuffer > 0) {
    if (player.coyote > 0) { player.vel.y = C.jump; jumped(); }
    else if (player.wallTime > 0) {
      player.vel.addScaledVector(player.wall, 4.5);
      player.vel.y = C.jump * 1.02;
      player.wallTime = 0;
      jumped();
    }
  }
  if (state.fly) {
    player.vel.copy(look).multiplyScalar(-z * 12).addScaledVector(RIGHT.clone().applyQuaternion(yawQ), x * 9);
    player.vel.y += (keys.has('Space') - keys.has('KeyC')) * 8;
  } else applyMedium(dt, keys.has('Space') - keys.has('KeyC'));
  moveBody(delta.copy(player.vel).multiplyScalar(dt));

  moveHands(dt);
}
// Les bras marchent : appui, retour, appui
function moveHands(dt) {
  const speed = Math.hypot(player.vel.x, player.vel.z), before = walkPhase;
  if (player.grounded) walkPhase += speed * dt * 2.3;
  if (player.grounded && Math.floor(before / Math.PI) !== Math.floor(walkPhase / Math.PI)) step(Math.floor(walkPhase / Math.PI) % 2 ? -1 : 1);
  const swing = Math.min(1, speed / 3);
  for (const h of player.hands) {
    const a = walkPhase + (h.side > 0 ? Math.PI : 0), busy = h.held || (h === player.main && holding && !state.thirdPerson), rel = h.rel ??= new V3(h.side * 0.33, -0.36, -0.62);
    const baseY = state.thirdPerson ? -0.68 : -0.36, baseZ = state.thirdPerson ? -0.25 : -0.62;
    handTarget.set(h.side * 0.33, baseY + Math.max(0, Math.sin(a)) * 0.17 * swing, baseZ + Math.cos(a) * 0.2 * swing);
    if (!player.grounded) handTarget.y += 0.14;
    if (busy) handTarget.set(h.side * 0.31, -0.3 + Math.sin(walkPhase * 2) * 0.008 * swing, h.held ? -0.72 : -0.58);
    // Le mouvement est adouci dans le repère de la vue : tourner la tête ne fait plus traîner les bras ni les objets
    rel.lerp(handTarget, 1 - Math.exp(-16 * dt));
    h.quat.copy(busy ? player.headQ : yawQ);
    h.prev.copy(h.pos);
    h.pos.copy(rel).applyQuaternion(h.quat).add(player.head);
    resolveSphere(h.pos, 0.05);
    h.vel.copy(player.vel);
  }
}
let holding = false;
const setHolding = v => { holding = v; };
// Une main se pose : bruit de neige ou de roche, et empreinte dans la neige fraîche
const spot = new V3();
function step(side) {
  spot.set(side * 0.3, 0, -0.35).applyQuaternion(yawQ).add(player.head);
  const ground = heightAt(spot.x, spot.z);
  if (Math.abs(player.head.y - ground) < 1.4) spot.y = ground + 0.1;
  if (stampHand(spot, side, player.yaw)) noiseHit(1300 + Math.random() * 500, 0.13, 0.13, 0.7);
  else { tone(150, 70, 0.07, 0.1, 'triangle'); noiseHit(420 + Math.random() * 200, 0.06, 0.09, 1.2); }
}
function jumped() {
  state.jumpBuffer = 0; player.coyote = 0;
  tone(190, 360, 0.13, 0.2, 'triangle');
  goal('jump');
}

export { keys, look, updatePC, setHolding };
