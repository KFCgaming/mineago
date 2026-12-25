// MINEAGO : flammes animées, faisceaux de lampe et brume.
import * as THREE from 'three';
import { scene } from '../core/engine.js';

const clock = { value: 0 };
// La flamme pivote autour de son axe vertical pour toujours faire face au regard
const flame = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { clock },
  vertexShader: `
    varying vec2 vUv; varying float vSeed;
    void main() {
      vUv = uv;
      vec4 center = modelMatrix * vec4(0.0, 0.0, 0.0, 1.0);
      vSeed = center.x + center.z;
      float size = length(modelMatrix[1].xyz);
      vec3 toEye = cameraPosition - center.xyz, side = normalize(vec3(toEye.z, 0.0, -toEye.x));
      gl_Position = projectionMatrix * viewMatrix * vec4(center.xyz + side * position.x * size + vec3(0.0, position.y * size, 0.0), 1.0);
    }`,
  fragmentShader: `
    uniform float clock; varying vec2 vUv; varying float vSeed;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
    float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + 1.0), f.x), f.y); }
    void main() {
      float y = vUv.y, t = clock * 1.7 + vSeed, n = noise(vec2(vUv.x * 5.0, y * 4.0 - t * 2.2)) * 0.6 + noise(vec2(vUv.x * 11.0, y * 8.0 - t * 3.6)) * 0.4;
      float x = (vUv.x - 0.5) * 2.0 + (n - 0.5) * 0.85 * y;
      float shape = (1.0 - smoothstep(0.0, 0.85 * (1.0 - y) + 0.06, abs(x))) * smoothstep(0.0, 0.1, y);
      float heat = shape * (1.15 - y * 0.75) * (0.55 + n * 0.9);
      vec3 c = mix(vec3(1.0, 0.12, 0.01), vec3(1.0, 0.55, 0.1), smoothstep(0.15, 0.5, heat));
      c = mix(c, vec3(1.0, 0.9, 0.55), smoothstep(0.55, 0.95, heat));
      gl_FragColor = vec4(c * smoothstep(0.08, 0.35, heat) * 2.1, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`
});
const plane = new THREE.PlaneGeometry(1, 1.25);
plane.translate(0, 0.6, 0);
function addFlame(x, y, z, size) {
  const m = new THREE.Mesh(plane, flame);
  m.position.set(x, y, z);
  m.scale.setScalar(size);
  m.userData.noAO = true;
  m.renderOrder = 2;
  scene.add(m);
  return m;
}

// Faisceau visible de la lampe des autres joueurs
const beamMaterial = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
  vertexShader: 'varying vec3 vN, vE; varying float vT; void main() { vec4 p = modelViewMatrix * vec4(position, 1.0); vT = -position.z / 7.0; vN = normalMatrix * normal; vE = -p.xyz; gl_Position = projectionMatrix * p; }',
  fragmentShader: `varying vec3 vN, vE; varying float vT;
    void main() { float edge = pow(abs(dot(normalize(vN), normalize(vE))), 1.6); gl_FragColor = vec4(vec3(1.0, 0.9, 0.66) * edge * pow(1.0 - clamp(vT, 0.0, 1.0), 2.0) * 0.2, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`
});
const beamGeometry = new THREE.CylinderGeometry(0.05, 2.6, 7, 28, 1, true);
beamGeometry.translate(0, -3.5, 0);
beamGeometry.rotateX(Math.PI / 2);
function makeBeam() { const m = new THREE.Mesh(beamGeometry, beamMaterial); m.userData.noAO = true; m.renderOrder = 3; m.visible = false; return m; }

const updateFlames = dt => { clock.value = (clock.value + dt) % 1000; };

export { addFlame, makeBeam, updateFlames };
