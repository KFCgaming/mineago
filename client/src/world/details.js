// MINEAGO : petits détails vivants de la vallée : herbe, fleurs, cailloux, corbeaux, empreintes, souffle dans le froid.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { V3, UP, scene } from '../core/engine.js';
import { Q } from '../core/quality.js';
import { zones, waterNear, railDistance, roadDistance, HOUSES, SHOPS } from '../../../shared/valley.js';
import { hash } from '../../../shared/noise.js';
import { player, state } from '../player/player.js';
import { MATERIALS, noise3, wind, season } from './materials.js';
import { heightAt, rectDistance, placeOf, airAt, LODGE, STAFF } from './terrain.js';
import { FIRE } from './spots.js';
import { addFlame } from './flames.js';
import { burst } from './effects.js';

const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), q5 = new THREE.Quaternion(), p4 = new V3(), s4 = new V3(), normal = new V3(), col = new THREE.Color(), NONE = new THREE.Matrix4().makeScale(0, 0, 0);
const slopeAt = (x, z) => normal.set(heightAt(x - 0.5, z) - heightAt(x + 0.5, z), 1, heightAt(x, z - 0.5) - heightAt(x, z + 0.5)).normalize();
const floors = [...HOUSES.map(h => [h.x, h.z, 3.4]), ...SHOPS.map(s => [s.x, s.z, 4.2])];
const free = (x, z) => rectDistance(LODGE, x, z) > 0.4 && rectDistance(STAFF, x, z) > 0.2 && !floors.some(f => Math.abs(f[0] - x) < f[2] && Math.abs(f[1] - z) < f[2]) && (waterNear(x, z)?.d ?? 9) > 0.35 && railDistance(x, z) > 0.4;

