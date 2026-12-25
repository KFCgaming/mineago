// MINEAGO : la vallée, tracée d'après le croquis. Le navigateur la dessine, le serveur s'en sert pour vérifier les joueurs.
// Les tracés sont en pixels du croquis (0,5 m par pixel). Nord en haut (-z). L'eau coule du sud, plus haut, vers le nord.
import { FRAMES, localX, localZ, toWorld } from './mines.js';
import { noise3, smooth, mix } from './noise.js';

const SCALE = 0.5, X = px => (px - 868) * SCALE, Z = py => (py - 573) * SCALE + 10, PX = x => x / SCALE + 868, PY = z => (z - 10) / SCALE + 573;
const BOUNDS = { x0: X(355), x1: X(1331), z0: Z(218), z1: Z(1700) }; // cadre rouge : fin de la carte jouable
const LODGE = { x: 0, z: 10, hx: 9.6, hz: 8.6 }, STAFF = { x: -21, z: -9, hx: 7.3, hz: 5.8 };

/* ---------- Tracés du croquis ---------- */
// Limites des milieux : [y, x] de haut en bas
const line = pts => py => {
  if (py <= pts[0][0]) return pts[0][1];
  for (let k = 1; k < pts.length; k++) if (py <= pts[k][0]) return mix(pts[k - 1][1], pts[k][1], (py - pts[k - 1][0]) / (pts[k][0] - pts[k - 1][0]));
  return pts[pts.length - 1][1];
};
const meadowW = line([[0, 840], [40, 820], [100, 760], [150, 735], [218, 718], [300, 690], [400, 640], [500, 607], [600, 611], [675, 600], [760, 635], [850, 675], [900, 725], [960, 750], [1020, 754], [1100, 740], [1200, 705], [1300, 680], [1380, 658], [1450, 645], [1550, 610], [1650, 570], [1700, 545], [1800, 450], [1900, 345], [2000, 245]]);
const meadowE = line([[0, 1225], [60, 1160], [120, 1118], [200, 1092], [260, 1065], [330, 1010], [390, 965], [420, 925], [480, 905], [540, 865], [600, 832], [660, 823], [730, 838], [800, 880], [880, 940], [950, 1005], [1000, 1050], [1050, 1090], [1130, 1122], [1200, 1108], [1300, 1078], [1450, 1062], [1540, 1050], [1600, 1005], [1680, 975], [1760, 955], [1850, 880], [1920, 810], [2000, 735]]);
const reliefW = line([[0, 640], [100, 590], [218, 510], [300, 524], [380, 505], [440, 460], [540, 400], [640, 350], [750, 300], [920, 262], [1000, 290], [1120, 295], [1220, 345], [1500, 345], [1600, 352], [1700, 330], [1800, 285], [1880, 180], [1950, 60], [2000, 0]]);
const reliefE = line([[0, 1450], [40, 1445], [130, 1375], [218, 1320], [300, 1280], [400, 1250], [500, 1232], [700, 1235], [820, 1250], [900, 1265], [960, 1300], [1010, 1330], [1100, 1358], [1140, 1340], [1350, 1348], [1420, 1315], [1600, 1312], [1700, 1295], [2000, 1240]]);
const summitW = line([[0, 585], [60, 520], [100, 488], [180, 485], [250, 428], [300, 425], [380, 370], [440, 345], [520, 280], [640, 235], [740, 200], [870, 175], [1130, 165], [1240, 185], [1360, 182], [1460, 155], [1600, 115], [1700, 45], [1730, 0]]);
const summitE = line([[0, 1590], [100, 1530], [200, 1510], [380, 1460], [420, 1450], [548, 1428], [600, 1365], [690, 1342], [770, 1365], [900, 1428], [1000, 1450], [1170, 1470], [1250, 1448], [1400, 1430], [1580, 1445], [1680, 1410], [2000, 1345]]);
// Haute forêt : bord côté vallée, là où elle existe
const tallW = py => py < 285 ? line([[0, 755], [60, 700], [130, 680], [200, 620], [285, 560]])(py) : py > 535 && py < 1512 ? line([[535, 420], [600, 465], [660, 457], [800, 480], [1000, 475], [1150, 487], [1250, 455], [1350, 435], [1480, 420], [1512, 390]])(py) : -999;
const tallE = py => py < 1140 ? line([[0, 1365], [120, 1265], [200, 1210], [300, 1190], [380, 1160], [500, 1145], [600, 1090], [700, 1048], [800, 1060], [880, 1090], [960, 1130], [1030, 1200], [1100, 1240], [1140, 1310]])(py) : py > 1320 ? line([[1320, 1300], [1400, 1245], [1480, 1190], [1600, 1172], [1660, 1188], [1700, 1182], [2000, 1080]])(py) : 9999;

