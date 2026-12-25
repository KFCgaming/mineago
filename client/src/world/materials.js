// MINEAGO : Matières (neige, roche, bois, métal...) générées par calcul, aucun fichier à télécharger.
import * as THREE from 'three';
import { Q } from '../core/quality.js';
import { envMap } from './sky.js';
import { hash, ease, mix, noise3 } from '../../../shared/noise.js';

// Bruit 2D répétable : le motif se raccorde sur les bords
function tile(u, v, px, py, seed) {
  const x = u * px, y = v * py, i = Math.floor(x), j = Math.floor(y), a = ease(x - i), b = ease(y - j);
  const at = (m, n) => hash(((m % px) + px) % px, ((n % py) + py) % py, seed);
  return mix(mix(at(i, j), at(i + 1, j), a), mix(at(i, j + 1), at(i + 1, j + 1), a), b);
}
function fbm(u, v, px, py, octaves, seed) {
  let sum = 0, amp = 0.5, total = 0;
  for (let o = 0; o < octaves; o++) {
    sum += tile(u, v, px << o, py << o, seed + o) * amp;
    total += amp;
    amp *= 0.5;
  }
  return sum / total;
}

const SIZE = Q.pick(256, 512, 512);
const wind = { value: 0 }, veinColor = { value: new THREE.Color(0x4fd0ff) }; // réglés par details.js et cavelife.js
// Saison : quantité de neige et teinte de la végétation, réglées par theme.js
const season = { snow: { value: 0 }, tint: { value: new THREE.Color(1, 1, 1) } };
function texture(data, srgb) {
  const t = new THREE.DataTexture(data, SIZE, SIZE, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = Q.pick(4, 8, 16);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}
// fn(u, v) renvoie un relief entre 0 et 1 ; la couleur et les bosses en sont déduites
function surface(fn, dark, relief) {
  const bump = relief * SIZE / 256;
  const height = new Float32Array(SIZE * SIZE), color = new Uint8Array(SIZE * SIZE * 4), normal = new Uint8Array(SIZE * SIZE * 4);
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) height[y * SIZE + x] = fn(x / SIZE, y / SIZE);
  const at = (x, y) => height[((y + SIZE) % SIZE) * SIZE + (x + SIZE) % SIZE];
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    const o = (y * SIZE + x) * 4, tone = 255 * mix(dark, 1, Math.min(1, Math.max(0, at(x, y))));
    const nx = (at(x - 1, y) - at(x + 1, y)) * bump, ny = (at(x, y - 1) - at(x, y + 1)) * bump, l = Math.hypot(nx, ny, 1);
    color[o] = color[o + 1] = color[o + 2] = tone;
    normal[o] = (nx / l * 0.5 + 0.5) * 255; normal[o + 1] = (ny / l * 0.5 + 0.5) * 255; normal[o + 2] = (1 / l * 0.5 + 0.5) * 255;
    color[o + 3] = normal[o + 3] = 255;
  }
  return { map: texture(color, true), normalMap: texture(normal, false) };
}

const snowTex = surface((u, v) => fbm(u, v, 5, 5, 5, 11) * 0.8 + tile(u, v, 128, 128, 3) * 0.2, 0.84, 2.2);
const rockTex = surface((u, v) => {
  const ridge = 1 - Math.abs(fbm(u, v, 4, 5, 5, 23) * 2 - 1), crack = Math.min(1, Math.abs(fbm(u, v, 3, 3, 4, 41) - 0.5) * 14);
  return (ridge * 0.6 + fbm(u, v, 16, 16, 3, 57) * 0.4) * (0.55 + 0.45 * crack);
}, 0.42, 5);
const woodTex = surface((u, v) => {
  const grain = fbm(u, v, 2, 26, 4, 71), ring = Math.abs(Math.sin((fbm(u, v, 2, 5, 2, 83) * 9 + v * 6) * Math.PI));
  return grain * 0.65 + ring * 0.35;
}, 0.5, 3);
const metalTex = surface((u, v) => fbm(u, v, 3, 60, 3, 97) * 0.4 + fbm(u, v, 6, 6, 4, 101) * 0.6, 0.6, 1.2);
const furTex = surface((u, v) => fbm(u, v, 40, 10, 3, 113) * 0.8 + fbm(u, v, 5, 5, 2, 127) * 0.2, 0.55, 3.5);

