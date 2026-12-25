// MINEAGO : creuse une mine dans un processus séparé, pour que l'image ne se fige jamais.
import { makeGrid, buildSurface, splitSurface, lightAt } from './carve.js';
import { layouts, caveAir, trackDistance, poolAt } from '../../../shared/caves.js';
import { FRAMES, localX, localZ } from '../../../shared/mines.js';
import { noise3 } from '../../../shared/noise.js';

onmessage = ({ data: { i, rock, lights } }) => {
  const L = layouts[i], f = FRAMES[i], max = [L.max[0], L.max[1], -7.2];
  const grid = makeGrid(L.min, max, 0.9, (x, y, z) => caveAir(i, x, y, z), 8);
  const parts = splitSurface(buildSurface(grid, f, (x, y, z, lz, normal, o) => {
    const lx = localX(f, x, z), k = 0.75 + noise3(x * 0.13, y * 0.4, z * 0.13) * 0.55; // strates de roche
    const pool = poolAt(i, lx, lz, 2), wet = pool && y - f.y < pool.y + 0.5 ? 0.55 : 1, dust = normal[o + 1] > 0.6 && trackDistance(i, lx, lz) < 1.9 ? 0.72 : 1;
    return [rock[0] * k * wet * dust, rock[1] * k * wet * dust, rock[2] * k * wet * dust, 0, ...lightAt(lights, x, y, z, normal, o)];
  }), 42);
  postMessage({ i, grid, parts }, [grid.data.buffer, ...parts.flatMap(p => Object.values(p).map(a => a.buffer))]);
};
