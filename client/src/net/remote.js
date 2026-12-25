// MINEAGO : les autres joueurs : personnage, mouvements lissés, étiquette et bulles de tchat.
import * as THREE from 'three';
import { V3, scene } from '../core/engine.js';
import { createAvatar } from '../player/avatar.js';
import { makePick, makeStick } from '../player/tools.js';
import { player } from '../player/player.js';
import { burst } from '../world/effects.js';
import { makeBeam } from '../world/flames.js';
import { tone } from '../audio/sounds.js';
import { notify } from '../ui/notify.js';
import { net, on } from './net.js';

const players = new Map(), FLAGS = { lamp: 1, left: 2, right: 4, pick: 8, stick: 16, quad: 32, lefty: 64 };
const TAGS = { owner: ['[OWNER]', '#ff4a3d'], moderator: ['[MODÉRATEUR]', '#4fe07f'] };
const EMOTES = [['Coucou !', 0xffd86b], ['Bravo !', 0x6fe08f], ['Haha !', 0xffa24d], ["J'adore !", 0xff6fa8], ['Suis-moi !', 0x5fc8ff], ['Au secours !', 0xff4a3d]];

// Les étiquettes sont des "sprites" : elles font toujours face à la caméra
function sprite(w, h, px) {
  const canvas = document.createElement('canvas');
  canvas.width = px; canvas.height = Math.round(px * h / w);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false, toneMapped: false, fog: false }));
  s.scale.set(w, h, 1);
  s.userData.g = canvas.getContext('2d');
  return s;
}
function drawTag(s, card, monster = '') {
  const g = s.userData.g, W = g.canvas.width, H = g.canvas.height, tag = monster ? [monster, '#ff4a3d'] : TAGS[card.role];
  g.clearRect(0, 0, W, H);
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.strokeStyle = 'rgba(5,8,14,.85)'; g.lineWidth = 9;
  const line = (t, y, size, color) => { g.font = `900 ${size}px "Trebuchet MS", sans-serif`; g.strokeText(t, W / 2, y, W - 16); g.fillStyle = color; g.fillText(t, W / 2, y, W - 16); };
  if (tag) line(tag[0], 24, 34, tag[1]);
  line(card.name, 66, 42, '#ffffff');
  line(card.bot ? 'Joueur simulé' : `Niveau ${card.level}`, 108, 25, '#ffd98a');
  s.material.map.needsUpdate = true;
}
function drawBubble(s, text) {
  const g = s.userData.g, W = g.canvas.width, H = g.canvas.height, lines = [''];
  g.font = '700 30px "Trebuchet MS", sans-serif';
  for (const word of text.match(/\S{1,24}/g) || []) { const t = lines[lines.length - 1] + ' ' + word; if (g.measureText(t).width > W - 60 && lines.length < 4) lines.push(word); else lines[lines.length - 1] = t; }
  g.clearRect(0, 0, W, H);
  const h = lines.length * 36 + 28;
  g.fillStyle = 'rgba(250,250,252,.95)';
  g.beginPath(); g.roundRect(6, H - h - 14, W - 12, h, 24); g.fill();
  g.beginPath(); g.moveTo(W / 2 - 14, H - 15); g.lineTo(W / 2 + 14, H - 15); g.lineTo(W / 2, H); g.fill();
  g.fillStyle = '#17202e'; g.textAlign = 'center'; g.textBaseline = 'middle';
  lines.forEach((l, i) => g.fillText(l.trim(), W / 2, H - h - 14 + 32 + i * 36, W - 40));
  s.material.map.needsUpdate = true;
}

const freshHand = () => ({ pos: new V3(), quat: new THREE.Quaternion(), grip: false, held: null });
function add(card) {
  remove(card.id);
  const a = createAvatar(0x2f9fb5, 0.6), tag = sprite(1.3, 0.33, 512), bubble = sprite(1.7, 0.6, 512);
  const beam = makeBeam();
  beam.position.set(0, 0.155, -0.24);
  a.head.add(beam);
  bubble.visible = false;
  a.root.visible = tag.visible = false;
  scene.add(a.root, tag, bubble);
  const p = { id: card.id, card, avatar: a, beam, tag, bubble, bubbleTime: 0, seen: false, eye: 0.73, flags: 0, head: new V3(), headQ: new THREE.Quaternion(), hands: [freshHand(), freshHand()], goal: null, pick: null, pickLevel: -1, stick: null };
  players.set(card.id, p);
  setCard(p, card);
}
function setCard(p, card) {
  p.card = card;
  p.avatar.setLook(card.look);
  p.avatar.setBag(card.bagType, 0, 0xffffff);
  drawTag(p.tag, card);
  p.form = undefined; // le mode Monstre remet sa tenue
  if (p.pickLevel !== card.pick) { if (p.pick) scene.remove(p.pick); p.pick = makePick(p.pickLevel = card.pick); p.pick.visible = false; scene.add(p.pick); }
  if (p.stick) { scene.remove(p.stick); p.stick = null; }
}
function remove(id) {
  const p = players.get(id);
  if (!p) return;
  scene.remove(p.avatar.root, p.tag, p.bubble);
  p.avatar.root.traverse(o => { if (o.isInstancedMesh) o.dispose(); else if (o.isMesh && o.geometry.attributes.color) o.geometry.dispose(); });
  for (const s of [p.tag, p.bubble]) { s.material.map.dispose(); s.material.dispose(); }
  if (p.pick) scene.remove(p.pick);
  if (p.stick) scene.remove(p.stick);
  if (p.quad) scene.remove(p.quad);
  if (p.weapon) scene.remove(p.weapon);
  players.delete(id);
}
const clear = () => { for (const id of [...players.keys()]) remove(id); };
on('enter', m => { clear(); m.players.forEach(add); notify(`${m.room.name} : ${m.players.length + 1} joueur${m.players.length ? 's' : ''}`); });
on('joined', m => { add(m.card); if (!m.card.bot) notify(`${m.card.name} arrive`); });
on('left', m => { const p = players.get(m.id); if (p && !p.card.bot) notify(`${p.card.name} est parti`); remove(m.id); });
on('card', m => { const p = players.get(m.card.id); if (p) setCard(p, m.card); });
on('lost', clear);
on('w', m => { for (const [id, p, flags, eye] of m.l) { const o = players.get(id); if (o) { o.goal = p; o.flags = flags; o.eye = eye; } } });

