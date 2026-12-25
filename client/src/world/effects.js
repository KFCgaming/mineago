// MINEAGO : Particules (éclats, étincelles, braises) et fumée de la cheminée.
import * as THREE from 'three';
import { V3, scene } from '../core/engine.js';
import { player } from '../player/player.js';
import { FIRE } from './spots.js';

const MAX = 260, pos = new Float32Array(MAX * 3).fill(-999), col = new Float32Array(MAX * 3);
const parts = Array.from({ length: MAX }, () => ({ v: new V3(), life: 0, total: 1, g: 9, c: new THREE.Color() }));
const geometry = new THREE.BufferGeometry();
geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3));
geometry.setAttribute('color', new THREE.BufferAttribute(col, 3));
const points = new THREE.Points(geometry, new THREE.PointsMaterial({ size: 0.09, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
points.frustumCulled = false;
scene.add(points);
let next = 0;
function burst(p, color, count = 14, speed = 3, gravity = 9, life = 0.7) {
  for (let i = 0; i < count; i++) {
    next = (next + 1) % MAX;
    const q = parts[next];
    pos[next * 3] = p.x; pos[next * 3 + 1] = p.y; pos[next * 3 + 2] = p.z;
    q.v.randomDirection().multiplyScalar(speed * (0.4 + Math.random() * 0.6));
    q.v.y += speed * 0.5;
    q.life = q.total = life * (0.6 + Math.random() * 0.7);
    q.g = gravity;
    q.c.set(color);
  }
}

const SMOKE = 26, smokePos = new Float32Array(SMOKE * 3), smokeGeo = new THREE.BufferGeometry(), chimney = new V3(0, 10.2, 17.35);
smokeGeo.setAttribute('position', new THREE.BufferAttribute(smokePos, 3));
const canvas = document.createElement('canvas');
canvas.width = canvas.height = 64;
const g = canvas.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
r.addColorStop(0, 'rgba(255,255,255,.55)');
r.addColorStop(1, 'rgba(255,255,255,0)');
g.fillStyle = r;
g.fillRect(0, 0, 64, 64);
const smoke = new THREE.Points(smokeGeo, new THREE.PointsMaterial({ map: new THREE.CanvasTexture(canvas), color: 0xb9b6c6, size: 2.4, transparent: true, opacity: 0.4, depthWrite: false }));
smoke.frustumCulled = false;
scene.add(smoke);

let time = 0;
function updateEffects(dt) {
  time += dt;
  for (let i = 0; i < MAX; i++) {
    const q = parts[i], o = i * 3;
    if (q.life <= 0) continue;
    q.life -= dt;
    q.v.y -= q.g * dt;
    pos[o] += q.v.x * dt; pos[o + 1] += q.v.y * dt; pos[o + 2] += q.v.z * dt;
    const k = Math.max(0, q.life / q.total) * 1.6;
    col[o] = q.c.r * k; col[o + 1] = q.c.g * k; col[o + 2] = q.c.b * k;
  }
  geometry.attributes.position.needsUpdate = geometry.attributes.color.needsUpdate = true;
  for (let i = 0; i < SMOKE; i++) {
    const t = (time * 0.09 + i / SMOKE) % 1;
    smokePos[i * 3] = chimney.x + t * t * 5 + Math.sin(i * 9 + time * 0.4) * t;
    smokePos[i * 3 + 1] = chimney.y + t * 9;
    smokePos[i * 3 + 2] = chimney.z + Math.cos(i * 5) * t;
  }
  smokeGeo.attributes.position.needsUpdate = true;
  if (Math.random() < dt * 7 && player.head.distanceTo(FIRE) < 40) burst({ x: FIRE.x, y: FIRE.y + 0.7, z: FIRE.z }, 0xff8a30, 1, 0.5, -1.2, 1.6);
}

export { burst, updateEffects };