/* ---------- Tapis qui accompagne le joueur : seules les cases qui apparaissent sont recalculées ---------- */
const carpets = [];
function carpet(geometry, material, count, step, seed, place) {
  const mesh = new THREE.InstancedMesh(geometry, material, count * count), cells = new Int32Array(count * count * 2).fill(1e6);
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  for (let k = 0; k < count * count; k++) { mesh.setMatrixAt(k, NONE); mesh.setColorAt(k, col.set(0xffffff)); }
  scene.add(mesh);
  carpets.push({ mesh, count, step, seed, place, cells, i: 1e6, j: 1e6 });
}
function layCarpet(c) {
  const ci = Math.round(player.head.x / c.step), cj = Math.round(player.head.z / c.step), half = c.count >> 1;
  if (ci === c.i && cj === c.j) return;
  c.i = ci; c.j = cj;
  let work = 0;
  for (let j = cj - half; j < cj - half + c.count; j++) for (let i = ci - half; i < ci - half + c.count; i++) {
    const k = ((j % c.count) + c.count) % c.count * c.count + ((i % c.count) + c.count) % c.count;
    if (c.cells[k * 2] === i && c.cells[k * 2 + 1] === j) continue;
    if (work++ > 2600) { c.i = 1e6; break; } // le reste à l'image suivante
    c.cells[k * 2] = i; c.cells[k * 2 + 1] = j;
    const r = n => hash(i, j, c.seed + n), x = (i + r(1) - 0.5) * c.step, z = (j + r(2) - 0.5) * c.step;
    c.mesh.setMatrixAt(k, c.place(x, z, r) ? m4 : NONE);
    c.mesh.setColorAt(k, col);
  }
  c.mesh.instanceMatrix.needsUpdate = c.mesh.instanceColor.needsUpdate = true;
}
// Herbe et fleurs : elles plient avec le vent, rapetissent au loin et s'effacent sous la neige
function plant(reach, snowy) {
  const m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, vertexColors: true });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { wind, seasonSnow: season.snow, seasonTint: season.tint });
    s.vertexShader = 'uniform float wind, seasonSnow;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vec3 spot = instanceMatrix[3].xyz; float gust = sin(wind * 1.9 + spot.x * 0.5 + spot.z * 0.35) + 0.4 * sin(wind * 4.3 + spot.x * 1.7);
      transformed *= (1.0 - smoothstep(${(reach * 0.72).toFixed(1)}, ${reach.toFixed(1)}, distance(spot.xz, cameraPosition.xz))) * mix(1.0, ${snowy.toFixed(2)}, seasonSnow);
      transformed.x += position.y * position.y * (0.10 + 0.17 * gust);`);
    s.fragmentShader = 'uniform float seasonSnow; uniform vec3 seasonTint;\n' + s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb = mix(diffuseColor.rgb * mix(vec3(1.0), seasonTint, 0.8), vec3(0.42, 0.36, 0.22), seasonSnow);')
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal = normalize(mat3(viewMatrix) * vec3(0.0, 1.0, 0.0));');
  };
  m.customProgramCacheKey = () => 'herbe' + reach + snowy;
  return m;
}
let n = 4242;
const rand = () => (n = (n * 16807) % 2147483647) / 2147483647, between = (a, b) => a + (b - a) * rand();
function tuft(count, wide, tall) {
  const blades = [];
  for (let i = 0; i < count; i++) {
    const h = between(0.55, 1) * tall, g = new THREE.BufferGeometry(), a = rand() * 6.3, lean = between(0.12, 0.5), dx = Math.cos(a), dz = Math.sin(a), ox = between(-0.1, 0.1), oz = between(-0.1, 0.1), w = wide;
    const at = t => [ox + dx * lean * t * t * h, t * h, oz + dz * lean * t * t * h], [b, c, d] = [at(0), at(0.55), at(1)];
    g.setAttribute('position', new THREE.Float32BufferAttribute([b[0] - dz * w, b[1], b[2] + dx * w, b[0] + dz * w, b[1], b[2] - dx * w, c[0] - dz * w * 0.7, c[1], c[2] + dx * w * 0.7, c[0] + dz * w * 0.7, c[1], c[2] - dx * w * 0.7, ...d], 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(Array(5).fill([0, 1, 0]).flat(), 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute([0.42, 0.42, 0.75, 0.75, 1.15].flatMap(v => [v, v, v]), 3));
    g.setIndex([0, 1, 2, 1, 3, 2, 2, 3, 4]);
    blades.push(g);
  }
  return blades;
}
const G = Q.pick(34, 86, 124), GS = Q.pick(0.62, 0.48, 0.4);
carpet(mergeGeometries(tuft(Q.pick(5, 7, 7), Q.pick(0.022, 0.017, 0.015), 1)), plant(G * GS / 2, 0.45), G, GS, 5, (x, z, r) => {
  const road = roadDistance(x, z), q = zones(x, z), patch = noise3(x * 0.12, 61, z * 0.12), forest = q.forest > 0;
  if (road < 0.1 + r(3) * 0.9 || (forest ? r(4) > (q.tall > 0 ? 0.24 : 0.5) : r(4) > 0.5 + patch * 0.8) || !free(x, z)) return false;
  const h = (0.16 + patch * 0.32 + r(5) * 0.12) * (forest ? 1.05 : 1) * Math.min(1, 0.45 + road * 0.25), y = heightAt(x, z);
  if (y > 62) return false;
  m4.compose(p4.set(x, y - 0.03, z), q4.setFromAxisAngle(UP, r(6) * 6.3), s4.set(Math.max(0.55, h * 1.7), h, Math.max(0.55, h * 1.7)));
  if (forest) col.setRGB(0.13 + r(7) * 0.07, 0.19 + r(8) * 0.08, 0.06); else col.setRGB(0.22 + r(7) * 0.13 + patch * 0.08, 0.34 + r(8) * 0.1, 0.075);
  return true;
});
// Fleurs des prés
const petals = [...tuft(2, 0.008, 0.8)];
for (let k = 0; k < 6; k++) { const g = new THREE.CircleGeometry(0.05, 5), a = k / 6 * 6.283; g.scale(1, 0.62, 1); g.rotateX(-Math.PI / 2 + 0.3); g.translate(0.045, 0, 0); g.rotateY(a); g.translate(0, 0.86, 0); g.deleteAttribute('uv'); g.setAttribute('color', new THREE.Float32BufferAttribute(Array(g.attributes.position.count * 3).fill(3), 3)); petals.push(g); }
const F = Q.pick(18, 44, 60), FS = Q.pick(1.1, 0.9, 0.8);
carpet(mergeGeometries(petals), plant(F * FS / 2, 0), F, FS, 45, (x, z, r) => {
  const patch = noise3(x * 0.07, 161, z * 0.07);
  if (patch < 0.52 || r(3) > 0.75 || roadDistance(x, z) < 0.8 || zones(x, z).forest > 3 || !free(x, z)) return false;
  m4.compose(p4.set(x, heightAt(x, z) - 0.02, z), q4.setFromAxisAngle(UP, r(6) * 6.3), s4.setScalar(0.3 + r(5) * 0.22));
  const kind = Math.floor(noise3(x * 0.05, 181, z * 0.05) * 9 + r(7) * 1.4) % 5;
  col.setRGB(...[[0.3, 0.28, 0.27], [0.32, 0.23, 0.03], [0.13, 0.1, 0.32], [0.33, 0.05, 0.04], [0.3, 0.12, 0.22]][kind]);
  return true;
});
/* ---------- Cailloux : chemins, berges et ballast ---------- */
const pebble = new THREE.IcosahedronGeometry(1, 1);
{
  const p = pebble.attributes.position, white = [];
  for (let i = 0; i < p.count; i++) { const k = 0.75 + noise3(p.getX(i) * 1.7 + 9, p.getY(i) * 1.7 + 9, p.getZ(i) * 1.7 + 9) * 0.5; p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.7, p.getZ(i) * k); white.push(1, 1, 1); }
  pebble.setAttribute('color', new THREE.Float32BufferAttribute(white, 3));
  pebble.computeVertexNormals();
  const P = Q.pick(22, 50, 72), PS = Q.pick(0.8, 0.62, 0.55);
  const chip = new THREE.IcosahedronGeometry(1, 0); chip.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(chip.attributes.position.count * 3).fill(1), 3));
  { const q = chip.attributes.position; for (let i = 0; i < q.count; i++) q.setY(i, q.getY(i) * 0.7); chip.computeVertexNormals(); }
  carpet(chip, MATERIALS.rock.material, P, PS, 85, (x, z, r) => {
    const road = roadDistance(x, z), w = waterNear(x, z), shore = w && w.d < 1.8 && w.d > -1.6, rail = railDistance(x, z);
    if (!(rail < 1.1 && r(3) < 0.95 || shore && r(3) < 0.8 || road > -0.8 && road < 1.1 && r(3) < 0.5 || r(3) < 0.03) || rectDistance(LODGE, x, z) < 0.5 || rectDistance(STAFF, x, z) < 0.3 || floors.some(f => Math.abs(f[0] - x) < f[2] && Math.abs(f[1] - z) < f[2])) return false;
    const s = (0.025 + r(5) ** 3 * 0.12) * (shore ? 1.9 : rail < 1.1 ? 1.5 : 1), k = 0.26 + r(7) * 0.32;
    m4.compose(p4.set(x, heightAt(x, z) + s * 0.12, z), q4.setFromAxisAngle(UP, r(6) * 6.3), s4.setScalar(s));
    col.setRGB(k, k * 0.98, k * 0.95);
    return true;
  });
}
/* ---------- Feux ---------- */
addFlame(FIRE.x, FIRE.y + 0.12, FIRE.z, 1.25);
addFlame(FIRE.x + 0.16, FIRE.y + 0.1, FIRE.z - 0.1, 0.8);
addFlame(0, 0.2, 16.93, 1.05);
addFlame(-0.3, 0.2, 16.98, 0.7);
addFlame(0.32, 0.2, 16.98, 0.75);

/* ---------- Corbeaux et chauves-souris : ailes battues par la carte graphique ---------- */
function flock(count, color, size, beat) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([
    0, 0, -0.5, 0.09, 0, 0, -0.09, 0, 0, 0.09, 0, 0, 0, 0, 0.45, -0.09, 0, 0, // corps
    0.05, 0, -0.18, 0.62, 0, -0.1, 0.05, 0, 0.2, 0.62, 0, -0.1, 1.1, 0, 0.16, 0.05, 0, 0.2,
    -0.05, 0, -0.18, -0.05, 0, 0.2, -0.62, 0, -0.1, -0.62, 0, -0.1, -0.05, 0, 0.2, -1.1, 0, 0.16], 3));
  g.scale(size, size, size);
  const material = new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide });
  material.onBeforeCompile = s => {
    s.uniforms.wind = wind;
    s.vertexShader = 'uniform float wind;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n transformed.y += abs(position.x) * sin(wind * ${beat.toFixed(1)} + float(gl_InstanceID) * 2.3 - abs(position.x) * ${(1.2 / size).toFixed(2)}) * 0.8;`);
  };
  material.customProgramCacheKey = () => 'vol' + beat;
  const mesh = new THREE.InstancedMesh(g, material, count);
  mesh.frustumCulled = false;
  mesh.userData.noAO = true;
  scene.add(mesh);
  return mesh;
}
const crows = flock(Q.pick(5, 9, 12), 0x0b0c12, 0.55, 8), roam = new V3();

