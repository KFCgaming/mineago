// MINEAGO : vie des mines : poussière dans le faisceau, gouttes, chauves-souris, brume, braises, gravats et concrétions.
import * as THREE from 'three';
import { V3, UP, scene, lamp } from '../core/engine.js';
import { Q } from '../core/quality.js';
import { MINES, FRAMES, toWorld } from '../../../shared/mines.js';
import { layouts, caveFloor, caveAir, trackDistance, poolAt } from '../../../shared/caves.js';
import { player, state } from '../player/player.js';
import { MATERIALS, veinColor } from './materials.js';
import { placeOf } from './terrain.js';
import { pebble, flock } from './details.js';
import { burst } from './effects.js';
import { lightAt } from './carve.js';
import { noiseHit } from '../audio/sounds.js';

const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), p4 = new V3(), s4 = new V3(), col = new THREE.Color(), e4 = new THREE.Euler();

/* ---------- Gravats et petites stalactites, éclairés comme la roche qui les entoure ---------- */
const spike = new THREE.ConeGeometry(0.16, 1, 7, 3);
spike.rotateX(Math.PI);
spike.translate(0, -0.42, 0);
spike.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(spike.attributes.position.count * 3).fill(1), 3));
function scatterGroup(geometry, list, rock, lights) {
  const g = geometry.clone(), mesh = new THREE.InstancedMesh(g, MATERIALS.rock.material, list.length), lit = new Float32Array(list.length * 3);
  list.forEach((o, i) => {
    mesh.setMatrixAt(i, m4.compose(p4.set(o.x, o.y, o.z), q4.setFromEuler(e4.set(o.tilt || 0, o.turn, 0)), s4.set(o.s, o.h || o.s, o.s)));
    mesh.setColorAt(i, col.set(rock).multiplyScalar(o.shade));
    lit.set(lightAt(lights, o.x, o.y, o.z), i * 3);
  });
  g.setAttribute('lit', new THREE.InstancedBufferAttribute(lit, 3));
  mesh.castShadow = mesh.receiveShadow = Q.high;
  mesh.computeBoundingSphere();
  return mesh;
}
// Découpé en petites étapes par caves.js ; out reçoit les objets à ajouter à la mine
function rubbleSteps(i, lights, out) {
  let n = 991 + i * 577;
  const rand = () => (n = (n * 16807) % 2147483647) / 2147483647, L = layouts[i], rock = MINES[i].rock, stones = new Map(), spikes = new Map(), steps = [];
  const put = (map, o, x, z) => { [o.x, o.z] = toWorld(FRAMES[i], x, z); o.y += FRAMES[i].y; const k = Math.floor(o.x / 42) + ',' + Math.floor(o.z / 42); if (!map.has(k)) map.set(k, []); map.get(k).push(o); };
  const total = Q.pick(200, 900, 1500), hang = Q.pick(60, 260, 420), area = L.rooms.reduce((s, r) => s + r.rx * r.rz, 0);
  const point = r => { const a = rand() * 6.3, t = 0.25 + Math.sqrt(rand()) * 0.95; return [r.x + Math.cos(a) * r.rx * t, r.z + Math.sin(a) * r.rz * t]; };
  for (const r of L.rooms) {
    const share = r.rx * r.rz / area;
    for (let done = 0, want = total * share; done < want; done += 40) steps.push(() => {
      for (let k = 0; k < Math.min(40, want - done); k++) {
        const [x, z] = point(r), y = caveFloor(i, x, z);
        if (trackDistance(i, x, z) < 0.95 || caveAir(i, x, y + 0.25, z) < 0.03) continue;
        const s = 0.03 + rand() ** 3 * 0.24;
        put(stones, { y: y + s * 0.15, s, turn: rand() * 6, shade: 0.7 + rand() * 0.6 }, x, z);
      }
    });
    for (let done = 0, want = hang * share; done < want; done += 12) steps.push(() => {
      for (let k = 0; k < 12; k++) {
 const [x, z] = point(r), y = caveFloor(i, x, z);
        if (caveAir(i, x, y + 1.6, z) < 0.3) continue;
        let h = 2;
 while (h < 34 && caveAir(i, x, y + h, z) > 0.05) h += Math.max(0.15, caveAir(i, x, y + h, z) * 0.6);
        const s = 0.35 + rand() * 1.1;
        if (h < 34 && h > 2.8) put(spikes, { y: y + h + 0.12, s: 0.5 + s * 0.5, h: s * (h > 8 ? 1.8 : 1), turn: rand() * 6, shade: 0.8 + rand() * 0.5 }, x, z);
      }
    });
  }
  steps.push(() => { for (const l of stones.values()) out.push(scatterGroup(pebble, l, rock, lights)); for (const l of spikes.values()) out.push(scatterGroup(spike, l, rock, lights)); });
  return steps;
}