const RIVER = [[1240, -160], [1090, 0], [1030, 50], [940, 100], [880, 180], [850, 220], [790, 310], [730, 420], [690, 530], [682, 620], [700, 710], [750, 810], [820, 920], [870, 1010], [905, 1120], [908, 1200], [890, 1300], [855, 1400], [800, 1520], [740, 1630], [712, 1700], [690, 1780], [640, 1840], [540, 1885], [430, 1930], [365, 2000], [320, 2160]];
// De la source vers le fleuve ; falls : [x, y, demi-longueur de pente rattrapée par la cascade en mètres]
const STREAMS = [
  { way: [[90, 930], [170, 960], [270, 1016], [345, 1046], [375, 1025], [400, 950], [440, 916], [520, 940], [610, 975], [700, 935], [748, 870], [750, 815]], falls: [[322, 1040, 30], [455, 918, 26], [575, 965, 20]] },
  { way: [[200, 1660], [290, 1600], [345, 1548], [410, 1485], [465, 1452], [510, 1470], [535, 1475], [550, 1390], [590, 1359], [720, 1400], [805, 1415], [858, 1392]], falls: [[322, 1572, 30], [548, 1412, 26]] },
  { way: [[1500, 1720], [1430, 1640], [1353, 1536], [1270, 1400], [1200, 1290], [1130, 1205], [1080, 1185], [1030, 1205], [975, 1243], [940, 1210], [906, 1130]], falls: [[1348, 1528, 30], [1222, 1325, 28], [1100, 1190, 18]] }
];
// Routes (demi-largeur en mètres). Le premier tracé est la grand-route de la rive est.
const ROADS = [
  { half: 2.4, way: [[985, 150], [985, 218], [960, 300], [915, 390], [870, 440], [815, 485], [797, 560], [805, 640], [828, 720], [872, 800], [930, 880], [985, 950], [1022, 1020], [1050, 1100], [1056, 1190], [1035, 1300], [1015, 1400], [990, 1500], [950, 1600], [930, 1700], [905, 1790]] },
  { half: 1.9, way: [[812, 488], [842, 504], [862, 526], [868, 550]] }, // place du chalet
  { half: 1.7, way: [[867, 545], [895, 544], [932, 544]] }, // mine 1
  { half: 2.2, way: [[815, 485], [760, 466], [711, 462], [655, 470], [628, 560], [622, 660], [640, 750], [690, 840], [716, 890], [714, 960], [724, 1040], [758, 1120], [766, 1200], [758, 1260], [745, 1330], [730, 1405], [700, 1480], [650, 1560], [612, 1640], [598, 1700], [580, 1790]] },
  { half: 1.7, way: [[655, 470], [668, 400], [690, 355], [692, 322], [674, 317]] }, // mine 2
  { half: 1.7, way: [[715, 966], [730, 934], [741, 908], [752, 889], [770, 884], [770, 898]] }, // mine 3, par la rive sud de l'affluent
  { half: 1.7, way: [[930, 880], [1000, 876], [1060, 893], [1116, 891]] }, // mine 4
  { half: 1.7, way: [[622, 660], [560, 688], [500, 716], [461, 716]] }, // mine 5
  { half: 1.7, way: [[745, 1330], [660, 1306], [560, 1322], [480, 1385], [430, 1431], [394, 1431]] }, // mine 6
  { half: 1.7, way: [[990, 1500], [1060, 1528], [1140, 1572], [1230, 1591]] }, // mine 7
  { half: 2.1, way: [[1038, 1290], [960, 1282], [892, 1282], [820, 1276], [758, 1260]] } // pont du sud
];
const RAIL = [[790, 455], [770, 540], [778, 640], [804, 730], [848, 815], [904, 900], [955, 980], [988, 1060], [1004, 1140], [1004, 1240], [988, 1330], [960, 1420], [920, 1482], [868, 1506], [800, 1492], [730, 1462], [690, 1396], [692, 1290], [710, 1180], [704, 1080], [682, 1000], [664, 930], [656, 860], [664, 780], [660, 700], [654, 620], [656, 540], [672, 470], [702, 424], [745, 412]];
const STATIONS = [['Village', 772, 552], ['Grande Prairie', 904, 900], ['Confluence', 984, 1346], ['Rive Ouest', 707, 1200], ['Pont des Mineurs', 662, 740], ['Gorge du Nord', 655, 568]];
// Comptoirs : recycleur, forge et boutique loin du chalet. a : la façade regarde vers -z tourné de a
const SHOPS = [['Comptoir du Nord', 720, 352, -1.9], ['Comptoir du Pont', 600, 742, -2.0], ['Comptoir de la Prairie', 1012, 850, 2.9], ['Comptoir de la Confluence', 1062, 1312, 1.45], ['Comptoir du Pic', 520, 1318, 2.75]].map(([name, px, py, a]) => ({ name, x: X(px), z: Z(py), a }));
// Maisons : [x, y, angle, modèle]. Un vrai village, puis des hameaux près des ponts et des mines.
const HOUSES = [
  [750, 490, 1.5, 0], [742, 520, 1.5, 1], [745, 575, 1.6, 4], [748, 615, 1.7, 0], [833, 592, -1.5, 1], [838, 628, -1.4, 3], [842, 668, -1.3, 0], [755, 696, 1.9, 2], [836, 428, 2.6, 2], [890, 455, 2.4, 0], [900, 498, 1.2, 1], [905, 590, 0.5, 2],
  [592, 520, -1.5, 0], [586, 580, -1.6, 3], [594, 640, -1.6, 1], [600, 455, -0.6, 2],
  [928, 812, 0.9, 1], [952, 850, 3, 0], [1000, 930, 0.4, 2], [1040, 925, 0.2, 3],
  [1085, 1255, 1.5, 0], [1080, 1360, 1.6, 1], [1045, 1385, 1.4, 2], [952, 1320, -1.2, 3], [1102, 1292, 1.5, 1],
  [790, 1240, 1.4, 0], [728, 1240, -1.6, 2], [650, 1275, 0.1, 1], [705, 1530, 1.2, 0], [630, 1510, -0.9, 3],
  [930, 335, 1.1, 0], [1010, 270, -1.7, 1], [905, 1560, -1.7, 2], [1010, 1575, 1.4, 0]
].map(([px, py, a, kind]) => ({ x: X(px), z: Z(py), a, kind }));
// Lieux remarquables : [x, y du croquis, rayon à laisser libre, angle]
const spot = (px, py, r, a = 0) => ({ x: X(px), z: Z(py), r, a });
const MILL = spot(640, 905, 9, 1.2), CHAPEL = spot(728, 662, 9, 1.4), BARN = spot(1090, 1140, 11, -0.4), SAWMILL = spot(575, 1240, 11, 0.6);
const TOWERS = [spot(905, 700, 4, 0.5), spot(560, 1010, 4, -1), spot(1020, 1650, 4, 2)];
const CABLES = [ // téléphériques : [nom, départ, arrivée, hauteur au milieu]
  ['Téléphérique du Couchant', [812, 612], [512, 748], 17], ['Téléphérique du Pic', [650, 1345], [448, 1398], 14], ['Téléphérique des Abysses', [1035, 1475], [1196, 1556], 14]
];

