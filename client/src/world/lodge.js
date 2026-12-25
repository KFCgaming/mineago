// MINEAGO : Le chalet du lobby, zone de sécurité.
import * as THREE from 'three';
import { addBoxCollider } from '../core/physics.js';
import { rand, bake, box, glow, pine, sign, eulerQ, themed } from './builder.js';
import { lantern, icicles } from './props.js';

const LOG = 0x9a6a42, PLANK = 0xa87848, DARK = 0x5e4029, STONE = 0x7d8596;

/* ---------- Chalet : zone de sécurité, x de -9 à 9, z de 2 à 18 ---------- */
function lodge() {
  addBoxCollider(0, -0.47, 10, 9.3, 0.5, 8.3);
  for (const s of [-1, 1]) icicles(s * 10.25, 4.65, 1.2, 18.8);
  for (let i = 0; i < 18; i++) box('wood', -8.5 + i, -0.02, 10, 0.485, 0.05, 8, i % 3 ? PLANK : 0x94683f, { solid: false });
  const log = (x, y, z, length, q) => bake('wood', new THREE.CylinderGeometry(0.27, 0.27, length, 10), rand() > 0.5 ? LOG : 0x8a5d39, x, y, z, { q });
  const alongX = eulerQ(0, 0, Math.PI / 2), alongZ = eulerQ(Math.PI / 2, 0, 0);
  for (let j = 0; j < 10; j++) {
    const y = 0.25 + j * 0.5;
    log(-9, y, 10, 17, alongZ); log(9, y, 10, 17, alongZ);
    log(0, y, 18, 19, alongX);
    if (j < 7) { log(-6.05, y, 2, 6.9, alongX); log(6.05, y, 2, 6.9, alongX); } else log(0, y, 2, 19, alongX);
  }
  for (const s of [-1, 1]) {
    addBoxCollider(s * 9, 2.5, 10, 0.25, 2.5, 8.3);
    addBoxCollider(s * 6.05, 2.5, 2, 3.45, 2.5, 0.25);
    // Montants de l'entrée et fenêtres éclairées
    box('wood', s * 2.62, 1.8, 2, 0.14, 1.8, 0.36, DARK);
    box('light', s * 5.8, 2.2, 1.7, 0.9, 0.65, 0.03, 0xffb65c, { solid: false });
    box('light', s * 5.8, 2.2, 2.3, 0.9, 0.65, 0.03, 0x7f93c4, { solid: false });
    for (const z of [1.66, 2.34]) {
      box('wood', s * 5.8, 2.2, z, 0.05, 0.72, 0.04, DARK, { solid: false });
      box('wood', s * 5.8, 2.2, z, 0.97, 0.05, 0.04, DARK, { solid: false });
      for (const e of [-1, 1]) {
 box('wood', s * 5.8, 2.2 + e * 0.7, z, 1.02, 0.07, 0.07, DARK, { solid: false });
 box('wood', s * 5.8 + e * 0.95, 2.2, z, 0.07, 0.72, 0.07, DARK, { solid: false });
      }
    }
    glow(s * 5.8, 2.2, 1.4, 0xff9a40, 0.5);
    // Toit en pente et sa couche de neige
    const q = eulerQ(0, 0, -s * 0.32);
    box('wood', s * 5, 6.45, 10, 5.6, 0.1, 9, DARK, { q });
    box('snow', s * 5.06, 6.72, 10, 5.7, 0.17, 9.2, 0xf4f8ff, { q, warp: 0.07 });
    lantern(s * 3.3, 2.7, 1.55);
  }
  addBoxCollider(0, 2.5, 18, 9.3, 2.5, 0.25);
  addBoxCollider(0, 4.3, 2, 2.6, 0.75, 0.25);
  const gable = new THREE.Shape([[-9.2, 5], [9.2, 5], [0, 8.05]].map(p => new THREE.Vector2(p[0], p[1])));
  for (const z of [1.85, 17.85]) {
    bake('wood', new THREE.ExtrudeGeometry(gable, { depth: 0.3, bevelEnabled: false }), 0x8a5d39, 0, 0, z);
    addBoxCollider(0, 6.5, z + 0.15, 4.8, 1.5, 0.2);
  }
  for (const z of [5, 10, 14.6]) { box('wood', 0, 5, z, 9, 0.15, 0.15, DARK); lantern(0, 4.55, z); }

  // Cheminée
  for (const s of [-1, 1]) box('rock', s * 1.35, 1, 17.1, 0.5, 1, 0.65, STONE, { warp: 0.06, freq: 2 });
  box('rock', 0, 2.35, 17.1, 1.95, 0.38, 0.72, STONE, { warp: 0.06, freq: 2 });
  box('rock', 0, 5.6, 17.35, 0.95, 2.9, 0.45, STONE, { warp: 0.06, freq: 2 });
  box('rock', 0, 9, 17.35, 0.7, 1.1, 0.5, STONE, { warp: 0.06, freq: 2, snowcap: true });
  box('wood', 0, 2.8, 16.95, 2.1, 0.07, 0.75, DARK);
  for (const x of [-0.25, 0.25]) bake('wood', new THREE.CylinderGeometry(0.11, 0.12, 1.2, 8), DARK, x, 0.16, 17.1, { q: eulerQ(0, x, Math.PI / 2) });
  // Braises : les flammes animées sont dans details.js
  for (let i = 0; i < 12; i++) bake('light', new THREE.SphereGeometry(0.035 + (i % 3) * 0.012, 6, 4), i % 2 ? 0xc22a06 : 0xff6a1a, -0.5 + i * 0.09, 0.06, 16.85 + (i * 7 % 5) * 0.06);
  glow(0, 0.7, 16.7, 0xff7a24, 1); glow(0, 0.5, 16.6, 0xffb050, 0.6);
  addBoxCollider(0, 0.6, 17.2, 0.9, 0.6, 0.5);

  // Sapin décoré et cadeaux, seulement à Noël
  themed('noel', () => {
  pine(-5.8, 14.2, 4.5, { lights: true });
  bake('light', new THREE.OctahedronGeometry(0.2), 0xffe27a, -5.8, 4.55, 14.2);
  glow(-5.8, 4.55, 14.2, 0xffd860, 0.8);
  for (const [x, z, s, c, r] of [[-4.5, 13.2, 0.26, 0xb8322c, 0xf2d27a], [-5, 12.7, 0.18, 0x2f7f9b, 0xf4f4f4], [-6.6, 12.9, 0.3, 0x3c8a55, 0xd8453a], [-4.3, 14.4, 0.2, 0xd79a2b, 0xb8322c]]) {
    box('fur', x, s, z, s, s, s, c);
    box('fur', x, s, z, s * 0.2, s * 1.03, s * 1.03, r, { solid: false });
    box('fur', x, s, z, s * 1.03, s * 1.03, s * 0.2, r, { solid: false });
  }
  });
  box('fur', 0, 0.035, 11.6, 2.1, 0.015, 2.7, 0x8f2f2c, { solid: false });
  box('fur', 0, 0.04, 11.6, 1.7, 0.016, 2.3, 0xd9b98a, { solid: false });
  for (const s of [-1, 1]) { // bancs
    box('wood', s * 3.3, 0.42, 12, 0.32, 0.06, 1.3, PLANK);
    for (const z of [11, 13]) box('wood', s * 3.3, 0.18, z, 0.26, 0.18, 0.08, DARK);
  }

  sign('MINEAGO', 5.4, 2.6, 17.65, 4, 2.3, { ry: Math.PI, size: 120, lines: [
    'Pousse le sol avec tes mains pour avancer', 'Grip : saisir     B : lampe torche', 'X : régler ta taille et tes bras en VR', 'Bouton rouge : ouvrir une mine'] });
}

export { lodge };