/* ---------- Brume au-dessus de l'eau ---------- */
function softTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,255,.8)'); r.addColorStop(0.5, 'rgba(255,255,255,.25)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
const soft = softTexture();
function makeMist(i) {
  const L = layouts[i], pos = [];
  if (!Q.high || L.lava) return null;
  for (const q of L.pools) for (let k = 0; k < q.r * 1.6; k++) { const a = k * 2.4, d = q.r * Math.sqrt((k + 0.5) / (q.r * 1.6)), [x, z] = toWorld(FRAMES[i], q.x + Math.cos(a) * d, q.z + Math.sin(a) * d); pos.push(x, q.y + FRAMES[i].y + 0.35 + (k % 3) * 0.2, z); }
  if (!pos.length) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  return new THREE.Points(g, new THREE.PointsMaterial({ map: soft, size: 5.5, color: new THREE.Color(MINES[i].colors[0]).lerp(new THREE.Color(0x9fc4d8), 0.7), transparent: true, opacity: 0.045, depthWrite: false }));
}

/* ---------- Poussière révélée par la lampe ---------- */
const DUST = Q.pick(170, 700, 1300), AREA = 15, uniforms = { center: { value: new V3() }, from: { value: new V3() }, dir: { value: new V3(0, 0, -1) }, power: { value: 0 }, time: { value: 0 }, fade: { value: 0 }, scale: { value: innerHeight } };
{
  const g = new THREE.BufferGeometry(), pos = new Float32Array(DUST * 3).map(() => Math.random() * AREA);
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const dust = new THREE.Points(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms,
    vertexShader: `
      uniform vec3 center, from, dir; uniform float power, time, fade, scale; varying float vGlow;
      void main() {
        vec3 p = position + vec3(sin(time * 0.21 + position.y * 3.0), sin(time * 0.17 + position.x * 2.0) * 0.6 - time * 0.02, cos(time * 0.19 + position.z * 3.0)) * 0.5;
        p = center + mod(p - center + ${(AREA / 2).toFixed(1)}, ${AREA.toFixed(1)}) - ${(AREA / 2).toFixed(1)}; // le nuage suit le joueur sans bouger avec lui
        vec3 d = p - from; float l = length(d), cone = smoothstep(0.80, 0.93, dot(d / l, dir));
        vGlow = fade * (0.035 + power * cone * 0.9 / (1.0 + l * l * 0.10)) * smoothstep(0.25, 0.8, l) * (1.0 - smoothstep(5.5, 7.5, l));
        vec4 v = viewMatrix * vec4(p, 1.0);
        gl_PointSize = clamp(scale * 0.0085 / -v.z, 1.0, 6.0);
 gl_Position = projectionMatrix * v;
      }`,
    fragmentShader: `varying float vGlow; void main() { float d = length(gl_PointCoord - 0.5); if (d > 0.5 || vGlow < 0.004) discard; gl_FragColor = vec4(vec3(1.0, 0.92, 0.78) * vGlow * (1.0 - d * 2.0), 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`
  }));
  dust.frustumCulled = false;
  scene.add(dust);
}

