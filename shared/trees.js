// MINEAGO : où poussent les arbres. Le navigateur les dessine, le serveur s'en sert pour que les robots les contournent.
// Les places viennent d'un calcul fixe : tout le monde a la même forêt.
import { BOUNDS, zones, waterNear, heightAt } from './valley.js';
import { hash, noise3 } from './noise.js';
import { room, underCable, inPlace, slopeOf } from './spots.js';

const SPRUCE = 0, OAK = 1, BIRCH = 2, STEP = 6.2, OUT = 95, TREES = [], CELL = 8, grid = new Map();
const cell = (x, z) => Math.floor(x / CELL) * 4096 + Math.floor(z / CELL);
for (let gz = BOUNDS.z0 - OUT; gz < BOUNDS.z1 + OUT; gz += STEP) for (let gx = BOUNDS.x0 - OUT; gx < BOUNDS.x1 + OUT; gx += STEP) {
  const i = Math.round(gx / STEP), j = Math.round(gz / STEP), r = [1, 2, 3, 4, 5].map(k => hash(i, j, k * 13)), x = gx + (r[0] - 0.5) * 5, z = gz + (r[1] - 0.5) * 5, q = zones(x, z), y = heightAt(x, z);
  const patch = noise3(x * 0.022, 91, z * 0.022), w = waterNear(x, z), shore = w && w.d > 1.6 && w.d < 7;
  let chance = q.forest < 0 ? (shore ? 0.16 : patch > 0.66 ? 0.09 : 0.012) : q.tall > 0 ? 0.95 : 0.34 + 0.5 * patch + Math.min(0.2, q.forest * 0.01);
  if (q.relief > 0) chance = Math.min(chance, 0.75) * (1 - Math.min(1, Math.max(0, (y - 38) / 34))) * (q.relief > 45 ? 0.6 : 1);
  if (r[2] > chance) continue;
  const inside = x > BOUNDS.x0 && x < BOUNDS.x1 && z > BOUNDS.z0 && z < BOUNDS.z1, tall = q.tall > 0, gap = tall ? 2.3 : 1.9;
  if (inside && (room(x, z) < gap || underCable(x, z) < 7 || inPlace(x, z)) || slopeOf(x, z) > 1.35) continue;
  const conifer = noise3(x * 0.03, 101, z * 0.03) + (tall ? 0.55 : q.relief > 0 ? 0.5 : q.forest > 0 ? 0.06 : -0.42) + (r[3] - 0.5) * 0.4 > 0.5, kind = conifer ? SPRUCE : r[4] < 0.34 ? BIRCH : OAK;
  const h = Math.max(4, (tall ? 14 : conifer ? 8.5 : 7) + r[4] * (tall ? 9 : 6) - Math.max(0, q.relief) * 0.035), fat = 0.88 + r[0] * 0.35;
  // trunk : demi-largeur du tronc
  const tree = { x, y: y - 0.25, z, kind, h, fat, r, inside, trunk: h * (kind === BIRCH ? 0.014 : 0.022) * fat };
  TREES.push(tree);
  if (inside) { const c = cell(x, z); if (grid.has(c)) grid.get(c).push(tree); else grid.set(c, [tree]); }
}
// Un arbre répond-il à la condition autour de ce point ? (cases voisines seulement)
function someTree(x, z, test) {
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) if (grid.get(cell(x + i * CELL, z + j * CELL))?.some(test)) return true;
  return false;
}

export { SPRUCE, OAK, BIRCH, TREES, someTree };
