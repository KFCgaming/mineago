// MINEAGO : ambiance sonore selon le lieu : vent, feu, grondement des mines, eau et lave.
import { FRAMES, toWorld } from '../../../shared/mines.js';
import { layouts } from '../../../shared/caves.js';
import { player, state } from '../player/player.js';
import { placeOf } from '../world/terrain.js';
import { FIRE } from '../world/spots.js';
import { waterNear, FALLS } from '../../../shared/valley.js';
import { audioContext, loopNoise, noiseHit, setEcho } from './sounds.js';

let loops = null, time = 0, crackle = 0, clock = 0;
const near = (x, y, z, range) => Math.max(0, 1 - Math.hypot(player.head.x - x, player.head.y - y, player.head.z - z) / range) ** 2;
function updateAmbience(dt) {
  if (!audioContext()) return;
  loops ??= { wind: loopNoise('bandpass', 420, 0.8), cave: loopNoise('lowpass', 95, 0.5), water: loopNoise('bandpass', 850, 0.5), lava: loopNoise('lowpass', 150, 2), fire: loopNoise('bandpass', 520, 0.4) };
  time += dt;
  const fire = Math.max(near(FIRE.x, FIRE.y, FIRE.z, 13), near(0, 0.6, 17, 11));
  if ((crackle -= dt) <= 0) { crackle = 0.05 + Math.random() * 0.35; if (fire > 0.02 && state.playing) noiseHit(1800 + Math.random() * 3200, 0.03, fire * 0.22 * Math.random(), 3); }
  if ((clock += dt) < 0.12) return;
  clock = 0;
  const on = state.playing ? 1 : 0.35, place = placeOf(player.head), deep = state.mineBlend, gust = 0.55 + 0.45 * Math.sin(time * 0.31) * Math.sin(time * 0.17 + 1);
  let pool = 0;
  if (place >= 0) for (const q of layouts[place].pools) { const [x, z] = toWorld(FRAMES[place], q.x, q.z); pool = Math.max(pool, near(x, q.y + FRAMES[place].y, z, q.r + 13)); }
  let stream = 0;
  if (place === -2) { const w = waterNear(player.head.x, player.head.z); if (w) stream = Math.max(0, 1 - Math.max(0, w.d) / 15) * (w.half > 3 ? 0.055 : 0.04); for (const f of FALLS) stream = Math.max(stream, near(f.x, f.bottom, f.z, 45 + (f.top - f.bottom)) * (0.08 + (f.top - f.bottom) * 0.012)); }
  const lava = place >= 0 && layouts[place].lava;
  loops.wind(on * (1 - deep) * (place === -2 ? 0.05 + gust * 0.07 : 0.016), 300 + gust * 320);
  loops.cave(on * deep * 0.16);
  loops.water(on * ((lava ? 0 : pool * 0.05) + stream) + (player.swimming ? 0.03 : 0), 750 + Math.sin(time * 1.3) * 160);
  loops.lava(on * (lava ? pool * 0.4 : 0), 130 + Math.sin(time * 0.9) * 40);
  loops.fire(on * fire * 0.05);
  setEcho(deep * 0.5);
}

export { updateAmbience };
