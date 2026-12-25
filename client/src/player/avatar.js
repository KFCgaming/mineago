// MINEAGO : gorille mineur sans jambes, modèle original. Chaque membre est fusionné pour rester léger à plusieurs.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CONFIG } from '../../../shared/config.js';
import { V3, UP, scene } from '../core/engine.js';
import { Q as GFX } from '../core/quality.js';
import { addFur } from './fur.js';
import { MATERIALS, noise3 } from '../world/materials.js';
import { findCosmetic } from '../../../shared/cosmetics.js';
import { makeWear, makeGlasses, makeBag } from './wear.js';

const { map, normalMap } = MATERIALS.fur.material;
const furMaterial = new THREE.MeshLambertMaterial({ vertexColors: true, map, normalMap, normalScale: new THREE.Vector2(1.5, 1.5) });
const plainMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5 });
// En première personne : invisible, mais projette toujours son ombre
const ghost = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
// Finesse des formes : 1 pour soi, moins pour les autres joueurs
let detail = 1;
const lathe = (points, seg = 20) => new THREE.LatheGeometry(points.map(p => new THREE.Vector2(p[0], p[1])), Math.max(8, Math.round(seg * detail)));
const ball = (a = 18, b = 13) => new THREE.SphereGeometry(1, Math.max(6, Math.round(a * detail)), Math.max(4, Math.round(b * detail)));
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler();