/* ---------- Courbes régulières ---------- */
function curve(way, step, closed = false) {
  const p = way.map(([a, b]) => [X(a), Z(b)]), n = p.length, at = k => closed ? p[(k + n) % n] : p[Math.min(n - 1, Math.max(0, k))], out = [];
  let rest = 0, before = null;
  for (let k = 0; k < (closed ? n : n - 1); k++) for (let e = 0; e < 40; e++) {
    const t = e / 40, [a, b, c, d] = [at(k - 1), at(k), at(k + 1), at(k + 2)];
    const q = [0, 1].map(i => 0.5 * (2 * b[i] + (c[i] - a[i]) * t + (2 * a[i] - 5 * b[i] + 4 * c[i] - d[i]) * t * t + (3 * b[i] - a[i] - 3 * c[i] + d[i]) * t ** 3));
    if (before) rest += Math.hypot(q[0] - before[0], q[1] - before[1]);
    if (!before || rest >= step) { out.push(q); rest = 0; }
    before = q;
  }
  if (!closed) out.push(at(n - 1));
  return out;
}
const near = (list, x, z) => { let best = 0, d = Infinity; list.forEach((p, k) => { const l = (p[0] - x) ** 2 + (p[1] - z) ** 2; if (l < d) { d = l; best = k; } }); return best; };
const blur = (v, r, passes, closed = false) => { for (let n = 0; n < passes; n++) v = v.map((_, k) => { let s = 0, c = 0; for (let e = k - r; e <= k + r; e++) { const i = closed ? (e + v.length) % v.length : e; if (i >= 0 && i < v.length) { s += v[i]; c++; } } return s / c; }); return v; };

