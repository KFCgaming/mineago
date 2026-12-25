// MINEAGO : saisie de texte. Champ classique sur PC, clavier 3D en VR.
import * as THREE from 'three';
import { $ } from '../core/settings.js';
import { V3 } from '../core/engine.js';
import { touch } from '../core/touch.js';
import { player, state } from '../player/player.js';
import { keys } from '../player/pc.js';
import { createPanel } from './panels.js';

const ROWS = ['1234567890-', 'AZERTYUIOP', 'QSDFGHJKLM', "WXCVBN'?!"];
let request = null, text = '', shift = true;
const finish = ok => { const r = request; request = null; board.mesh.visible = false; if (r && ok && text.trim()) r.done(text.trim()); };
const type = c => { if (text.length < request.max) text += shift ? c : c.toLowerCase(); if (shift && !request.upper) shift = false; };
const board = createPanel({ name: 'clavier', w: 0.92, h: 0.52, scale: 900, overlay: true, view(ui) {
  if (!request) return;
  ui.text(request.label, 30, 36, { size: 26, color: '#ffc94a' });
  ui.text(text + '_', 30, 82, { size: 34, max: ui.W - 60 });
  ROWS.forEach((row, r) => { const w = 70, x0 = (ui.W - row.length * w) / 2; [...row].forEach((c, k) => ui.button(shift ? c : c.toLowerCase(), x0 + k * w, 116 + r * 66, w - 8, 58, () => type(c), { size: 30 })); });
  ui.button(shift ? 'MAJ' : 'maj', 24, 388, 100, 60, () => { shift = !shift; }, { size: 24 });
  ui.button('Espace', 134, 388, 250, 60, () => type(' '), { size: 24 });
  ui.button('Effacer', 394, 388, 120, 60, () => { text = text.slice(0, -1); }, { size: 24 });
  ui.button('Annuler', 524, 388, 130, 60, () => finish(false), { size: 24, color: '#6d2f2a' });
  ui.button('Valider', 664, 388, 140, 60, () => finish(true), { size: 24, color: '#ffc94a', ink: '#2b1a08' });
} });
board.mesh.visible = false;

// done(texte) est appelé seulement si le joueur valide
function askText(label, max, done, { upper = false, start = '' } = {}) {
  request = { label, max, done, upper };
  text = start;
  shift = true;
  if (state.inVR) {
    const e = new THREE.Euler().setFromQuaternion(player.headQ, 'YXZ');
    board.mesh.rotation.set(-0.5, e.y, 0, 'YXZ');
    board.mesh.position.copy(new V3(0, -0.38, -0.58).applyAxisAngle(new V3(0, 1, 0), e.y)).add(player.head);
    board.mesh.visible = board.dirty = true;
    return;
  }
  keys.clear();
  $('typing').hidden = false;
  $('typingLabel').textContent = label;
  $('typingText').maxLength = max;
  $('typingText').value = start;
  if (touch.on) $('typingText').focus(); else setTimeout(() => $('typingText').focus(), 0);
}
function closeTyping(ok) {
  if ($('typing').hidden) return;
  text = $('typingText').value;
  $('typing').hidden = true;
  $('typingText').blur();
  finish(ok);
}
$('typing').addEventListener('submit', e => { e.preventDefault(); closeTyping(true); });
$('typingText').addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Escape') closeTyping(false); });
$('typingText').addEventListener('blur', () => closeTyping(false));
// Garder le clavier ouvert pendant l'appui, sinon la saisie serait annulée
for (const id of ['typingOk', 'typingNo']) $(id).addEventListener('pointerdown', e => e.preventDefault());
$('typingNo').addEventListener('click', () => closeTyping(false));
const typing = () => !$('typing').hidden || board.mesh.visible;

export { askText, typing };