/* ---------- Modelage ---------- */
// Liste de formes [géométrie, couleur, position, échelle, rotation, touffes de poils]
function sculpt(list) {
  const kinds = { fur: [], plain: [] };
  for (const [geo, tint, p, s = [1, 1, 1], r = [0, 0, 0], tuft = 0] of list) {
    const g = geo.clone();
    g.applyMatrix4(M.compose(new V3(...p), Q.setFromEuler(E.set(...r)), new V3(...s)));
    const a = g.attributes.position, normal = g.attributes.normal, n = a.count;
    if (tuft) {
      for (let i = 0; i < n; i++) {
        const x = a.getX(i), y = a.getY(i), z = a.getZ(i), k = (noise3(x * 26 + 40, y * 15 + 40, z * 26 + 40) - 0.35) * tuft;
        a.setXYZ(i, x + normal.getX(i) * k, y + normal.getY(i) * k, z + normal.getZ(i) * k);
      }
      g.computeVertexNormals();
    }
    const fur = ['main', 'dark', 'light'].includes(tint);
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    kinds[fur ? 'fur' : 'plain'].push({ g, tint, n, shade: Array.from({ length: n }, (_, i) => fur ? 0.82 + noise3(a.getX(i) * 12, a.getY(i) * 12, a.getZ(i) * 12) * 0.36 : 1) });
  }
  return Object.entries(kinds).filter(([, l]) => l.length).map(([kind, l]) => ({ kind, geometry: mergeGeometries(l.map(x => x.g)), ranges: l.map(({ tint, n, shade }) => ({ tint, n, shade })) }));
}
const FIXED = { skin: 0x5b4a48, face: 0x77605a, palm: 0x8a716a, white: 0xf4f0e6, amber: 0xc77d1e, black: 0x0b0a0d, cloth: 0x31496b, seam: 0xd79a2b, patch: 0x243851, brass: 0xe0a93a, helmet: 0xf0a51e, steel: 0x5b606c, mouth: 0x3a2624 };
const color = new THREE.Color();
// Copie coloriable d'une forme
function tinted(part) {
  const g = part.geometry.clone();
  return { mesh: new THREE.Mesh(g, part.kind === 'fur' ? furMaterial : plainMaterial), part };
}
function paint({ mesh, part }, main) {
  const c = mesh.geometry.attributes.color;
  let o = 0;
  for (const { tint, n, shade } of part.ranges) {
    if (tint === 'main') color.set(main); else if (tint === 'dark') color.set(main).multiplyScalar(0.5); else if (tint === 'light') color.set(main).lerp(new THREE.Color(0xffffff), 0.28); else color.set(FIXED[tint]);
    for (let i = 0; i < n; i++) c.setXYZ(o++, color.r * shade[i], color.g * shade[i], color.b * shade[i]);
  }
  c.needsUpdate = true;
}
const both = fn => [-1, 1].flatMap(fn);
const kits = new Map();
function bodyKit(quality) {
  if (kits.has(quality)) return kits.get(quality);
  detail = quality;
  const HEAD = sculpt([
  [ball(26, 20), 'main', [0, 0.012, 0.02], [0.182, 0.182, 0.182], [0, 0, 0], 0.022],
  [ball(16, 10), 'main', [0, 0.135, 0.03], [0.075, 0.07, 0.15], [0.12, 0, 0], 0.02], // crête du crâne
  [ball(18, 12), 'dark', [0, -0.12, -0.02], [0.13, 0.085, 0.12], [0, 0, 0], 0.03], // barbe
  [ball(22, 14), 'skin', [0, -0.002, -0.105], [0.137, 0.098, 0.085]],
  [ball(20, 12), 'skin', [0, 0.056, -0.142], [0.138, 0.034, 0.058], [0.2, 0, 0]], // arcade
  [ball(22, 14), 'face', [0, -0.082, -0.14], [0.104, 0.07, 0.092]], // museau
  [ball(16, 10), 'skin', [0, -0.034, -0.196], [0.058, 0.032, 0.034]],
  [new THREE.TorusGeometry(0.07, 0.005, 6, 20, 2.3), 'mouth', [0, -0.05, -0.209], [1, 0.75, 1], [0.32, 0, Math.PI + 0.42]],
  ...both(s => [
    [ball(14, 10), 'white', [s * 0.055, 0.016, -0.168], [0.031, 0.029, 0.024]],
    [ball(12, 9), 'amber', [s * 0.054, 0.014, -0.183], [0.0185, 0.0195, 0.0125]],
    [ball(10, 8), 'black', [s * 0.0535, 0.0135, -0.1915], [0.0098, 0.0108, 0.0065]],
    [ball(8, 6), 'white', [s * 0.049, 0.021, -0.1955], [0.0036, 0.0036, 0.003]],
    [ball(14, 8), 'skin', [s * 0.056, 0.037, -0.171], [0.034, 0.013, 0.026], [0.25, 0, -s * 0.12]], // paupière
    [ball(10, 8), 'black', [s * 0.021, -0.036, -0.2245], [0.0125, 0.0085, 0.008], [0, 0, s * 0.35]],
    [ball(14, 10), 'skin', [s * 0.186, -0.012, 0.012], [0.024, 0.045, 0.036]],
    [ball(10, 8), 'face', [s * 0.2, -0.012, 0.004], [0.012, 0.028, 0.02]],
    [ball(14, 10), 'main', [s * 0.128, -0.07, -0.045], [0.055, 0.08, 0.075], [0, 0, s * 0.25], 0.022] // favoris
  ])
]);
const HELMET = sculpt([
  [new THREE.SphereGeometry(0.21, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2), 'helmet', [0, 0.074, 0.012]],
  [new THREE.CylinderGeometry(0.24, 0.246, 0.016, 28), 'helmet', [0, 0.076, -0.01]],
  [ball(16, 10), 'helmet', [0, 0.155, 0.012], [0.03, 0.14, 0.205]],
  [new THREE.CylinderGeometry(0.05, 0.057, 0.06, 18), 'steel', [0, 0.155, -0.2], [1, 1, 1], [Math.PI / 2, 0, 0]],
  [new THREE.TorusGeometry(0.05, 0.007, 6, 18), 'brass', [0, 0.155, -0.232]]
]);
const TORSO = sculpt([
  [lathe([[0.001, -0.665], [0.1, -0.65], [0.158, -0.58], [0.178, -0.48], [0.2, -0.36], [0.215, -0.26], [0.18, -0.17], [0.1, -0.11], [0.001, -0.1]], 26), 'main', [0, 0, 0.03], [1.16, 1, 1], [0, 0, 0], 0.028],
  ...both(s => [
    [ball(16, 12), 'main', [s * 0.215, -0.235, 0.03], [0.108, 0.1, 0.105], [0, 0, -s * 0.3], 0.03],
    [ball(16, 10), 'skin', [s * 0.08, -0.27, -0.125], [0.09, 0.075, 0.06], [0.15, -s * 0.25, 0]], // pectoraux
    [ball(14, 10), 'light', [s * 0.1, -0.3, 0.17], [0.1, 0.15, 0.05], [0, 0, 0], 0.03], // dos argenté
    // bretelles
    [new THREE.TorusGeometry(0.165, 0.021, 6, 16, Math.PI), 'cloth', [s * 0.105, -0.355, 0.02], [1.12, 1.25, 1.2], [0, Math.PI / 2, 0]],
    [new THREE.CylinderGeometry(0.023, 0.023, 0.012, 12), 'brass', [s * 0.1, -0.375, -0.186], [1, 1, 1], [Math.PI / 2, 0, 0]]
  ]),
  // Salopette de mineur
  [lathe([[0.001, -0.69], [0.115, -0.675], [0.176, -0.6], [0.196, -0.5], [0.207, -0.44], [0.2, -0.432]], 26), 'cloth', [0, 0, 0.03], [1.16, 1, 1]],
  [lathe([[0.2, -0.452], [0.211, -0.446], [0.211, -0.436], [0.2, -0.43]], 26), 'seam', [0, 0, 0.03], [1.16, 1, 1]],
  [new THREE.CylinderGeometry(0.2, 0.2, 0.16, 12, 1, false, Math.PI - 0.55, 1.1), 'cloth', [0, -0.42, 0.015], [1.1, 1, 1.04]],
  [new THREE.BoxGeometry(0.12, 0.08, 0.012), 'patch', [0, -0.45, -0.199]],
  [new THREE.BoxGeometry(0.12, 0.006, 0.014), 'seam', [0, -0.412, -0.2]]
]);
// Membres d'une longueur de 1, étirés entre les articulations
const UPPER = sculpt([[lathe([[0.001, -0.53], [0.09, -0.47], [0.088, -0.2], [0.072, 0.2], [0.068, 0.48], [0.001, 0.53]], 16), 'main', [0, 0, 0], [1, 1, 1], [0, 0, 0], 0.014]]);
const LOWER = sculpt([[lathe([[0.001, -0.54], [0.074, -0.47], [0.092, -0.2], [0.086, 0.12], [0.062, 0.4], [0.052, 0.5], [0.001, 0.52]], 16), 'dark', [0, 0, 0], [1, 1, 1], [0, 0, 0], 0.02]]);
const finger = new THREE.CapsuleGeometry(0.0185, 0.042, detail < 1 ? 2 : 4, detail < 1 ? 6 : 10);
finger.rotateX(Math.PI / 2);
finger.translate(0, 0, -0.028);
// Deux poses de main : ouverte et fermée
const HANDS = [-1, 1].map(side => [0.12, 1.15].map(curl => sculpt([
  [ball(14, 10), 'dark', [0, 0.006, 0.042], [0.062, 0.05, 0.055], [0, 0, 0], 0.016],
  [ball(14, 10), 'skin', [0, 0.004, -0.01], [0.06, 0.03, 0.062]],
  [ball(12, 8), 'palm', [0, -0.013, -0.012], [0.05, 0.018, 0.05]],
  ...[-1.5, -0.5, 0.5, 1.5].map(f => [finger, 'skin', [f * 0.031, 0, -0.06 + Math.abs(f) * 0.006], [1, 1, 1], [-curl, -f * 0.09, 0]]),
  [finger, 'skin', [-side * 0.054, -0.006, -0.002], [1, 1, 0.9], [-curl * 0.4, side * 0.85, 0]]
])));
  const kit = { HEAD, HELMET, TORSO, UPPER, LOWER, HANDS };
  kits.set(quality, kit);
  return kit;
}

