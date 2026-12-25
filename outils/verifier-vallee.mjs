// Vérifie la topographie de la vallée sans navigateur. Utilisation : node outils/verifier-vallee.mjs [--plan]
const start = Date.now();
const V = await import('../shared/valley.js'), { FRAMES, toWorld } = await import('../shared/mines.js'), { layouts } = await import('../shared/caves.js');
let failed = false;
const check = (ok, text) => { console.log(`${ok ? 'OK    ' : 'ECHEC '} ${text}`); failed ||= !ok; };
const { BOUNDS: B, waters, roads, rail, BRIDGES, FALLS, heightAt } = V;
console.log(`Vallée calculée en ${Date.now() - start} ms : ${Math.round(B.x1 - B.x0)} x ${Math.round(B.z1 - B.z0)} m`);
const inside = p => V.inBounds(p[0], p[2]);
for (const [k, w] of waters.entries()) {
  let up = 0, dry = 0;
  const flow = k ? w.points : [...w.points].reverse(); // le fleuve est décrit du nord vers le sud
  flow.forEach((p, i) => { if (i) up = Math.max(up, p[1] - flow[i - 1][1]); if (heightAt(p[0], p[2]) > p[1] - 0.2) dry++; });
  const ends = flow.filter(inside);
  check(up < (k ? 0.001 : 0.05) && dry < flow.length * 0.02, `${k ? 'Affluent ' + k : 'Fleuve'} : l'eau descend toujours, de ${ends[0][1].toFixed(1)} à ${ends.at(-1)[1].toFixed(1)} m (${dry} points à sec)`);
}
console.log('INFO   cascades : ' + FALLS.map(f => (f.top - f.bottom).toFixed(1) + ' m').join(', '));
const slope = (pts, closed) => pts.reduce((m, p, i) => { const q = pts[i + 1] || (closed ? pts[0] : null); return q ? Math.max(m, Math.abs(q[1] - p[1]) / Math.max(0.3, Math.hypot(q[0] - p[0], q[2] - p[2]))) : m; }, 0);
roads.forEach((r, k) => { const s = slope(r.points.filter(inside)); check(s < 0.36, `Route ${k + 1} : ${Math.round(r.points.length * 2)} m, pente maximale ${Math.round(s * 100)} %`); });
check(slope(rail, true) < 0.16, `Voie ferrée : ${Math.round(V.railLength)} m, pente maximale ${Math.round(slope(rail, true) * 100)} %`);
console.log(`INFO   ${BRIDGES.length} ponts : ` + BRIDGES.map(b => `${b.kind} ${Math.round(b.points.length * (b.kind === 'rail' ? 1 : 2))} m`).join(', '));
FRAMES.forEach((f, i) => {
  const flat = [-6, 0, 6].flatMap(x => [2, 6, 10].map(z => { const [a, b] = toWorld(f, x, z); return (V.waterNear(a, b)?.d ?? 9) < 3 ? 0 : Math.abs(heightAt(a, b) - f.y); })), cliff = Math.min(...[-3, 0, 3].map(x => { const [a, b] = toWorld(f, x, -7); return heightAt(a, b) - f.y; }));
  check(Math.max(...flat) < 1.2 && cliff > 6, `Mine ${i + 1} : altitude ${f.y.toFixed(1)} m, cour plate à ${Math.max(...flat).toFixed(2)} m près, falaise de ${cliff.toFixed(1)} m`);
});
for (const [name, list] of [['Maisons', V.HOUSES], ['Comptoirs', V.SHOPS]]) {
  const wrong = list.filter(h => { const w = V.waterNear(h.x, h.z); return (w && w.d < 6) || V.roadDistance(h.x, h.z) < 3.5 || V.railDistance(h.x, h.z) < 6 || FRAMES.some(f => Math.hypot(f.x - h.x, f.z - h.z) < 16); });
  check(!wrong.length, `${name} : ${list.length}, mal placées : ${wrong.map(h => `${Math.round(h.x)},${Math.round(h.z)} (route ${V.roadDistance(h.x, h.z).toFixed(1)}, rail ${V.railDistance(h.x, h.z).toFixed(1)}, eau ${V.waterNear(h.x, h.z)?.d.toFixed(1)})`).join(' ; ') || 'aucune'}`);
}
for (const c of V.cables) { let low = 99; for (let k = 0.12; k < 0.9; k += 0.02) { const x = c.ends[0][0] + (c.ends[1][0] - c.ends[0][0]) * k, z = c.ends[0][2] + (c.ends[1][2] - c.ends[0][2]) * k; low = Math.min(low, c.ends[0][1] + (c.ends[1][1] - c.ends[0][1]) * k + c.rise * Math.sin(Math.PI * k) ** 0.8 - heightAt(x, z)); } check(low > 1.5, `${c.name} : ${Math.round(c.length)} m, passe à ${low.toFixed(1)} m du sol au plus bas`); }
if (process.argv.includes('--plan')) for (let z = B.z0 - 30; z < B.z1 + 30; z += 14) {
  let l = '';
  for (let x = B.x0 - 60; x < B.x1 + 60; x += 7) {
    const w = V.waterNear(x, z), q = V.zones(x, z), m = FRAMES.findIndex(f => Math.abs(f.x - x) < 3.5 && Math.abs(f.z - z) < 7);
    l += m >= 0 ? m + 1 : w && w.d < 1 ? '~' : V.railDistance(x, z) < 2 ? '#' : V.roadDistance(x, z) < 1.5 ? '=' : V.HOUSES.some(h => Math.hypot(h.x - x, h.z - z) < 6) ? 'H' : V.SHOPS.some(h => Math.hypot(h.x - x, h.z - z) < 7) ? '$' : q.relief > 0 ? '^' : q.tall > 0 ? 'T' : q.forest > 0 ? 't' : '.';
  }
  console.log(l + ' ' + heightAt(-60, z).toFixed(0));
}
process.exit(failed ? 1 : 0);
