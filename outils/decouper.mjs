// Script à usage unique : répartit le prototype en un seul fichier dans client/ et shared/.
import { readFileSync, writeFileSync, mkdirSync, renameSync } from 'node:fs';
import { dirname } from 'node:path';

const src = readFileSync('index.html', 'utf8').split(/\r?\n/);
const L = (a, b) => src.slice(a - 1, b).join('\n');
const swap = (code, from, to) => {
  if (!code.includes(from)) throw new Error('Texte introuvable : ' + from);
  return code.replace(from, () => to);
};
const withState = code => code.replace(/(?<![.\w])(playing|inVR|vrReady|thirdPerson|mineBlend|jumpBuffer)\b/g, 'state.$1');

const THREE = `import * as THREE from 'three';`;
const from = (path, names) => `import { ${names} } from '${path}';`;

const modules = {
  'shared/config.js': {
    title: 'Tous les réglages du gameplay sont ici.', imports: [], code: L(120, 137), exports: 'CONFIG'
  },
  'client/src/core/settings.js': {
    title: 'Paramètres du joueur, conservés dans le navigateur.', imports: [], code: L(139, 148), exports: 'settings, $'
  },
  'client/src/core/engine.js': {
    title: 'Moteur de rendu, scène, caméra et lumières.',
    imports: [THREE, from('../../../shared/config.js', 'CONFIG')],
    code: L(153, 184), exports: 'V3, UP, renderer, scene, skyOut, skyMine, camera, rig, hemi, sun, lamp'
  },
  'client/src/core/scratch.js': {
    title: 'Variables de calcul réutilisées, pour ne pas créer de mémoire à chaque image.',
    imports: [THREE, from('./engine.js', 'V3')],
    code: 'const delta = new V3(), hitPos = new V3(), tmp = new V3(), diff = new V3();\nconst invQ = new THREE.Quaternion();',
    exports: 'delta, hitPos, tmp, diff, invQ'
  },
  'client/src/core/physics.js': {
    title: 'Collisions : sphères contre boîtes orientées et sphères.',
    imports: [THREE, from('./engine.js', 'V3, UP')],
    code: L(212, 280), exports: 'addBoxCollider, addSphereCollider, contacts, contactCount, resolveSphere, sweep'
  },
  'client/src/audio/sounds.js': {
    title: 'Sons générés, aucun fichier à télécharger.',
    imports: [from('../core/settings.js', 'settings')],
    code: L(189, 207), exports: 'unlockAudio, tone'
  },
  'client/src/ui/goals.js': {
    title: "Objectifs du terrain d'entraînement.",
    imports: [from('../audio/sounds.js', 'tone')],
    code: L(985, 990), exports: 'goal'
  },
  'client/src/world/decor.js': {
    title: 'Décor fusionné en deux objets, pour très peu d\'appels de rendu.',
    imports: [THREE, from('three/addons/utils/BufferGeometryUtils.js', 'mergeGeometries'),
      from('../core/engine.js', 'V3, scene'), from('../core/physics.js', 'addBoxCollider, addSphereCollider')],
    code: L(285, 433), exports: 'sign, rand, PURPLE, GOLD'
  },
  'client/src/player/player.js': {
    title: 'État du joueur et physique du corps.',
    imports: [THREE, from('../../../shared/config.js', 'CONFIG'), from('../core/engine.js', 'V3'),
      from('../core/physics.js', 'contacts, contactCount, resolveSphere')],
    code: withState(L(584, 590) + '\n@@STATE@@\n' + L(592, 620))
      .replace('@@STATE@@', 'const state = { playing: false, inVR: false, vrReady: false, thirdPerson: false, mineBlend: 0, jumpBuffer: 0 };'),
    exports: 'player, state, yawQ, pitchQ, RIGHT, bodyP, moveBody, respawn'
  },
  'client/src/player/avatar.js': {
    title: 'Personnage sans jambes, réutilisable pour les autres joueurs.',
    imports: [THREE, from('../../../shared/config.js', 'CONFIG'), from('../core/engine.js', 'V3, UP, scene')],
    code: L(510, 579), exports: 'createAvatar, avatar, blob'
  },
  'client/src/player/haptics.js': {
    title: 'Vibrations des manettes.', imports: [], code: L(695, 697), exports: 'pulse'
  },
  'client/src/player/pc.js': {
    title: 'Déplacements au clavier et à la souris.',
    imports: [from('../../../shared/config.js', 'CONFIG'), from('../core/engine.js', 'V3, UP'),
      from('../core/physics.js', 'resolveSphere'), from('../core/scratch.js', 'delta'),
      from('../audio/sounds.js', 'tone'), from('../ui/goals.js', 'goal'),
      from('./player.js', 'player, state, yawQ, pitchQ, RIGHT, moveBody')],
    code: 'const keys = new Set();\nlet walkPhase = 0;\nconst wish = new V3(), look = new V3(), handTarget = new V3();\n\n' + withState(L(629, 684)),
    exports: 'keys, look, updatePC'
  },
  'client/src/world/door.js': {
    title: 'Porte interactive de la mine.',
    imports: [THREE, from('../core/engine.js', 'V3, scene'), from('../core/physics.js', 'addBoxCollider'),
      from('../audio/sounds.js', 'tone'), from('../ui/goals.js', 'goal'),
      from('../player/player.js', 'player'), from('./decor.js', 'sign')],
    code: L(436, 482), exports: 'door, buttons, pressDoor, updateDoor'
  },
  'client/src/world/snow.js': {
    title: 'Neige qui tombe autour du joueur.',
    imports: [THREE, from('../core/engine.js', 'scene'), from('../player/player.js', 'player, state'), from('./decor.js', 'rand')],
    code: withState(L(485, 505)), exports: 'updateSnow'
  },
  'client/src/world/items.js': {
    title: 'Objets physiques : saisir, pousser, lancer.',
    imports: [THREE, from('../../../shared/config.js', 'CONFIG'), from('../core/engine.js', 'V3, scene'),
      from('../core/physics.js', 'contacts, contactCount, resolveSphere, sweep'),
      from('../core/scratch.js', 'hitPos, diff, invQ'), from('../audio/sounds.js', 'tone'), from('../ui/goals.js', 'goal'),
      from('../player/player.js', 'player, bodyP'), from('../player/haptics.js', 'pulse'), from('./decor.js', 'PURPLE, GOLD')],
    code: swap(L(833, 945), 'const invQ = new THREE.Quaternion(), rollAxis = new V3(), rollQ = new THREE.Quaternion(), diff = new V3();',
      'const rollAxis = new V3(), rollQ = new THREE.Quaternion();'),
    exports: 'items, grab, grabNear, release, updateItems'
  },
  'client/src/ui/interactions.js': {
    title: 'Visée, prise en main sur PC et lampe torche.',
    imports: [from('../../../shared/config.js', 'CONFIG'), from('../core/settings.js', '$'), from('../core/engine.js', 'UP'),
      from('../core/scratch.js', 'diff, tmp'), from('../audio/sounds.js', 'tone'), from('../player/player.js', 'player'),
      from('../player/avatar.js', 'avatar'), from('../player/pc.js', 'look'),
      from('../world/items.js', 'items, grab, release'), from('../world/door.js', 'door, buttons')],
    code: L(950, 984), exports: 'aimed, nearButton, updateAim, primary, throwHeld, toggleLamp'
  },
  'client/src/player/vr.js': {
    title: 'Locomotion VR : le corps avance en poussant avec les bras.',
    imports: [THREE, from('../../../shared/config.js', 'CONFIG'), from('../core/settings.js', 'settings'),
      from('../core/engine.js', 'V3, UP, renderer, rig'), from('../core/physics.js', 'sweep'),
      from('../core/scratch.js', 'delta, hitPos, tmp'), from('../audio/sounds.js', 'tone'), from('../ui/goals.js', 'goal'),
      from('../ui/interactions.js', 'toggleLamp'), from('../world/items.js', 'grabNear, release'),
      from('../world/door.js', 'door, buttons, pressDoor'), from('./haptics.js', 'pulse'),
      from('./player.js', 'player, state, yawQ, moveBody')],
    code: withState(swap(L(689, 694), 'target = new V3(), hitPos = new V3(), tmp = new V3(), average', 'target = new V3(), average') + '\n' + L(698, 828)),
    exports: 'updateVR'
  },
  'client/src/ui/menus.js': {
    title: 'Menus, clavier, souris et entrée en VR.',
    imports: [THREE, from('../core/settings.js', 'settings, $'), from('../core/engine.js', 'renderer, camera'),
      from('../audio/sounds.js', 'unlockAudio'), from('../player/player.js', 'player, state, respawn'),
      from('../player/pc.js', 'keys'), from('../world/items.js', 'release'), from('../world/door.js', 'pressDoor'),
      from('./interactions.js', 'nearButton, primary, throwHeld, toggleLamp')],
    code: withState(L(995, 1078)), exports: 'dragMode'
  },
  'client/src/main.js': {
    title: "Point d'entrée et boucle principale de MINEAGO.",
    imports: [THREE, from('../../shared/config.js', 'CONFIG'), from('./core/settings.js', '$'),
      from('./core/engine.js', 'V3, UP, renderer, scene, skyOut, skyMine, camera, rig, hemi, sun, lamp'),
      from('./core/physics.js', 'sweep'), from('./core/scratch.js', 'delta, hitPos, invQ'),
      from('./player/player.js', 'player, state, yawQ, pitchQ, RIGHT, respawn'), from('./player/avatar.js', 'avatar, blob'),
      from('./player/pc.js', 'updatePC'), from('./player/vr.js', 'updateVR'),
      from('./world/door.js', 'updateDoor'), from('./world/items.js', 'updateItems'), from('./world/snow.js', 'updateSnow'),
      from('./ui/interactions.js', 'updateAim'), from('./ui/goals.js', 'goal'), from('./ui/menus.js', 'dragMode')],
    code: withState(L(1083, 1175)), exports: ''
  }
};

