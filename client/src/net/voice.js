// MINEAGO : tchat vocal de proximité, directement entre joueurs (WebRTC). Le micro reste coupé tant qu'on ne l'active pas.
import { audioContext, unlockAudio } from '../audio/sounds.js';
import { settings } from '../core/settings.js';
import { UP } from '../core/engine.js';
import { player } from '../player/player.js';
import { look } from '../player/pc.js';
import { notify } from '../ui/notify.js';
import { net, on, send } from './net.js';
import { players } from './remote.js';

const voice = { on: false, stream: null, peers: new Map() };
const ICE = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] }, RANGE = 26;

function peer(id) {
  if (voice.peers.has(id)) return voice.peers.get(id);
  const pc = new RTCPeerConnection(ICE), p = { pc, queue: [], panner: null, element: null };
  voice.peers.set(id, p);
  for (const track of voice.stream.getTracks()) pc.addTrack(track, voice.stream);
  pc.onicecandidate = e => { if (e.candidate) send('voice', { to: id, data: { ice: e.candidate } }); };
  pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed') drop(id); };
  pc.ontrack = e => {
    const ctx = audioContext();
    // Chrome ne décode un son distant que s'il est aussi relié à un élément audio
    p.element = new Audio();
    p.element.muted = true;
    p.element.srcObject = e.streams[0];
    p.element.play().catch(() => {});
    p.panner = new PannerNode(ctx, { panningModel: 'equalpower', distanceModel: 'linear', refDistance: 1.5, maxDistance: RANGE, rolloffFactor: 1 });
    p.gain = new GainNode(ctx, { gain: 1 });
    ctx.createMediaStreamSource(e.streams[0]).connect(p.panner).connect(p.gain).connect(ctx.destination);
  };
  return p;
}
function drop(id) {
  const p = voice.peers.get(id);
  if (!p) return;
  p.pc.close();
  p.gain?.disconnect();
  if (p.element) p.element.srcObject = null;
  voice.peers.delete(id);
}
const hello = (id, back = false) => send('voice', { to: id, data: { hi: back ? 2 : 1 } });
async function offer(id) {
  const { pc } = peer(id);
  await pc.setLocalDescription(await pc.createOffer());
  send('voice', { to: id, data: { sdp: pc.localDescription } });
}
on('voice', async ({ from, data }) => {
  if (!voice.on || !data) return;
  try {
    if (data.hi) { drop(from); if (data.hi === 1) hello(from, true); if (net.id < from) await offer(from); return; }
    if (data.end) return drop(from);
    const p = peer(from);
    if (data.sdp) {
      await p.pc.setRemoteDescription(data.sdp);
      if (data.sdp.type === 'offer') { await p.pc.setLocalDescription(await p.pc.createAnswer()); send('voice', { to: from, data: { sdp: p.pc.localDescription } }); }
      for (const ice of p.queue.splice(0)) await p.pc.addIceCandidate(ice);
    } else if (data.ice) { if (p.pc.remoteDescription) await p.pc.addIceCandidate(data.ice); else p.queue.push(data.ice); }
  } catch (e) { drop(from); }
});
on('left', m => drop(m.id));
on('joined', m => { if (voice.on) hello(m.card.id); });
on('enter', m => { for (const id of [...voice.peers.keys()]) drop(id); if (voice.on) m.players.forEach(p => hello(p.id)); });
on('lost', () => { for (const id of [...voice.peers.keys()]) drop(id); });
on('muted', stop);

async function toggleVoice() {
  if (voice.on) return stop();
  if (!net.online) return notify('Le micro fonctionne seulement en ligne.');
  if (!navigator.mediaDevices?.getUserMedia) return notify('Micro indisponible : le jeu doit être ouvert en HTTPS.');
  unlockAudio();
  try { voice.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); } catch (e) { return notify('Micro refusé ou introuvable.'); }
  voice.on = true;
  for (const id of players.keys()) hello(id);
  notify('Micro activé : les joueurs proches t\'entendent.');
}
function stop() {
  if (!voice.on) return;
  for (const id of [...voice.peers.keys()]) { send('voice', { to: id, data: { end: 1 } }); drop(id); }
  voice.stream.getTracks().forEach(t => t.stop());
  voice.stream = null;
  voice.on = false;
  notify('Micro coupé');
}
// Place chaque voix là où se trouve le joueur
function updateVoice() {
  if (!voice.peers.size) return;
  const ctx = audioContext(), l = ctx.listener;
  if (l.positionX) {
    l.positionX.value = player.head.x; l.positionY.value = player.head.y; l.positionZ.value = player.head.z;
    look.set(0, 0, -1).applyQuaternion(player.headQ);
    l.forwardX.value = look.x; l.forwardY.value = look.y; l.forwardZ.value = look.z;
    l.upX.value = UP.x; l.upY.value = UP.y; l.upZ.value = UP.z;
  }
  for (const [id, p] of voice.peers) {
    const o = players.get(id);
    if (!o || !p.panner) continue;
    p.panner.positionX.value = o.head.x; p.panner.positionY.value = o.head.y; p.panner.positionZ.value = o.head.z;
    p.gain.gain.value = o.head.distanceTo(player.head) > RANGE ? 0 : settings.voice;
  }
}

export { voice, toggleVoice, updateVoice };
