// MINEAGO : État du joueur et physique du corps.
import * as THREE from 'three';
import { CONFIG } from '../../../shared/config.js';
import { settings } from '../core/settings.js';
import { V3 } from '../core/engine.js';
import { contacts, contactCount, resolveSphere } from '../core/physics.js';

const makeHand = side => ({ side, pos: new V3(), quat: new THREE.Quaternion(), vel: new V3(), prev: new V3(),
  offset: new V3(), local: new V3(), ray: new V3(0, 0, -1), trigger: false, triggerDown: false, touchMenu: false, tracked: false, touching: false, hit: false, grip: false, held: null, pad: null });
const player = {
  head: new V3(...CONFIG.spawn), headQ: new THREE.Quaternion(), vel: new V3(), yaw: 0, pitch: 0,
  grounded: false, coyote: 0, wall: new V3(), wallTime: 0, lamp: false, swimming: false, flow: new V3(), hands: [makeHand(-1), makeHand(1)],
  // main : celle qui tient la pioche et les objets ; off : l'autre
  get main() { return this.hands[settings.hand === 'gauche' ? 0 : 1]; }, get off() { return this.hands[settings.hand === 'gauche' ? 1 : 0]; }
};
const yawQ = new THREE.Quaternion(), pitchQ = new THREE.Quaternion(), RIGHT = new V3(1, 0, 0);
const state = { playing: false, inVR: false, vrReady: false, thirdPerson: false, mineBlend: 0, fly: false, jumpBuffer: 0, paused: false };

const bodyP = new V3(), mvStep = new V3();
function applyContacts() {
  for (let i = 0; i < contactCount; i++) {
    const n = contacts[i], vn = player.vel.dot(n);
    if (vn < 0) player.vel.addScaledVector(n, -vn);
    if (n.y > 0.6) player.grounded = true;
    else if (Math.abs(n.y) < 0.4) { player.wall.copy(n); player.wallTime = 0.18; }
  }
}
function moveBody(delta) {
  const B = CONFIG.body, n = Math.max(1, Math.ceil(delta.length() / 0.1));
  mvStep.copy(delta).divideScalar(n);
  player.grounded = false;
  for (let i = 0; i < n; i++) {
    player.head.add(mvStep);
    if (resolveSphere(player.head, B.headRadius)) applyContacts();
    bodyP.copy(player.head); bodyP.y -= B.drop;
    if (resolveSphere(bodyP, B.radius)) applyContacts();
    player.head.copy(bodyP); player.head.y += B.drop;
  }
}
function respawn() {
  player.head.set(...CONFIG.spawn);
  player.vel.set(0, 0, 0);
  player.yaw = 0; player.pitch = 0;
  for (const h of player.hands) { h.touching = false; h.pos.copy(player.head); h.prev.copy(h.pos); }
  state.vrReady = false;
}

export { player, state, yawQ, pitchQ, RIGHT, bodyP, moveBody, respawn };
