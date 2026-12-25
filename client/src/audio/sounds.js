// MINEAGO : sons générés, aucun fichier à télécharger. Les mines ajoutent un écho.
import { settings } from '../core/settings.js';

let audio = null, out = null, echo = null, hiss = null;
function unlockAudio() {
  try {
    if (!audio) {
      audio = new (window.AudioContext || window.webkitAudioContext)();
      out = audio.createGain();
      out.connect(audio.destination);
      // Écho : le son revient plusieurs fois, de plus en plus sourd
      echo = audio.createGain();
      echo.gain.value = 0;
      const delay = audio.createDelay(1), back = audio.createGain(), soft = audio.createBiquadFilter();
      delay.delayTime.value = 0.19;
      back.gain.value = 0.46;
      soft.type = 'lowpass';
      soft.frequency.value = 1700;
      out.connect(echo).connect(delay).connect(soft).connect(back).connect(delay);
      soft.connect(audio.destination);
      const buffer = audio.createBuffer(1, audio.sampleRate * 2, audio.sampleRate), data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      hiss = buffer;
    }
    audio.resume();
  } catch (e) {}
}
function tone(from, to, duration, volume = 0.3, type = 'sine') {
  if (!audio || settings.vol <= 0) return;
  const t = audio.currentTime, o = audio.createOscillator(), g = audio.createGain();
  o.type = type;
  o.frequency.setValueAtTime(from, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + duration);
  g.gain.setValueAtTime(Math.max(0.0001, volume * settings.vol), t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
  o.connect(g).connect(out);
  o.start(t);
  o.stop(t + duration);
}
// Bruit bref filtré : pas dans la neige, gravier, goutte, crépitement
function noiseHit(frequency, duration, volume = 0.2, sharp = 1) {
  if (!hiss || settings.vol <= 0) return;
  const t = audio.currentTime, s = audio.createBufferSource(), f = audio.createBiquadFilter(), g = audio.createGain();
  s.buffer = hiss;
  f.type = 'bandpass';
  f.frequency.value = frequency;
  f.Q.value = sharp;
  g.gain.setValueAtTime(Math.max(0.0001, volume * settings.vol), t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
  s.connect(f).connect(g).connect(out);
  s.start(t, Math.random() * 1.5);
  s.stop(t + duration);
}
// Fond sonore continu ; renvoie une fonction qui règle son volume
function loopNoise(type, frequency, sharp = 0.7) {
  if (!hiss) return null;
  const s = audio.createBufferSource(), f = audio.createBiquadFilter(), g = audio.createGain();
  s.buffer = hiss;
  s.loop = true;
  f.type = type;
  f.frequency.value = frequency;
  f.Q.value = sharp;
  g.gain.value = 0;
  s.connect(f).connect(g).connect(audio.destination);
  s.start();
  return (volume, freq = frequency) => { g.gain.setTargetAtTime(volume * settings.vol, audio.currentTime, 0.4); f.frequency.setTargetAtTime(freq, audio.currentTime, 0.5); };
}
const setEcho = amount => { if (echo) echo.gain.setTargetAtTime(amount, audio.currentTime, 0.3); };
const audioContext = () => audio;

export { unlockAudio, audioContext, tone, noiseHit, loopNoise, setEcho };
