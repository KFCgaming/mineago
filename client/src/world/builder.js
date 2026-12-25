// MINEAGO : Outils de construction. Le décor est regroupé par zone et par matière pour limiter les appels de rendu.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { V3, scene, UP } from '../core/engine.js';
import { addBoxCollider, addSphereCollider, tagColliders } from '../core/physics.js';
import { Q as GFX } from '../core/quality.js';
import { MATERIALS, noise3, mix } from './materials.js';

let seed = 7;
const setSeed = v => { seed = v; };
const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const between = (a, b) => a + (b - a) * rand();

const zones = new Map();
let zone = 'out';
function inZone(name, fn) { const before = zone; zone = name; fn(); zone = before; }
// Décor visible seulement pendant un thème ('noel', 'halloween' ou 'snow' pour tout ce qui est enneigé)
const seasonal = [];
function themed(name, fn) {
  const before = zone, colliders = [];
  zone = name + '~' + zone;
  tagColliders(colliders);
  fn();
  tagColliders(null);
  zone = before;
  seasonal.push({ theme: name, colliders });
}
// L'extérieur est découpé en tuiles de 64 m : seules les plus proches sont dessinées
function zoneData(p) {
  const name = zone.startsWith('cave') ? `${zone}|${Math.floor(p.x / 42)},${Math.floor(p.z / 42)}` : zone.endsWith('out') ? `${zone}|${Math.floor(p.x / 64)},${Math.floor(p.z / 64)}` : zone;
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
const collide = (x, y, z, hx, hy, hz, q = null) => { const p = P(x, y, z); return addBoxCollider(p.x, p.y, p.z, hx, hy, hz, frame.a || q ? Q(q || NOTURN) : null); };

const matrix = new THREE.Matrix4(), ONE = new V3(1, 1, 1), NOTURN = new THREE.Quaternion();
const eulerQ = (x, y, z) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z));

/* Ajoute une forme au décor.
   warp : relief irrégulier en mètres ; snowcap : neige sur les faces tournées vers le ciel ;
   shade(couleur, position, positionLocale) : nuance personnalisée. */
function bake(mat, geometry, color, x, y, z, { q = NOTURN, warp = 0, freq = 0.8, snowcap = false, shade = null } = {}) {
  const info = MATERIALS[mat];
  let g = geometry.clone();
  g.deleteAttribute('uv');
  g.computeBoundingBox();
  const size = g.boundingBox.getSize(new V3()).toArray(), grain = size.indexOf(Math.max(...size));
  g.setAttribute('local', g.attributes.position.clone());
  const spot = P(x, y, z);
  g.applyMatrix4(matrix.compose(spot, Q(q), ONE));
  if (warp) {
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const a = p.getX(i) * freq, b = p.getY(i) * freq, c = p.getZ(i) * freq;
      p.setXYZ(i, p.getX(i) + (noise3(a, b, c) - 0.5) * 2 * warp, p.getY(i) + (noise3(a + 31, b, c) - 0.5) * 2 * warp,
        p.getZ(i) + (noise3(a, b + 57, c) - 0.5) * 2 * warp);
    }
    g.computeVertexNormals();
  }
  if (g.index) g = g.toNonIndexed();

  const pos = g.attributes.position.array, loc = g.attributes.local.array, nor = g.attributes.normal.array, n = pos.length / 3;
  const cap = new Float32Array(n), uv = new Float32Array(n * 2), colors = new Float32Array(n * 3), lit = lightBake && mat !== 'light' && mat !== 'crystal' ? new Float32Array(n * 3) : null, base = new THREE.Color(color), c = new THREE.Color();
  const from = info.local ? loc : pos, shift = info.local ? rand() * 7 : 0;
  const pw = new V3(), pl = new V3(), e1 = new V3(), e2 = new V3();
  for (let t = 0; t < n; t += 3) {
    const o = t * 3;
    e1.set(from[o + 3] - from[o], from[o + 4] - from[o + 1], from[o + 5] - from[o + 2]);
    e2.set(from[o + 6] - from[o], from[o + 7] - from[o + 1], from[o + 8] - from[o + 2]);
    const f = e1.cross(e2).toArray().map(Math.abs), axis = f.indexOf(Math.max(...f));
    let a = axis === 0 ? 2 : 0, b = axis === 1 ? 2 : 1;
    if (info.local && b === grain) [a, b] = [b, a];
    for (let k = t; k < t + 3; k++) {
      uv[k * 2] = from[k * 3 + a] / info.scale + shift;
      uv[k * 2 + 1] = from[k * 3 + b] / info.scale + shift;
      pw.fromArray(pos, k * 3); pl.fromArray(loc, k * 3);
      const tint = noise3(pw.x * 0.55 + 9, pw.y * 0.55, pw.z * 0.55);
      c.copy(base);
      if (mat !== 'light' && mat !== 'crystal') c.multiplyScalar(0.8 + tint * 0.4);
      if (snowcap) cap[k] = THREE.MathUtils.smoothstep(nor[k * 3 + 1] + (tint - 0.5) * 0.5, 0.45, 0.75);
      if (shade) cap[k] = shade(c, pw, pl) || cap[k];
      if (lit) lit.set(lightBake(pw), k * 3);
      c.toArray(colors, k * 3);
    }
  }
  g.deleteAttribute('local');
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  g.setAttribute('cap', new THREE.BufferAttribute(cap, 1));
  if (lit) g.setAttribute('lit', new THREE.BufferAttribute(lit, 3));
  (zoneData(spot).parts[mat] ??= []).push(g);
}

