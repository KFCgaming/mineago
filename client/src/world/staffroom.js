// MINEAGO : Bâtiment de la Staff Room : hall, modérateurs à droite en entrant, créateurs à gauche.
import * as THREE from 'three';
import { bake, box, glow, sign, collide, withFrame, eulerQ } from './builder.js';
import { STAFF } from './terrain.js';
import { lantern, icicles, cyl, ball, barrel, crate } from './props.js';

const PLANK = 0xa87848, DARK = 0x4f3726, IRON = 0x767c88;
const shade = (color, k) => new THREE.Color(color).multiplyScalar(k).getHex();

// Mur en planches le long de x, avec une ouverture éventuelle [x0, x1] haute de 2,5 m
function wall(x0, x1, z, color, gap = null, h = 3.2) {
  const n = Math.round((x1 - x0) / 0.5), w = (x1 - x0) / n;
  for (let i = 0; i < n; i++) {
    const x = x0 + (i + 0.5) * w, y0 = gap && x > gap[0] && x < gap[1] ? 2.5 : 0;
    box('wood', x, (y0 + h) / 2, z, w / 2 - 0.004, (h - y0) / 2, 0.11 + (i % 2) * 0.012, i % 3 ? color : shade(color, 0.86), { solid: false });
  }
  const solid = (a, b, y0) => b > a && collide((a + b) / 2, (y0 + h) / 2, z, (b - a) / 2, (h - y0) / 2, 0.12);
  if (gap) { solid(x0, gap[0], 0); solid(gap[1], x1, 0); solid(gap[0], gap[1], 2.5); } else solid(x0, x1, 0);
}
function sofa(color) {
  box('fur', 0, 0.28, 0, 1.1, 0.2, 0.45, color);
  box('fur', 0, 0.65, 0.4, 1.1, 0.38, 0.13, color);
  for (const s of [-1, 1]) {
    box('fur', s * 1.12, 0.42, 0, 0.13, 0.34, 0.5, color);
    box('fur', s * 0.5, 0.52, -0.03, 0.47, 0.09, 0.4, shade(color, 1.35), { solid: false });
  }
}
function plant() {
  bake('fur', cyl(0.22, 0.16, 0.36, 14), 0xb5623c, 0, 0.18, 0);
  for (let i = 0; i < 9; i++) {
    const leaf = ball(0.28, 8, 6);
    leaf.scale(0.22, 1, 0.06);
    leaf.translate(0, 0.26, 0);
    bake('fur', leaf, 0x3f8f4f, 0, 0.36, 0, { q: eulerQ(0, i * 0.7, 0).multiply(eulerQ(0.35 + (i % 3) * 0.3, 0, 0)) });
  }
}
function desk(color) {
  box('wood', 0, 0.78, 0, 1, 0.05, 0.42, PLANK);
  for (const s of [-1, 1]) box('wood', s * 0.88, 0.37, 0, 0.09, 0.37, 0.36, DARK);
  for (const x of [-0.43, 0.43]) {
    box('metal', x, 1.2, 0.18, 0.38, 0.25, 0.03, 0x30343e, { solid: false });
    box('light', x, 1.2, 0.145, 0.34, 0.21, 0.01, color, { solid: false });
    bake('metal', cyl(0.03, 0.12, 0.15), IRON, x, 0.9, 0.2);
  }
  box('metal', 0, 0.845, -0.15, 0.3, 0.015, 0.1, 0x3a3f4b, { solid: false });
}
function shelf(colors) {
  for (const s of [-1, 1]) box('wood', s * 0.7, 1.1, 0, 0.04, 1.1, 0.17, DARK);
  for (let r = 0; r < 4; r++) {
    box('wood', 0, 0.25 + r * 0.58, 0, 0.7, 0.025, 0.17, PLANK);
    for (let i = 0; i < 7; i++) if ((i * 3 + r) % 5) box('fur', -0.55 + i * 0.17, 0.45 + r * 0.58, 0, 0.045 + (i % 3) * 0.012, 0.16 + ((i + r) % 3) * 0.02, 0.12, colors[(i + r) % colors.length], { solid: false });
  }
}