/* ---------- Relief naturel ---------- */
const riverLine = curve(RIVER, 2), riverByRow = line([...RIVER].map(([a, b]) => [b, a]));
const riverLevel = z => -4 + (z - 23) * 0.014 + Math.sin(z * 0.045) * 0.12; // environ 10 m de dénivelé sur toute la vallée
function zones(x, z) {
  const px = PX(x) + (noise3(x * 0.03, 71, z * 0.03) - 0.5) * 26, py = PY(z), west = px < riverByRow(py);
  const side = (w, e) => (west ? w(py) - px : px - e(py)) * SCALE;
  return { west, forest: side(meadowW, meadowE), tall: side(tallW, tallE), relief: side(reliefW, reliefE), summit: side(summitW, summitE) };
}
function wild(x, z) {
  const py = PY(z), q = zones(x, z), river = X(riverByRow(py)), edge = X((q.west ? meadowW : meadowE)(py)), t = Math.min(1, Math.abs(x - river) / Math.max(20, Math.abs(edge - river)));
  const forest = Math.max(0, q.forest), relief = Math.max(0, q.relief), summit = Math.max(0, q.summit);
  let h = riverLevel(z) + 1.2 + 2.6 * smooth(t, 0.12, 1) + forest * 0.055 + smooth(forest, 15, 120) * 7;
  h += (noise3(x * 0.03, 3, z * 0.03) - 0.5) * (1.7 + smooth(forest, 5, 70) * 8) + (noise3(x * 0.085, 7, z * 0.085) - 0.5) * (0.5 + smooth(forest, 5, 50) * 2.4) + (noise3(x * 0.3, 9, z * 0.3) - 0.5) * 0.22;
  if (relief > 0) {
    const ridge = 1 - Math.abs(noise3(x * 0.016, 11, z * 0.016) * 2 - 1), rough = noise3(x * 0.055, 13, z * 0.055), k = smooth(relief, 0, 70);
    h += relief * 0.52 + k * (ridge * ridge * 34 + rough * 15 - 8) + smooth(relief, 0, 14) * (noise3(x * 0.16, 17, z * 0.16) - 0.4) * 5 - summit * 0.2;
  }
  return h;
}
const CELL = 1.6, GX = -458, GZ = -360, NX = 530, NZ = 730, heights = new Float32Array(NX * NZ);
for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) heights[j * NX + i] = wild(GX + i * CELL, GZ + j * CELL);
function bilinear(data, x, z) {
  const u = Math.min(NX - 1.001, Math.max(0, (x - GX) / CELL)), v = Math.min(NZ - 1.001, Math.max(0, (z - GZ) / CELL)), i = u | 0, j = v | 0, a = u - i, b = v - j, o = j * NX + i;
  return (data[o] * (1 - a) + data[o + 1] * a) * (1 - b) + (data[o + NX] * (1 - a) + data[o + NX + 1] * a) * b;
}
const heightAt = (x, z) => bilinear(heights, x, z);
// Modifie le sol autour d'un point : fn(hauteur, x, z) renvoie la nouvelle hauteur
function sculpt(x, z, r, fn) {
  for (let j = Math.max(0, Math.floor((z - r - GZ) / CELL)); j <= Math.min(NZ - 1, Math.ceil((z + r - GZ) / CELL)); j++) for (let i = Math.max(0, Math.floor((x - r - GX) / CELL)); i <= Math.min(NX - 1, Math.ceil((x + r - GX) / CELL)); i++) {
    const o = j * NX + i;
    heights[o] = fn(heights[o], GX + i * CELL, GZ + j * CELL);
  }
}

