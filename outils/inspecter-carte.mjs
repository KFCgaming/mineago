// Survole la vallée par le calcul et liste les incohérences : ponts, croisements, bâtiments, gares. Utilisation : node outils/inspecter-carte.mjs
const V = await import('../shared/valley.js'), { FRAMES } = await import('../shared/mines.js');
const { roads, rail, BRIDGES, HOUSES, SHOPS, stops, cables, heightAt, waterNear, roadDistance, railDistance, X, Z, LODGE, STAFF, rectDistance } = V;
const PX = x => Math.round(x / 0.5 + 868), PY = z => Math.round((z - 10) / 0.5 + 573), at = (x, z) => `[${PX(x)}, ${PY(z)}]`;
let count = 0;
const bad = (kind, text) => { count++; console.log(`${kind} : ${text}`); };
const dir = (p, k) => { const a = p[Math.max(0, k - 1)], b = p[Math.min(p.length - 1, k + 1)], l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1; return [(b[0] - a[0]) / l, (b[2] - a[2]) / l]; };
// Ponts : raccord avec le sol, terrain qui dépasse, largeur d'eau franchie, virage
BRIDGES.forEach((b, n) => {
  const p = b.points, name = `Pont ${n + 1} (${b.kind}) ${at(p[0][0], p[0][2])} → ${at(p.at(-1)[0], p.at(-1)[2])}`, gap = b.kind === 'rail' ? 0.22 : 0.05;
  for (const k of [0, p.length - 1]) { const [dx, dz] = dir(p, k), s = k ? 1 : -1, x = p[k][0] + dx * s * 0.6, z = p[k][2] + dz * s * 0.6, d = p[k][1] - gap - heightAt(x, z); if (Math.abs(d) > 0.22) bad('PONT', `${name} : marche de ${d.toFixed(2)} m à l'extrémité ${k ? 2 : 1}`); }
  let over = 0, cross = 0;
  p.forEach((q, k) => { const [dx, dz] = dir(p, k); for (const s of [-1, 0, 1]) { const x = q[0] - dz * s * b.half, z = q[2] + dx * s * b.half; over = Math.max(over, heightAt(x, z) - q[1]); }
    if (b.kind === 'road' ? railDistance(q[0], q[2]) < 0.4 : roadDistance(q[0], q[2]) < 0.4) cross++; });
  if (over > 0.06) bad('PONT', `${name} : le sol dépasse de ${over.toFixed(2)} m`);
  if (cross) bad('PONT', `${name} : croise ${b.kind === 'road' ? 'la voie ferrée' : 'une route'} sur ${cross} points`);
  let turn = 0; for (let k = 2; k < p.length - 2; k++) { const a = dir(p, k - 1), c = dir(p, k + 1); turn = Math.max(turn, Math.acos(Math.min(1, a[0] * c[0] + a[1] * c[1]))); }
  if (turn > 0.35) bad('PONT', `${name} : virage de ${(turn * 57).toFixed(0)}° sur le pont`);
  for (const [m, c] of BRIDGES.entries()) if (m > n) { const near = Math.min(...p.map(q => Math.min(...c.points.map(r => Math.hypot(q[0] - r[0], q[2] - r[2]))))); if (near < b.half + c.half + 0.6) bad('PONT', `${name} touche le pont ${m + 1} (${c.kind})`); }
});
// Tablier au-dessus de l'eau sans pont, routes trop en pente ou en travers
roads.forEach((r, n) => r.points.forEach((p, k) => { if (!V.inBounds(p[0], p[2])) return; const w = waterNear(p[0], p[2]), on = BRIDGES.some(b => b.points.some(q => Math.hypot(q[0] - p[0], q[2] - p[2]) < 1.5)); if (w && w.d < 0 && !on) bad('ROUTE', `route ${n + 1} dans l'eau ${at(p[0], p[2])}`); if (!on && Math.abs(heightAt(p[0], p[2]) - p[1] + 0.05) > 0.45) bad('ROUTE', `route ${n + 1} : sol à ${(heightAt(p[0], p[2]) - p[1]).toFixed(2)} m du tracé ${at(p[0], p[2])}`); }));
roads.forEach((r, n) => roads.forEach((o, m) => { if (m <= n) return; let worst = 0, where = null; r.points.forEach(p => o.points.forEach(q => { if (Math.hypot(p[0] - q[0], p[2] - q[2]) < 1.6 && Math.abs(p[1] - q[1]) > worst) { worst = Math.abs(p[1] - q[1]); where = p; } })); if (worst > 0.3) bad('CARREFOUR', `routes ${n + 1} et ${m + 1} : ${worst.toFixed(2)} m d'écart ${at(where[0], where[2])}`); }));
// Passages à niveau
roads.forEach((r, n) => { let best = null; r.points.forEach(p => rail.forEach(q => { const d = Math.hypot(p[0] - q[0], p[2] - q[2]); if (d < 1.1) { const h = Math.abs(p[1] - q[1]); if (!best || h > best.h) best = { h, p }; } })); if (best && best.h > 0.25) bad('PASSAGE À NIVEAU', `route ${n + 1} : ${best.h.toFixed(2)} m d'écart avec la voie ${at(best.p[0], best.p[2])}`); });
rail.forEach((p, k) => { const w = waterNear(p[0], p[2]), on = BRIDGES.some(b => b.kind === 'rail' && b.points.some(q => Math.hypot(q[0] - p[0], q[2] - p[2]) < 1.2)); if (w && w.d < 0 && !on) bad('RAIL', `dans l'eau ${at(p[0], p[2])}`); if (!on && k % 4 === 0 && Math.abs(heightAt(p[0], p[2]) - p[1] + 0.22) > 0.4) bad('RAIL', `sol à ${(heightAt(p[0], p[2]) - p[1]).toFixed(2)} m ${at(p[0], p[2])}`); });
// Bâtiments : terrain sous les murs, chevauchements
const flat = (x, z, a, w, d) => { let lo = 99, hi = -99; for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) { const lx = i / 2 * w, lz = j / 2 * d, h = heightAt(x + lx * Math.cos(a) + lz * Math.sin(a), z - lx * Math.sin(a) + lz * Math.cos(a)); lo = Math.min(lo, h); hi = Math.max(hi, h); } return [lo, hi]; };
const S = await import('../client/src/world/spots.js');
const built = [...HOUSES.map((h, i) => ['Maison ' + (i + 1), h, 3.3, 2.9]), ...SHOPS.map(s => [s.name, s, 5.4, 2.9]), ['Moulin', S.MILL, 2.7, 2.7], ['Chapelle', S.CHAPEL, 2.7, 5], ['Grange', S.BARN, 4.6, 3.7], ['Scierie', S.SAWMILL, 4.5, 3], ...S.TOWERS.map((t, i) => ['Tour ' + (i + 1), t, 1.6, 1.6]), ...cables.flatMap(c => c.ends.map((e, k) => [c.name + (k ? ' haut' : ' bas'), { x: e[0], z: e[2], a: c.a }, 3.8, 3.4]))];
for (const [name, o, w, d] of built) {
  const [lo, hi] = flat(o.x, o.z, o.a, w, d), y = heightAt(o.x, o.z), r = Math.hypot(w, d) * 0.85;
  if (y - lo > 0.5 || hi - y > 0.45) bad('BÂTIMENT', `${name} ${at(o.x, o.z)} : sol de ${(lo - y).toFixed(1)} à +${(hi - y).toFixed(1)} m`);
  const water = waterNear(o.x, o.z)?.d ?? 99; if (water < r) bad('BÂTIMENT', `${name} : à ${water.toFixed(1)} m de l'eau`);
  if (roadDistance(o.x, o.z) < d - 0.2) bad('BÂTIMENT', `${name} : route à ${roadDistance(o.x, o.z).toFixed(1)} m`);
  if (railDistance(o.x, o.z) < Math.min(w, d) + 0.6) bad('BÂTIMENT', `${name} : voie à ${railDistance(o.x, o.z).toFixed(1)} m`);
  for (const [other, q, ww, dd] of built) if (other > name) { const l = Math.hypot(o.x - q.x, o.z - q.z); if (l < Math.min(w, d) + Math.min(ww, dd) + 1.5) bad('BÂTIMENT', `${name} et ${other} à ${l.toFixed(1)} m`); }
  if (rectDistance(LODGE, o.x, o.z) < 4 || rectDistance(STAFF, o.x, o.z) < 4) bad('BÂTIMENT', `${name} colle le chalet ou la Staff Room`);
}
for (const s of stops) { const f = {}; V.railPoint(s.s, f); const side = [1, -1].map(e => { const x = f.x + Math.cos(f.a) * e * 3.15, z = f.z - Math.sin(f.a) * e * 3.15; let water = 99, way = 99; for (let k = -9; k <= 9; k += 3) { const a = x - Math.sin(f.a) * k, b = z - Math.cos(f.a) * k; water = Math.min(water, waterNear(a, b)?.d ?? 99); way = Math.min(way, roadDistance(a, b)); } return { e, water, way, house: Math.min(...built.map(b => Math.hypot(b[1].x - x, b[1].z - z) - b[2])) }; }); let bend = 0; for (let k = -9; k <= 9; k += 3) { const g = V.railPoint(s.s + k); bend = Math.max(bend, Math.abs((g.x - f.x) * Math.cos(f.a) - (g.z - f.z) * Math.sin(f.a))); } const ok = side.some(q => q.water > 2.5 && q.way > 1.4 && q.house > 2); if (!ok || bend > 0.5) bad('GARE', `${s.name} ${at(f.x, f.z)} : courbe ${bend.toFixed(1)} m, côtés ${side.map(q => `eau ${q.water.toFixed(1)} route ${q.way.toFixed(1)} maison ${q.house.toFixed(1)}`).join(' | ')}`); }
console.log(count ? `${count} incohérences` : 'Aucune incohérence');
process.exit(count ? 1 : 0);
