// MINEAGO : Variables de calcul réutilisées, pour ne pas créer de mémoire à chaque image.
import * as THREE from 'three';
import { V3 } from './engine.js';

const delta = new V3(), hitPos = new V3(), tmp = new V3(), diff = new V3();
const invQ = new THREE.Quaternion();

export { delta, hitPos, tmp, diff, invQ };