/* ---------- Terrassements : village, maisons, entrées des mines ---------- */
const rectDistance = (b, x, z) => Math.hypot(Math.max(0, Math.abs(x - b.x) - b.hx), Math.max(0, Math.abs(z - b.z) - b.hz));
const PLACE = { x: -7, z: 3, hx: 27, hz: 24 };
sculpt(PLACE.x, PLACE.z, 62, (h, x, z) => mix(0, h, smooth(rectDistance(PLACE, x, z), 0, 24)));
for (const b of [LODGE, STAFF]) sculpt(b.x, b.z, 20, (h, x, z) => h - (1 - smooth(rectDistance(b, x, z), -0.5, 1)) * 0.16);
const pad = (o, r) => { o.y = heightAt(o.x, o.z); sculpt(o.x, o.z, r + 9, (h, x, z) => mix(o.y, h, smooth(Math.hypot(x - o.x, z - o.z), r, r + 8))); };
for (const h of HOUSES) pad(h, 6.5);
for (const s of SHOPS) pad(s, 8);
for (const s of [MILL, CHAPEL, BARN, SAWMILL]) pad(s, 7.5);
for (const t of TOWERS) pad(t, 3);
// Chaque entrée est percée dans un éperon rocheux, devant une petite cour plate
const KNOLLS = [[13, 34, 80], [15, 30, 90], [12, 17, 46], [15, 40, 90], [14, 36, 90], [15, 36, 90], [17, 42, 90]]; // hauteur, demi-largeur, profondeur
FRAMES.forEach((f, i) => {
  const [K, W, D] = KNOLLS[i], [yx, yz] = toWorld(f, 0, 9);
  f.y = i === 0 ? 0 : heightAt(yx, yz);
  sculpt(f.x, f.z, D + 12, (h, x, z) => {
    const lx = Math.abs(localX(f, x, z)), lz = localZ(f, x, z), wobble = (noise3(x * 0.09, 31, z * 0.09) - 0.5) * smooth(lx, 9, 16);
    h = mix(f.y, h, smooth(Math.hypot(Math.max(0, lx - 7.5), Math.max(0, lz - 11, -lz - 5)), 0, 13));
    const rise = smooth(-lz + wobble * 5, -1.2, 4.6) * (1 - smooth(lx + wobble * 10, W * 0.4, W)) * (1 - smooth(-lz, D * 0.35, D));
    return Math.max(h, mix(h, f.y + K + (noise3(x * 0.11, 41, z * 0.11) - 0.45) * 7 * smooth(-lz, 3, 14), rise));
  });
});

for (const c of CABLES) for (const [px, py] of [c[1], c[2]]) pad({ x: X(px), z: Z(py) }, 7.5);

/* ---------- Cours d'eau : niveau, cascades, lit ---------- */
const waters = [{ half: 5.5, depth: 2.1, bank: 11, points: riverLine.map(([x, z]) => [x, riverLevel(z), z]) }], FALLS = [];
for (const s of STREAMS) {
  const p = curve(s.way, 1.5), end = p.length - 1, goal = riverLevel(p[end][1]);
  let y = blur(p.map(([x, z]) => heightAt(x, z) - 0.7), 4, 2);
  for (let k = 1; k <= end; k++) y[k] = Math.min(y[k], y[k - 1]);
  y = y.map((v, k) => Math.max(goal, Math.min(v, goal + (end - k) * 1.5 * 0.4)));
  for (const [px, py, reach] of s.falls) {
    const k = near(p, X(px), Z(py)), r = Math.round(reach / 1.5), a = Math.max(0, k - r), b = Math.min(end, k + r), top = mix(y[a], y[k], 0.55), bottom = mix(y[b], y[k], 0.35);
    for (let e = a; e <= b; e++) y[e] = e <= k ? Math.max(y[e], top) : Math.min(y[e], bottom);
    for (let e = 1; e <= end; e++) y[e] = Math.min(y[e], y[e - 1]);
    const c = p[Math.max(0, k - 2)], d = p[Math.min(end, k + 2)], l = Math.hypot(d[0] - c[0], d[1] - c[1]);
    if (y[k] - y[k + 1] > 1.5) FALLS.push({ x: (p[k][0] + p[k + 1][0]) / 2, z: (p[k][1] + p[k + 1][1]) / 2, top: y[k], bottom: y[k + 1], dx: (d[0] - c[0]) / l, dz: (d[1] - c[1]) / l, half: 2 });
  }
  waters.push({ half: 2, depth: 0.8, bank: 5, points: p.map(([x, z], k) => [x, y[k], z]) });
}
const field = value => new Float32Array(NX * NZ).fill(value), wet = field(60), wetLevel = field(-99), wetHalf = field(2);
// Distance et niveau du tracé le plus proche, case par case
function paint(points, r, extra, dist, level, more = null) {
  for (const [px, py, pz] of points) for (let j = Math.max(0, Math.floor((pz - r - GZ) / CELL)); j <= Math.min(NZ - 1, (pz + r - GZ) / CELL); j++) for (let i = Math.max(0, Math.floor((px - r - GX) / CELL)); i <= Math.min(NX - 1, (px + r - GX) / CELL); i++) {
    const o = j * NX + i, d = Math.hypot(GX + i * CELL - px, GZ + j * CELL - pz) - extra;
    if (d < dist[o]) { dist[o] = d; level[o] = py; if (more) more[o] = extra; }
  }
}
for (const w of waters) paint(w.points, w.half + 16, w.half, wet, wetLevel, wetHalf);
// Eau la plus proche : d = distance à la rive (négative dans l'eau), y = niveau
function waterNear(x, z) {
  const i = Math.round((x - GX) / CELL), j = Math.round((z - GZ) / CELL);
  if (i < 0 || j < 0 || i >= NX || j >= NZ) return null;
  const o = j * NX + i;
  return wet[o] > 16 ? null : { d: bilinear(wet, x, z), y: wetLevel[o], half: wetHalf[o] };
}

