// MINEAGO : les sept mines, placées dans la vallée comme sur le croquis. Valeurs en rouille.
const MINES = [
  { name: 'MINE 1', title: 'Les Premiers Filons', levels: [1, 10], colors: [0xa040ff, 0xffb81f], rock: 0x8a7690, values: [60, 110, 220] },
  { name: 'MINE 2', title: 'La Gorge Rubis', levels: [10, 20], colors: [0xff2338, 0xff7eb6], rock: 0x956762, values: [150, 230, 450] },
  { name: 'MINE 3', title: 'Le Puits Magenta', levels: [20, 30], colors: [0xc2186b, 0xd3d8e2], rock: 0x7b7888, values: [200, 310, 900] },
  { name: 'MINE 4', title: 'La Grotte de Diamant', levels: [30, 40], colors: [0x5a1fc4, 0x7fdcff], rock: 0x5f7299, values: [250, 390, 1400] },
  { name: 'MINE 5', title: 'Le Coeur de Braise', levels: [40, 50], colors: [0xff7a1a, 0xff6a5e], rock: 0x96694f, values: [350, 490, 1500] },
  { name: 'MINE 6', title: "La Caverne d'Émeraude", levels: [50, 60], colors: [0x0f8a45, 0x7c878c, 0xc4ced2], rock: 0x64806d, values: [400, 860, 2000] },
  { name: 'MINE 7', title: "Les Abysses d'Ambre", levels: [60, 70], colors: [0xff8a1f, 0x8a4b20, 0xfff0a0], rock: 0x8d6e4c, values: [900, 1200, 2500] }
];
const R = Math.PI / 2;
// Repère de chaque mine : -z s'enfonce dans la roche. y, l'altitude de l'entrée, est calculée par valley.js.
const FRAMES = [[33.5, -4.5, -R], [-99, -118, R - 0.2], [-49, 175.5, Math.PI], [126, 169, -R - 0.12], [-205.5, 81.5, R + 0.1], [-239, 439, R], [183, 519, -R + 0.15]].map(([x, z, a]) => ({ a, sin: Math.sin(a), cos: Math.cos(a), x, y: 0, z }));
const localX = (f, x, z) => (x - f.x) * f.cos - (z - f.z) * f.sin;
const localZ = (f, x, z) => (x - f.x) * f.sin + (z - f.z) * f.cos;
const toWorld = (f, x, z) => [f.x + x * f.cos + z * f.sin, f.z - x * f.sin + z * f.cos];

export { MINES, FRAMES, localX, localZ, toWorld };