const tileTexture = (fn, dark, bump) => surface((u, v) => fn(u, v, fbm), dark, bump);
// Dans les mines, la lumière des lanternes est précalculée (attribut "lit") : elle s'ajoute à la vraie couleur, que la lampe du joueur révèle.
function addLit(material, key) {
  if (key) material.customProgramCacheKey = () => key;
  const before = material.onBeforeCompile;
  material.onBeforeCompile = (s, r) => {
    before?.call(material, s, r);
    s.uniforms.seasonSnow = season.snow;
    s.vertexShader = 'attribute vec3 lit; attribute float cap; varying vec3 vLit; varying float vCap;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vLit = lit; vCap = cap;');
    s.fragmentShader = 'uniform float seasonSnow; varying vec3 vLit; varying float vCap;\n' + s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.90, 0.98), vCap * seasonSnow);').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * vLit * 1.25;');
  };
  return material;
}
// Rendu physique sur PC, éclairage simple sur casque
const Matte = Q.high ? THREE.MeshStandardMaterial : THREE.MeshLambertMaterial, rough = v => Q.high ? { roughness: v, metalness: 0 } : {};
const matte = (tex, bump, roughness) => addLit(new Matte({ vertexColors: true, ...tex, normalScale: new THREE.Vector2(bump, bump), ...rough(roughness) }));
const crystal = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.14, metalness: 0.15, envMap, envMapIntensity: 1.6 });
// Les cristaux brillent de leur propre couleur
crystal.onBeforeCompile = shader => {
  shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', Q.high
    ? 'totalEmissiveRadiance += vColor.rgb * (0.46 + 1.1 * pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 2.4));'
    : 'totalEmissiveRadiance += vColor.rgb * 0.42;');
};

