// MINEAGO : point d'entrée et boucle principale.
import * as THREE from 'three';
import { CONFIG } from '../../shared/config.js';
import { FRAMES, toWorld } from '../../shared/mines.js';
import { layouts, poolAt } from '../../shared/caves.js';
import { BAGS } from '../../shared/economy.js';
import { $, settings } from './core/settings.js';
import { V3, UP, scene, renderer, camera, rig, lamp } from './core/engine.js';
import { renderFrame, uploadSome, watchSpeed, effects } from './core/post.js';
import { Q } from './core/quality.js';
import { sweep } from './core/physics.js';
import { delta, hitPos, invQ } from './core/scratch.js';
import { player, state, yawQ, pitchQ, RIGHT, respawn } from './player/player.js';
import { avatar, blob, createAvatar } from './player/avatar.js';
import { updatePC } from './player/pc.js';
import { updateVR } from './player/vr.js';
import { doors, updateDoor } from './world/door.js';
import { items, updateItems } from './world/items.js';
import { updateSnow } from './world/snow.js';
import { updateDetails } from './world/details.js';
import { updateCaveLife } from './world/cavelife.js';
import { updateFlames } from './world/flames.js';
import { updateAmbience } from './audio/ambience.js';
import { updateAim } from './ui/interactions.js';
import { goal } from './ui/goals.js';
import { updateTouch } from './ui/touch.js';
import { touch, mobile } from './core/touch.js';
import { startPWA } from './core/pwa.js';
import { dragMode } from './ui/menus.js';
import { placeOf, heightAt, airAt, caves } from './world/terrain.js';
import { buildNextCave, caveGroups } from './world/caves.js';
import { updateWater } from './world/water.js';
import { clock, hourText, timeOfDay, updateDaylight } from './world/daylight.js';
import { updateEffects } from './world/effects.js';
import { updateStations } from './game/stations.js';
import { updateMining, mines, holdingPick } from './game/mining.js';
import { updateStick, stick } from './game/stick.js';
import { carts, ride, board, leave, updateCarts } from './game/carts.js';
import { updateTransport, quadModel, onQuad, trains, cabins, seats, quad, toggleQuad } from './game/transport.js';
import { theme, applyTheme } from './world/theme.js';
import { trees } from './world/forest.js';
import * as valley from '../../shared/valley.js';
import { profile, access, onProfile } from './game/profile.js';
import { mode, updateModes } from './game/modes.js';
import { people, updateQuests, talkTo } from './game/quests.js';
import { travel } from './ui/map.js';
import { panels, updatePanels } from './ui/panels.js';
import { updatePause } from './ui/pause.js';
import { notify, updateNotify } from './ui/notify.js';
import { net, on, send, updateNet } from './net/net.js';
import { players, updateRemote, FLAGS, onQuadModel } from './net/remote.js';
import { voice, updateVoice } from './net/voice.js';

onQuadModel(quadModel);
let last = 0, fpsTime = 0, fpsFrames = 0;
const camPos = new V3(), camOut = new V3();