function createAvatar(first, quality = 1) {
  const { HEAD, HELMET, TORSO, UPPER, LOWER, HANDS } = bodyKit(quality);
  const root = new THREE.Group(), head = new THREE.Group(), torso = new THREE.Group(), helmet = new THREE.Group(), painted = [], furs = [];
  const add = (parent, parts) => parts.map(p => { const t = tinted(p); painted.push(t); parent.add(t.mesh); if (p.kind === 'fur') { const f = addFur(t.mesh); if (f) furs.push(f); } return t.mesh; });
  const limb = parts => { const g = new THREE.Group(); add(g, parts); root.add(g); return g; };
  add(head, HEAD); add(helmet, HELMET); add(torso, TORSO);
  head.add(helmet);
  const bulb = new THREE.Mesh(new THREE.CylinderGeometry(0.041, 0.041, 0.012, 18), new THREE.MeshBasicMaterial({ color: 0x777777 }));
  bulb.position.set(0, 0.155, -0.232);
  bulb.rotation.x = Math.PI / 2;
  helmet.add(bulb);
  root.add(head, torso);
  const arms = [0, 1].map(i => {
    const upper = limb(UPPER), lower = limb(LOWER), hand = new THREE.Group(), poses = HANDS[i].map(p => { const g = new THREE.Group(); add(g, p); hand.add(g); return g; });
    root.add(hand);
    return { side: i ? 1 : -1, upper, lower, hand, poses };
  });
  let current = null;
  const recolor = c => { if (c === current) return; current = c; for (const p of painted) paint(p, c); };
  recolor(first);

  const yq = new THREE.Quaternion(), e = new THREE.Euler(), sh = new V3(), el = new V3(), dir = new V3(), out = new V3();
  const place = (mesh, a, b) => {
    dir.subVectors(b, a);
    const l = Math.max(0.001, dir.length());
    mesh.position.addVectors(a, b).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(UP, dir.divideScalar(l));
    mesh.scale.set(1, l, 1);
  };
  // Ombres : en ultra seulement, car celle du soleil doit alors être refaite en continu
  const shadows = () => root.traverse(o => { if (!o.isMesh || o.userData.noAO) return; o.receiveShadow = GFX.high; o.castShadow = GFX.ultra; });
  let masked = false;
  const mask = on => {
    masked = on;
    for (const part of [head, torso]) part.traverse(o => {
      if (!o.isMesh) return;
      if (o.isInstancedMesh) { o.visible = !on; return; }
      if (on) { o.userData.real = o.material; o.material = ghost; } else { o.material = o.userData.real; o.userData.real = null; }
      o.userData.noAO = on;
    });
  };
  const worn = {}, bag = { type: -1, kit: null };
  const swap = (slot, id, parents, make) => {
    if (worn[slot]?.id === id) return;
    worn[slot]?.list.forEach(m => m.removeFromParent());
    worn[slot] = { id, list: id ? parents.map(p => { const m = make(); p.add(m); return m; }) : [] };
  };
  return {
    root, bulb, arms, head,
    // Applique les cosmétiques équipés
    setLook(look) {
      if (masked) mask(false);
      const glasses = look.extra === 'lunettes';
      recolor(findCosmetic(look.color)?.color ?? first);
      helmet.visible = look.hat === 'casque';
      swap('hat', look.hat, [head], () => makeWear('hat', look.hat));
      swap('arms', look.arms, arms.map(a => a.hand), () => makeWear('arms', look.arms));
      swap('extra', look.extra, [glasses ? head : torso], () => glasses ? makeGlasses() : makeWear('extra', look.extra));
      shadows();
    },
    // fill : remplissage du sac, de 0 à 1
    setBag(type, fill, gemColor) {
      if (masked) mask(false);
      if (bag.type !== type) { bag.kit?.root.removeFromParent(); bag.kit = makeBag(type); bag.type = type; torso.add(bag.kit.root); shadows(); }
      bag.kit.gems.forEach((m, i) => { m.visible = fill * bag.kit.gems.length > i; m.material.color.set(gemColor); m.material.emissive.set(gemColor); });
    },
    firstPerson(on) { if (!GFX.ultra) head.visible = torso.visible = !on; else if (on !== masked) mask(on); },
    // Les couches de poils ne se voient que de près
    setFur(on) { for (const f of furs) f.visible = on; },
    // eye : hauteur des yeux choisie par le joueur
    pose(headPos, headQ, hands, eye = 0.73) {
      const fit = Math.min(1.35, eye / 0.73);
      head.position.copy(headPos); head.quaternion.copy(headQ);
      e.setFromQuaternion(headQ, 'YXZ');
      yq.setFromAxisAngle(UP, e.y);
      torso.position.copy(headPos); torso.quaternion.copy(yq); torso.scale.set(1, fit, 1);
      arms.forEach((a, i) => {
        sh.set(a.side * 0.235, -0.235 * fit, 0.03).applyQuaternion(yq).add(headPos);
 const p = hands[i].pos, bend = Math.max(0.05, 0.32 - sh.distanceTo(p) * 0.26);
        out.set(a.side * bend, -bend * 0.4, bend * 0.5).applyQuaternion(yq);
 el.addVectors(sh, p).multiplyScalar(0.5).add(out);
        place(a.upper, sh, el); place(a.lower, el, p);
 a.hand.position.copy(p); a.hand.quaternion.copy(hands[i].quat);
 const closed = !!(hands[i].grip || hands[i].held);
 a.poses[0].visible = !closed; a.poses[1].visible = closed;
      });
    }
  };
}
const avatar = createAvatar(CONFIG.playerColor);
scene.add(avatar.root);
const blob = new THREE.Mesh(new THREE.CircleGeometry(0.34, 24), new THREE.MeshBasicMaterial({ color: 0x05070c, transparent: true, opacity: 0.35, depthWrite: false }));
blob.rotation.x = -Math.PI / 2;
scene.add(blob);

export { createAvatar, avatar, blob };
