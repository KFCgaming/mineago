// MINEAGO : les sept entrées de mines. Chacune a ses matériaux, sa forme et sa lumière.
import * as THREE from 'three';
import { MINES, FRAMES, toWorld } from '../../../shared/mines.js';
import { heightAt } from '../../../shared/valley.js';
import { rand, between, bake, box, glow, collide, crystalCluster, sign, withFrame, eulerQ, P } from './builder.js';
import { cyl, ball, LAY, lantern, lampPost, barrel, crate, boulder, wagon, toolRack, bucket, rope, mushrooms, lampSpots } from './props.js';

const DARK = 0x5e4029, IRON = 0x59636f, flat = { solid: false };
// Style intérieur : matière et couleurs des étais, lampes. Repris dans caves.js.
const STYLE = [
  { mat: 'wood', post: 0xa87848, beam: 0x8a5d39, lamp: 0xffb45a, sign: ['#2b2019', '#d9a8ff'] },
  { mat: 'rock', post: 0x8c4f48, beam: 0x6e3b36, lamp: 0xff7a5a, sign: ['#2e1012', '#ff8d95'] },
  { mat: 'metal', post: 0x7a6470, beam: 0x59636f, lamp: 0xff9ad0, sign: ['#1f1620', '#ff8fc4'] },
  { mat: 'rock', post: 0x9fb4cf, beam: 0x7f95b8, lamp: 0x9fdcff, sign: ['#0f1c30', '#a8e6ff'] },
  { mat: 'metal', post: 0x4a4038, beam: 0x6a3a24, lamp: 0xff6a24, sign: ['#24100a', '#ff9a4a'] },
  { mat: 'wood', post: 0x5f6b45, beam: 0x4a5636, lamp: 0x8fe08a, sign: ['#13241a', '#8ff0a8'] },
  { mat: 'rock', post: 0x9a8a68, beam: 0x7d6a48, lamp: 0xffcf6a, sign: ['#2a1e0c', '#ffd27a'] }
];
const pillar = (mat, x, h, z, w, color) => box(mat, x, h / 2, z, w, h / 2 + 0.5, w, color, mat === 'rock' ? { warp: 0.05, freq: 1.4 } : {});
const PORTAL = [
  () => { // rondins et bric-à-brac : la mine des débutants
    for (const s of [-1, 1]) {
      bake('wood', cyl(0.2, 0.26, 4.9), 0x8a5d39, s * 2.95, 2.3, 1.1, { q: eulerQ(0, 0, s * 0.05) });
      collide(s * 2.95, 2.3, 1.1, 0.2, 2.4, 0.2);
      bake('wood', cyl(0.11, 0.11, 1.7, 8), DARK, s * 2.3, 4, 1.1, { q: eulerQ(0, 0, s * 0.8) });
      lantern(s * 2.45, 2.75, 1.45);
    }
    bake('wood', cyl(0.21, 0.21, 6.8), 0x8a5d39, 0, 4.75, 1.1, { q: LAY });
    for (let k = 0; k < 9; k++) box('wood', -2.8 + k * 0.7, 5.05, 0, 0.32, 0.05, 1.5, k % 2 ? 0x8a5d39 : 0xa87848, { q: eulerQ(-0.2, 0, 0) });
  },
  () => { // arche de grès rouge
    for (const s of [-1, 1]) { pillar('rock', s * 3.3, 4.2, 0.9, 0.62, 0x8c4f48); box('rock', s * 3.3, 4.35, 0.9, 0.8, 0.2, 0.8, 0x6e3b36, flat); lantern(s * 2.5, 2.8, 1.6, 0xff7a5a); }
    for (let k = 0; k <= 10; k++) { const a = Math.PI * k / 10; box('rock', Math.cos(a) * 3.3, 4.45 + Math.sin(a) * 1.9, 0.9, 0.55, 0.42, 0.62, k === 5 ? 0xb06a58 : 0x8c4f48, { q: eulerQ(0, 0, a), solid: false, warp: 0.03 }); }
    crystalCluster(0, 6.6, 1.1, 0xff2338, 1.3, 7);
  },
  () => { // chevalement d'acier au-dessus du puits
    for (const s of [-1, 1]) {
      box('metal', s * 3.1, 4.4, 1.2, 0.16, 4.9, 0.16, IRON); box('metal', s * 3.1, 4.4, -1.6, 0.16, 4.9, 0.16, IRON);
      for (let y = 0.8; y < 8.6; y += 1.9) for (const t of [-1, 1]) box('metal', s * 3.1, y + 0.6, -0.2, 0.05, 1.65, 0.05, IRON, { q: eulerQ(t * 1, 0, 0), solid: false });
      bake('metal', cyl(0.09, 0.09, 9.6, 8), IRON, s * 3.1, 4.4, 3.4, { q: eulerQ(-0.42, 0, 0) });
      bake('metal', new THREE.TorusGeometry(1.15, 0.09, 8, 30), 0xc2186b, s * 1.35, 9.6, -0.2, { q: eulerQ(0, Math.PI / 2, 0) });
      for (let k = 0; k < 4; k++) bake('metal', cyl(0.035, 0.035, 2.2, 6), 0x9aa1ad, s * 1.35, 9.6, -0.2, { q: eulerQ(k * Math.PI / 4, 0, 0) });
      lantern(s * 2.6, 3.1, 1.5, 0xff9ad0);
    }
    for (const y of [4.9, 8.8]) for (const z of [1.2, -1.6]) box('metal', 0, y, z, 3.2, 0.14, 0.14, IRON, flat);
    box('metal', 0, 9, -0.2, 3.3, 0.06, 1.7, IRON);
  },
  () => { // temple de pierre bleue et de diamant
    for (const s of [-1, 1]) for (const [x, z] of [[3.2, 1], [4.6, 0.2]]) { bake('rock', cyl(0.42, 0.52, 4.8, 9), 0x9fb4cf, s * x, 2.2, z, { warp: 0.02 }); collide(s * x, 2.2, z, 0.38, 2.4, 0.38); box('rock', s * x, 4.65, z, 0.62, 0.16, 0.62, 0xc2d2e6, flat); }
    box('rock', 0, 5.05, 0.8, 5.4, 0.32, 0.75, 0x9fb4cf, { warp: 0.03 });
    for (const [x, s] of [[-3.8, 1], [-1.9, 1.5], [1.9, 1.5], [3.8, 1]]) crystalCluster(x, 5.3, 0.8, 0x7fdcff, s, 5);
    for (const s of [-1, 1]) { crystalCluster(s * 5.8, -0.1, 1.4, 0x5a1fc4, 2, 8); lantern(s * 2.5, 2.9, 1.5, 0x9fdcff); }
  },
  () => { // forge : briques sombres, cheminées, métal rouillé et braises
    for (const s of [-1, 1]) {
      pillar('rock', s * 3.4, 5.2, 0.6, 0.75, 0x5a3a2e);
      bake('metal', cyl(0.34, 0.42, 4.6, 16), 0x6a3a24, s * 4.9, 5, -0.6); bake('metal', new THREE.TorusGeometry(0.36, 0.07, 8, 20), IRON, s * 4.9, 7.2, -0.6, { q: eulerQ(Math.PI / 2, 0, 0) });
      bake('light', cyl(0.29, 0.29, 0.05, 16), 0xff5a14, s * 4.9, 7.26, -0.6); glow(s * 4.9, 7.6, -0.6, 0xff5a14, 0.8);
      withFrame(s * 3.9, 0, 3, 0, () => { bake('metal', cyl(0.5, 0.3, 0.45, 14), IRON, 0, 0.95, 0); bake('metal', cyl(0.06, 0.09, 0.8, 8), IRON, 0, 0.4, 0); for (let k = 0; k < 6; k++) bake('light', ball(0.11, 7, 5), k % 2 ? 0xff6a1a : 0xd23a08, Math.cos(k) * 0.24, 1.17, Math.sin(k) * 0.24); glow(0, 1.4, 0, 0xff7a24, 0.9); lampSpots.push(Object.assign(P(0, 1.6, 0), { fire: true })); collide(0, 0.6, 0, 0.35, 0.6, 0.35); });
    }
    box('metal', 0, 5.2, 0.6, 3.6, 0.3, 0.4, 0x4a4038);
    for (let k = 0; k < 13; k++) bake('metal', ball(0.06, 7, 5), 0x9aa1ad, -3 + k * 0.5, 5.2, 1.02);
  },
  () => { // ruine envahie par la forêt
    for (const s of [-1, 1]) {
      bake('wood', cyl(0.24, 0.42, 5.4, 9), 0x4f4a35, s * 3.1, 2.3, 0.9, { q: eulerQ(0, 0, s * 0.12), warp: 0.1, freq: 1.4 }); collide(s * 3.1, 2.3, 0.9, 0.3, 2.4, 0.3);
      for (let k = 0; k < 4; k++) bake('wood', cyl(0.05, 0.13, 2.6, 7), 0x4f4a35, s * (2.9 + k * 0.4), 0.6, 1.2 + k * 0.2, { q: eulerQ(0.5 - k * 0.25, 0, s * (0.7 + k * 0.16)), warp: 0.08, freq: 1.5 });
      lantern(s * 2.4, 2.8, 1.5, 0x8fe08a);
      withFrame(s * 4, 0, 2.2, 0, () => mushrooms(0x5fe08a));
    }
    bake('wood', cyl(0.34, 0.3, 7.6, 9), 0x4f4a35, 0, 4.95, 0.9, { q: LAY, warp: 0.14, freq: 1.2 });
    for (let k = 0; k < 26; k++) { const x = between(-3.4, 3.4), l = between(0.3, Math.abs(x) > 2.4 ? 2.2 : 0.75); bake('fur', cyl(0.018, 0.03, l, 5), 0x3f6b35, x, 4.8 - l / 2, 1 + between(-0.3, 0.35)); bake('fur', ball(0.09, 6, 5), 0x4f8a42, x, 4.8 - l, 1); }
    for (let k = 0; k < 9; k++) bake('fur', ball(between(0.25, 0.5), 9, 7), 0x3f6b35, between(-3.5, 3.5), 5.2, 0.9, { warp: 0.12, freq: 3 });
  },
  () => { // portail monumental d'ambre
    for (const s of [-1, 1]) {
      box('rock', s * 3.8, 3.4, 0.6, 0.95, 3.9, 1, 0x9a8a68, { warp: 0.04, freq: 1.2 }); box('rock', s * 3.8, 7.1, 0.6, 1.2, 0.28, 1.25, 0x7d6a48, { warp: 0.02 });
      box('light', s * 3.8, 3.6, 1.72, 0.2, 1.6, 0.03, 0xffa82a, flat); for (const y of [1.6, 3.6, 5.6]) box('rock', s * 3.8, y, 1.7, 0.62, 0.1, 0.1, 0x7d6a48, flat);
      crystalCluster(s * 3.8, 7.3, 0.6, 0xff8a1f, 1.7, 7);
      lantern(s * 2.45, 3.1, 1.7, 0xffcf6a);
      box('rock', s * 6.6, 1.3, 1, 0.6, 1.8, 0.6, 0x9a8a68, { warp: 0.05 }); crystalCluster(s * 6.6, 3, 1, 0xfff0a0, 1.2, 6);
    }
    box('rock', 0, 5.9, 0.6, 3.9, 0.7, 0.95, 0x9a8a68, { warp: 0.04, freq: 1.2 });
    box('rock', 0, 6.95, 0.6, 2.4, 0.45, 0.85, 0x7d6a48, { warp: 0.04 });
  }
];
const HEIGHT = [5.85, 5.35, 6.6, 6.55, 6.35, 6.5, 5.9], FRONT = [1.24, 1.68, 1.42, 1.7, 1.12, 1.1, 1.66];
function mineEntrance(mine, i) {
  const f = FRAMES[i], side = i % 2 ? 1 : -1, st = STYLE[i];
  // Pose un objet dans le repère de la mine, à hauteur du sol
  const local = (x, z, a, fn) => withFrame(x, heightAt(...toWorld(f, x, z)) - f.y, z, a, fn);
  withFrame(f.x, f.y, f.z, f.a, () => {
    PORTAL[i]();
    box('wood', 0, HEIGHT[i], FRONT[i] - 0.05, 2.35, 0.72, 0.05, DARK, flat);
    sign(mine.name, 0, HEIGHT[i], FRONT[i] + 0.03, 4.5, 1.34, { size: 104, lines: [`${mine.title}  ·  niveaux ${mine.levels[0]} à ${mine.levels[1]}`], bg: st.sign[0], fg: st.sign[1] });
    sign('SORTIE', 0, 3.3, -5.1, 1.7, 0.45, { ry: Math.PI, size: 150, fg: '#90e0a5' });
    for (const s of [-1, 1]) { local(s * 5.2, 2.6, 0, () => crystalCluster(0, -0.1, 0, mine.colors[s > 0 ? 1 : 0], 1, 6)); local(s * 7.4, 3.4, rand() * 6, () => boulder(between(0.7, 1.3), mine.rock)); }
    // Chantier devant l'entrée, différent à chaque mine
    local(side * 5.6, 7.4, 0.3 + i * 0.2, () => wagon([0x8a4a35, 0x7a2f2a, 0x59636f, 0x4a6a8a, 0x3a2f2a, 0x4f6b42, 0x9a7a3a][i], (x, y, z) => crystalCluster(x, y - 0.1, z, mine.colors[0], 0.55, 6)));
    local(-side * 5.4, 6.2, 0.7, () => { crate(0.4); if (i !== 3) withFrame(0.95, 0, 0.2, 1, () => crate(0.3)); if (i % 3 !== 1) withFrame(0.1, 0, 1.1, 0, () => barrel()); });
    if (i !== 5) local(-side * 5.2, 10.2, side * 1.2, toolRack);
    if (i > 1) { local(side * 6.4, 10.4, 0.4, rope); local(side * 5.8, 11, 0, bucket); }
    local(4.6, 11.5, Math.PI, () => lampPost());
    local(-4.6, 4.6, 0, () => lampPost());
  });
}
const portals = () => MINES.forEach(mineEntrance);

export { STYLE, portals };
