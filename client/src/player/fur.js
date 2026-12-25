// MINEAGO : fourrure en volume. Plusieurs couches de poils de plus en plus fins, dessinées en un seul appel.
import * as THREE from 'three';
import { Q } from '../core/quality.js';

const LAYERS = Q.pick(0, 9, 14);
const material = new THREE.MeshLambertMaterial({ vertexColors: true });
material.onBeforeCompile = s => {
  s.vertexShader = 'varying float vLayer; varying vec2 vHair;\n' + s.vertexShader.replace('#include <begin_vertex>', `
    #include <begin_vertex>
    vLayer = (float(gl_InstanceID) + 1.0) / ${LAYERS.toFixed(1)};
    vHair = uv;
    transformed += objectNormal * vLayer * 0.021;
    transformed.y -= vLayer * vLayer * 0.008; // les poils retombent un peu`);
  s.fragmentShader = 'varying float vLayer; varying vec2 vHair;\nfloat hair(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }\n' + s.fragmentShader.replace('#include <color_fragment>', `
    #include <color_fragment>
    vec2 cell = vHair * vec2(150.0, 84.0) + vec2(sin(vHair.y * 40.0), cos(vHair.x * 34.0)) * vLayer * 0.5, id = floor(cell);
    float tall = 0.35 + 0.65 * hair(id), wide = (1.0 - vLayer / tall) * 0.62;
    if (tall < vLayer || length(fract(cell) - 0.5) > wide) discard;
    diffuseColor.rgb *= mix(0.5, 1.45, vLayer) * (0.85 + 0.3 * hair(id + 7.0));`);
};
const same = new THREE.Matrix4();
// Ajoute la fourrure sur un membre déjà modelé (même géométrie, mêmes couleurs)
function addFur(mesh) {
  if (!LAYERS) return null;
  const fur = new THREE.InstancedMesh(mesh.geometry, material, LAYERS);
  for (let i = 0; i < LAYERS; i++) fur.setMatrixAt(i, same);
  fur.receiveShadow = true;
  fur.userData.noAO = true;
  mesh.add(fur);
  return fur;
}

export { addFur };
