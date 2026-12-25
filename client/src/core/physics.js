// MINEAGO : Collisions : sphères contre boîtes, sphères et surface continue du terrain.
import * as THREE from 'three';
import { V3, UP } from './engine.js';

// Les obstacles sont rangés par cases de 4 m : seuls les plus proches sont testés
const cells = new Map(), CELL = 4, NONE = [];
const keyOf = (i, j) => (i + 512) * 1024 + j + 512;
let tagged = null; // les obstacles d'un décor de saison sont notés pour pouvoir être retirés
const tagColliders = list => { tagged = list; };
function insert(c, margin) {
  tagged?.push(c);
  const b = c.bound + margin, lo = v => Math.floor((v - b) / CELL), hi = v => Math.floor((v + b) / CELL);
  for (let i = lo(c.center.x); i <= hi(c.center.x); i++) for (let j = lo(c.center.z); j <= hi(c.center.z); j++) {
    const k = keyOf(i, j);
    if (!cells.has(k)) cells.set(k, []);
    cells.get(k).push(c);
  }
  return c;
}
// margin : distance que l'obstacle peut parcourir (portes coulissantes)
function addBoxCollider(x, y, z, hx, hy, hz, quaternion = null, margin = 0.5) {
  return insert({ center: new V3(x, y, z), half: new V3(hx, hy, hz), bound: Math.hypot(hx, hy, hz), off: false,
    q: quaternion ? quaternion.clone() : null, iq: quaternion ? quaternion.clone().invert() : null }, margin);
}
function addSphereCollider(x, y, z, r) {
  return insert({ center: new V3(x, y, z), sphere: r, bound: r, off: false }, 0.5);
}
// Fonction (x, y, z) => distance à la roche, positive dans l'air
let field = null;
function setField(fn) { field = fn; }

const contacts = Array.from({ length: 24 }, () => new V3());
let contactCount = 0;
const cA = new V3(), cB = new V3(), cN = new V3();
const clamp = THREE.MathUtils.clamp;

function pushOut(p, push) {
  p.addScaledVector(cN, push);
  if (contactCount < contacts.length) contacts[contactCount++].copy(cN);
}
// Sort une sphère des obstacles. Remplit "contacts" avec les normales touchées.
function resolveSphere(p, r) {
  contactCount = 0;
  for (let pass = 0; pass < 2; pass++) {
    let any = false;
    for (const c of cells.get(keyOf(Math.floor(p.x / CELL), Math.floor(p.z / CELL))) || NONE) {
      if (c.off) continue;
      cA.subVectors(p, c.center);
      const reach = c.bound + r, d2 = cA.lengthSq();
      if (d2 >= reach * reach) continue;
      let push;
      if (c.sphere) {
 const d = Math.sqrt(d2);
 if (d > 1e-5) cN.copy(cA).divideScalar(d); else cN.copy(UP);
 push = reach - d;
      } else {
 if (c.iq) cA.applyQuaternion(c.iq);
        const h = c.half;
        cB.set(clamp(cA.x, -h.x, h.x), clamp(cA.y, -h.y, h.y), clamp(cA.z, -h.z, h.z));
 cN.subVectors(cA, cB);
        const l2 = cN.lengthSq();
        if (l2 >= r * r) continue;
        if (l2 > 1e-10) {
   const l = Math.sqrt(l2);
   cN.divideScalar(l);
          push = r - l;
        } else {
          const dx = h.x - Math.abs(cA.x), dy = h.y - Math.abs(cA.y), dz = h.z - Math.abs(cA.z);
          if (dx <= dy && dx <= dz) { cN.set(Math.sign(cA.x) || 1, 0, 0); push = dx + r; }
          else if (dy <= dz) { cN.set(0, Math.sign(cA.y) || 1, 0); push = dy + r; }
   else { cN.set(0, 0, Math.sign(cA.z) || 1); push = dz + r; }
        }
        if (c.q) cN.applyQuaternion(c.q);
      }
      pushOut(p, push);
      any = true;
    }
    if (field) {
      const d = field(p.x, p.y, p.z), e = 0.18;
      if (d < r) {
        cN.set(field(p.x + e, p.y, p.z) - field(p.x - e, p.y, p.z), field(p.x, p.y + e, p.z) - field(p.x, p.y - e, p.z),
   field(p.x, p.y, p.z + e) - field(p.x, p.y, p.z - e));
        if (cN.lengthSq() < 1e-8) cN.copy(UP); else cN.normalize();
 pushOut(p, r - d);
 any = true;
      }
    }
    if (!any) break;
  }
  return contactCount > 0;
}

// Déplace une sphère par petits pas et s'arrête au premier obstacle.
const sStep = new V3();
function sweep(start, delta, r, out) {
  const n = Math.max(1, Math.ceil(delta.length() / (r * 0.6)));
  sStep.copy(delta).divideScalar(n);
  out.copy(start);
  for (let i = 0; i < n; i++) {
    out.add(sStep);
    if (resolveSphere(out, r)) return true;
  }
  return false;
}

export { tagColliders, addBoxCollider, addSphereCollider, setField, contacts, contactCount, resolveSphere, sweep };