/* ---------- Gouttes qui tombent des stalactites ---------- */
const DROPS = Q.pick(8, 18, 26), drops = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.008, 0.07, 2, 5), new THREE.MeshStandardMaterial({ color: 0xbfe6f2, roughness: 0.05, emissive: 0x2a4a55 }), DROPS), falls = Array.from({ length: DROPS }, () => ({ wait: Math.random() * 4, y: 0, v: 0, x: 0, z: 0, floor: 0 }));
drops.frustumCulled = false;
drops.userData.noAO = true;
scene.add(drops);
const bats = flock(Q.pick(5, 10, 14), 0x08070a, 0.2, 21);
const hidden = new THREE.Matrix4().makeScale(0, 0, 0);
let time = 0, current = -1, roost = null, embers = 0;
function newDrop(d, mine) {
  const f = FRAMES[mine], a = Math.random() * 6.3, r = 2 + Math.random() * 11, x = player.head.x + Math.cos(a) * r, z = player.head.z + Math.sin(a) * r;
  const lx = (x - f.x) * f.cos - (z - f.z) * f.sin, lz = (x - f.x) * f.sin + (z - f.z) * f.cos, floor = caveFloor(mine, lx, lz);
  d.wait = 0.5 + Math.random() * 3;
  if (lz > -18 || caveAir(mine, lx, floor + 1.5, lz) < 0.3) return;
  let h = 2;
  while (h < 24 && caveAir(mine, lx, floor + h, lz) > 0.1) h += 0.4;
  const pool = poolAt(mine, lx, lz);
  Object.assign(d, { x, z, y: f.y + floor + h, floor: f.y + (pool ? Math.max(floor, pool.y) : floor), wet: !!pool && !pool.lava, v: 0, falling: true });
}
function updateCaveLife(dt) {
  time += dt;
  const mine = placeOf(player.head), deep = state.mineBlend;
  if (mine >= 0 && mine !== current) {
    current = mine;
    veinColor.value.set(MINES[mine].colors[0]);
    // Les chauves-souris habitent la plus grande salle
    const r = layouts[mine].rooms.reduce((m, r) => r.h * r.rx > m.h * m.rx ? r : m), [x, z] = toWorld(FRAMES[mine], r.x, r.z);
    roost = { x, z, y: FRAMES[mine].y + r.y + r.h * 0.62, r: Math.min(r.rx, r.rz) * 0.5 };
  }
  const inside = mine >= 0 && deep > 0.05;
  uniforms.fade.value = deep;
  uniforms.time.value = time % 1000;
  uniforms.center.value.copy(player.head);
  uniforms.from.value.copy(lamp.position);
  uniforms.dir.value.copy(lamp.target.position).sub(lamp.position).normalize();
  uniforms.power.value += ((player.lamp ? 1 : 0) - uniforms.power.value) * (1 - Math.exp(-12 * dt));
  uniforms.scale.value = innerHeight;
  drops.visible = bats.visible = inside;
  if (!inside) return;
  falls.forEach((d, i) => {
    if (!d.falling) { d.wait -= dt; if (d.wait <= 0) newDrop(d, mine); drops.setMatrixAt(i, hidden); return; }
    d.v += 9.8 * dt;
    d.y -= d.v * dt;
    if (d.y <= d.floor) {
      d.falling = false;
      const l = Math.hypot(d.x - player.head.x, d.z - player.head.z);
      burst({ x: d.x, y: d.floor + 0.03, z: d.z }, 0x5f8794, 4, 0.8, 9, 0.3);
      if (l < 9) noiseHit(d.wet ? 1500 + Math.random() * 900 : 2600, 0.05, 0.05 * (1 - l / 9), 9);
    }
    drops.setMatrixAt(i, m4.makeTranslation(d.x, d.y, d.z));
  });
  drops.instanceMatrix.needsUpdate = true;
  for (let i = 0; i < bats.count; i++) {
    const a = time * (0.9 + (i % 4) * 0.13) + i * 1.7, r = roost.r * (0.45 + 0.5 * Math.abs(Math.sin(time * 0.23 + i)));
    m4.compose(p4.set(roost.x + Math.cos(a) * r, roost.y + Math.sin(time * 1.3 + i * 2) * 1.6, roost.z + Math.sin(a * 1.1) * r), q4.setFromAxisAngle(UP, -a + Math.PI), s4.setScalar(1));
    bats.setMatrixAt(i, m4);
  }
  bats.instanceMatrix.needsUpdate = true;
  // Braises qui montent de la lave
  if (layouts[mine].lava && (embers += dt * Q.pick(5, 14, 22)) > 1) {
    embers = 0;
    const q = layouts[mine].pools[Math.floor(Math.random() * layouts[mine].pools.length)], a = Math.random() * 6.3, d = Math.sqrt(Math.random()) * q.r, [x, z] = toWorld(FRAMES[mine], q.x + Math.cos(a) * d, q.z + Math.sin(a) * d);
    if (Math.hypot(x - player.head.x, z - player.head.z) < 40) burst({ x, y: FRAMES[mine].y + q.y + 0.1, z }, 0xff5a14, 3, 0.9, -1.1, 2.4);
  }
}

export { rubbleSteps, makeMist, updateCaveLife };