const say = (p, text) => { drawBubble(p.bubble, text); p.bubble.visible = true; p.bubbleTime = 6; };
on('chat', m => { const p = players.get(m.id); if (p) { say(p, m.text); tone(620, 760, 0.07, 0.16); } });
function showEmote(at, e) { burst({ x: at.x, y: at.y + 0.45, z: at.z }, EMOTES[e][1], 26, 1.8, -0.5, 1.4); tone(520 + e * 60, 900 + e * 50, 0.18, 0.2); }
on('emote', m => { const p = players.get(m.id); if (p) { say(p, EMOTES[m.e][0]); showEmote(p.head, m.e); } });

let makeQuad = null;
const onQuadModel = fn => { makeQuad = fn; }, turnE = new THREE.Euler();
const target = new V3(), targetQ = new THREE.Quaternion(), turn = new THREE.Quaternion(), X = new V3(1, 0, 0);
function updateRemote(dt) {
  const k = 1 - Math.exp(-13 * dt);
  for (const p of players.values()) {
    if (!p.goal) continue;
    const g = p.goal, jump = !p.seen || target.set(g[0], g[1], g[2]).distanceTo(p.head) > 6;
    p.seen = true;
    [[p.head, p.headQ], [p.hands[0].pos, p.hands[0].quat], [p.hands[1].pos, p.hands[1].quat]].forEach(([v, q], i) => {
      const o = i * 7;
      target.set(g[o], g[o + 1], g[o + 2]);
      targetQ.set(g[o + 3], g[o + 4], g[o + 5], g[o + 6]);
      if (targetQ.lengthSq() < 0.5) targetQ.identity(); else targetQ.normalize();
      if (jump) { v.copy(target); q.copy(targetQ); } else { v.lerp(target, k); q.slerp(targetQ, k); }
    });
    p.main = p.flags & FLAGS.lefty ? 0 : 1;
    p.hands[0].grip = !!(p.flags & FLAGS.left);
    p.hands[1].grip = !!(p.flags & FLAGS.right);
    const d = p.head.distanceTo(player.head), near = d < 90;
    p.avatar.root.visible = near;
    p.tag.visible = d < 28;
    p.pick.visible = near && !!(p.flags & FLAGS.pick);
    if (near) {
      p.avatar.setFur(d < 7);
      p.beam.visible = !!(p.flags & FLAGS.lamp);
      p.avatar.pose(p.head, p.headQ, p.hands, p.eye);
      p.avatar.bulb.material.color.set(p.flags & FLAGS.lamp ? 0xfff2c0 : 0x777777);
      p.pick.position.copy(p.hands[p.main].pos);
      p.pick.quaternion.copy(p.hands[p.main].quat).multiply(turn.setFromAxisAngle(X, 0.1));
    }
    if (p.flags & FLAGS.stick && p.card.role !== 'player') {
      if (!p.stick) scene.add(p.stick = makeStick(p.card.role === 'moderator'));
      p.stick.quaternion.copy(p.hands[p.main].quat);
      p.stick.position.set(0, 0.16, 0).applyQuaternion(p.stick.quaternion).add(p.hands[p.main].pos);
    }
    if (p.flags & FLAGS.quad && makeQuad) { p.quad ??= makeQuad(); p.quad.position.copy(p.head).y -= 1.44; turnE.setFromQuaternion(p.headQ, 'YXZ'); p.quad.rotation.set(0, turnE.y, 0); }
    if (p.quad) p.quad.visible = near && !!(p.flags & FLAGS.quad);
    if (p.stick) p.stick.visible = near && !!(p.flags & FLAGS.stick);
    p.tag.position.copy(p.head).y += 0.56;
    p.bubble.position.copy(p.head).y += 1.05;
    p.bubbleTime -= dt;
    p.bubble.visible = p.bubbleTime > 0 && near;
  }
}

export { sprite, drawTag, onQuadModel, players, FLAGS, EMOTES, showEmote, updateRemote, net };
