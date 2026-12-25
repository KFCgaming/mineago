// MINEAGO : le fleuve, ses affluents et les cascades. L'eau suit exactement les tracés de shared/valley.js.
import * as THREE from 'three';
import { scene } from '../core/engine.js';
import { Q } from '../core/quality.js';
import { waters, FALLS } from '../../../shared/valley.js';
import { noise3 } from '../../../shared/noise.js';
import { MATERIALS } from './materials.js';
import { ripples, clock } from './water.js';

// uv.y avance dans le sens du courant ; rapid : écume là où la pente est forte
const river = new THREE.MeshStandardMaterial({ color: 0x3f7f86, roughness: 0.08, metalness: 0.05, transparent: true, opacity: 0.84, envMap: MATERIALS.crystal.material.envMap, envMapIntensity: 0.55, normalMap: ripples.normalMap, map: ripples.map });
river.onBeforeCompile = s => {
  s.uniforms.clock = clock;
  s.vertexShader = 'attribute float rapid; varying float vRapid; attribute float side; varying float vSide;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vRapid = rapid; vSide = side;');
  s.fragmentShader = 'uniform float clock; varying float vRapid; varying float vSide;\n' + s.fragmentShader.replace('#include <map_fragment>', `
      vec2 wA = vMapUv + vec2(sin(clock * 0.3) * 0.02, -clock * (0.10 + vRapid * 0.25)), wB = vMapUv * vec2(1.9, 1.5) + vec2(clock * 0.012, -clock * (0.16 + vRapid * 0.3));
      float rA = texture2D(map, wA).r, rB = texture2D(map, wB).r, edge = smoothstep(0.62, 1.0, abs(vSide) + (rA - 0.5) * 0.25);
      float foam = smoothstep(0.62, 0.92, rA * rB + vRapid * 0.62 + edge * 0.30);
      diffuseColor.rgb = mix(diffuseColor.rgb * (0.55 + rA * rB * 0.7), vec3(0.80, 0.88, 0.90), foam * 0.8);
      diffuseColor.a = mix(diffuseColor.a * (1.0 - edge * 0.45), 0.92, foam);`)
    .replace('#include <normal_fragment_maps>', `
      vec3 wN = texture2D(normalMap, wA).xyz + texture2D(normalMap, wB).xyz - 1.0;
      normal = normalize(normal + mat3(viewMatrix) * vec3(wN.x, 0.0, wN.y) * (0.35 + vRapid * 0.5));`);
};
const make = (data, material) => {
  const g = new THREE.BufferGeometry();
  for (const [name, [values, size]] of Object.entries(data)) if (name !== 'index') g.setAttribute(name, new THREE.Float32BufferAttribute(values, size));
  g.setIndex(data.index);
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, material);
  m.userData.noAO = true;
  m.renderOrder = 1;
  scene.add(m);
  return m;
};
// Un ruban par tronçon de 90 m, pour ne dessiner que ce qui se voit
for (const w of waters) {
  const p = w.points, wide = w.half + (w.half > 3 ? 1.1 : 0.7), LONG = Math.round(90 / (w.half > 3 ? 2 : 1.5)), across = w.half > 3 ? [-1, -0.55, 0, 0.55, 1] : [-1, 0, 1], total = [0];
  for (let k = 1; k < p.length; k++) total.push(total[k - 1] + Math.hypot(p[k][0] - p[k - 1][0], p[k][2] - p[k - 1][2]));
  for (let from = 0; from < p.length - 1; from += LONG) {
    const position = [], uv = [], rapid = [], side = [], index = [], to = Math.min(p.length - 1, from + LONG), C = across.length;
    for (let k = from; k <= to; k++) {
      const a = p[Math.max(0, k - 1)], b = p[Math.min(p.length - 1, k + 1)], l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1, nx = -(b[2] - a[2]) / l, nz = (b[0] - a[0]) / l;
      const drop = Math.max(...[-2, -1, 0, 1].map(e => { const u = p[k + e], v = p[k + e + 1]; return u && v ? Math.min(1.6, u[1] - v[1]) : 0; }));
      for (const s of across) { position.push(p[k][0] + nx * s * wide, p[k][1], p[k][2] + nz * s * wide); uv.push(s * wide / 4.5, total[k] / 6); rapid.push(Math.min(1, Math.max(0, drop - 0.06) * 1.3)); side.push(s); }
    }
    for (let k = from; k < to; k++) if (p[k][1] - p[k + 1][1] < 1.5) for (let c = 0; c < C - 1; c++) { const a = (k - from) * C + c, b = a + C; index.push(a, a + 1, b, a + 1, b + 1, b); }
    if (index.length) make({ position: [position, 3], uv: [uv, 2], rapid: [rapid, 1], side: [side, 1], index }, river);
  }
}