function staffRoom() {
  withFrame(STAFF.x, 0, STAFF.z, 0, () => {
    for (let i = 0; i < 14; i++) box('wood', -6.5 + i, -0.02, 0, 0.488, 0.05, 5.5, i % 3 ? 0x8d6a4a : 0x7c5b3e, { solid: false });
    collide(0, -0.47, 0, 7.2, 0.5, 5.7);
    wall(-7, 7, -5.5, 0x86603f, [-1, 1]);
    wall(-7, 7, 5.5, 0x86603f);
    for (const s of [-1, 1]) withFrame(s * 7, 0, 0, Math.PI / 2, () => wall(-5.5, 5.5, 0, 0x86603f));
    wall(-7, 0, -1, 0x4f7a5b, [-4.5, -2.5]);
    wall(0, 7, -1, 0x91483f, [2.5, 4.5]);
    withFrame(0, 0, 2.25, Math.PI / 2, () => wall(-3.2, 3.2, 0, 0x6e5a4c));
    box('wood', 0, 3.27, 0, 7.1, 0.07, 5.6, DARK);
    for (const z of [-3.2, 2.2]) box('wood', 0, 3.08, z, 7, 0.12, 0.12, DARK, { solid: false });

    // Toit pentu enneigé
    const gable = new THREE.Shape([[-7.3, 3.2], [7.3, 3.2], [0, 5.6]].map(p => new THREE.Vector2(p[0], p[1])));
    for (const z of [-5.7, 5.4]) bake('wood', new THREE.ExtrudeGeometry(gable, { depth: 0.3, bevelEnabled: false }), 0x6e4d33, 0, 0, z);
    for (const s of [-1, 1]) {
      const q = eulerQ(0, 0, -s * 0.317);
      box('wood', s * 3.9, 4.38, 0, 4.15, 0.08, 6.2, DARK, { q });
      box('snow', s * 3.95, 4.62, 0, 4.25, 0.15, 6.35, 0xf4f8ff, { q, warp: 0.07 });
      icicles(s * 7.85, 3.02, -6, 6);
      lantern(s * 1.6, 2.2, -5.85);
    }
    // Hall
    sign('STAFF ROOM', 0, 3.7, -5.85, 3.4, 0.8, { ry: Math.PI, size: 150, bg: '#1c2030' });
    sign('MODÉRATEURS', -3.5, 2.82, -1.2, 2.4, 0.42, { ry: Math.PI, size: 95, bg: '#173023', fg: '#6fe08f' });
    sign('CRÉATEURS', 3.5, 2.82, -1.2, 2.4, 0.42, { ry: Math.PI, size: 95, bg: '#3a1512', fg: '#ff7d6b' });
    withFrame(0, 0, -1.7, 0, () => sofa(0x4a5a78));
    withFrame(-6.3, 0, -4.8, 0, plant);
    withFrame(6.3, 0, -4.8, 1, plant);
    box('fur', 0, 0.035, -3.3, 1.6, 0.012, 1.1, 0x34435f, { solid: false });
    // Les deux salles
    for (const [s, color, carpet, screen] of [[-1, 0x3b6b4a, 0x2f5a3e, 0x63d08a], [1, 0x8a3b34, 0x6d2824, 0xff8a6b]]) {
      box('fur', s * 3.5, 0.035, 2.2, 2.4, 0.012, 1.9, carpet, { solid: false });
      withFrame(s * 5.85, 0, 4.75, 0, () => desk(screen));
      withFrame(s * 6.65, 0, 0.6, s * Math.PI / 2, () => shelf([color, 0xd7b56a, 0x4a5a78, 0xcfd6e0]));
      withFrame(s * 0.75, 0, 0.2, 0, plant);
      lantern(s * 3.5, 2.6, 2.2, 0xffd9a0);
      withFrame(s * 6.4, 0, 2.4, 0.4, s < 0 ? () => barrel() : () => crate(0.3));
      // Présentoir du bâton
      bake('wood', cyl(0.3, 0.36, 0.7, 18), DARK, s * 1, 0.35, 4.6);
      collide(s * 1, 0.35, 4.6, 0.28, 0.35, 0.28);
      bake('wood', cyl(0.025, 0.035, 0.9, 8), 0x7a4f2e, s * 1, 1.12, 4.6, { q: eulerQ(0, 0, 0.12) });
      if (s < 0) for (let i = 0; i < 5; i++) {
        const leaf = ball(0.1, 8, 6);
        leaf.scale(0.5, 1, 0.15);
        leaf.translate(0, 0.09, 0);
        bake('fur', leaf, 0x4fae57, -1.05, 1.48 + i * 0.015, 4.6, { q: eulerQ(0, i * 1.26, 0).multiply(eulerQ(0.8, 0, 0)) });
      }
      glow(s * 1, 1.2, 4.6, screen, 0.3);
    }
  });
}

export { staffRoom };
