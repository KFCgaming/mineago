// MINEAGO : qui a le droit d'entrer où. Les portes, les lasers et le serveur utilisent les mêmes règles.
import { MINES, FRAMES, localX, localZ, toWorld } from './mines.js';
import { STAFF, SHOPS } from './valley.js';
import { mineAt } from './caves.js';

const STAFF_DOOR = 7, MODERATOR_DOOR = 8, OWNER_DOOR = 9; // 0 à 6 : les mines
const isStaffRole = role => role === 'moderator' || role === 'owner';

// Renvoie '' si l'entrée est permise. Le niveau d'une mine s'applique à tout le monde, staff compris.
// pass : mine où un membre du staff vient de se téléporter pour intervenir.
function refusal(door, { level, role, pass = -1 }) {
  if (door < 0) return '';
  if (door < STAFF_DOOR) return level >= MINES[door].levels[0] || (pass === door && isStaffRole(role)) ? '' : `Accès refusé : niveau ${MINES[door].levels[0]} nécessaire (tu es niveau ${level}).`;
  if (door === OWNER_DOOR) return role === 'owner' ? '' : 'Accès refusé : réservé aux créateurs.';
  return isStaffRole(role) ? '' : 'Accès refusé : réservé au staff.';
}
// Zone protégée où se trouve un point, ou -1
function zoneAt(x, y, z) {
  if (Math.abs(x - STAFF.x) < 6.9 && Math.abs(z - STAFF.z) < 5.4 && y < 3.2) return z < STAFF.z - 0.9 ? STAFF_DOOR : x < STAFF.x ? MODERATOR_DOOR : OWNER_DOOR;
  const i = mineAt(x, y, z, 1.5, -5.4);
  return i >= 0 && localZ(FRAMES[i], x, z) > -16 && Math.abs(localX(FRAMES[i], x, z)) > 4.5 ? -1 : i;
}
// Le chalet et les comptoirs permettent de vendre, d'acheter et d'améliorer
const atShop = (x, y, z) => (Math.abs(x) < 11 && Math.abs(z - 10) < 10 && y < 8) || SHOPS.some(s => Math.hypot(x - s.x, z - s.z) < 9 && Math.abs(y - s.y) < 6);
// Endroit sûr, juste devant la porte. Sans accès au bâtiment, on ressort de la Staff Room entière.
function outsideOf(door, who = null) {
  if (who && door > STAFF_DOOR && refusal(STAFF_DOOR, who)) door = STAFF_DOOR;
  if (door >= STAFF_DOOR) return [STAFF.x + (door === OWNER_DOOR ? 1.5 : door === MODERATOR_DOOR ? -1.5 : 0), 1, door === STAFF_DOOR ? STAFF.z - 8 : STAFF.z - 2.6];
  const [x, z] = toWorld(FRAMES[door], 0, 2);
  return [x, FRAMES[door].y + 1.2, z];
}
const mineEntrance = i => { const [x, z] = toWorld(FRAMES[i], 1, -11); return [x, FRAMES[i].y + 1.2, z]; };

export { STAFF, STAFF_DOOR, MODERATOR_DOOR, OWNER_DOOR, isStaffRole, refusal, zoneAt, atShop, outsideOf, mineEntrance };
