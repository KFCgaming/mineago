// MINEAGO : cycle jour et nuit, et éclairage selon le lieu (vallée, bâtiment, mine).
import * as THREE from 'three';
import { settings } from '../core/settings.js';
import { Q } from '../core/quality.js';
import { look } from '../core/post.js';
import { V3, renderer, scene, hemi, sun, roomLight } from '../core/engine.js';
import { player, state } from '../player/player.js';
import { layouts } from '../../../shared/caves.js';
import { smooth, mix } from '../../../shared/noise.js';
import { sky } from './sky.js';
import { MATERIALS } from './materials.js';
import { halo } from './builder.js';
import { lampSpots } from './props.js';
import { placeOf, caveDepth, STAFF } from './terrain.js';
import { lanterns } from './caves.js';
import { updateGround } from './terrain.js';
import { updateForest } from './forest.js';
import { updateRivers } from './rivers.js';
import { updateDecor } from './decor.js';
import { theme } from './theme.js';
import { waterAt } from './water.js';

const CYCLE = 20 * 60; // durée d'une journée complète, en secondes
const clock = { offset: 0, shift: 0 }; // réglés par le serveur : tout le monde voit la même heure
// 0 = minuit, 0.25 = lever, 0.5 = midi, 0.75 = coucher
const timeOfDay = () => (((Date.now() + clock.offset) / 1000 / CYCLE + clock.shift) % 1 + 1) % 1;
const hourText = () => { const m = Math.floor(timeOfDay() * 1440); return `${String(Math.floor(m / 60)).padStart(2, '0')} h ${String(m % 60).padStart(2, '0')}`; };

const C = hex => new THREE.Color(hex);
const warm = C(0xffa257), noon = C(0xfff1dc), moonlight = C(0x7f9cff), hemiDay = C(0xbcd2ff), hemiNight = C(0x3c4f8c), hemiMine = C(0x8f96b8);
const fogDay = C(0xa9bcd8), fogNight = C(0x0d1428), fogDusk = C(0x9a6f78), fogMine = C(0x030306), fogLava = C(0x120402), fogWater = C(0x06303a), fog = C(0);
const sunDir = new V3(), drawn = new V3(), lodgeSpot = new V3(0, 3.9, 10), staffSpot = new V3(STAFF.x, 2.7, STAFF.z - 0.5);
const shadowSpot = new V3(1e6, 0, 0), spooky = C(0x7a5566), FAR = Q.pick(400, 620, 760);
let indoorBlend = 1, waterBlend = 0, litSpot = null, sinceShadow = 9, day = 1;