// Sol et parois : la roche est projetée selon trois axes (aucun étirement), la neige se pose sur les faces plates
const ground = new Matte({ vertexColors: true, ...rough(0.92) });
ground.onBeforeCompile = s => {
  Object.assign(s.uniforms, { veinColor, coverSnow: season.snow, coverTint: season.tint, gMap: { value: furTex.map }, rMap: { value: rockTex.map }, rNor: { value: rockTex.normalMap }, sMap: { value: snowTex.map }, sNor: { value: snowTex.normalMap } });
  s.vertexShader = 'attribute float snow; varying float vSnow; varying vec3 vP; varying vec3 vN;\n' +
    s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vP = position; vN = normal; vSnow = snow;');
  s.fragmentShader = 'uniform sampler2D rMap, rNor, sMap, sNor, gMap; uniform float coverSnow; uniform vec3 coverTint; varying float vSnow; varying vec3 vP; varying vec3 vN;\n' +
    s.fragmentShader.replace('#include <color_fragment>', '').replace('#include <map_fragment>', `
      vec3 gN = normalize(vN), gW = pow(abs(gN), vec3(4.0)), gP = vP / 4.6;
      gW /= gW.x + gW.y + gW.z;
      vec3 gRock = texture2D(rMap, gP.zy).rgb * gW.x + texture2D(rMap, gP.xz).rgb * gW.y + texture2D(rMap, gP.xy).rgb * gW.z;
      gRock *= 0.65 + 0.7 * texture2D(rMap, (vP.xz + vP.y) / 27.0).r;
      float gSnow = vSnow * smoothstep(0.6, 0.78, gN.y + (gRock.r - 0.4) * 0.3);
      vec3 gFlake = texture2D(sMap, vP.xz / 3.1).rgb * vec3(0.90, 0.93, 1.0);
      // Herbe, terre ou neige selon la saison ; les plus hauts sommets restent blancs toute l'année
      float gTurf = texture2D(gMap, vP.xz / 1.9).r * 0.55 + texture2D(gMap, vP.zx / 7.3).r * 0.5 + texture2D(rMap, vP.xz / 23.0).r * 0.35;
      vec3 gCover = vColor * coverTint * (0.30 + 0.85 * gTurf);
      float gWhite = max(coverSnow * (1.0 - 0.62 * smoothstep(0.0, 0.07, vColor.r - vColor.g)), smoothstep(62.0, 84.0, vP.y + gRock.r * 12.0));
      gCover = mix(gCover, gFlake, gWhite);
      diffuseColor.rgb = mix(vColor * gRock * 1.5, mix(gRock * vec3(0.50, 0.49, 0.50), gCover, gSnow), vSnow);
      gWhite *= gSnow;`)
    .replace('#include <normal_fragment_maps>', `
      vec2 gA = texture2D(rNor, gP.zy).xy * 2.0 - 1.0, gB = texture2D(rNor, gP.xz).xy * 2.0 - 1.0, gC = texture2D(rNor, gP.xy).xy * 2.0 - 1.0;
      vec2 gD = texture2D(sNor, vP.xz / 3.1).xy * 2.0 - 1.0;
      vec3 gBump = vec3(0.0, gA.y, gA.x) * gW.x + vec3(gB.x, 0.0, gB.y) * gW.y + vec3(gC, 0.0) * gW.z;
      normal = normalize(normal + mat3(viewMatrix) * mix(gBump * 1.1, vec3(gD.x, 0.0, gD.y) * 0.6, gSnow));`);
  if (!Q.high) return;
  // Sur PC : grain fin, traînées humides, filons colorés et neige qui scintille
  s.fragmentShader = 'uniform vec3 veinColor;\nfloat gHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }\n' + s.fragmentShader
    .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      float gWet = (1.0 - vSnow) * smoothstep(0.5, 0.72, texture2D(rMap, vec2(vP.x + vP.z, vP.y * 0.35) / 11.0).r + gN.y * 0.12);
      roughnessFactor = mix(mix(roughnessFactor, 0.3, gWet), 0.95 - gWhite * 0.22, gSnow);
      diffuseColor.rgb *= 1.0 - gWet * 0.3;
      float gVein = 1.0 - smoothstep(0.012, 0.06, abs(sin(dot(vP, vec3(0.37, 0.61, 0.29)) + gRock.r * 1.5 + sin(dot(vP, vec3(0.21, -0.33, 0.47))) * 1.7)));
      gVein *= (1.0 - vSnow) * smoothstep(0.45, 0.85, sin(dot(vP, vec3(0.13, 0.09, -0.17)) + 1.0));
      diffuseColor.rgb = mix(diffuseColor.rgb, veinColor * 0.6, gVein * 0.7);
      roughnessFactor = mix(roughnessFactor, 0.2, gVein);`)
    .replace('normal = normalize(normal + mat3(viewMatrix)', `vec3 gQ = gP * 4.3;
      vec2 gE = texture2D(rNor, gQ.zy).xy * 2.0 - 1.0, gF = texture2D(rNor, gQ.xz).xy * 2.0 - 1.0, gG = texture2D(rNor, gQ.xy).xy * 2.0 - 1.0;
      gBump += (vec3(0.0, gE.y, gE.x) * gW.x + vec3(gF.x, 0.0, gF.y) * gW.y + vec3(gG, 0.0) * gW.z) * 0.45;
      normal = normalize(normal + mat3(viewMatrix)`)
    .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += veinColor * gVein * 0.1;')
    .replace('#include <opaque_fragment>', `
      float gFar = length(vViewPosition), gStar = gHash(floor(vP.xz * 85.0));
      gStar = step(0.985, gStar) * pow(max(0.0, sin(gStar * 9000.0 + dot(vViewPosition / gFar, vec3(31.0, 23.0, 17.0)))), 24.0);
      outgoingLight += reflectedLight.directDiffuse * gStar * gWhite * 7.0 * (1.0 - smoothstep(5.0, 13.0, gFar));
      #include <opaque_fragment>`);
};
// Aiguilles de sapin : comme la fourrure, mais elles bougent avec le vent
const needles = new Matte({ vertexColors: true, ...furTex, normalScale: new THREE.Vector2(1.3, 1.3), ...rough(0.9) });
needles.onBeforeCompile = s => {
  s.uniforms.wind = wind;
  s.vertexShader = 'uniform float wind;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
    float gust = 0.6 + 0.4 * sin(wind * 0.37 + position.x * 0.05);
    transformed += vec3(sin(wind * 1.7 + position.x * 0.8 + position.y * 0.6), 0.35 * sin(wind * 2.3 + position.z * 1.4), cos(wind * 1.4 + position.z * 0.7)) * 0.028 * gust;`);
};

// scale : taille en mètres d'une répétition du motif
const MATERIALS = {
  ground: { material: addLit(ground, 'ground') },
  snow: { material: matte(snowTex, 0.7, 0.75), scale: 3 },
  rock: { material: matte(rockTex, 1.1, 0.88), scale: 3.2 },
  wood: { material: matte(woodTex, 1, 0.74), scale: 1.1, local: true },
  fur: { material: matte(furTex, 1, 0.95), scale: 0.9, local: true },
  needles: { material: addLit(needles, 'needles'), scale: 0.9, local: true },
  metal: { material: addLit(new THREE.MeshStandardMaterial({ vertexColors: true, ...metalTex, metalness: 0.75, roughness: 0.42, envMap })), scale: 1, local: true },
  crystal: { material: crystal, scale: 1 },
  ice: { material: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.08, metalness: 0.1, envMap, envMapIntensity: 1.2, transparent: true, opacity: 0.75 }), scale: 1 },
  light: { material: new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color().setScalar(Q.pick(1, 1.9, 2.1)) }), scale: 1 }
};

export { MATERIALS, Matte, rough, furTex, addLit, season, wind, veinColor, tileTexture, noise3, mix };
