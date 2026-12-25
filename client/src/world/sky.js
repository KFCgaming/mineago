// MINEAGO : ciel qui suit l'heure (jour, coucher de soleil, nuit étoilée, lune, aurores) et reflets du métal et des cristaux.
import * as THREE from 'three';
import { renderer, scene, sun } from '../core/engine.js';

const material = new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false,
  // day : 0 la nuit, 1 en plein jour ; glow : force du lever et du coucher
  uniforms: { time: { value: 0 }, sunDir: { value: sun.position.clone().normalize() }, day: { value: 0.7 }, glow: { value: 0.8 } },
  vertexShader: `
    varying vec3 vDir;
    void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `
    uniform vec3 sunDir; uniform float time, day, glow;
    varying vec3 vDir;
    float hash(vec3 p) { return fract(sin(dot(p, vec3(12.99, 78.23, 37.72))) * 43758.55); }
    float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(vec3(i, 1.0)), hash(vec3(i + vec2(1.0, 0.0), 1.0)), f.x), mix(hash(vec3(i + vec2(0.0, 1.0), 1.0)), hash(vec3(i + 1.0, 1.0)), f.x), f.y); }
    void main() {
      vec3 d = normalize(vDir), moon = -sunDir;
      float h = max(d.y, 0.0), s = max(dot(d, sunDir), 0.0), m = max(dot(d, moon), 0.0), night = 1.0 - day;
      vec3 low = mix(vec3(0.020, 0.030, 0.075), vec3(0.50, 0.62, 0.80), day), high = mix(vec3(0.004, 0.007, 0.028), vec3(0.09, 0.22, 0.56), day);
      vec3 c = mix(low, high, smoothstep(0.0, 0.7, h));
      // Lever et coucher : bande chaude, plus forte du côté du soleil
      c = mix(c, mix(vec3(0.46, 0.24, 0.40), vec3(1.0, 0.42, 0.14), pow(s, 2.0)), glow * (1.0 - smoothstep(0.0, 0.42, h)) * (0.45 + 0.5 * s));
      c += vec3(1.0, 0.75, 0.45) * (pow(s, 90.0) * 0.7 + smoothstep(0.9988, 0.9993, s) * 6.0) * smoothstep(-0.12, 0.02, sunDir.y);
      // Nuages légers
      vec2 q = d.xz / (h + 0.18) * 1.6 + time * 0.004;
      float cloud = smoothstep(0.52, 0.85, n2(q) * 0.6 + n2(q * 2.3) * 0.28 + n2(q * 5.1) * 0.14) * smoothstep(0.03, 0.2, h);
      c = mix(c, mix(vec3(0.03, 0.035, 0.06), vec3(0.85, 0.88, 0.95), day) + vec3(0.5, 0.2, 0.1) * glow * s, cloud * 0.55);
      // Nuit : aurores, étoiles qui scintillent et lune
      float curtain = sin(d.x * 7.0 + sin(d.z * 9.0 + time * 0.12) * 1.4 + time * 0.07);
      float aurora = pow(max(curtain, 0.0), 5.0) * smoothstep(0.2, 0.4, h) * (1.0 - smoothstep(0.45, 0.8, h)) * night * night;
      c += mix(vec3(0.05, 0.55, 0.3), vec3(0.32, 0.16, 0.6), smoothstep(0.3, 0.7, h)) * aurora * (0.4 + 0.15 * sin(d.x * 90.0 + time));
      vec3 cell = floor(d * 130.0);
      float star = step(0.9955, hash(cell)) * (1.0 - smoothstep(0.1, 0.5, length(fract(d * 130.0) - 0.5)));
      c += star * smoothstep(0.02, 0.3, h) * night * (1.0 - cloud) * (0.8 + 0.4 * sin(time * 2.0 + hash(cell + 3.0) * 40.0));
      float disc = smoothstep(0.9990, 0.9993, m);
      c += (disc * (0.75 + 0.3 * n2(d.xy * 60.0)) + pow(m, 160.0) * 0.12) * vec3(0.85, 0.9, 1.0) * smoothstep(0.0, 0.3, night) * smoothstep(-0.08, 0.05, moon.y);
      gl_FragColor = vec4(c, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`
});
const sky = new THREE.Mesh(new THREE.SphereGeometry(850, 32, 20), material);
sky.frustumCulled = false;
sky.renderOrder = -1;

const envScene = new THREE.Scene();
envScene.add(sky);
const pmrem = new THREE.PMREMGenerator(renderer);
const envMap = pmrem.fromScene(envScene, 0.02, 1, 1000).texture;
pmrem.dispose();
scene.add(sky);

export { sky, envMap };
