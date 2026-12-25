// MINEAGO : Messages courts, à l'écran sur PC et devant les yeux en VR.
import * as THREE from 'three';
import { overlay } from '../core/engine.js';
import { $ } from '../core/settings.js';
import { say } from '../core/touch.js';
import { player, state } from '../player/player.js';

const canvas = document.createElement('canvas');
canvas.width = 1024; canvas.height = 128;
const g = canvas.getContext('2d'), texture = new THREE.CanvasTexture(canvas);
texture.colorSpace = THREE.SRGBColorSpace;
const board = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.1125), new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthTest: false, toneMapped: false, fog: false }));
board.renderOrder = 20;
board.visible = false;
overlay.add(board);
let time = 0;

function notify(text) {
  if (!text) return;
  text = say(text);
  time = 2.8;
  $('toast').textContent = text;
  $('toast').hidden = false;
  g.clearRect(0, 0, 1024, 128);
  g.fillStyle = 'rgba(14,24,40,.92)';
  g.beginPath(); g.roundRect(0, 0, 1024, 128, 40); g.fill();
  g.fillStyle = '#ffd873'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '700 44px "Trebuchet MS", sans-serif';
  g.fillText(text, 512, 68, 980);
  texture.needsUpdate = true;
}
function updateNotify(dt) {
  if (time <= 0) return;
  time -= dt;
  board.visible = state.inVR && time > 0;
  if (time <= 0) $('toast').hidden = true;
  board.position.set(0, -0.2, -0.95).applyQuaternion(player.headQ).add(player.head);
  board.quaternion.copy(player.headQ);
}

export { notify, updateNotify };