/* ---------- Empreintes de mains dans la neige ---------- */
const PRINTS = Q.pick(60, 140, 220);
let printIndex = 0;
const prints = (() => {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.filter = 'blur(2.5px)';
  g.fillStyle = '#fff';
  const oval = (x, y, a, b, r) => { g.beginPath(); g.ellipse(x, y, a, b, r, 0, 7); g.fill(); };
  oval(64, 84, 25, 23, 0);
  for (const [x, y, r] of [[36, 40, -0.28], [54, 31, -0.08], [74, 31, 0.08], [92, 40, 0.28]]) oval(x, y, 7.5, 18, r);
  oval(24, 76, 7, 16, -0.95);
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.27, 0.27), new THREE.MeshLambertMaterial({ color: 0x43577d, map: null, alphaMap: new THREE.CanvasTexture(c), transparent: true, opacity: 0.62, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }), PRINTS);
  for (let i = 0; i < PRINTS; i++) mesh.setMatrixAt(i, NONE);
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  mesh.userData.noAO = true;
  mesh.material.side = THREE.DoubleSide;
  scene.add(mesh);
  return mesh;
})();
const FLAT = new THREE.Quaternion().setFromAxisAngle(new V3(1, 0, 0), -Math.PI / 2);
// Soulève un peu de neige ou de brins d'herbe. Renvoie faux si la main ne touche pas un sol tendre.
function stampHand(pos, side, yaw) {
  const h = heightAt(pos.x, pos.z), white = season.snow.value > 0.5;
  if (placeOf(pos) !== -2 || pos.y > h + 0.45 || !free(pos.x, pos.z) || roadDistance(pos.x, pos.z) < 0.2) return false;
  if (white) {
    q4.setFromUnitVectors(UP, slopeAt(pos.x, pos.z)).multiply(q5.setFromAxisAngle(UP, yaw)).multiply(FLAT);
    prints.setMatrixAt(printIndex, m4.compose(p4.set(pos.x, h + 0.012, pos.z), q4, s4.set(side, 1, 1)));
    prints.instanceMatrix.needsUpdate = true;
    printIndex = (printIndex + 1) % PRINTS;
  }
  burst({ x: pos.x, y: h + 0.05, z: pos.z }, white ? 0x8b98b0 : 0x2f4a16, Q.pick(3, 5, 6), 0.7, 5, 0.45);
  return true;
}

