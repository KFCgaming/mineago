// MINEAGO : la forêt. Des milliers d'arbres instanciés, détaillés de près et très simples au loin.
// Les places viennent d'un calcul fixe : tous les joueurs ont les mêmes arbres, quels que soient leurs graphismes.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { V3, UP, scene, camera, renderer } from '../core/engine.js';
import { Q } from '../core/quality.js';
import { addBoxCollider } from '../core/physics.js';
import { noise3 } from '../../../shared/noise.js';
import { SPRUCE, BIRCH, TREES } from '../../../shared/trees.js';
import { Matte, rough, furTex, season, wind } from './materials.js';

/* ---------- Formes : hauteur 1 m, agrandies ensuite ---------- */
let n = 77;
const rand = () => (n = (n * 16807) % 2147483647) / 2147483647, between = (a, b) => a + (b - a) * rand();
// leaf : 1 pour le feuillage, qui suit la saison ; le bas et l'intérieur sont plus sombres
function part(g, color, leaf, shade = () => 1) {
  g = g.index ? g.toNonIndexed() : g;
  g.computeVertexNormals();
  const p = g.attributes.position, k = p.count, colors = new Float32Array(k * 3), leaves = new Float32Array(k).fill(leaf), cap = new Float32Array(k), uv = new Float32Array(k * 2), c = new THREE.Color();
  for (let i = 0; i < k; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    c.set(color).multiplyScalar(shade(x, y, z)).toArray(colors, i * 3);
    uv[i * 2] = Math.atan2(z, x) * 2.2; uv[i * 2 + 1] = y * 9;
    if (leaf) cap[i] = THREE.MathUtils.smoothstep(noise3(x * 19, y * 19, z * 19) + Math.max(0, g.attributes.normal.getY(i)) * 0.5, 0.6, 0.9);
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  g.setAttribute('leaf', new THREE.BufferAttribute(leaves, 1));
  g.setAttribute('cap', new THREE.BufferAttribute(cap, 1));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}
function trunk(r0, r1, h, seg, color, birch = false) {
  const g = new THREE.CylinderGeometry(r1, r0, h, seg, birch ? 9 : 2, true);
  g.translate(0, h / 2, 0);
  return part(g, color, 0, birch ? (x, y) => (Math.floor(y * 22 + x * 30) % 3 ? 1 : 0.25) : undefined);
}
function spruce(level) {
  const tiers = [Q.pick(8, 11, 14), 5, 2][level], seg = [Q.pick(12, 18, 24), 8, 5][level], list = [trunk(0.024, 0.006, 0.95, [8, 5, 3][level], 0x54402f)];
  for (let i = 0; i < tiers; i++) {
    const t = i / Math.max(1, tiers - 1), r = level === 2 ? [0.2, 0.13][i] : THREE.MathUtils.lerp(0.2, 0.035, t ** 0.9), h = level === 2 ? 0.52 : 0.62 / tiers + 0.13, y = level === 2 ? [0.42, 0.75][i] : 0.2 + t * 0.74, g = new THREE.ConeGeometry(r, h, seg, level ? 1 : 3, true), p = g.attributes.position;
    if (level < 2) for (let k = 0; k < p.count; k++) { // branches dentelées qui retombent
      const d = Math.hypot(p.getX(k), p.getZ(k)) / r, a = Math.round(Math.atan2(p.getZ(k), p.getX(k)) / (Math.PI * 2) * seg), tooth = Math.abs(a) % 2, s = 1 - tooth * 0.3 * d;
      p.setXYZ(k, p.getX(k) * s, p.getY(k) - d * d * h * (tooth ? 0.05 : 0.24), p.getZ(k) * s);
    }
    g.rotateY(rand() * 6);
    g.rotateZ(between(-0.03, 0.03));
    g.translate(0, y, 0);
    list.push(part(g, 0x2b4f33, 1, (x, yy, z) => 0.42 + Math.hypot(x, z) / r * 0.75));
  }
  return mergeGeometries(list);
}
function broadleaf(level, birch) {
  const list = [trunk(birch ? 0.017 : 0.032, birch ? 0.008 : 0.016, 0.7, [9, 6, 3][level], birch ? 0xd9d5c8 : 0x5c4a38, birch && !level)], blobs = [Q.pick(9, 15, 22), 5, 1][level];
  if (!level) for (let i = 0; i < 6; i++) { // branches maîtresses
    const g = new THREE.CylinderGeometry(0.004, 0.011, 0.34, 5, 1, true);
    g.translate(0, 0.17, 0); g.rotateZ(between(0.5, 1)); g.rotateY(i * 1.05 + rand()); g.translate(0, between(0.32, 0.5), 0);
    list.push(part(g, birch ? 0xb9b4a6 : 0x5c4a38, 0));
  }
  for (let i = 0; i < blobs; i++) {
    const t = i / Math.max(1, blobs - 1), a = i * 2.4, wide = birch ? 0.12 : 0.21, r = level === 2 ? (birch ? 0.2 : 0.3) : between(0.75, 1.15) * (birch ? 0.1 : 0.145) * [Q.pick(1.12, 1, 0.92), 1.45, 1][level], d = level === 2 ? 0 : wide * Math.sin(Math.PI * (0.15 + t * 0.8)), y = level === 2 ? 0.67 : 0.42 + t * (birch ? 0.5 : 0.42);
    const g = new THREE.IcosahedronGeometry(r, [Q.pick(1, 2, 2), 1, 0][level]), p = g.attributes.position;
    for (let k = 0; k < p.count; k++) { const x = p.getX(k), yy = p.getY(k), z = p.getZ(k), s = level === 2 ? 1 : 0.72 + noise3(x * 26 + i * 7, yy * 26, z * 26) * 0.56; p.setXYZ(k, x * s, yy * s * (birch ? 1.25 : level === 2 ? 1 : 0.82), z * s); }
    g.translate(Math.cos(a) * d, y, Math.sin(a) * d);
    list.push(part(g, birch ? 0x7f9a3c : i % 3 ? 0x4f7a31 : 0x5f8636, 1, (x, yy) => 0.5 + THREE.MathUtils.clamp((yy - 0.36) * 1.25, 0, 0.75)));
  }
  return mergeGeometries(list);
}
const material = new Matte({ vertexColors: true, map: furTex.map, normalMap: Q.high ? furTex.normalMap : null, side: THREE.DoubleSide, ...rough(0.9) });
material.onBeforeCompile = s => {
  Object.assign(s.uniforms, { wind, seasonSnow: season.snow, seasonTint: season.tint });
  s.vertexShader = 'uniform float wind; attribute float leaf; attribute float cap; varying float vLeaf; varying float vCap;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
    vLeaf = leaf; vCap = cap;
    #ifdef USE_INSTANCING
      float phase = instanceMatrix[3].x * 0.13 + instanceMatrix[3].z * 0.11, gust = 0.5 + 0.5 * sin(wind * 0.43 + phase * 0.6);
      transformed.x += (sin(wind * 1.3 + phase) * 0.008 + 0.006) * gust * position.y * position.y;
      transformed += leaf * vec3(sin(wind * 2.7 + position.y * 31.0 + phase), sin(wind * 3.1 + position.x * 40.0), cos(wind * 2.3 + position.z * 37.0)) * 0.0016 * gust;
    #endif`);
  s.fragmentShader = 'uniform float seasonSnow; uniform vec3 seasonTint; varying float vLeaf; varying float vCap;\n' + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
    diffuseColor.rgb *= mix(vec3(1.0), seasonTint, vLeaf) * 1.25;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.90, 0.98), vCap * seasonSnow);`)
    // Les feuilles laissent passer la lumière : leur dos n'est pas noir
    .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n if (vLeaf > 0.5) normal = normalize(normal + mat3(viewMatrix) * vec3(0.0, 0.7, 0.0));');
};

/* ---------- Arbres de la vallée ---------- */
const q4 = new THREE.Quaternion(), p3 = new V3(), s3 = new V3(), m4 = new THREE.Matrix4();
const trees = TREES.map(({ x, y, z, kind, h, fat, r, inside, trunk: t }) => {
  if (inside) addBoxCollider(x, y + h * 0.3, z, t, h * 0.3, t);
  return { x, y, z, kind, h, tint: new THREE.Color(0.78 + r[1] * 0.45, 0.85 + r[3] * 0.3, 0.8 + r[2] * 0.2), matrix: m4.compose(p3.set(x, y, z), q4.setFromAxisAngle(UP, r[2] * 40), s3.set(h * fat, h, h * fat)).clone() };
});
/* ---------- Affichage : trois finesses autour du joueur ---------- */
const LIMITS = [Q.pick(22, 38, 55), Q.pick(70, 115, 155), Q.pick(330, 520, 700)], meshes = [];
const CAPS = [Q.pick(140, 320, 560), Q.pick(900, 2200, 3800), trees.length];
for (let kind = 0; kind < 3; kind++) meshes.push([0, 1, 2].map(level => {
  n = 77 + kind * 31 + level * 7;
  const g = kind === SPRUCE ? spruce(level) : broadleaf(level, kind === BIRCH), mesh = new THREE.InstancedMesh(g, material, CAPS[level]);
  mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(CAPS[level] * 3), 3);
  mesh.frustumCulled = false;
  mesh.castShadow = level < 2;
  mesh.receiveShadow = level < 2 && Q.high;
  mesh.count = 0;
  scene.add(mesh);
  return mesh;
}));
const at = new V3(1e6, 0, 0), ahead = new V3(), looked = new V3(), AROUND = 95; // plus près, tout est gardé : les ombres en ont besoin
// Ce qui est dans le dos du joueur n'est pas envoyé à la carte graphique (marge de 17° au-delà de l'écran)
function updateForest(p, deep) {
  const hide = deep > 0.9;
  for (const list of meshes) for (const m of list) m.visible = !hide;
  if (hide) return false;
  camera.getWorldDirection(ahead);
  const steep = Math.abs(ahead.y) > 0.55, l = Math.hypot(ahead.x, ahead.z) || 1;
  if (steep) ahead.set(0, 0, 0); else ahead.set(ahead.x / l, 0, ahead.z / l);
  const moved = Math.hypot(p.x - at.x, p.z - at.z) > 7;
  if (!moved && looked.distanceToSquared(ahead) < 0.045) return false; // environ 12°
  if (moved) at.copy(p);
  looked.copy(ahead);
  const half = renderer.xr.isPresenting ? 0.96 : Math.atan(Math.tan(camera.fov * Math.PI / 360) * camera.aspect), limit = steep ? -2 : Math.cos(Math.min(3.1, half + 0.3 + Math.asin(Math.abs(ahead.y) || 0)));
  const count = meshes.map(() => [0, 0, 0]);
  for (const t of trees) {
    const dx = t.x - at.x, dz = t.z - at.z, d = Math.hypot(dx, dz);
    if (d > LIMITS[2] || d > AROUND && dx * ahead.x + dz * ahead.z < limit * d) continue;
    let level = d < LIMITS[0] ? 0 : d < LIMITS[1] ? 1 : 2;
    while (level < 2 && count[t.kind][level] >= CAPS[level]) level++;
    const m = meshes[t.kind][level], k = count[t.kind][level]++;
    t.matrix.toArray(m.instanceMatrix.array, k * 16);
    t.tint.toArray(m.instanceColor.array, k * 3);
  }
  meshes.forEach((list, kind) => list.forEach((m, level) => {
    m.count = count[kind][level];
    for (const a of [m.instanceMatrix, m.instanceColor]) { a.clearUpdateRanges(); a.addUpdateRange(0, m.count * a.itemSize); a.needsUpdate = true; }
  }));
  return moved; // les ombres sont à refaire
}

export { trees, updateForest };