/* ---------- Routes et voie ferrée : pente douce, talus et ponts ---------- */
const BRIDGES = [], road = field(60), roadLevel = field(0);
function lay(way, half, step, kind, closed = false) {
  const p = curve(way, step, closed);
  let y = blur(p.map(([x, z]) => heightAt(x, z)), Math.round((kind === 'rail' ? 26 : 11) / step), 3, closed);
  const over = p.map(([x, z]) => { const w = waterNear(x, z); return w && w.d < 1.6 ? w.y + (w.half > 3 ? 2.3 : 1.7) : null; });
  // Le tablier monte progressivement jusqu'au-dessus de l'eau
  const reach = Math.round(24 / step), n = p.length;
  over.forEach((v, k) => { if (v !== null) for (let e = -reach; e <= reach; e++) { const i = closed ? (k + e + n) % n : k + e; if (i >= 0 && i < n) y[i] = Math.max(y[i], v - Math.max(0, Math.abs(e) * step - 3) * 0.12); } });
  // Raccords : même hauteur que la cour d'une mine, qu'une route déjà tracée ou que la voie ferrée
  const pins = [];
  if (!closed) {
    const [ex, ez] = p[n - 1], f = FRAMES.find(f => Math.hypot(f.x - ex, f.z - ez) < 14);
    if (f) p.forEach(([x, z], k) => { if (Math.hypot(Math.max(0, Math.abs(localX(f, x, z)) - 7.5), Math.max(0, localZ(f, x, z) - 11)) < 1) pins.push([k, f.y]); });
    for (const k of [0, n - 1]) for (const r of roads) { const q = r.points.reduce((m, o) => Math.hypot(o[0] - p[k][0], o[2] - p[k][1]) < Math.hypot(m[0] - p[k][0], m[2] - p[k][1]) ? o : m); if (Math.hypot(q[0] - p[k][0], q[2] - p[k][1]) < 3) { pins.push([k, q[1]]); break; } }
    p.forEach(([x, z], k) => { const q = rail.find(o => Math.hypot(o[0] - x, o[2] - z) < 1.6); if (q) pins.push([k, q[1]]); });
    for (const [k, v] of pins) for (let i = 0; i < n; i++) { const d = Math.max(0, Math.abs(i - k) * step - 1.5) * 0.2; y[i] = Math.min(v + d, Math.max(v - d, y[i])); }
    over.forEach((v, k) => { if (v !== null) y[k] = Math.max(y[k], v); });
  }
  const start = closed ? Math.max(0, over.findIndex(v => v === null)) : 0;
  let open = null;
  for (let e = 0; e <= n; e++) {
    const k = closed ? (start + e) % n : e;
    if (e < n && k < n && over[k] !== null) (open ??= []).push(k);
    else if (open) { const side = k => closed ? (k + n) % n : Math.min(n - 1, Math.max(0, k)), a = open[0], b = open[open.length - 1]; BRIDGES.push({ kind, half, points: [side(a - 2), side(a - 1), ...open, side(b + 1), side(b + 2)].map(i => [p[i][0], y[i], p[i][1]]) }); open = null; }
  }
  return p.map(([x, z], k) => [x, y[k], z]);
}
const roads = [], rail = lay(RAIL, 1.5, 1, 'rail', true);
for (const r of ROADS) roads.push({ half: r.half, points: lay(r.way, r.half, 2, 'road') });
for (const r of roads) paint(r.points, r.half + 7, r.half, road, roadLevel);
const railDist = field(60), railLevel = field(0);
paint(rail, 9, 1.7, railDist, railLevel);
for (let o = 0; o < heights.length; o++) {
  if (road[o] < 4) heights[o] = mix(roadLevel[o] - 0.05, heights[o], smooth(road[o], 0, 4));
  if (railDist[o] < 5) heights[o] = mix(railLevel[o] - 0.22, heights[o], smooth(railDist[o], 0.2, 5));
  if (wet[o] > 14) continue;
  const main = wetHalf[o] > 3, bank = main ? 11 : 5, deep = main ? 2.1 : 0.8;
  heights[o] = wet[o] < 0 ? wetLevel[o] - deep * Math.min(1, -wet[o] / (main ? 3 : 1.4)) - 0.08 : mix(Math.max(wetLevel[o] - 0.08, Math.min(heights[o], wetLevel[o] + 0.3)), heights[o], smooth(wet[o], 0, bank));
  // Culées : la berge remonte sous les extrémités des ponts, sans marche
  if (wet[o] > 0.8 && road[o] < 3) heights[o] = mix(heights[o], mix(roadLevel[o] - 0.05, heights[o], smooth(road[o], 0, 3)), smooth(wet[o], 0.8, 2.6));
  if (wet[o] > 0.8 && railDist[o] < 3) heights[o] = mix(heights[o], mix(railLevel[o] - 0.22, heights[o], smooth(railDist[o], 0.2, 3)), smooth(wet[o], 0.8, 2.6));
}
// Les routes ne doivent pas bosseler la cour des mines
FRAMES.forEach(f => sculpt(f.x, f.z, 26, (h, x, z) => { const lx = Math.abs(localX(f, x, z)), lz = localZ(f, x, z), w = waterNear(x, z); return lz < 0 || (w && w.d < 5) ? h : mix(f.y, h, smooth(Math.hypot(Math.max(0, lx - 7.5), Math.max(0, lz - 11)), 0, 5)); }));
// Quais de téléphérique bien plats, après tous les autres terrassements
for (const c of CABLES) for (const [px, py] of [c[1], c[2]]) { const o = { x: X(px), z: Z(py) }, y = heightAt(o.x, o.z); sculpt(o.x, o.z, 9, (h, x, z) => mix(y, h, Math.max(smooth(Math.hypot(x - o.x, z - o.z), 5, 8), 1 - smooth(bilinear(road, x, z), 0.3, 2.5)))); }
const pathAmount = (x, z) => 1 - smooth(bilinear(road, x, z) + (noise3(x * 0.35, 1, z * 0.35) - 0.5) * 1.1, -0.5, 1.1);
const railDistance = (x, z) => bilinear(railDist, x, z), roadDistance = (x, z) => bilinear(road, x, z);