const write = (path, text) => { mkdirSync(dirname(path), { recursive: true }); writeFileSync(path, text); };

// Contrôle : signale tout nom partagé utilisé sans être importé.
const names = s => s.split(',').map(n => n.trim()).filter(Boolean);
const shared = Object.values(modules).flatMap(m => names(m.exports));
for (const [path, m] of Object.entries(modules)) {
  const header = m.imports.join('\n');
  for (const n of [...shared, 'THREE']) {
    const word = new RegExp(`(?<![.\\w$'"-])${n.replace('$', '\\$')}(?![\\w$'"])`);
    if (!names(m.exports).includes(n) && !word.test(header) && word.test(m.code)) console.log(`A VERIFIER ${path} : ${n}`);
  }
  write(path, `// MINEAGO : ${m.title}\n${header ? header + '\n' : ''}\n${m.code}\n${m.exports ? `\nexport { ${m.exports} };\n` : ''}`);
}

write('client/style.css', src.slice(7, 48).map(l => l.replace(/^ {2}/, '')).join('\n') + '\n');
write('client/index.html', `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>MINEAGO</title>
<link rel="icon" href="data:,">
<link rel="stylesheet" href="/style.css">
</head>
<body>
${L(58, 104)}
<script>
  setTimeout(function () {
    if (!window.MINEAGO_READY) document.getElementById('status').textContent =
      "Le jeu n'a pas pu démarrer. Lance-le avec LANCER-MINEAGO.bat, pas en ouvrant ce fichier directement.";
  }, 8000);
</script>
<script type="module" src="/src/main.js"></script>
</body>
</html>
`);
renameSync('index.html', 'prototype-etape-1.html');
console.log('Découpage terminé :', Object.keys(modules).length, 'modules');
