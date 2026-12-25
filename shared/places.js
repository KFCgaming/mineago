// MINEAGO : lieux de la carte interactive. Le navigateur les affiche, le serveur n'accepte de téléporter que vers eux.
import { MINES, FRAMES, toWorld } from './mines.js';
import { HOUSES, SHOPS, MILL, CHAPEL, BARN, SAWMILL, TOWERS, FALLS, stops, cables, heightAt, inBounds } from './valley.js';

const CAMP = { x: 3, z: 31 }, BAKERY = HOUSES[2];
const KINDS = { village: ['Village', '#ffc94a'], comptoir: ['Comptoirs', '#7be39a'], gare: ['Gares', '#ff8f6b'], cable: ['Téléphériques', '#6fc3ff'], mine: ['Mines', '#d58bff'], lieu: ['Lieux', '#f2e2b8'] };
// Point devant une façade : d mètres vers l'avant, side mètres vers la droite
const front = (o, d, side = 0) => ({ x: o.x - Math.sin(o.a) * d + Math.cos(o.a) * side, z: o.z - Math.cos(o.a) * d - Math.sin(o.a) * side });
const onGround = (id, kind, name, p, a = 0) => ({ id, kind, name, x: p.x, y: heightAt(p.x, p.z) + 1.2, z: p.z, a });
const around = Math.PI;

const PLACES = [
  { id: 'chalet', kind: 'village', name: 'Chalet', x: 0, y: 1.2, z: 7, a: 0 },
  onGround('campement', 'village', 'Campement', { x: CAMP.x + 5, z: CAMP.z - 2 }, 1.2),
  onGround('boulangerie', 'village', 'Boulangerie', front(BAKERY, 7), BAKERY.a + around),
  ...SHOPS.map((s, i) => ({ id: 'comptoir' + i, kind: 'comptoir', name: s.name, y: s.y + 1.3, a: s.a + around, ...front(s, 5) })),
  ...stops.map((s, i) => ({ id: 'gare' + i, kind: 'gare', name: 'Gare ' + s.name, x: s.platform.x, y: s.platform.y + 1.6, z: s.platform.z, a: s.platform.a })),
  ...cables.flatMap((c, i) => [0, 1].map(k => ({ id: `cable${i}${k}`, kind: 'cable', name: `${c.name} (${k ? 'arrivée' : 'départ'})`, x: c.ends[k][0] + Math.sin(c.a) * (k ? -3 : 3), y: c.ends[k][1] + 1.4, z: c.ends[k][2] + Math.cos(c.a) * (k ? -3 : 3), a: c.a + (k ? around : 0) }))),
  ...MINES.map((m, i) => { const [x, z] = toWorld(FRAMES[i], 0, 8); return { id: 'mine' + i, kind: 'mine', name: `${m.name}, ${m.title}`, x, y: FRAMES[i].y + 1.2, z, a: FRAMES[i].a, mine: i }; }),
  onGround('moulin', 'lieu', 'Moulin', front(MILL, 7), MILL.a + around), onGround('chapelle', 'lieu', 'Chapelle', front(CHAPEL, 8.5), CHAPEL.a + around),
  onGround('grange', 'lieu', 'Grange', front(BARN, 8), BARN.a + around), onGround('scierie', 'lieu', 'Scierie', front(SAWMILL, 7), SAWMILL.a + around),
  ...TOWERS.map((t, i) => onGround('tour' + i, 'lieu', ['Tour du Village', 'Tour de l\'Ouest', 'Tour des Abysses'][i], front(t, 5), t.a + around))
];
// Pied de la plus haute cascade : lieu à découvrir, pas de téléportation directe
const fall = FALLS.reduce((m, f) => f.top - f.bottom > m.top - m.bottom ? f : m);
const CASCADE = { id: 'cascade', kind: 'lieu', name: 'Grande Cascade', x: fall.x + fall.dx * 8, y: fall.bottom + 1.2, z: fall.z + fall.dz * 8, a: 0 };
const byId = new Map([...PLACES, CASCADE].map(p => [p.id, p]));
const placeById = id => byId.get(id);
const canTravel = id => PLACES.some(p => p.id === id);
const TRAVEL_WAIT = 8; // secondes entre deux téléportations

export { CAMP, BAKERY, KINDS, PLACES, CASCADE, TRAVEL_WAIT, front, placeById, canTravel, inBounds };
