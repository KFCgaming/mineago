// MINEAGO : Panneaux 3D utilisables à la souris (viseur) et en VR (toucher, ou viser et gâchette).
import * as THREE from 'three';
import { V3, scene, camera, overlay as front } from '../core/engine.js';
import { touch } from '../core/touch.js';
import { player, state } from '../player/player.js';
import { look } from '../player/pc.js';
import { pulse } from '../player/haptics.js';
import { tone } from '../audio/sounds.js';

const panels = [];
/* view(ui) décrit le contenu : ui.text(texte, x, y, options) et ui.button(texte, x, y, l, h, action, options), en pixels. */
function createPanel({ name = '', w, h, x = 0, y = 0, z = 0, ry = 0, scale = 340, overlay = false, view }) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w * scale); canvas.height = Math.round(h * scale);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  const options = { transparent: true, toneMapped: false, fog: false, depthTest: !overlay };
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: texture, ...options }));
  mesh.position.set(x, y, z);
  mesh.rotation.y = ry;
  const dot = new THREE.Mesh(new THREE.CircleGeometry(0.011, 18), new THREE.MeshBasicMaterial({ color: 0xffffff, ...options }));
  dot.position.z = 0.004;
  if (overlay) { mesh.renderOrder = 10; dot.renderOrder = 12; }
  mesh.add(dot);
  (overlay ? front : scene).add(mesh);
  const panel = { name, mesh, dot, canvas, texture, w, h, view, overlay, buttons: [], hover: -1, dirty: true, inverse: new THREE.Matrix4() };
  panels.push(panel);
  return panel;
}
function draw(panel) {
  const g = panel.canvas.getContext('2d'), W = panel.canvas.width, H = panel.canvas.height;
  const rounded = (x, y, w, h, r, color) => { g.fillStyle = color; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); };
  g.clearRect(0, 0, W, H);
  rounded(0, 0, W, H, 28, 'rgba(16,22,36,.97)');
  g.textBaseline = 'middle';
  panel.buttons = [];
  const text = (t, x, y, { size = 26, color = '#fff', align = 'left', bold = 700, max } = {}) => {
    g.textAlign = align; g.fillStyle = color; g.font = `${bold} ${size}px "Trebuchet MS", sans-serif`;
    if (max) g.fillText(t, x, y, max); else g.fillText(t, x, y);
  };
  const wrap = (t, x, y, w, { size = 25, line = size * 1.35, ...o } = {}) => {
    g.font = `700 ${size}px "Trebuchet MS", sans-serif`;
    let now = '';
    for (const word of t.split(' ')) { if (now && g.measureText(now + ' ' + word).width > w) { text(now, x, y, { size, ...o }); y += line; now = word; } else now = now ? now + ' ' + word : word; }
    text(now, x, y, { size, ...o });
  };
  panel.view({
    W, H, text, wrap,
    image(img, sx, sy, sw, sh, x, y, w, h) { g.save(); g.beginPath(); g.roundRect(x, y, w, h, 14); g.clip(); g.drawImage(img, sx, sy, sw, sh, x, y, w, h); g.restore(); },
    ring(x, y, r, color) { g.strokeStyle = color; g.lineWidth = 4; g.beginPath(); g.arc(x, y, r, 0, 7); g.stroke(); },
    arrow(x, y, a, r, color) { g.save(); g.translate(x, y); g.rotate(-a); g.beginPath(); g.moveTo(0, -r); g.lineTo(r * 0.7, r * 0.8); g.lineTo(0, r * 0.35); g.lineTo(-r * 0.7, r * 0.8); g.closePath(); g.lineWidth = 5; g.strokeStyle = '#1a1420'; g.stroke(); g.fillStyle = color; g.fill(); g.restore(); },
    bar(x, y, w, h, ratio, color) { rounded(x, y, w, h, h / 2, '#2b3850'); if (ratio > 0) rounded(x, y, Math.max(h, w * Math.min(1, ratio)), h, h / 2, color); },
    swatch(x, y, r, color) { g.fillStyle = color; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); },
    button(label, x, y, w, h, run, { color = '#36506f', ink = '#fff', size = 25, border = null, sub = null, round = false, ghost = false, edge = 4 } = {}) {
      if (ghost) return panel.buttons.push({ label, x, y, w, h, run }); // zone sensible sans dessin
      const hover = panel.hover === panel.buttons.length;
      if (border) rounded(x - edge, y - edge, w + edge * 2, h + edge * 2, round ? h / 2 + edge : 18, border);
      rounded(x, y, w, h, round ? h / 2 : 15, hover ? '#ffe08f' : color);
      text(label, x + w / 2, y + h / 2 + (sub ? -size * 0.5 : 1), { size, align: 'center', color: hover ? '#2b1a08' : ink, max: w - 14 });
      if (sub) text(sub, x + w / 2, y + h / 2 + size * 0.6, { size: size * 0.8, align: 'center', color: hover ? '#4a3110' : ink === '#fff' ? '#c9d6e6' : ink, max: w - 14 });
      panel.buttons.push({ label, x, y, w, h, run });
    }
  });
  panel.texture.needsUpdate = true;
  panel.dirty = false;
}
function refreshPanels() { for (const p of panels) p.dirty = true; }

