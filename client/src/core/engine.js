// MINEAGO : Moteur de rendu, scène, caméra et lumières.
import * as THREE from 'three';
import { CONFIG } from '../../../shared/config.js';
import { onSettings, settings } from './settings.js';
import { Q } from './quality.js';

const V3 = THREE.Vector3;
const UP = new V3(0, 1, 0);
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
// Chaque ombre n'est recalculée que si nécessaire : voir prepareShadows dans post.js.
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = Q.high ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
renderer.shadowMap.autoUpdate = false;
renderer.xr.enabled = true;
renderer.xr.setReferenceSpaceType('local-floor');
renderer.xr.setFoveation(1);
document.body.prepend(renderer.domElement);

const scene = new THREE.Scene();
const skyOut = new THREE.Color(0xb9b4cc), skyMine = new THREE.Color(0x07060b);
scene.background = skyOut.clone();
scene.fog = new THREE.Fog(skyOut.clone(), 45, 330);

const camera = new THREE.PerspectiveCamera(75, innerWidth / innerHeight, 0.06, 1000);
const rig = new THREE.Group();
rig.add(camera);
scene.add(rig);

// Fin d'après-midi : soleil chaud et bas, ombres bleutées
const hemi = new THREE.HemisphereLight(0xa9c4ff, 0x8a8fb0, 1.5);
const sun = new THREE.DirectionalLight(0xffc58a, 3.4);
sun.position.set(68, 61, 82);
sun.shadow.mapSize.setScalar(Q.pick(2048, 2048, 4096));
sun.shadow.autoUpdate = false;
Object.assign(sun.shadow.camera, { left: -78, right: 78, top: 78, bottom: -78, near: 1, far: 230 });
sun.shadow.normalBias = 0.08;
sun.shadow.bias = -0.0006;
const lamp = new THREE.SpotLight(0xffedc4, 0, CONFIG.lamp.distance, CONFIG.lamp.angle, 0.6, 1.4);
// La lampe projette de vraies ombres dans les mines
Object.assign(lamp.shadow.camera, { near: 0.6, far: CONFIG.lamp.distance });
lamp.shadow.mapSize.setScalar(Q.pick(512, 1024, 2048));
lamp.shadow.bias = -0.0008;
lamp.shadow.normalBias = 0.03;
lamp.shadow.radius = 2.5;
// Une seule lumière d'ambiance, déplacée là où se trouve le joueur
const roomLight = new THREE.PointLight(0xffb066, 0, 24, 1.8);
scene.add(hemi, sun, sun.target, lamp, lamp.target, roomLight);
// Menus personnels et messages : dessinés par-dessus l'image, sans effets
const overlay = new THREE.Group();
scene.add(overlay);

onSettings(() => {
  document.body.classList.toggle('lefty', settings.hand === 'gauche');
  if (camera.fov !== settings.fov && !renderer.xr.isPresenting) { camera.fov = settings.fov; camera.updateProjectionMatrix(); }
  if (sun.castShadow !== settings.shadows) {
    sun.castShadow = settings.shadows;
    lamp.castShadow = Q.high && settings.shadows;
    sun.shadow.needsUpdate = true;
  }
});

addEventListener('resize', () => {
  if (renderer.xr.isPresenting) return;
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

export { V3, UP, renderer, scene, overlay, skyOut, skyMine, camera, rig, hemi, sun, lamp, roomLight };
