// MINEAGO : où l'on peut planter ou poser quelque chose. Tout le décor évite les routes, l'eau, les rails et les maisons avec les mêmes règles.
import { FRAMES, localX, localZ } from './mines.js';
import { MILL, CHAPEL, BARN, SAWMILL, TOWERS, LODGE, STAFF, PLACE, HOUSES, SHOPS, cables, stops, rail, rectDistance, roadDistance, railDistance, waterNear, heightAt } from './valley.js';
import { CAMP } from './places.js';

const FIRE = { x: CAMP.x, y: heightAt(CAMP.x, CAMP.z), z: CAMP.z };
const places = [...HOUSES.map(h => [h.x, h.z, 6.5]), ...SHOPS.map(s => [s.x, s.z, 8.5]), ...[MILL, CHAPEL, BARN, SAWMILL, ...TOWERS].map(s => [s.x, s.z, s.r]), [CAMP.x, CAMP.z, 8], ...cables.flatMap(c => c.ends.map(e => [e[0], e[2], 7])), ...stops.map(s => [rail[s.k][0], rail[s.k][2], 9])];
// Distance libre autour d'un point (négative : occupé). far : au-delà, la valeur exacte n'a plus d'intérêt
function room(x, z) {
  let d = Math.min(rectDistance(LODGE, x, z), rectDistance(STAFF, x, z), roadDistance(x, z), railDistance(x, z) - 0.6, waterNear(x, z)?.d ?? 16);
  for (const [px, pz, r] of places) { if (Math.abs(px - x) < r + 16 && Math.abs(pz - z) < r + 16) d = Math.min(d, Math.hypot(px - x, pz - z) - r); }
  for (const f of FRAMES) if (Math.abs(f.x - x) < 40 && Math.abs(f.z - z) < 40) d = Math.min(d, Math.hypot(Math.max(0, Math.abs(localX(f, x, z)) - 7.5), Math.max(0, localZ(f, x, z) - 14, -localZ(f, x, z) - 9)));
  return d;
}
// Passage dégagé sous les téléphériques
function underCable(x, z) {
  let best = 99;
  for (const { ends: [a, b] } of cables) {
    const dx = b[0] - a[0], dz = b[2] - a[2], t = Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[2]) * dz) / (dx * dx + dz * dz)));
    best = Math.min(best, Math.hypot(x - a[0] - dx * t, z - a[2] - dz * t));
  }
  return best;
}
const inPlace = (x, z) => rectDistance(PLACE, x, z) < 2;
const slopeOf = (x, z) => Math.hypot(heightAt(x + 1, z) - heightAt(x - 1, z), heightAt(x, z + 1) - heightAt(x, z - 1)) / 2;

export { CAMP, FIRE, MILL, CHAPEL, BARN, SAWMILL, TOWERS, room, underCable, inPlace, slopeOf };
