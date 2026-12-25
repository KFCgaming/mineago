// MINEAGO : Neige qui tombe autour du joueur, sauf dans le chalet.
import * as THREE from 'three';
import { scene } from '../core/engine.js';
import { player, state } from '../player/player.js';
import { rand } from './builder.js';
import { season } from './materials.js';
import { heightAt, rectDistance, LODGE, STAFF } from './terrain.js';

const FLAKES = 900, AREA = 34, TOP = 12;
const pos = new Float32Array(FLAKES * 3);
for (let i = 0; i < FLAKES; i++) { pos[i * 3] = rand() * AREA; pos[i * 3 + 1] = rand() * TOP; pos[i * 3 + 2] = rand() * AREA; }
const c = document.createElement('canvas');
c.width = c.height = 32;
const g = c.getContext('2d'), r = g.createRadialGradient(16, 16, 0, 16, 16, 16);
r.addColorStop(0, '#fff'); r.addColorStop(0.4, 'rgba(255,255,255,.8)'); r.addColorStop(1, 'rgba(255,255,255,0)');
g.fillStyle = r; g.fillRect(0, 0, 32, 32);
const geometry = new THREE.BufferGeometry();
geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3));
const snow = new THREE.Points(geometry, new THREE.PointsMaterial({ map: new THREE.CanvasTexture(c), size: 0.075, transparent: true, depthWrite: false }));
snow.frustumCulled = false;
scene.add(snow);

// Les flocons restent fixes dans le monde et réapparaissent de l'autre côté du joueur
const wrap = (v, center) => v - AREA * Math.round((v - center) / AREA);
function updateSnow(dt) {
  snow.visible = state.mineBlend < 0.4 && season.snow.value > 0.5;
  if (!snow.visible) return;
  for (let i = 0; i < FLAKES; i++) {
    const o = i * 3;
    pos[o] = wrap(pos[o] + (0.35 + Math.sin(i + pos[o + 1]) * 0.3) * dt, player.head.x);
    pos[o + 2] = wrap(pos[o + 2] + Math.cos(i * 2 + pos[o + 1]) * 0.25 * dt, player.head.z);
    pos[o + 1] -= (0.8 + (i % 5) * 0.16) * dt;
    const x = pos[o], z = pos[o + 2], base = Math.max(player.head.y - 5, heightAt(x, z)), indoors = rectDistance(LODGE, x, z) < 1.2 || rectDistance(STAFF, x, z) < 0.8;
    if (pos[o + 1] < base || indoors) pos[o + 1] = indoors ? base - 50 : base + TOP;
  }
  geometry.attributes.position.needsUpdate = true;
}

export { updateSnow };
