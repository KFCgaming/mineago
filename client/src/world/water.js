// MINEAGO : eau et lave animées des mines, et repérage du joueur dans l'eau.
import * as THREE from 'three';
import { FRAMES, localX, localZ, toWorld } from '../../../shared/mines.js';
import { layouts, poolAt } from '../../../shared/caves.js';
import { waterNear } from '../../../shared/valley.js';
import { MATERIALS, tileTexture } from './materials.js';
import { placeOf } from './terrain.js';

// Vagues : deux couches de rides qui se croisent, la lampe s'y reflète
const ripples = tileTexture((u, v, fbm) => 0.5 + 0.28 * Math.sin((u * 6 + fbm(u, v, 4, 4, 3, 7) * 1.6) * Math.PI * 2) * Math.sin((v * 5 + fbm(u, v, 5, 5, 3, 19) * 1.6) * Math.PI * 2) + (fbm(u, v, 9, 9, 3, 31) - 0.5) * 0.5, 0.6, 5);
const crust = tileTexture((u, v, fbm) => { const a = Math.abs(fbm(u, v, 4, 4, 4, 5) - 0.5) * 7, b = Math.abs(fbm(u, v, 9, 9, 3, 15) - 0.5) * 4; return 1 - Math.min(1, Math.min(a, b + 0.35)); }, 0, 2);
const clock = { value: 0 };
const water = new THREE.MeshStandardMaterial({ color: 0x1c5a66, roughness: 0.06, metalness: 0.1, transparent: true, opacity: 0.8, envMap: MATERIALS.crystal.material.envMap, envMapIntensity: 0.12, normalMap: ripples.normalMap, map: ripples.map, side: THREE.DoubleSide });
water.onBeforeCompile = s => {
  s.uniforms.clock = clock;
  s.fragmentShader = 'uniform float clock;\n' + s.fragmentShader.replace('#include <map_fragment>', `
      vec2 wA = vMapUv + vec2(clock * 0.021, clock * 0.013), wB = vMapUv * 1.7 + vec2(-clock * 0.017, clock * 0.024);
      float foam = texture2D(map, wA).r * texture2D(map, wB).r;
      diffuseColor.rgb *= 0.55 + foam * 0.9;`)
    .replace('#include <normal_fragment_maps>', `
      vec3 wN = texture2D(normalMap, wA).xyz + texture2D(normalMap, wB).xyz - 1.0;
      normal = normalize(normal + mat3(viewMatrix) * vec3(wN.x, 0.0, wN.y) * 0.55);`);
};
const lava = new THREE.MeshBasicMaterial({ map: crust.map, side: THREE.DoubleSide });
lava.onBeforeCompile = s => {
  s.uniforms.clock = clock;
  s.fragmentShader = 'uniform float clock;\n' + s.fragmentShader.replace('#include <map_fragment>', `
      float hA = texture2D(map, vMapUv * 0.6 + vec2(clock * 0.006, clock * 0.004)).r, hB = texture2D(map, vMapUv * 0.9 + vec2(-clock * 0.005, clock * 0.007) + hA * 0.06).r;
      float heat = clamp(hA * 0.65 + hB * 0.6, 0.0, 1.0) * (0.92 + 0.08 * sin(clock * 1.3 + vMapUv.x * 5.0));
      diffuseColor.rgb = mix(vec3(0.10, 0.012, 0.004), mix(vec3(1.0, 0.16, 0.02), vec3(1.5, 0.95, 0.28), smoothstep(0.62, 1.0, heat)), smoothstep(0.12, 0.62, heat));`);
};
// Une seule surface par mine
function makePools(i) {
  const L = layouts[i];
  if (!L.pools.length) return null;
  const pos = [], uv = [], normal = [], index = [], SEG = 40;
  for (const q of L.pools) {
    const base = pos.length / 3;
    const add = (x, z) => { const [wx, wz] = toWorld(FRAMES[i], x, z); pos.push(wx, q.y + FRAMES[i].y, wz); uv.push(wx / 5, wz / 5); normal.push(0, 1, 0); };
    add(q.x, q.z);
    for (let k = 0; k <= SEG; k++) add(q.x + Math.cos(k / SEG * Math.PI * 2) * (q.r + 1.7), q.z + Math.sin(k / SEG * Math.PI * 2) * (q.r + 1.7));
    for (let k = 0; k < SEG; k++) index.push(base, base + k + 2, base + k + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  const mesh = new THREE.Mesh(g, L.lava ? lava : water);
  mesh.renderOrder = 1;
  mesh.userData.noAO = !L.lava;
  return mesh;
}
// Renvoie la nappe { y, lava } sous laquelle se trouve un point (over : marge au-dessus), ou null
function waterAt(p, over = 0) {
  const i = placeOf(p);
  if (i === -2) { const w = waterNear(p.x, p.z); return w && w.half > 3 && w.d < -0.4 && p.y < w.y + over ? { y: w.y, lava: false, river: true } : null; }
  if (i < 0) return null;
  const q = poolAt(i, localX(FRAMES[i], p.x, p.z), localZ(FRAMES[i], p.x, p.z), 1.2);
  return q && p.y < q.y + FRAMES[i].y + over ? { y: q.y + FRAMES[i].y, lava: q.lava } : null;
}
const updateWater = dt => { clock.value += dt; };

export { ripples, clock, makePools, waterAt, updateWater };