/* ---------- Cascades : deux nappes qui tombent, écume au pied et brume ---------- */
const fall = new THREE.MeshStandardMaterial({ color: 0xd4e8ec, roughness: 0.35, transparent: true, depthWrite: false, side: THREE.DoubleSide, map: ripples.map, emissive: 0x1b2a2e });
fall.onBeforeCompile = s => {
  s.uniforms.clock = clock;
  s.fragmentShader = 'uniform float clock;\n' + s.fragmentShader.replace('#include <map_fragment>', `
      float fA = texture2D(map, vec2(vMapUv.x * 1.7, vMapUv.y * 0.35 - clock * 0.55)).r, fB = texture2D(map, vec2(vMapUv.x * 4.1 + 0.3, vMapUv.y * 0.6 - clock * 0.9)).r, fE = abs(fract(vMapUv.x) - 0.5) * 2.0;
      float thick = smoothstep(0.28, 0.75, fA * 0.75 + fB * 0.55) ;
      diffuseColor.rgb = mix(vec3(0.24, 0.46, 0.50), vec3(0.92, 0.97, 0.98), thick);
      diffuseColor.a = (0.42 + 0.55 * thick) * (1.0 - smoothstep(0.72, 1.0, fE + (fB - 0.5) * 0.4));`);
};
const mist = [];
for (const f of FALLS) {
  const h = f.top - f.bottom, ROWS = Math.max(8, Math.round(h * 1.5)), reach = Math.min(3.2, 1.1 + h * 0.12), nx = -f.dz, nz = f.dx;
  for (const [shift, k] of [[0, 1], [0.35, 0.8]]) {
    const position = [], uv = [], index = [];
    for (let r = 0; r <= ROWS; r++) {
      const t = r / ROWS, along = -1.1 + (reach + 1.1) * Math.min(1, t * 2.2) ** 0.8 * (0.55 + 0.45 * t) + shift, y = f.top + 0.04 - (h + 0.1) * Math.max(0, (t - 0.1) / 0.9) ** 1.25, half = (f.half + 0.35 + t * 0.7) * k;
      for (let c = 0; c <= 6; c++) { const s = c / 3 - 1, wob = (noise3(c * 0.9 + f.x, t * 3, shift * 9) - 0.5) * 0.7 * t; position.push(f.x + f.dx * (along + wob) + nx * s * half, y, f.z + f.dz * (along + wob) + nz * s * half); uv.push(c / 6 * 0.999, t * h / 3); }
    }
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < 6; c++) { const a = r * 7 + c, b = a + 7; index.push(a, a + 1, b, a + 1, b + 1, b); }
    make({ position: [position, 3], uv: [uv, 2], index }, fall).renderOrder = 2;
  }
  for (let k = 0; k < Q.pick(6, 14, 22) + h; k++) mist.push({ x: f.x + f.dx * (reach + (Math.random() - 0.5) * 2.5) + nx * (Math.random() - 0.5) * 5, y: f.bottom + 0.2, z: f.z + f.dz * (reach + (Math.random() - 0.5) * 2.5) + nz * (Math.random() - 0.5) * 5, up: 1.5 + h * 0.28, t: Math.random(), dx: f.dx, dz: f.dz });
}
const c = document.createElement('canvas');
c.width = c.height = 64;
const g2 = c.getContext('2d'), r2 = g2.createRadialGradient(32, 32, 0, 32, 32, 32);
r2.addColorStop(0, 'rgba(255,255,255,.7)'); r2.addColorStop(1, 'rgba(255,255,255,0)');
g2.fillStyle = r2; g2.fillRect(0, 0, 64, 64);
const cloudPos = new Float32Array(mist.length * 3), cloudGeo = new THREE.BufferGeometry();
cloudGeo.setAttribute('position', new THREE.BufferAttribute(cloudPos, 3));
const cloud = new THREE.Points(cloudGeo, new THREE.PointsMaterial({ map: new THREE.CanvasTexture(c), size: 3.4, transparent: true, opacity: 0.2, depthWrite: false, color: 0xe6f0f4 }));
cloud.frustumCulled = false;
cloud.userData.noAO = true;
scene.add(cloud);
function updateRivers(dt, deep, day) {
  cloud.visible = deep < 0.6;
  if (!cloud.visible) return;
  cloud.material.color.setScalar(0.25 + day * 0.7);
  mist.forEach((m, i) => { m.t = (m.t + dt * 0.28) % 1; cloudPos[i * 3] = m.x + m.dx * m.t * 1.5; cloudPos[i * 3 + 1] = m.y + Math.sin(m.t * Math.PI * 0.6) * m.up; cloudPos[i * 3 + 2] = m.z + m.dz * m.t * 1.5; });
  cloudGeo.attributes.position.needsUpdate = true;
}

export { updateRivers };