const inBounds = (x, z, margin = 0) => Math.min(x - BOUNDS.x0, BOUNDS.x1 - x, z - BOUNDS.z0, BOUNDS.z1 - z) > margin;
for (const s of [...HOUSES, ...SHOPS]) s.y = heightAt(s.x, s.z);

/* ---------- Transports : leur place ne dépend que de l'heure du serveur, donc tout le monde les voit au même endroit ---------- */
const railLength = rail.reduce((s, p, k) => { const q = rail[(k + 1) % rail.length]; return s + Math.hypot(q[0] - p[0], q[2] - p[2]); }, 0);
const stops = STATIONS.map(([name, px, py]) => { const k = near(rail.map(p => [p[0], p[2]]), X(px), Z(py)); return { name, k, s: k / rail.length * railLength }; }).sort((a, b) => a.s - b.s);
const TRAIN = { speed: 11, wait: 9, count: 3, accel: 1.6 };
// Trajet entre deux gares : accélération, vitesse constante, freinage
const legs = stops.map((a, i) => { const b = stops[(i + 1) % stops.length], d = (b.s - a.s + railLength) % railLength, ramp = TRAIN.speed / TRAIN.accel; return { from: a, d, ramp, time: d / TRAIN.speed + ramp }; });
const TURN = legs.reduce((s, l) => s + l.time + TRAIN.wait, 0);
// n : numéro du train, t : heure du serveur en secondes. Renvoie { s, v, stop }
function trainAt(n, t) {
  let u = (((t + n * TURN / TRAIN.count) % TURN) + TURN) % TURN;
  for (const l of legs) {
    if (u < TRAIN.wait) return { s: l.from.s, v: 0, stop: l.from.name };
    u -= TRAIN.wait;
    if (u < l.time) {
      const a = TRAIN.accel, r = l.ramp, d = u < r ? a * u * u / 2 : u > l.time - r ? l.d - a * (l.time - u) ** 2 / 2 : TRAIN.speed * (u - r / 2);
      return { s: (l.from.s + d) % railLength, v: Math.min(TRAIN.speed, a * u, a * (l.time - u)), stop: null };
    }
    u -= l.time;
  }
  return { s: legs[0].from.s, v: 0, stop: legs[0].from.name };
}
function railPoint(s, out = {}) {
  const n = rail.length, u = ((s / railLength * n) % n + n) % n, k = Math.floor(u), t = u - k, a = rail[k], b = rail[(k + 1) % n], c = rail[(k + n - 2) % n], d = rail[(k + 3) % n];
  out.x = mix(a[0], b[0], t); out.y = mix(a[1], b[1], t); out.z = mix(a[2], b[2], t);
  out.a = Math.atan2(-(d[0] - c[0]), -(d[2] - c[2]));
  out.slope = Math.atan2(d[1] - c[1], Math.hypot(d[0] - c[0], d[2] - c[2]));
  return out;
}
const cables = CABLES.map(([name, a, b, rise]) => {
  const ends = [a, b].map(([px, py]) => { const x = X(px), z = Z(py); return [x, heightAt(x, z), z]; });
  return { name, ends, rise, length: Math.hypot(ends[1][0] - ends[0][0], ends[1][2] - ends[0][2]), a: Math.atan2(-(ends[1][0] - ends[0][0]), -(ends[1][2] - ends[0][2])) };
});
// Position du plancher d'une cabine (0 ou 1) d'un téléphérique
function cabinAt(c, n, t, out = {}) {
  const run = c.length / 6.5, turn = 2 * (run + 11), u = (((t + n * turn / 2) % turn) + turn) % turn, back = u > turn / 2, w = Math.min(1, Math.max(0, ((u % (turn / 2)) - 11) / run)), k = back ? 1 - smooth(w, 0, 1) : smooth(w, 0, 1), [p, q] = c.ends, side = n ? 2 : -2;
  out.x = mix(p[0], q[0], k) + Math.cos(c.a) * side; out.z = mix(p[2], q[2], k) - Math.sin(c.a) * side;
  out.y = mix(p[1], q[1], k) + 0.45 + c.rise * Math.sin(Math.PI * k) ** 0.8;
  out.moving = w > 0 && w < 1; out.end = back ? 0 : 1; out.k = k;
  return out;
}

// Quai de chaque gare, du côté le plus dégagé de la voie. a : direction du quai
for (const s of stops) {
  const p = railPoint(s.s), spot = side => [p.x + Math.cos(p.a) * side * 3.15, p.z - Math.sin(p.a) * side * 3.15], score = side => { const [x, z] = spot(side); return Math.min(4, waterNear(x, z)?.d ?? 4) * 3 - roadDistance(x, z); };
  s.side = score(1) >= score(-1) ? 1 : -1;
  const [x, z] = spot(s.side);
  s.platform = { x, y: p.y + 0.1, z, a: p.a + (s.side < 0 ? Math.PI : 0) };
}

export { MILL, CHAPEL, BARN, SAWMILL, TOWERS, BOUNDS, LODGE, STAFF, PLACE, HOUSES, SHOPS, FALLS, BRIDGES, KNOLLS, TRAIN, CELL, X, Z, waters, roads, rail, railLength, stops, cables, heightAt, zones, waterNear, riverLevel, pathAmount, railDistance, roadDistance, rectDistance, inBounds, trainAt, railPoint, cabinAt };
