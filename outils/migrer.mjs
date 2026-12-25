// Script à usage unique : sépare le chalet du reste et adapte les outils de construction.
import { readFileSync, writeFileSync } from 'node:fs';
const read = p => readFileSync(p, 'utf8').replace(/\r\n/g, '\n');
const output = new Map();
function patch(path, changes) {
  let s = output.get(path) ?? read(path);
  for (const [a, b] of changes) {
    if (!s.includes(a)) throw new Error(`${path} : introuvable : ${a.slice(0, 80)}`);
    s = s.replace(a, () => b);
  }
  output.set(path, s);
}

// 1. Chalet
const decor = read('client/src/world/decor.js');
const from = decor.indexOf('/* ---------- Chalet'), to = decor.indexOf('  // Emplacements du lobby');
if (from < 0 || to < 0) throw new Error('Chalet introuvable');
const sign = decor.slice(decor.indexOf("  sign('MINEAGO'", to), decor.indexOf('/* ---------- Cour'));
output.set('client/src/world/lodge.js', `// MINEAGO : Le chalet du lobby, zone de sécurité.
import * as THREE from 'three';
import { addBoxCollider } from '../core/physics.js';
import { rand, bake, box, glow, pine, sign, eulerQ } from './builder.js';
import { lantern, icicles } from './props.js';

const LOG = 0x9a6a42, PLANK = 0xa87848, DARK = 0x5e4029, STONE = 0x7d8596;

${decor.slice(from, to).replace('function lodge() {\n', "function lodge() {\n  addBoxCollider(0, -0.47, 10, 9.3, 0.5, 8.3);\n  for (const s of [-1, 1]) icicles(s * 10.25, 4.65, 1.2, 18.8);\n")}${sign.trimEnd()}

export { lodge };
`);

// 2. Outils de construction : repères imbriqués, secteurs, lumière précalculée, bois arrondi
patch('client/src/world/builder.js', [
  ["import { V3, scene } from '../core/engine.js';", "import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';\nimport { V3, scene, UP } from '../core/engine.js';"],
  ['const rand = () =>', 'const setSeed = v => { seed = v; };\nconst rand = () =>'],
  ['function zoneData() {\n  if (!zones.has(zone)) zones.set(zone, { parts: {}, glows: [] });\n  return zones.get(zone);\n}',
`// L'extérieur est divisé en huit secteurs : ceux qui sont derrière le joueur ne sont pas dessinés
function zoneData(p) {
  const name = zone === 'out' ? 'out' + Math.floor((Math.atan2(p.z, p.x) / Math.PI + 1) * 3.999) : zone;
  if (!zones.has(name)) zones.set(name, { parts: {}, glows: [] });
  return zones.get(name);
}
// Repère courant : permet de poser un objet n'importe où, tourné de l'angle a
let frame = { x: 0, y: 0, z: 0, a: 0, q: new THREE.Quaternion() }, lightBake = null;
const P = (x, y, z) => new V3(x, y, z).applyQuaternion(frame.q).add(frame);
const Q = q => frame.q.clone().multiply(q);
function withFrame(x, y, z, a, fn) {
  const before = frame, p = P(x, y, z);
  frame = { x: p.x, y: p.y, z: p.z, a: before.a + a, q: new THREE.Quaternion().setFromAxisAngle(UP, before.a + a) };
  fn();
  frame = before;
}
function withLight(fn, body) { lightBake = fn; body(); lightBake = null; }
const collide = (x, y, z, hx, hy, hz, q = null) => { const p = P(x, y, z); return addBoxCollider(p.x, p.y, p.z, hx, hy, hz, frame.a || q ? Q(q || NOTURN) : null); };`],
  ['g.applyMatrix4(matrix.compose(new V3(x, y, z), q, ONE));', 'const spot = P(x, y, z);\n  g.applyMatrix4(matrix.compose(spot, Q(q), ONE));'],
  ['      c.toArray(colors, k * 3);', "      if (lightBake && mat !== 'light' && mat !== 'crystal') lightBake(pw, c);\n      c.toArray(colors, k * 3);"],
  ['(zoneData().parts[mat]', '(zoneData(spot).parts[mat]'],
  ['  bake(mat, new THREE.BoxGeometry(hx * 2, hy * 2, hz * 2, cut(hx), cut(hy), cut(hz)), color,', "  const small = Math.min(hx, hy, hz), round = (mat === 'wood' || mat === 'fur' || mat === 'metal') && small > 0.035;\n  bake(mat, round ? new RoundedBoxGeometry(hx * 2, hy * 2, hz * 2, 1, Math.min(0.045, small * 0.4)) : new THREE.BoxGeometry(hx * 2, hy * 2, hz * 2, cut(hx), cut(hy), cut(hz)), color,"],
  ['  if (solid) addBoxCollider(x, y, z, hx, hy, hz, q);', '  if (solid) collide(x, y, z, hx, hy, hz, q);'],
  ['  addSphereCollider(x, y, z, r);', '  const p = P(x, y, z);\n  addSphereCollider(p.x, p.y, p.z, r);'],
  ['  zoneData().glows.push([x, y, z, c.r, c.g, c.b]);', '  const p = P(x, y, z);\n  zoneData(p).glows.push([p.x, p.y, p.z, c.r, c.g, c.b]);'],
  ['if (solid) addBoxCollider(x, y + h * 0.4, z,', 'if (solid) collide(x, y + h * 0.4, z,'],
  ['new THREE.ConeGeometry(r, th, 18, 3, true)', 'new THREE.ConeGeometry(r, th, 14, 2, true)'],
  ['(Math.PI / 9))', '(Math.PI / 7))'],
  ['  m.position.set(x, y, z);\n  m.rotation.y = ry;\n  group.add(m);', '  m.position.copy(P(x, y, z));\n  m.rotation.y = frame.a + ry;\n  group.add(m);\n  return m;'],
  ["mesh.castShadow = mat !== 'light';", "mesh.castShadow = mat !== 'light' && !name.startsWith('cave');"],
  ['export { rand,', 'export { P, withFrame, withLight, collide, setSeed, rand,']
]);

