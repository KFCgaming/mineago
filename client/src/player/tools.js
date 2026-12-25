// MINEAGO : pioches (sept matières) et bâtons du staff. Manche vers +y, pointe vers -z.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { envMap } from '../world/sky.js';
import { noise3 } from '../world/materials.js';
import { kit, wood, metal, gem, fur, S, C, T } from './wear.js';

const V = THREE.Vector3;
const handleLine = new THREE.CatmullRomCurve3([[0, -0.2, 0.012], [0, -0.05, -0.006], [0, 0.18, 0.004], [0, 0.4, -0.004], [0, 0.6, 0]].map(p => new V(...p)));
// Manche ovale et légèrement courbe, plus épais en bas et sous le fer
function handleGeometry() {
  const g = new THREE.TubeGeometry(handleLine, 26, 0.021, 14), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i), t = (y + 0.2) / 0.8, k = 0.86 + 0.42 * Math.max(0, 1 - t * 5) + 0.25 * Math.max(0, t * 5 - 4) + (noise3(p.getX(i) * 60, y * 12, p.getZ(i) * 60) - 0.5) * 0.1;
    p.setX(i, p.getX(i) * k * 0.82); p.setZ(i, p.getZ(i) * k * 1.18);
  }
  g.computeVertexNormals();
  return g;
}
// Fer forgé : profil en croissant, une pointe devant (-z), une panne plate derrière (+z)
function headGeometry(facet) {
  const top = [], low = [], N = facet ? 7 : 16, arc = t => 0.5 + 0.085 * (1 - t * t) - 0.05 * Math.abs(t) ** 3;
  for (let i = 0; i <= N; i++) { // t de -1 (pointe) à 1 (panne)
    const t = i / N * 2 - 1, thick = (t < 0 ? 0.046 * (1 + t) ** 0.62 : 0.046 - 0.012 * t) + 0.002, z = t < 0 ? t * 0.36 : t * 0.27;
    top.push([z, arc(t) + thick]); low.unshift([z, arc(t) - thick * 0.85]);
  }
  const shape = new THREE.Shape([...top, ...low].map(p => new THREE.Vector2(p[0], p[1])));
  const g = new THREE.ExtrudeGeometry(shape, { depth: 0.036, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.009, bevelSegments: facet ? 1 : 3, steps: 1 }), p = g.attributes.position;
  g.translate(0, 0, -0.018);
  for (let i = 0; i < p.count; i++) { // la pointe s'affine, la panne s'élargit
    const z = p.getX(i), k = z < 0 ? Math.max(0.12, 1 + z * 2.45) : 1 + Math.max(0, z - 0.06) * 3.4;
    p.setXYZ(i, p.getZ(i) * k, p.getY(i), z);
  }
  g.computeVertexNormals();
  return g;
}
function rainbow(g) {
  const p = g.attributes.position, c = new Float32Array(p.count * 3), col = new THREE.Color();
  for (let i = 0; i < p.count; i++) col.setHSL(((p.getZ(i) + 0.36) / 0.63 + 1) % 1, 0.95, 0.52).toArray(c, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return g;
}
const shiny = o => new THREE.MeshStandardMaterial({ envMap, ...o });
const STYLES = [ // fer, manche, garniture, sangle
  () => ({ head: wood(0xc09464), handle: 0x8a5d39, trim: wood(0x5a3a26), grip: 0xb59a6a }),
  () => ({ head: metal(0xb4bcc8, 0.32), handle: 0x7a4f2e, trim: metal(0x5b606c, 0.4), grip: 0x4a3426 }),
  () => ({ head: shiny({ color: 0x1b1426, roughness: 0.06, metalness: 0.35, envMapIntensity: 2.2, flatShading: true }), handle: 0x3a2a2e, trim: metal(0x6a5a7a, 0.3), grip: 0x5a2f6a, facet: true }),
  () => ({ head: shiny({ color: 0xc8ecf5, roughness: 0.02, metalness: 0.1, envMapIntensity: 2.2, transparent: true, opacity: 0.6 }), handle: 0xb9b4a6, trim: metal(0xcfd8e2, 0.18), grip: 0x3f6f8a }),
  () => ({ head: gem(0x59d9ff), handle: 0x2f4058, trim: metal(0xdfe8f4, 0.15), grip: 0x1f2c44, facet: true }),
  () => ({ head: metal(0xffb81f, 0.16), handle: 0x4a1f1a, trim: metal(0xffd35a, 0.12), grip: 0x7a1f2c }),
  () => ({ head: shiny({ vertexColors: true, roughness: 0.14, metalness: 0.45, emissive: 0x222222 }), handle: 0x1c1e28, trim: metal(0xf2f4fa, 0.1), grip: 0x3a3f58 })
];
const handleShape = handleGeometry(), heads = [headGeometry(false), headGeometry(true)], bright = rainbow(heads[0].clone());
function makePick(level) {
  const k = kit(), st = STYLES[level](), { add } = k;
  add(level === 6 ? bright : heads[st.facet ? 1 : 0], st.head);
  add(handleShape, wood(st.handle));
  // Douille qui serre le manche, coin et rivets
  add(C(0.036, 0.031, 0.12, st.facet ? 6 : 16), st.trim, 0, 0.555, 0).scale.z = 1.25;
  for (const y of [0.5, 0.612]) add(T(0.034, 0.006), st.trim, 0, y, 0, Math.PI / 2).scale.y = 1.25;
  add(new THREE.BoxGeometry(0.012, 0.02, 0.05), wood(0xd8b98a), 0, 0.622, 0);
  for (const s of [-1, 1]) for (const y of [0.53, 0.58]) add(S(0.007, 8, 6), st.trim, s * 0.036, y, 0);
  // Poignée tressée et pommeau
  const wraps = [];
  for (let i = 0; i < 13; i++) { const g = T(0.0245, 0.0058); g.rotateX(Math.PI / 2 + (i % 2 ? 0.2 : -0.2)); g.scale(0.88, 1, 1.2); g.translate(0, -0.125 + i * 0.0135, 0); wraps.push(g); }
  add(mergeGeometries(wraps), fur(st.grip));
  add(S(0.03, 14, 10), level ? st.trim : wood(0x6a4a33), 0, -0.2, 0.012).scale.set(0.9, 0.55, 1.1);
  if (level === 1) for (const z of [-0.09, 0.09]) add(new THREE.BoxGeometry(0.05, 0.012, 0.012), st.trim, 0, 0.6, z);
  if (level === 2) for (let i = 0; i < 4; i++) add(new THREE.ConeGeometry(0.012, 0.055, 5), gem(0x8a3bd8), 0, 0.65 - Math.abs(i - 1.5) * 0.018, (i - 1.5) * 0.05, (i - 1.5) * 0.25);
  if (level === 3) for (const z of [-0.12, 0.12]) add(S(0.012, 12, 9), gem(0x9fe8ff), 0, 0.575, z);
  if (level === 4) { for (let i = 0; i < 6; i++) add(new THREE.OctahedronGeometry(0.02 + (i % 3) * 0.006), gem([0xffffff, 0x59d9ff][i % 2]), (i % 2 ? 1 : -1) * 0.02, 0.635 + (i % 3) * 0.014, (i - 2.5) * 0.026, i, i, 0); add(T(0.026, 0.004), gem(0x59d9ff), 0, 0.1, 0, Math.PI / 2); }
  if (level === 5) { for (const s of [-1, 1]) { add(S(0.014, 12, 9), gem(0xff3048), s * 0.034, 0.556, 0.001); add(T(0.024, 0.004), st.trim, s * 0.022, 0.575, -0.09, 0, Math.PI / 2); add(T(0.024, 0.004), st.trim, s * 0.022, 0.575, 0.09, 0, Math.PI / 2); } for (const y of [0.09, 0.3, 0.46]) add(T(0.0235, 0.005), st.trim, 0, y, 0, Math.PI / 2); }
  if (level === 6) for (let i = 0; i < 7; i++) add(new THREE.OctahedronGeometry(0.013), gem(new THREE.Color().setHSL(i / 7, 1, 0.55).getHex()), 0.024 * (i % 2 ? 1 : -1), 0.12 + i * 0.048, 0);
  k.root.traverse(o => { if (o.isMesh) o.castShadow = true; });
  return k.root;
}

/* Bâton : branche noueuse. leaves : modérateur, feuillage vert ; sinon créateur, sceptre à gemme rouge */
function makeStick(leaves) {
  const k = kit(), { add } = k, line = new THREE.CatmullRomCurve3([[0, -0.34, 0.01], [0.012, -0.16, -0.01], [-0.012, 0.04, 0.012], [0.014, 0.22, -0.008], [-0.004, 0.4, 0.006]].map(p => new V(...p)));
  const g = new THREE.TubeGeometry(line, 34, 0.02, 11), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { // nœuds et écorce
    const y = p.getY(i), c = line.getPoint(Math.min(1, Math.max(0, (y + 0.34) / 0.74))), knot = Math.exp(-(((y + 0.1) / 0.03) ** 2)) + Math.exp(-(((y - 0.17) / 0.025) ** 2)), s = (1.08 - (y + 0.34) * 0.62) * (1 + knot * 0.45 + (noise3(p.getX(i) * 90, y * 24, p.getZ(i) * 90) - 0.5) * 0.35);
    p.setXYZ(i, c.x + (p.getX(i) - c.x) * s, y, c.z + (p.getZ(i) - c.z) * s);
  }
  g.computeVertexNormals();
  const bark = wood(leaves ? 0x7a5230 : 0x3d2420);
  add(g, bark);
  const wraps = [];
  for (let i = 0; i < 9; i++) { const r = T(0.0245, 0.0052); r.rotateX(Math.PI / 2 + 0.22); r.translate(0, -0.28 + i * 0.0125, 0.004); wraps.push(r); }
  add(mergeGeometries(wraps), fur(leaves ? 0xb59a6a : 0xb8862e));
  if (leaves) {
    for (const [x, y, z, a, b, l] of [[0.04, 0.22, 0, 0, -0.85, 0.15], [-0.035, 0.3, 0.02, 0.4, 0.8, 0.12], [0.02, 0.36, -0.03, -0.7, -0.3, 0.1]]) add(C(0.004, 0.009, l, 7), bark, x, y, z, a, 0, b);
    const leaf = new THREE.Shape();
    leaf.moveTo(0, 0); leaf.quadraticCurveTo(0.034, 0.03, 0, 0.1); leaf.quadraticCurveTo(-0.034, 0.03, 0, 0);
    const flat = new THREE.ShapeGeometry(leaf, 5), q = flat.attributes.position;
    for (let i = 0; i < q.count; i++) q.setZ(i, Math.abs(q.getX(i)) * 0.55 - q.getY(i) ** 2 * 2.2);
    flat.computeVertexNormals();
    const tones = [0x4fae57, 0x3c8f48, 0x79bf4a].map(c => fur(c));
    for (let i = 0; i < 22; i++) { const a = i * 2.4, y = 0.2 + i * 0.0105, r = 0.012 + (i % 4) * 0.014; add(flat, tones[i % 3], Math.cos(a) * r, y, Math.sin(a) * r, 0, 0, 0).quaternion.setFromEuler(new THREE.Euler(0, -a + Math.PI / 2, 0)).multiply(new THREE.Quaternion().setFromAxisAngle(new V(1, 0, 0), 0.75 + (i % 3) * 0.25)); }
  } else {
    const gold = metal(0xffc02e, 0.18);
    for (const y of [-0.34, 0.12, 0.3, 0.385]) add(T(0.022, 0.006), gold, 0.004, y, 0, Math.PI / 2);
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; add(T(0.045, 0.0065, Math.PI * 0.85), gold, Math.cos(a) * 0.012, 0.445, Math.sin(a) * 0.012, 0, -a, -0.35); }
    add(new THREE.OctahedronGeometry(0.036, 0), gem(0xff2338), -0.004, 0.455, 0.006).scale.y = 1.45;
  }
  return k.root;
}

export { makePick, makeStick };
