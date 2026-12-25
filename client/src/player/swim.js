// MINEAGO : gravité, flottaison, nage et brûlure de la lave.
import { CONFIG } from '../../../shared/config.js';
import { mineEntrance } from '../../../shared/access.js';
import { V3 } from '../core/engine.js';
import { waterAt } from '../world/water.js';
import { waters } from '../../../shared/valley.js';
import { placeOf } from '../world/terrain.js';
import { burst } from '../world/effects.js';
import { notify } from '../ui/notify.js';
import { goal } from '../ui/goals.js';
import { tone } from '../audio/sounds.js';
import { player, state } from './player.js';

const FLOAT = 0.2; // hauteur des yeux au-dessus de l'eau quand on flotte
const push = new V3(), surface = new V3();
let stroke = 0;
function splash(q, strength) {
  surface.set(player.head.x, q.y + 0.05, player.head.z);
  burst(surface, 0x9fe3f0, Math.round(8 + strength * 4), 1.5 + strength * 0.25);
  tone(500, 120, 0.25, Math.min(0.35, 0.06 + strength * 0.04), 'triangle');
}
// Remplace la gravité quand le joueur est dans l'eau. vertical : -1 plonger, 1 remonter ; hands : mains qui brassent l'eau en VR
function applyMedium(dt, vertical = 0, hands = null) {
  const q = waterAt(player.head, 0.42);
  if (q?.lava) { burnt(); return false; }
  const before = player.swimming;
  player.swimming = !!q;
  player.flow.set(0, 0, 0);
  if (!q) {
    player.vel.y -= CONFIG.gravity * dt;
    return false;
  }
  if (!before) { if (player.vel.y < -1.5) splash(q, -player.vel.y); goal('swim'); }
  const depth = q.y + FLOAT - player.head.y; // positif sous la surface
  // La poussée de l'eau ramène doucement vers la surface
  const lift = vertical < 0 ? -2.5 : Math.min(vertical > 0 ? 7 : 3.4, Math.max(-9.8, depth * 14));
  player.vel.y += lift * dt;
  const drag = Math.exp(-2.4 * dt);
  player.vel.multiplyScalar(hands ? Math.exp(-1.1 * dt) : 1);
  player.vel.y *= drag;
  if (hands) for (const h of hands) {
    if (!h.tracked || h.pos.y > q.y) continue;
    push.subVectors(h.vel, player.vel);
    if (push.length() > 0.5) player.vel.addScaledVector(push, -2.6 * dt);
  }
  if (q.river) drift(dt, !!hands);
  player.vel.clampLength(0, 5.5);
  stroke -= dt;
  if (stroke <= 0 && Math.hypot(player.vel.x, player.vel.z) > 1 && Math.abs(depth) < 0.4) { stroke = 0.75; splash(q, 0.3); }
  return true;
}
// Le fleuve emporte doucement le nageur vers l'aval
function drift(dt, vr) {
  const p = waters[0].points;
  let best = 1, d = Infinity;
  for (let k = 1; k < p.length; k++) { const l = (p[k][0] - player.head.x) ** 2 + (p[k][2] - player.head.z) ** 2; if (l < d) { d = l; best = k; } }
  const a = p[best - 1], b = p[best], l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1, way = a[1] >= b[1] ? 1 : -1;
  player.flow.set((b[0] - a[0]) / l * way, 0, (b[2] - a[2]) / l * way).multiplyScalar(1.1); // sur PC, s'ajoute aux touches
  if (vr) player.vel.addScaledVector(player.flow, 1.5 * dt);
}
function burnt() {
  const mine = placeOf(player.head);
  burst(player.head, 0xff6a1a, 40, 3.5, 2, 1);
  tone(300, 60, 0.6, 0.4, 'sawtooth');
  notify('Aïe, la lave ! Retour à l\'entrée de la mine.');
  player.head.set(...mineEntrance(Math.max(0, mine)));
  player.vel.set(0, 0, 0);
  state.vrReady = false;
}

export { applyMedium };
