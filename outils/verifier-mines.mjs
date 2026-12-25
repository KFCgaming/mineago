// Vérifie les sept mines sans navigateur : voie dégagée, salles reliées, cristaux accessibles. Utilisation : node outils/verifier-mines.mjs [--plan]
import { layouts, caveAir, caveFloor, getTrack, getNodes, trackDistance, getPlanner } from '../shared/caves.js';
import { MINES } from '../shared/mines.js';

let failed = false;
const check = (ok, text) => { console.log(`${ok ? 'OK    ' : 'ECHEC '} ${text}`); failed ||= !ok; };
layouts.forEach((L, i) => {
  const start = Date.now(), { points, length } = getTrack(i), nodes = getNodes(i), took = Date.now() - start;
  let tight = 9, slope = 0;
  points.forEach((p, k) => {
    for (const [dx, h] of [[0, 1], [0, 2.1], [0.9, 1.2], [-0.9, 1.2]]) tight = Math.min(tight, caveAir(i, p[0] + dx, p[1] + h, p[2]));
    if (k > 3) slope = Math.max(slope, Math.abs(p[1] - points[k - 4][1]) / 2);
  });
  // Exploration à pied depuis l'entrée, par cases d'un mètre
  const seen = new Set(['0,-6']), queue = [[0, -6]];
  let area = 0;
  while (queue.length) {
    const [x, z] = queue.pop(), y = caveFloor(i, x, z);
    area++;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const a = x + dx, b = z + dz, key = a + ',' + b;
      if (b > -5 || seen.has(key)) continue;
      const h = caveFloor(i, a, b);
      if (h - y > 1.3 || caveAir(i, a, h + 0.95, b) < 0.25) continue;
      seen.add(key); queue.push([a, b]);
    }
  }
  const reached = L.rooms.filter(r => [[0, 0], [2, 0], [-2, 0], [0, 3], [4, 4]].some(([a, b]) => seen.has(Math.round(r.x + a) + ',' + Math.round(r.z + b)))).length;
  const [w, , d] = L.max.map((v, a) => v - L.min[a]), p = getPlanner(i), props = L.rooms.map((_, k) => [p.spot(k), p.wall(k)]).flat().filter(Boolean).length;
  console.log(`\n${MINES[i].name} : ${Math.round(w)} x ${Math.round(d)} m, ${area} m2 accessibles, voie de ${Math.round(length)} m, calcul ${Math.round(took)} ms`);
  check(tight > 0.05, `Voie dégagée (marge la plus faible ${tight.toFixed(2)} m)`);
  check(slope < 0.42, `Pente maximale ${Math.round(slope * 100)} %`);
  check(reached === L.rooms.length, `Salles accessibles : ${reached} / ${L.rooms.length}`);
  check(nodes.length > 45, `${nodes.length} cristaux, ${props} emplacements de décor sur ${L.rooms.length * 2}`);
  if (process.argv.includes('--plan')) for (let z = 4; z > L.min[2]; z -= 4) {
    let line = '';
    for (let x = L.min[0]; x < L.max[0]; x += 2) line += trackDistance(i, x, z) < 1 ? '=' : caveAir(i, x, caveFloor(i, x, z) + 1, z) > 0 ? (L.pools.some(q => Math.hypot(q.x - x, q.z - z) < q.r) ? '~' : '.') : ' ';
    console.log(line);
  }
});
process.exit(failed ? 1 : 0);