let time = 0, breath = 3;
function updateDetails(dt) {
  time += dt;
  wind.value = (wind.value + dt) % 10000;
  crows.visible = state.mineBlend < 0.5;
  prints.visible = season.snow.value > 0.5;
  for (const c of carpets) { c.mesh.visible = state.mineBlend < 0.8; if (c.mesh.visible) layCarpet(c); }
  if (crows.visible) {
    roam.lerp(player.head, 1 - Math.exp(-0.08 * dt));
    for (let i = 0; i < crows.count; i++) { // grands cercles au-dessus de la vallée
      const r = 20 + (i * 7.3) % 34, a = time * (0.1 + (i % 3) * 0.018) + i * 1.9, x = roam.x + Math.cos(a) * r - 6, z = roam.z + Math.sin(a) * r;
      m4.compose(p4.set(x, roam.y + 26 + (i * 3.7) % 13 + Math.sin(time * 0.4 + i) * 2, z), q4.setFromEuler(new THREE.Euler(0, -a + Math.PI, 0.28, 'YXZ')), s4.setScalar(1));
      crows.setMatrixAt(i, m4);
    }
    crows.instanceMatrix.needsUpdate = true;
  }
  // Petit nuage de buée quand il fait froid
  breath -= dt;
  if (breath <= 0 && state.playing && season.snow.value > 0.5 && placeOf(player.head) === -2 && airAt(player.head.x, player.head.y, player.head.z) > 0) {
    breath = 3.4;
    p4.set(0, -0.11, -0.32).applyQuaternion(player.headQ).add(player.head);
    burst(p4, 0x39404c, Q.pick(3, 7, 9), 0.22, -0.25, 1.3);
  }
}

export { pebble, flock, stampHand, updateDetails };