function box(mat, x, y, z, hx, hy, hz, color, { q = null, solid = true, ...options } = {}) {
  const cut = h => mat === 'rock' || mat === 'snow' ? Math.min(14, Math.max(1, Math.ceil(h * 2 / 0.9))) : 1;
  const small = Math.min(hx, hy, hz), round = (mat === 'wood' || mat === 'fur' || mat === 'metal') && small > 0.035;
  bake(mat, round ? new RoundedBoxGeometry(hx * 2, hy * 2, hz * 2, 1, Math.min(0.045, small * 0.4)) : new THREE.BoxGeometry(hx * 2, hy * 2, hz * 2, cut(hx), cut(hy), cut(hz)), color, x, y, z, { q: q || NOTURN, ...options });
  if (solid) collide(x, y, z, hx, hy, hz, q);
}
function rock(x, y, z, r, color, snowcap = false) {
  bake('rock', new THREE.SphereGeometry(r * 1.03, GFX.pick(16, 22, 28), GFX.pick(11, 15, 19)), color, x, y, z, { warp: r * 0.24, freq: 1.5 / r, snowcap });
  const p = P(x, y, z);
  addSphereCollider(p.x, p.y, p.z, r);
}
// Halo lumineux doux autour d'une source de lumière
function glow(x, y, z, color, strength = 1) {
  const c = new THREE.Color(color).multiplyScalar(strength);
  const p = P(x, y, z);
  zoneData(p).glows.push([p.x, p.y, p.z, c.r, c.g, c.b]);
}
function crystalCluster(x, y, z, color, size, count = 5) {
  const points = [[0, 0], [0.2, 0], [0.26, 0.72], [0, 1]].map(p => new THREE.Vector2(p[0], p[1]));
  for (let i = 0; i < count; i++) {
    const s = size * (i ? between(0.35, 0.8) : 1), g = new THREE.LatheGeometry(points, 6).toNonIndexed();
    g.scale(s, s, s);
    g.computeVertexNormals();
    const lean = i ? 0.75 : 0.18;
    bake('crystal', g, color, x + (i ? between(-0.25, 0.25) * size : 0), y - 0.05, z + (i ? between(-0.25, 0.25) * size : 0), {
      q: eulerQ(between(-lean, lean), rand() * 6, between(-lean, lean)),
      shade: (c, p, l) => { c.multiplyScalar(0.35 + 0.85 * l.y / s); }
    });
  }
  glow(x, y + size * 0.45, z, color, 0.42);
}
function pine(x, z, h, { solid = true, y = 0, lights = false } = {}) {
  bake('wood', new THREE.CylinderGeometry(h * 0.02, h * 0.05, h * 0.9, 9), 0x5d4030, x, y + h * 0.45, z);
  if (solid) collide(x, y + h * 0.4, z, h * 0.04, h * 0.4, h * 0.04);
  // La finesse change avec les graphismes, mais jamais la place des arbres : tous les joueurs ont la même forêt
  const tiers = lights ? 7 : GFX.pick(7, 9, 11), seg = GFX.pick(14, 20, 28), tooth = Math.PI * 2 / seg, keep = seed;
  for (let i = 0; i < tiers; i++) {
    const t = i / (tiers - 1), r = h * mix(0.27, 0.06, t), th = h * 0.21, g = new THREE.ConeGeometry(r, th, seg, 2, true), p = g.attributes.position;
    // Bord dentelé et branches qui retombent
    for (let k = 0; k < p.count; k++) {
      const d = Math.hypot(p.getX(k), p.getZ(k)) / r, a = Math.round(Math.atan2(p.getZ(k), p.getX(k)) / tooth);
      const s = 1 - (Math.abs(a) % 2) * 0.24 * d;
      p.setXYZ(k, p.getX(k) * s, p.getY(k) - d * d * th * 0.16 * (Math.abs(a) % 2 ? 0.3 : 1), p.getZ(k) * s);
    }
    g.computeVertexNormals();
    bake(lights ? 'fur' : 'needles', g, 0x2c5c48, x, y + h * mix(0.3, 0.92, t), z, {
      q: eulerQ(0, rand() * 6, 0),
      shade: (c, w, l) => {
        const d = Math.hypot(l.x, l.z) / r;
 c.multiplyScalar(0.45 + d * 0.75);
        return lights ? 0 : THREE.MathUtils.smoothstep(noise3(w.x * 2.2, w.y * 2.2, w.z * 2.2) + d * 0.3, 0.68, 0.92);
      }
    });
    if (lights) for (let k = 0; k < 9 - i; k++) {
      const a = k / (9 - i) * Math.PI * 2 + i, tint = [0xff4a3d, 0xffc53d, 0x4fd08a, 0x58a8ff][(k + i) % 4];
      const bx = x + Math.cos(a) * r * 0.86, by = y + h * mix(0.3, 0.92, t) - th * 0.52, bz = z + Math.sin(a) * r * 0.86;
      bake('light', new THREE.SphereGeometry(0.05, 8, 6), tint, bx, by, bz);
      if (k % 2 === 0) glow(bx, by, bz, tint, 0.2);
    }
  }
  seed = keep;
  for (let i = 0; i < 14; i++) rand();
}

