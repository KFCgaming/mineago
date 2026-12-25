// MINEAGO : finition de l'image sur PC : ombres de contact, lumière diffuse, rayons du soleil, vignettage.
// En VR, l'image est dessinée directement : ces effets y coûteraient trop cher.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { V3, renderer, scene, camera, overlay, sun, lamp } from './engine.js';
import { Q } from './quality.js';
import { touch } from './touch.js';

const grade = {
  uniforms: { tDiffuse: { value: null }, sun: { value: new THREE.Vector3(0.5, 0.5, 0) }, tint: { value: new THREE.Color(1, 0.8, 0.5) }, time: { value: 0 }, vignette: { value: 0.35 }, water: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform vec3 sun, tint; uniform float time, vignette, water;
    varying vec2 vUv;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main() {
      vec2 uv = vUv;
      if (water > 0.01) uv += vec2(sin(uv.y * 22.0 + time * 2.1), cos(uv.x * 18.0 + time * 1.7)) * 0.004 * water;
      vec3 c = texture2D(tDiffuse, uv).rgb;
      // Rayons : on suit la lumière en direction du soleil
      if (sun.z > 0.01) {
        vec2 stride = (sun.xy - uv) / 26.0, p = uv + stride * hash(uv + fract(time));
        float light = 0.0, weight = 1.0;
        for (int i = 0; i < 26; i++) { vec3 s = texture2D(tDiffuse, clamp(p, 0.001, 0.999)).rgb; light += smoothstep(1.3, 4.0, dot(s, vec3(0.35, 0.5, 0.15))) * weight; weight *= 0.955; p += stride; }
        c += tint * light / 26.0 * sun.z;
      }
      vec2 d = vUv - 0.5;
      c *= 1.0 - vignette * smoothstep(0.12, 0.62, dot(d, d) * 1.6);
      // Couleurs légèrement plus denses, et un grain très fin contre les dégradés en bandes
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = max(vec3(0.0), mix(vec3(l), c, 1.1));
      c += (hash(vUv + fract(time * 0.71)) - 0.5) * 0.006 * (0.3 + l);
      gl_FragColor = vec4(c, 1.0);
    }`
};
let composer = null, ao = null, bloom = null, last = null;
const look = { deep: 0, day: 1, water: 0, sunDir: new V3(0, 1, 0), glow: 0, time: 0 }; // rempli par daylight.js
renderer.info.autoReset = false;

function build() {
  const size = renderer.getDrawingBufferSize(new THREE.Vector2());
  composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: 4 }));
  composer.addPass(new RenderPass(scene, camera));
  if (Q.ultra) {
    ao = new GTAOPass(scene, camera, innerWidth, innerHeight, undefined, { radius: 0.55, distanceExponent: 1.4, thickness: 1, scale: 1.25, samples: 12 }, { samples: 12, radius: 6 });
    // Les étiquettes, halos, faisceaux et liquides ne font pas d'ombre de contact
    const base = ao.overrideVisibility.bind(ao);
    ao.overrideVisibility = () => { base(); scene.traverseVisible(o => { if (o.isSprite || o.userData.noAO) o.visible = false; }); };
    composer.addPass(ao);
  }
  bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.35, 0.65, 1.2);
  composer.addPass(bloom);
  last = new ShaderPass(grade);
  composer.addPass(last);
  composer.addPass(new OutputPass());
}
if (Q.high) {
  try { build(); } catch (e) { console.warn('Effets désactivés : ' + e.message); composer = null; }
  addEventListener('resize', () => { if (composer && !renderer.xr.isPresenting) { composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(innerWidth, innerHeight); } });
}

// En ultra, l'ombre du soleil suit les personnages. Sinon elle reste fixe et ne coûte rien.
let live = Q.ultra, tick = 0;
function prepareShadows() {
  if (live && look.deep < 0.5 && ++tick % 2) sun.shadow.needsUpdate = true;
  lamp.shadow.autoUpdate = lamp.intensity > 0;
  renderer.shadowMap.needsUpdate = true;
}
const sunSpot = new V3(), eye = new V3();
function renderFrame() {
  renderer.info.reset();
  prepareShadows();
  if (!composer || renderer.xr.isPresenting) return renderer.render(scene, camera);
  const u = last.uniforms;
  bloom.threshold = THREE.MathUtils.lerp(1.25, 0.62, look.deep);
  bloom.strength = THREE.MathUtils.lerp(THREE.MathUtils.lerp(0.42, 0.26, look.day), 0.4, look.deep);
  sunSpot.copy(look.sunDir).multiplyScalar(300).add(camera.getWorldPosition(eye)).project(camera);
  const ahead = sunSpot.z < 1 ? Math.max(0, 1.35 - Math.hypot(sunSpot.x, sunSpot.y)) : 0;
  u.sun.value.set(sunSpot.x / 2 + 0.5, sunSpot.y / 2 + 0.5, Math.min(1, ahead) * (0.35 + look.glow * 0.5) * (1 - look.deep) * (look.sunDir.y > -0.06 ? 1 : 0));
  u.time.value = look.time % 100;
  u.vignette.value = 0.32 + look.deep * 0.12;
  u.water.value = look.water;
  overlay.visible = false;
  composer.render();
  // Les menus personnels sont dessinés par-dessus, nets et sans effet
  overlay.visible = true;
  renderer.setRenderTarget(null);
  renderer.autoClear = false;
  renderer.render(overlay, camera);
  renderer.autoClear = true;
}

// Si le PC peine, on retire les effets les plus coûteux un par un
let slow = 0, step = 0;
function watchSpeed(fps, active) {
  if (!composer && touch.on && active && !document.hidden) {
    slow = fps < 40 ? slow + 1 : Math.max(0, slow - 1);
    const ratio = renderer.getPixelRatio();
    if (slow >= 6 && ratio > 0.75) { slow = 0; renderer.setPixelRatio(Math.max(0.75, ratio - 0.25)); }
    return;
  }
  if (!composer || !active || document.hidden) { slow = 0; return; }
  slow = fps < 42 ? slow + 1 : Math.max(0, slow - 1);
  if (slow < 8 || step > 2) return;
  slow = 0;
  step++;
  live = false;
  if (step === 1 && ao) ao.enabled = false;
  else if (step <= 2) { renderer.setPixelRatio(1); renderer.setSize(innerWidth, innerHeight); composer.setPixelRatio(1); composer.setSize(innerWidth, innerHeight); }
  else composer = null;
}
/* ---------- Préparation d'une mine : évite l'image figée à la première visite ---------- */
const loader = new THREE.Scene(), tiny = new THREE.WebGLRenderTarget(1, 1), waiting = [];
loader.overrideMaterial = new THREE.MeshBasicMaterial();
function prepare(group) {
  // Les programmes dépendent des lumières allumées : on les prépare avec et sans soleil
  const target = composer && !renderer.xr.isPresenting ? composer.renderTarget1 : null, before = renderer.getRenderTarget(), seen = sun.visible;
  renderer.setRenderTarget(target);
  for (const on of [!seen, seen]) { sun.visible = on; renderer.compile(scene, camera); }
  renderer.setRenderTarget(before);
  group.traverse(o => { if (o.isMesh) waiting.push(o); });
}
// Envoie ensuite les formes à la carte graphique, quelques-unes par image
function uploadSome() {
  if (!waiting.length) return;
  const xr = renderer.xr.enabled, before = renderer.getRenderTarget(), start = Date.now();
  renderer.xr.enabled = false;
  renderer.setRenderTarget(tiny);
  while (waiting.length && Date.now() - start < 3) {
    const m = waiting.shift(), culled = m.frustumCulled, shown = m.visible;
    m.frustumCulled = false;
    m.visible = true;
    loader.children = [m]; // sans changer son vrai parent
    renderer.render(loader, camera);
    m.frustumCulled = culled;
    m.visible = shown;
  }
  loader.children = [];
  renderer.setRenderTarget(before);
  renderer.xr.enabled = xr;
}
const effects = () => composer ? (ao?.enabled ? 'complets' : 'réduits') : 'aucun';

export { look, renderFrame, prepare, uploadSome, watchSpeed, effects };