function updateDaylight(dt) {
  const t = timeOfDay(), angle = (t - 0.25) * Math.PI * 2, place = placeOf(player.head), indoors = place === -1 || place === -3, k = 1 - Math.exp(-3 * dt);
  sunDir.set(Math.cos(angle) * 0.86, Math.sin(angle) * 0.82, 0.5).normalize();
  day = smooth(sunDir.y, -0.12, 0.28);
  const glow = smooth(sunDir.y, -0.25, 0.02) * (1 - smooth(sunDir.y, 0.05, 0.45)), night = sunDir.y < -0.02;
  sky.material.uniforms.sunDir.value.copy(sunDir);
  sky.material.uniforms.day.value = day;
  sky.material.uniforms.glow.value = glow;
  sky.material.uniforms.time.value += dt;
  sky.position.copy(player.head);

  const deep = state.mineBlend += ((place >= 0 ? smooth(caveDepth(player.head), 3, 13) : 0) - state.mineBlend) * k;
  indoorBlend += ((indoors ? 1 : 0) - indoorBlend) * k;
  waterBlend += ((waterAt(player.head) ? 1 : 0) - waterBlend) * (1 - Math.exp(-10 * dt));

  // Informations pour les effets d'image, et l'œil qui s'habitue à l'obscurité
  Object.assign(look, { deep, day, glow, water: waterBlend, time: look.time + dt });
  look.sunDir.copy(sunDir);
  renderer.toneMappingExposure = mix(1.05, 1.35, deep);

  // La lumière directe vient du soleil, puis de la lune. L'ombre n'est refaite que lorsque l'astre a assez bougé.
  if (night) sunDir.negate();
  if (sunDir.y < 0.14) { sunDir.y = 0.14; sunDir.normalize(); }
  sinceShadow += dt;
  // Elle accompagne aussi le joueur dans la vallée, par pas de 14 m
  const moved = Math.hypot(player.head.x - shadowSpot.x, player.head.z - shadowSpot.z) > 14, grown = updateForest(player.head, deep);
  if (((drawn.dot(sunDir) < 0.9994 && (sinceShadow > 4 || drawn.dot(sunDir) < 0.98)) || moved || grown) && deep < 0.5) {
    drawn.copy(sunDir);
    if (moved) shadowSpot.set(Math.round(player.head.x), Math.round(player.head.y), Math.round(player.head.z));
    sun.target.position.copy(shadowSpot);
    sun.position.copy(sunDir).multiplyScalar(125).add(shadowSpot);
    sun.shadow.needsUpdate = true;
    sinceShadow = 0;
  }
  const edge = Math.abs(Math.sin(angle)), power = night ? 0.7 * smooth(edge, 0.05, 0.3) : 3.6 * smooth(edge, 0, 0.3);
  if (night) sun.color.copy(moonlight); else sun.color.lerpColors(warm, noon, smooth(edge, 0.1, 0.6));
  // Sans ombres, le soleil traverserait les toits
  sun.intensity = mix(mix(power, settings.shadows ? power : power * 0.18, indoorBlend), 0, deep);
  sun.visible = deep < 0.98;
  hemi.color.lerpColors(hemiNight, hemiDay, day).lerp(hemiMine, deep);
  hemi.intensity = mix(mix(mix(0.62, 1.55, day), 0.85, indoorBlend), 0.085, deep);
  const lava = place >= 0 && layouts[place].lava;
  fog.lerpColors(fogNight, fogDay, day).lerp(fogDusk, glow * 0.6).lerp(lava ? fogLava : fogMine, deep).lerp(fogWater, waterBlend * (0.35 + 0.65 * (1 - deep * 0.6)));
  if (theme.name === 'halloween') fog.lerp(spooky, 0.35 * day * (1 - deep));
  scene.background.copy(fog);
  scene.fog.color.copy(fog);
  scene.fog.near = mix(mix(FAR * 0.16, 6, deep), 0, waterBlend);
  scene.fog.far = mix(mix(FAR, 80, deep), 13, waterBlend);
  sky.visible = deep < 0.95;
  // Les reflets et halos suivent la lumière ambiante
  MATERIALS.metal.material.envMapIntensity = mix(mix(0.25, 1, day), 0.05, deep);
  MATERIALS.crystal.material.envMapIntensity = mix(mix(0.6, 1.6, day), 0.25, deep);
  halo.color.setScalar(mix(mix(1.25, 0.6, day), 0.75, deep));

  updateGround(player.head, deep);
  updateRivers(dt, deep, day);
  updateDecor(dt, player.head, deep);

  // La lumière d'ambiance suit la lanterne la plus proche : elle s'éteint, change de place, puis se rallume
  let wanted = place === -1 ? lodgeSpot : place === -3 ? staffSpot : null;
  const spots = place >= 0 ? lanterns[place] : place === -2 && day < 0.6 ? lampSpots : null;
  if (spots) {
    let best = 26 * 26;
    for (const s of spots) { const d = s.distanceToSquared(player.head) * (s === litSpot ? 0.6 : 1); if (d < best) { best = d; wanted = s; } }
  }
  if (litSpot !== wanted && roomLight.intensity < 1) { litSpot = wanted; if (wanted) roomLight.position.copy(wanted); }
  const now = Date.now() * 0.001, flicker = 0.88 + 0.07 * Math.sin(now * 9.1) + 0.05 * Math.sin(now * 23.7);
  const force = !wanted || litSpot !== wanted ? 0 : place === -1 ? 50 * (0.75 + 0.25 * flicker) : place === -3 ? 34 : place >= 0 ? 7 + Math.sin(Date.now() * 0.011) * 0.6 : (litSpot.fire ? 17 * flicker : 10) * (1 - day / 0.6);
  roomLight.intensity += (force - roomLight.intensity) * (1 - Math.exp(-8 * dt));
}
const isNight = () => day < 0.3;

export { clock, timeOfDay, hourText, isNight, updateDaylight };
