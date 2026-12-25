// MINEAGO : Modèles 3D des cosmétiques, des sacs à dos et des pioches.
import * as THREE from 'three';
import { envMap } from '../world/sky.js';
import { MATERIALS } from '../world/materials.js';

const textures = name => ({ map: MATERIALS[name].material.map, normalMap: MATERIALS[name].material.normalMap });
const fur = c => new THREE.MeshLambertMaterial({ color: c, ...textures('fur'), side: THREE.DoubleSide });
const wood = c => new THREE.MeshLambertMaterial({ color: c, ...textures('wood') });
const metal = (c, roughness = 0.25) => new THREE.MeshStandardMaterial({ color: c, metalness: 0.9, roughness, envMap });
const gem = c => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.55, roughness: 0.12, envMap, flatShading: true });
const S = (r, a = 20, b = 14) => new THREE.SphereGeometry(r, a, b);
const C = (a, b, h, n = 20) => new THREE.CylinderGeometry(a, b, h, n);
const T = (r, t, arc = Math.PI * 2) => new THREE.TorusGeometry(r, t, 10, 28, arc);
const dome = r => new THREE.SphereGeometry(r, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2);
const spike = (r, h) => { const g = new THREE.ConeGeometry(r, h, 6); g.translate(0, h / 2, 0); return g; };
function kit() {
  const root = new THREE.Group();
  const add = (geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
    root.add(m);
    return m;
  };
  return { root, add };
}
const HATS = {
  bonnet({ add }) {
    add(dome(0.212), fur(0x2f6f9b), 0, 0.05);
    add(T(0.2, 0.034), fur(0xf0efe6), 0, 0.06, 0, Math.PI / 2);
    add(S(0.062), fur(0xf0efe6), 0, 0.29);
  },
  noel({ add }) {
    add(dome(0.208), fur(0xb8221f), 0, 0.06);
    add(T(0.2, 0.04), fur(0xf7f7f2), 0, 0.07, 0, Math.PI / 2);
    add(new THREE.ConeGeometry(0.15, 0.3, 18), fur(0xb8221f), 0.05, 0.3, 0.03, 0, 0, -0.5);
    add(S(0.055), fur(0xf7f7f2), 0.13, 0.43, 0.03);
  },
  hautdeforme({ add }) {
    const m = fur(0x20222b);
    add(C(0.29, 0.29, 0.02, 30), m, 0, 0.11);
    add(C(0.19, 0.175, 0.3, 28), m, 0, 0.26);
    add(C(0.183, 0.183, 0.05, 28), fur(0xa22a2a), 0, 0.145);
  },
  renne({ add }) {
    for (const s of [-1, 1]) for (const [x, y, z, l, r] of [[0.1, 0.25, 0, 0.26, 0.35], [0.18, 0.36, 0, 0.2, 0.1], [0.2, 0.31, 0, 0.14, 1.1], [0.14, 0.29, -0.03, 0.12, -0.4]]) add(C(0.01, 0.018, l, 8), wood(0x9a7048), s * x, y, z, 0, 0, -s * r);
  },
  cornes({ add }) {
    for (const s of [-1, 1]) {
      add(spike(0.05, 0.3), gem(0x8a4bff), s * 0.1, 0.12, -0.02, 0, 0, -s * 0.5);
      add(spike(0.03, 0.17), gem(0x5fd0ff), s * 0.14, 0.12, 0.06, 0.3, 0, -s * 0.8);
    }
  },
  halo({ add }) { add(T(0.17, 0.016), new THREE.MeshBasicMaterial({ color: 0xffe89a }), 0, 0.33, 0, Math.PI / 2 - 0.12); },
  couronne({ add }) {
    const gold = metal(0xffc02e);
    add(C(0.185, 0.17, 0.09, 28), gold, 0, 0.16);
    for (let i = 0; i < 8; i++) {
      const x = Math.cos(i * Math.PI / 4), z = Math.sin(i * Math.PI / 4);
      add(spike(0.045, 0.12), gold, x * 0.165, 0.19, z * 0.165);
      add(S(0.018, 10, 8), gem([0xff3048, 0x3f8cff][i % 2]), x * 0.182, 0.16, z * 0.182);
    }
  }
};
const ARMS = { // repère de la main ; l'avant-bras part vers +z
  moufles({ add }) {
    add(S(0.066), fur(0xb8322c), 0, 0, -0.03).scale.set(1, 0.75, 1.35);
    add(T(0.05, 0.02), fur(0xf4f4ee), 0, 0, 0.055);
  },
  bandages({ add }) { for (let i = 0; i < 4; i++) add(T(0.05, 0.011), fur(0xe6dcc4), 0, 0, 0.03 + i * 0.022, 0.12 * (i % 2 ? 1 : -1)); },
  bracelets({ add }) {
    for (const z of [0.05, 0.08]) add(T(0.056, 0.01), metal(0xffc02e), 0, 0, z);
    add(S(0.016, 10, 8), gem(0xff3048), 0, 0.066, 0.065);
  },
  gantelets({ add }) {
    const m = metal(0xa9b3c2, 0.35);
    add(C(0.056, 0.074, 0.12, 14), m, 0, 0, 0.075, Math.PI / 2);
    add(S(0.058), m, 0, 0.012, -0.012).scale.set(1, 0.6, 1.1);
    for (let i = 0; i < 4; i++) add(S(0.014, 8, 6), m, (i - 1.5) * 0.026, 0.026, -0.055);
  },
  cristaux({ add }) { for (let i = 0; i < 7; i++) add(spike(0.017, 0.07 + (i % 3) * 0.025), gem(i % 2 ? 0x5fd0ff : 0xa24bff), Math.sin(i * 1.7) * 0.03, 0.03, 0.02 + i * 0.013, 0.4, 0, Math.sin(i * 1.7) * -0.9); }
};
const EXTRAS = { // repère du buste, origine à la tête
  noeud({ add }) {
    const m = fur(0xb8322c);
    for (const s of [-1, 1]) add(new THREE.ConeGeometry(0.05, 0.09, 12), m, s * 0.045, -0.19, -0.16, 0, 0, s * Math.PI / 2);
    add(S(0.02), m, 0, -0.19, -0.165);
  },
  echarpe({ add }) {
    const m = fur(0xd8453a);
    add(T(0.145, 0.045), m, 0, -0.17, 0.02, Math.PI / 2);
    add(new THREE.BoxGeometry(0.08, 0.3, 0.03), m, 0.08, -0.32, -0.19, 0.12, 0, 0.1);
  },
  cape({ add }) {
    const g = new THREE.PlaneGeometry(0.46, 0.62, 12, 10), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const t = 0.5 - p.getY(i) / 0.62, x = p.getX(i) * (0.65 + t * 0.6);
      p.setX(i, x);
      p.setZ(i, Math.sin(x * 32) * 0.022 * t + t * 0.12 + 0.1 - Math.abs(x) * 0.3);
    }
    g.computeVertexNormals();
    add(g, fur(0x7a1f2c), 0, -0.48, 0.17);
    add(T(0.13, 0.025), fur(0xf2d27a), 0, -0.18, 0.03, Math.PI / 2);
  },
  ailes({ add }) { for (const s of [-1, 1]) for (let i = 0; i < 5; i++) add(spike(0.05, 0.5 - i * 0.06), gem([0x7fdcff, 0xa24bff][i % 2]), s * 0.07, -0.3 - i * 0.03, 0.24, 0.35, 0, -s * (0.45 + i * 0.36)).scale.z = 0.35; }
};
const makers = { hat: HATS, arms: ARMS, extra: EXTRAS };
function makeWear(slot, id) {
  const k = kit();
  makers[slot][id]?.(k);
  return k.root;
}
function makeGlasses() {
  const k = kit(), black = new THREE.MeshStandardMaterial({ color: 0x0b0d12, roughness: 0.08, metalness: 0.4, envMap });
  for (const s of [-1, 1]) {
    k.add(C(0.042, 0.042, 0.012, 20), black, s * 0.052, 0.008, -0.212, Math.PI / 2);
    k.add(new THREE.BoxGeometry(0.008, 0.012, 0.2), black, s * 0.125, 0.012, -0.12, 0, s * 0.35);
  }
  k.add(new THREE.BoxGeometry(0.05, 0.01, 0.01), black, 0, 0.014, -0.214);
  return k.root;
}
function makeBag(type) {
  const k = kit(), a = fur([0xe5b824, 0x23252d][type]), b = fur([0x3f8f4f, 0xeceff4][type]), s = type ? 1.2 : 1;
  k.add(new THREE.CapsuleGeometry(0.13, 0.16, 6, 16), a, 0, -0.36, 0.27).scale.set(1.15 * s, s, 0.75 * s);
  k.add(new THREE.CapsuleGeometry(0.07, 0.07, 5, 14), b, 0, -0.42, 0.27 + 0.1 * s).scale.set(1.3, 0.9, 0.6);
  k.add(T(0.135 * s, 0.022), b, 0, -0.36 + 0.13 * s, 0.27, Math.PI / 2).scale.y = 0.72;
  for (const x of [-1, 1]) k.add(T(0.15, 0.018, Math.PI), b, x * 0.12, -0.34, 0.08, 0, Math.PI / 2, 0);
  k.gems = Array.from({ length: 7 }, (_, i) => k.add(new THREE.OctahedronGeometry(0.05), gem(0xffffff), Math.cos(i * 2.4) * 0.07, -0.36 + 0.19 * s + (i % 3) * 0.025, 0.27 + Math.sin(i * 2.4) * 0.05, i, i * 2, 0));
  return k;
}

export { makeWear, makeGlasses, makeBag, kit, fur, wood, metal, gem, S, C, T };