const signs = [], SIGN = GFX.pick(448, 640, 768); // panneaux de la vallée, masqués de loin
function sign(text, x, y, z, w, h, { ry = 0, bg = '#2b2019', fg = '#ffc861', size = 100, lines = null, group = scene } = {}) {
  const c = document.createElement('canvas');
  c.width = SIGN; c.height = Math.round(SIGN * h / w);
  const g = c.getContext('2d'), k = SIGN / 1024;
  g.fillStyle = bg; g.fillRect(0, 0, c.width, c.height);
  for (let i = 0; i < 90; i++) {
    g.fillStyle = `rgba(${i % 2 ? '255,220,180' : '0,0,0'},${rand() * 0.07})`;
    g.fillRect(0, rand() * c.height, c.width, 1 + rand() * 4);
  }
  g.strokeStyle = fg; g.lineWidth = 9 * k; g.strokeRect(17 * k, 17 * k, c.width - 34 * k, c.height - 34 * k);
  g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `900 ${size * k}px "Trebuchet MS", sans-serif`;
  g.fillText(text, c.width / 2, lines ? size * k * 1.05 : c.height / 2);
  if (lines) {
    g.fillStyle = '#ffffff'; g.font = `700 ${46 * k}px "Trebuchet MS", sans-serif`;
    lines.forEach((l, i) => g.fillText(l, c.width / 2, (size * 2 + i * 64) * k));
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex }));
  m.position.copy(P(x, y, z));
  m.rotation.y = frame.a + ry;
  group.add(m);
  if (group === scene) signs.push(m);
  return m;
}

function glowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.35, 'rgba(255,255,255,.35)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

const halo = new THREE.PointsMaterial({ map: glowTexture(), size: 2.2, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
// Fusionne tout et renvoie un groupe par zone
function buildZones() {
  const groups = {};
  for (const [name, data] of zones) {
    const group = groups[name] = new THREE.Group(), theme = name.includes('~') ? name.split('~')[0] : null;
    if (theme) seasonal.push({ theme, mesh: group });
    for (const [mat, list] of Object.entries(data.parts)) {
      const mesh = new THREE.Mesh(mergeGeometries(list), MATERIALS[mat].material);
      mesh.castShadow = mat !== 'light' && (GFX.high || !name.startsWith('cave'));
      mesh.receiveShadow = mat !== 'light' && mat !== 'crystal';
      group.add(mesh);
      if (mat === 'snow' || mat === 'ice') seasonal.push({ theme: 'snow', mesh });
      list.forEach(g => g.dispose());
    }
    if (data.glows.length) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(data.glows.flatMap(v => v.slice(0, 3)), 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(data.glows.flatMap(v => v.slice(3)), 3));
      group.add(new THREE.Points(g, halo));
    }
  }
  zones.clear();
  return groups;
}

export { P, signs, seasonal, themed, withFrame, withLight, collide, setSeed, rand, between, inZone, bake, box, rock, glow, crystalCluster, pine, sign, buildZones, eulerQ, halo };