const origin = new V3(), direction = new V3();
let pointed = null; // { panel, index } visé sur PC
function hit(panel, from, dir, range) {
  origin.copy(from).applyMatrix4(panel.inverse);
  direction.copy(dir).transformDirection(panel.inverse);
  const touch = Math.abs(origin.z) < 0.06, t = -origin.z / direction.z;
  if (!touch && (!(t > 0) || t > range || origin.z < 0)) return null;
  if (!touch) origin.addScaledVector(direction, t);
  if (Math.abs(origin.x) > panel.w / 2 || Math.abs(origin.y) > panel.h / 2) return null;
  const x = (origin.x / panel.w + 0.5) * panel.canvas.width, y = (0.5 - origin.y / panel.h) * panel.canvas.height;
  return { touch, px: x, py: y, x: origin.x, y: origin.y, index: panel.buttons.findIndex(b => x > b.x && x < b.x + b.w && y > b.y && y < b.y + b.h) };
}
function press(panel, index, at) {
  const b = panel.buttons[index];
  if (!b) return;
  tone(700, 900, 0.06, 0.2);
  b.run(at?.px, at?.py);
  refreshPanels();
}
const eye = new V3(), ray = new V3();
function updatePanels() {
  pointed = null;
  // Un menu personnel ouvert (ou le clavier) reçoit seul les clics
  const open = panels.filter(p => p.overlay && p.mesh.visible), focus = open.find(p => p.name === 'clavier') || open[0];
  const free = state.paused && !document.pointerLockElement && !touch.on; // souris libre pendant la pause
  camera.getWorldPosition(eye);
  if (free) ray.set(state.cursor.x, state.cursor.y, 0.5).unproject(camera).sub(eye).normalize(); else ray.copy(look);
  for (const panel of panels) {
    const distance = panel.mesh.position.distanceTo(player.head);
    panel.dot.visible = false;
    if (!panel.mesh.visible || distance > 14) continue;
    let hover = -1;
    if (distance < 5 && (!focus || focus === panel)) {
      panel.mesh.updateMatrixWorld();
      panel.inverse.copy(panel.mesh.matrixWorld).invert();
      const spots = [];
      if (state.inVR) for (const h of player.hands) {
        if (!h.tracked) continue;
        const s = hit(panel, h.pos, h.ray, 4), touching = h.touchPanel === panel;
        if (!s || !s.touch) { if (touching) h.touchPanel = null; }
        if (!s) continue;
 const pressed = h.triggerDown || (s.touch && !touching);
        if (s.touch) h.touchPanel = panel;
        spots.push(s);
        if (pressed && s.index >= 0) { pulse(h, 0.6, 30); press(panel, s.index, s); }
      } else if (state.playing && !(touch.on && state.paused)) {
        const s = hit(panel, free ? eye : player.head, ray, 4.2);
 if (s) { spots.push(s); pointed = { panel, index: s.index, at: s }; }
      }
      for (const s of spots) {
        panel.dot.visible = true;
        panel.dot.position.set(s.x, s.y, 0.004);
        if (s.index >= 0) hover = s.index;
      }
    }
    if (hover !== panel.hover) { panel.hover = hover; panel.dirty = true; }
    if (panel.dirty) draw(panel);
  }
}
// Appui du doigt à l'écran (coordonnées de -1 à 1) : boutons du menu pause, de la boutique, du recycleur...
function tapPanel(x, y) {
  const open = panels.filter(p => p.overlay && p.mesh.visible), focus = open[0];
  camera.updateWorldMatrix(true, false);
  camera.getWorldPosition(eye);
  ray.set(x, y, 0.5).unproject(camera).sub(eye).normalize();
  for (const panel of focus ? [focus] : panels) {
    if (!panel.mesh.visible || panel.mesh.position.distanceTo(player.head) > 5) continue;
    panel.mesh.updateWorldMatrix(true, false);
    panel.inverse.copy(panel.mesh.matrixWorld).invert();
    const s = hit(panel, eye, ray, 5);
    if (!s || s.index < 0) continue;
    press(panel, s.index, s);
    return true;
  }
  return false;
}
function clickPanel() {
  if (!pointed) return false;
  press(pointed.panel, pointed.index, pointed.at);
  return true;
}

export { panels, createPanel, refreshPanels, updatePanels, clickPanel, tapPanel, pointed };