function loop(now, frame) {
  const real = (now - last) / 1000;
  last = now;
  const dt = THREE.MathUtils.clamp(real, 0.001, 0.04);

  if (state.inVR) { if (frame && state.playing) updateVR(dt, frame); }
  else {
    if (state.playing) { updatePC(dt); updateAim(); updatePause(dt); }
    else { yawQ.setFromAxisAngle(UP, player.yaw); player.headQ.copy(yawQ); idleHands(now); }
    rig.position.copy(player.head);
  }
  $('hud').classList.toggle('paused', state.paused);
  updateTouch(dt);
  buildNextCave();
  uploadSome();
  if (state.playing) { updateDoor(dt); updateItems(dt); updateMining(dt); updateNotify(dt); }
  updateCarts(dt);
  updateTransport(dt);
  if (player.head.y < -90) { ride.cart = null; respawn(); }

  rig.quaternion.copy(yawQ);
  if (!state.inVR) placeCamera(now);
  if (state.playing) { camera.updateWorldMatrix(true, false); updatePanels(); }
  const eye = state.inVR ? settings.eye : 0.73;
  avatar.firstPerson(state.inVR || (state.playing && !state.thirdPerson));
  avatar.pose(player.head, player.headQ, player.hands, eye);

  updateStick(dt);
  updateQuests(dt);
  updateStations(dt);
  updateEffects(dt);
  updateRemote(dt);
  updateModes(dt);
  updateVoice();
  updateNet(dt, flags(), eye);

  // Ombre simple sous le joueur
  sweep(player.head, delta.set(0, -6, 0), 0.1, hitPos);
  blob.position.set(player.head.x, hitPos.y - 0.07, player.head.z);
  blob.visible = (state.inVR || state.thirdPerson || !state.playing) && !ride.cart && !player.swimming;

  updateDaylight(dt);
  updateWater(dt);
  lamp.intensity = player.lamp ? CONFIG.lamp.intensity : 0;
  lamp.position.copy(player.head); lamp.position.y += 0.1;
  lamp.target.position.set(0, -0.35, -5).applyQuaternion(player.headQ).add(player.head);
  if (player.lamp && placeOf(player.head) >= 0) goal('lamp');
  updateSnow(dt);
  updateDetails(dt);
  updateCaveLife(dt);
  updateFlames(dt);
  updateAmbience(dt);
  renderFrame();

  fpsTime += real; fpsFrames++;
  if (fpsTime > 0.5) {
    watchSpeed(fpsFrames / fpsTime, state.playing && !state.inVR);
    const count = [...players.values()].filter(p => !p.card.bot).length, place = net.online ? `${net.room?.name} · ${count + 1} joueur${count ? 's' : ''}` : net.status === 'hors ligne' ? 'Hors ligne' : net.status;
    $('info').textContent = `${Math.round(fpsFrames / fpsTime)} images/s · ${hourText()} · ${place}${voice.on ? ' · Micro ouvert' : ''}` + (dragMode ? ' · Maintiens le clic pour regarder' : '');
    fpsTime = fpsFrames = 0;
  }
}
function placeCamera(now) {
  if (!state.playing) {
    const a = Math.sin(now * 0.0003) * 0.5;
    camera.position.set(Math.sin(a) * 2.2 + 0.9, 0.15, -Math.cos(a) * 2.2);
    rig.updateMatrixWorld();
    camera.lookAt(player.head.x + 0.75, player.head.y - 0.15, player.head.z);
    return;
  }
  camera.rotation.set(player.pitch, 0, 0);
  camera.position.set(0, 0, 0);
  if (!state.thirdPerson || state.paused) return;
  camPos.set(0, 0.35, 2.4).applyQuaternion(player.headQ);
  sweep(player.head, camPos, 0.15, camOut);
  camera.position.copy(camOut).sub(player.head).applyQuaternion(invQ.copy(yawQ).invert());
}
// Ce que les autres joueurs doivent voir : lampe, mains fermées, pioche, bâton
function flags() {
  const [l, r] = player.hands, pick = holdingPick();
  return (player.lamp ? FLAGS.lamp : 0) | (l.grip || l.held || ((pick || stick.holder) && l === player.main) ? FLAGS.left : 0) | (r.grip || r.held || ((pick || stick.holder) && r === player.main) ? FLAGS.right : 0) | (player.main === l ? FLAGS.lefty : 0) | (pick ? FLAGS.pick : 0) | (stick.holder ? FLAGS.stick : 0) | (onQuad() ? FLAGS.quad : 0);
}
function idleHands(now) {
  for (const h of player.hands) {
    const wave = h.side > 0 && !h.held;
    h.pos.set(h.side * (wave ? 0.5 : 0.4), wave ? 0.12 : -0.6, wave ? -0.15 : -0.12);
    if (wave) h.pos.x += Math.sin(now * 0.005) * 0.09;
    h.pos.applyQuaternion(yawQ).add(player.head);
    h.prev.copy(h.pos);
    h.quat.copy(yawQ);
    if (wave) h.quat.multiply(pitchQ.setFromAxisAngle(RIGHT, 1.4));
  }
}

/* ---------- Messages du serveur ---------- */
let version = null;
on('welcome', m => {
  clock.offset = m.now - Date.now();
  if (version !== null && m.version !== version) notify('MINEAGO a été mis à jour : recharge la page pour avoir la nouvelle version.');
  version = m.version;
});
on('hour', m => { clock.shift = m.shift; });
on('enter', m => {
  clock.shift = m.shift;
  if (ride.cart || Math.hypot(player.head.x, player.head.z - 7) > 2) { ride.cart = null; respawn(); }
});
on('lost', () => notify('Connexion perdue, nouvel essai...'));
on('chat', m => {
  const line = document.createElement('div'), name = document.createElement('b');
  name.textContent = (m.role === 'owner' ? '[OWNER] ' : m.role === 'moderator' ? '[MODÉRATEUR] ' : '') + m.name + ' : ';
  name.className = m.role;
  line.append(name, m.text);
  $('chat').append(line);
  while ($('chat').children.length > 6) $('chat').firstChild.remove();
  setTimeout(() => line.remove(), 14000);
  if (state.inVR && m.id !== net.id) notify(`${m.name} : ${m.text}`);
});

// Le joueur commence posé au sol
player.head.y = CONFIG.body.drop + CONFIG.body.radius;
renderer.setAnimationLoop(loop);
if (import.meta.env.DEV) window.MINEAGO = { scene, Q, effects, avatarOf: q => createAvatar(0xffffff, q), camera, player, state, items, doors, settings, renderer, get profile() { return profile; }, access, mines, stick, panels, heightAt, airAt, layouts, poolAt, caves, caveGroups, FRAMES, toWorld, placeOf, net, send, players, carts, ride, board, clock, timeOfDay, voice, leave, trains, cabins, seats, quad, toggleQuad, theme, applyTheme, trees, valley, touch, mode, people, talkTo, travel }; // pour npm test
onProfile(p => {
  $('stats').textContent = `Niveau ${p.level}   |   ${p.rust.toLocaleString('fr-FR')} rouilles   |   ${p.coins.toLocaleString('fr-FR')} pièces   |   Sac ${p.bag.length}/${BAGS[p.bagType].capacity}`;
});
// Nouvelle version installée : on recharge à l'accueil, jamais au milieu d'une partie
startPWA(() => state.playing ? notify('Une nouvelle version est prête : elle arrivera au prochain lancement.') : location.reload());
window.MINEAGO_READY = true;
$('playPC').disabled = false;
$('status').textContent = '';

(async () => {
  let ok = false;
  try { ok = !!navigator.xr && await navigator.xr.isSessionSupported('immersive-vr'); } catch (e) {}
  $('playVR').disabled = !ok;
  if (!ok && !mobile) {
    $('playVR').textContent = 'VR non détectée';
    $('status').textContent = window.isSecureContext
      ? "Pour la VR, ouvre cette page dans le navigateur de ton casque."
      : "La VR a besoin d'une adresse en HTTPS.";
  }
})();