// 3. Lumière, ciel et portée de vue de la grande vallée
patch('client/src/core/engine.js', [
  ['new THREE.Fog(skyOut.clone(), 28, 150)', 'new THREE.Fog(skyOut.clone(), 45, 330)'],
  ['0.05, 260)', '0.05, 420)'],
  ['sun.position.set(38, 34, 46)', 'sun.position.set(68, 61, 82)'],
  ['left: -62, right: 62, top: 42, bottom: -42, near: 1, far: 150', 'left: -78, right: 78, top: 56, bottom: -56, near: 1, far: 230']
]);
patch('client/src/world/sky.js', [
  ['uniforms: { sunDir:', 'uniforms: { time: { value: 0 }, sunDir:'],
  ['    uniform vec3 sunDir;', '    uniform vec3 sunDir; uniform float time;'],
  ['      vec3 cell =', `      float curtain = sin(d.x * 7.0 + sin(d.z * 9.0 + time * 0.12) * 1.4 + time * 0.07);
      float aurora = pow(max(curtain, 0.0), 5.0) * smoothstep(0.22, 0.4, h) * (1.0 - smoothstep(0.45, 0.8, h)) * (1.0 - smoothstep(-0.5, 0.2, dot(d, sunDir)));
      c += mix(vec3(0.1, 0.75, 0.45), vec3(0.45, 0.25, 0.8), smoothstep(0.3, 0.7, h)) * aurora * (0.35 + 0.15 * sin(d.x * 90.0 + time));
      vec3 cell =`],
  ['SphereGeometry(200, 32, 20)', 'SphereGeometry(380, 32, 20)'],
  ['0.02, 1, 300)', '0.02, 1, 500)']
]);

// 4. Vol du créateur
patch('client/src/player/pc.js', [
  ['  player.vel.y -= CONFIG.gravity * dt;', `  if (state.fly) {
    player.vel.copy(look).multiplyScalar(-z * 12).addScaledVector(RIGHT.clone().applyQuaternion(yawQ), x * 9);
    player.vel.y += (keys.has('Space') - keys.has('KeyC')) * 8;
  } else player.vel.y -= CONFIG.gravity * dt;`]
]);
patch('client/src/player/vr.js', [
  ['    player.vel.y -= CONFIG.gravity * dt;\n', `    if (state.fly) {
      const axes = player.hands[0].pad?.axes || [];
      player.vel.set(axes[2] || 0, 0, axes[3] || 0).multiplyScalar(9).applyQuaternion(player.headQ);
    } else player.vel.y -= CONFIG.gravity * dt;\n`]
]);
patch('client/src/player/player.js', [['mineBlend: 0,', 'mineBlend: 0, fly: false,']]);

// 5. Neige et objets
patch('client/src/world/snow.js', [
  ["import { inLodge } from './decor.js';", "import { heightAt, rectDistance, LODGE, STAFF } from './terrain.js';"],
  ['    if (pos[o + 1] < 0 || pos[o + 2] < -20 || inLodge(pos[o], pos[o + 1], pos[o + 2], 0.8)) pos[o + 1] = TOP;',
    `    const x = pos[o], z = pos[o + 2], base = Math.max(player.head.y - 5, heightAt(x, z)), indoors = rectDistance(LODGE, x, z) < 1.2 || rectDistance(STAFF, x, z) < 0.8;
    if (pos[o + 1] < base || indoors) pos[o + 1] = indoors ? base - 50 : base + TOP;`]
]);
const items = read('client/src/world/items.js'), a = items.indexOf('  // Quelques cristaux libres'), b = items.indexOf('  });\n', a) + 6;
if (a < 0 || b < 6) throw new Error('Cristaux libres introuvables');
output.set('client/src/world/items.js', (items.slice(0, a) + items.slice(b)).replace("import { MINES, mineX } from '../../../shared/mines.js';\n", '')
  .replace('export { items,', 'export { items, addItem,'));

// Rien n'est écrit si une étape a échoué
for (const [path, text] of output) writeFileSync(path, text);
console.log('Migration terminée :', output.size, 'fichiers');
