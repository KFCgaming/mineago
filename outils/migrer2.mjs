// Script à usage unique : cosmétiques sur le personnage, boucle principale, page, styles et test.
import { readFileSync, writeFileSync } from 'node:fs';
const output = new Map();
const read = p => output.get(p) ?? readFileSync(p, 'utf8').replace(/\r\n/g, '\n');
function patch(path, changes) {
  let s = read(path);
  for (const [a, b] of changes) {
    if (!s.includes(a)) throw new Error(`${path} : introuvable : ${a.slice(0, 80)}`);
    s = s.replace(a, () => b);
  }
  output.set(path, s);
}
function between(path, start, end, text) {
  const s = read(path), a = s.indexOf(start), b = s.indexOf(end, a);
  if (a < 0 || b < 0) throw new Error(`${path} : section introuvable : ${start}`);
  output.set(path, s.slice(0, a) + text + s.slice(b));
}

patch('client/src/player/avatar.js', [
  ["import { MATERIALS } from '../world/materials.js';", "import { MATERIALS } from '../world/materials.js';\nimport { findCosmetic } from '../../../shared/cosmetics.js';\nimport { makeWear, makeGlasses, makeBag } from './wear.js';"],
  ['  // Casque de mineur et lampe\n', '  // Casque de mineur et lampe\n  const casque = new THREE.Group();\n  head.add(casque);\n'],
  ['add(head, new THREE.SphereGeometry(0.205', 'add(casque, new THREE.SphereGeometry(0.205'],
  ['add(head, new THREE.CylinderGeometry(0.235', 'add(casque, new THREE.CylinderGeometry(0.235'],
  ['add(head, ball, helmet,', 'add(casque, ball, helmet,'],
  ['const housing = add(head,', 'const housing = add(casque,'],
  ['const bulb = add(head,', 'const bulb = add(casque,'],
  ['  return {\n    root, bulb,', `  const worn = {}, bag = { type: -1, kit: null };
  const swap = (slot, id, parents, make) => {
    if (worn[slot]?.id === id) return;
    worn[slot]?.list.forEach(m => m.removeFromParent());
    worn[slot] = { id, list: id ? parents.map(p => { const m = make(); p.add(m); return m; }) : [] };
  };
  return {
    root, bulb, arms,
    // Applique les cosmétiques équipés
    setLook(look) {
      const c = findCosmetic(look.color)?.color ?? color, glasses = look.extra === 'lunettes';
      main.color.set(c);
      dark.color.set(c).multiplyScalar(0.6);
      casque.visible = look.hat === 'casque';
      swap('hat', look.hat, [head], () => makeWear('hat', look.hat));
      swap('arms', look.arms, arms.map(a => a.hand), () => makeWear('arms', look.arms));
      swap('extra', look.extra, [glasses ? head : torso], () => glasses ? makeGlasses() : makeWear('extra', look.extra));
    },
    // fill : remplissage du sac, de 0 à 1
    setBag(type, fill, gemColor) {
      if (bag.type !== type) { bag.kit?.root.removeFromParent(); bag.kit = makeBag(type); bag.type = type; torso.add(bag.kit.root); }
      bag.kit.gems.forEach((m, i) => { m.visible = fill * bag.kit.gems.length > i; m.material.color.set(gemColor); m.material.emissive.set(gemColor); });
    },`]
]);

between('client/src/main.js', '// Éclairage selon le lieu', 'function idleHands', `// Éclairage selon le lieu : grotte sombre, bâtiments chaleureux ou plein air
let indoorBlend = 1, litSpot = null;
const lodgeSpot = new V3(0, 3.9, 10), staffSpot = new V3(STAFF.x, 2.7, STAFF.z - 0.5), hemiOut = new THREE.Color(0xa9c4ff), hemiIn = new THREE.Color(0xffffff);
function updateLighting(dt) {
  const place = placeOf(player.head), k = 1 - Math.exp(-3 * dt), lerp = THREE.MathUtils.lerp, indoors = place === -1 || place === -3;
  state.mineBlend += ((place >= 0 ? smooth(caveDepth(player.head), 3, 13) : 0) - state.mineBlend) * k;
  indoorBlend += ((indoors ? 1 : 0) - indoorBlend) * k;
  hemi.color.lerpColors(hemiOut, hemiIn, state.mineBlend);
  hemi.intensity = lerp(lerp(1.5, 0.95, indoorBlend), 1.5, state.mineBlend);
  // Sans ombres, le soleil traverserait les toits
  sun.intensity = lerp(lerp(3.4, settings.shadows ? 3.4 : 0.6, indoorBlend), 0, state.mineBlend);
  scene.background.lerpColors(skyOut, skyMine, state.mineBlend);
  scene.fog.color.copy(scene.background);
  sky.position.copy(player.head);
  sky.material.uniforms.time.value += dt;

  // La lumière d'ambiance suit la lanterne la plus proche : elle s'éteint, change de place, puis se rallume
  let wanted = null;
  if (place === -1) wanted = lodgeSpot;
  else if (place === -3) wanted = staffSpot;
  else if (place >= 0) {
    let best = Infinity;
    for (const s of lanterns[place]) { const d = s.distanceToSquared(player.head) * (s === litSpot ? 0.6 : 1); if (d < best) { best = d; wanted = s; } }
  }
  if (litSpot !== wanted && roomLight.intensity < 1) { litSpot = wanted; if (wanted) roomLight.position.copy(wanted); }
  const power = !wanted || litSpot !== wanted ? 0 : place === -1 ? 48 : place === -3 ? 22 : 26;
  roomLight.intensity += (power - roomLight.intensity) * (1 - Math.exp(-8 * dt));
  if (place >= 0 && player.lamp) goal('lamp');
}
`);
patch('client/src/main.js', [
  ["import { groups, placeOf } from './world/decor.js';", `import { smooth, placeOf, caveDepth, STAFF, heightAt, airAt, layouts, caves } from './world/terrain.js';
import { lanterns, buildNextCave } from './world/caves.js';
import { updateEffects } from './world/effects.js';
import { updateStations } from './game/stations.js';
import { updateMining, mines } from './game/mining.js';
import { updateStick, stick } from './game/stick.js';
import { profile, onProfile, role } from './game/profile.js';
import { BAGS } from '../../shared/economy.js';
import { panels, updatePanels } from './ui/panels.js';
import { updateNotify } from './ui/notify.js';`],
  ["import { mineX } from '../../shared/mines.js';", "import { FRAMES, toWorld } from '../../shared/mines.js';"],
  ['  if (state.playing) { updateDoor(dt); updateItems(dt); }', '  buildNextCave();\n  if (state.playing) { updateDoor(dt); updateItems(dt); updateMining(dt); updatePanels(); updateNotify(dt); }'],
  ['  // Ombre simple sous le joueur', '  updateStick();\n  updateStations(dt);\n  updateEffects(dt);\n\n  // Ombre simple sous le joueur'],
  ['settings, renderer };', 'settings, renderer, profile, role, mines, stick, panels, heightAt, airAt, layouts, caves, FRAMES, toWorld, placeOf };'],
  ['window.MINEAGO_READY = true;', `onProfile(p => {
  $('stats').textContent = \`Niveau \${p.level}   |   \${p.rust.toLocaleString('fr-FR')} rouilles   |   \${p.coins.toLocaleString('fr-FR')} pièces   |   Sac \${p.bag.length}/\${BAGS[p.bagType].capacity}\`;
});
window.MINEAGO_READY = true;`]
]);
patch('client/src/ui/menus.js', [
  ["import { closeVRMenu } from './vrmenu.js';", "import { closeVRMenu } from './vrmenu.js';\nimport { toggleStick } from '../game/stick.js';"],
  ["  if (e.code === 'KeyB') toggleLamp();", "  if (e.code === 'KeyB') toggleLamp();\n  if (e.code === 'KeyT') toggleStick();"]
]);
patch('shared/mines.js', [
  ["const mineX = i => (i - 3) * 14; // ancienne carte, retiré dès que la nouvelle est branchée\n", ''],
  ['toWorld, mineX }', 'toWorld }']
]);
patch('client/index.html', [
  ['    <li data-goal="door">Ouvrir la porte de la mine</li>', '    <li data-goal="shop">Acheter un cosmétique à la boutique</li>\n    <li data-goal="door">Ouvrir la porte d\'une mine</li>'],
  ['    <li data-goal="lamp">Allumer la lampe dans la mine</li>', '    <li data-goal="lamp">Allumer la lampe dans la mine</li>\n    <li data-goal="mine">Casser un cristal</li>\n    <li data-goal="bag">Ramasser un éclat</li>\n    <li data-goal="recycle">Recycler ses cristaux au chalet</li>'],
  ['  <div id="info"></div>', '  <div id="info"></div>\n  <div id="stats"></div>\n  <div id="toast" hidden></div>'],
  ['<dt>Clic gauche</dt><dd>Prendre ou poser</dd>', '<dt>Clic gauche</dt><dd>Miner, prendre, poser, utiliser un panneau</dd>'],
  ['<dt>VR : Grip</dt><dd>Saisir et lancer</dd>', '<dt>VR : Grip</dt><dd>Saisir et lancer. Main vide : sortir la pioche</dd>\n        <dt>VR : gâchette</dt><dd>Choisir sur un panneau</dd>']
]);
output.set('client/style.css', read('client/style.css').trimEnd() + `
#stats { position: absolute; left: 50%; bottom: 18px; transform: translateX(-50%); padding: 11px 18px;
  border-radius: 10px; background: rgba(14,24,40,.78); font-size: 15px; font-weight: 700; white-space: pre; }
#toast { position: absolute; left: 50%; top: 22%; transform: translateX(-50%); padding: 11px 18px; border-radius: 10px;
  background: rgba(14,24,40,.92); color: #ffd873; font-size: 18px; font-weight: 700; }
`);

// Test automatique de la nouvelle carte
patch('outils/tester.mjs', [
  ["const ready = `", `// Tourne le regard du joueur vers un point
const aim = target => \`(() => { const p = MINEAGO.player, t = \${target}, x = t.x - p.head.x, y = t.y - p.head.y, z = t.z - p.head.z; p.yaw = Math.atan2(-x, -z); p.pitch = Math.atan2(y, Math.hypot(x, z)); })()\`;
const button = (panel, label) => \`(() => { const q = MINEAGO.panels.find(q => q.name === '\${panel}'), b = q.buttons.find(b => b.label.startsWith('\${label}')); return q.mesh.localToWorld(q.mesh.position.clone().set(((b.x + b.w / 2) / q.canvas.width - 0.5) * q.w, (0.5 - (b.y + b.h / 2) / q.canvas.height) * q.h, 0)); })()\`;
const ready = \``]
]);
between('outils/tester.mjs', '  // Vues du monde', "  console.log('INFO  '", `  const press = async (panel, label) => { await p.evaluate(aim(button(panel, label))); await wait(250); await p.click(900, 400); await wait(300); };
  const local = async (i, x, z) => p.evaluate(\`MINEAGO.toWorld(MINEAGO.FRAMES[\${i}], \${x}, \${z})\`);

  // Relief : le sol doit être solide partout, y compris autour des entrées
  const holes = await p.evaluate(\`(() => { let bad = 0; const M = MINEAGO; for (let i = 0; i < 40000; i++) { const a = i * 2.39996, r = Math.sqrt(i / 40000) * 92, x = Math.cos(a) * r, z = Math.sin(a) * r, h = M.heightAt(x, z);
    if (M.FRAMES.some(f => Math.hypot(x - f.x, z - f.z) < 14)) continue; if (M.airAt(x, h - 0.6, z) > 0 || M.airAt(x, h + 0.9, z) < 0) bad++; } return bad; })()\`);
  check(holes === 0, \`Relief sans trou (\${holes} défauts sur 40 000 points)\`);

  // Boutique
  await p.evaluate(place(5.9, 0.78, 6.3, -Math.PI / 2)); await wait(700);
  await press('boutique', 'Rubis'); await press('boutique', 'Acheter');
  check(await p.until(goal('shop') + \` && MINEAGO.profile.look.color === 'rubis'\`, 2000), 'Acheter et équiper un cosmétique');
  await p.evaluate(place(5, 0.78, 8, -Math.PI / 2, 0.1)); await wait(500); await p.shot('boutique');
  await p.evaluate(place(0, 0.78, 15.5)); await wait(900); await p.shot('chalet');

  // Extérieur
  await p.evaluate(place(0, 1.2, -3)); await wait(1200); await p.shot('vallee');
  await p.evaluate(place(6, 2, -26, Math.PI)); await wait(900); await p.shot('chalet-exterieur');
  await p.evaluate(place(-11, 1.5, 2, 1.1)); await wait(900); await p.shot('lac');
  await p.evaluate(place(-20, 3, 11, 2.4)); await wait(900); await p.shot('campement');

  // Staff Room
  await p.evaluate(place(20.5 - 1.45, 0.78, 0.4)); await wait(300); await p.evaluate(\`MINEAGO.player.yaw = Math.PI\`); await p.key('KeyE', 'e', 60);
  check(await p.until(\`MINEAGO.doors.find(d => d.name === 'la Staff Room').t === 1\`, 4000), 'La Staff Room s\\'ouvre');
  await p.evaluate(place(20.5, 0.78, 0.3, Math.PI)); await p.key('KeyW', 'z', 700);
  check(await p.until(\`MINEAGO.placeOf(MINEAGO.player.head) === -3\`, 1500), 'Entrer dans la Staff Room');
  await wait(700); await p.shot('staff-room');
  await p.evaluate(place(24, 0.78, 9.4, Math.PI)); await wait(500);
  await press('createur', '+1 000 pièces'); await press('createur', 'Prendre');
  check(await p.evaluate(\`MINEAGO.profile.coins >= 1000 && MINEAGO.stick.kind === 'owner'\`), 'Outils et bâton du créateur');
  await p.shot('salle-createurs');

  // Les sept mines
  check(await p.until(\`MINEAGO.caves.every(Boolean)\`, 30000), 'Les sept grottes sont creusées');
  for (let i = 0; i < 7; i++) {
    const a = await p.evaluate(\`MINEAGO.FRAMES[\${i}].a\`), [bx, bz] = await local(i, 1.2, -2), [dx, dz] = await local(i, 0, -1.5);
    await p.send('Page.bringToFront');
    await p.evaluate(place(bx, 0.8, bz, a)); await wait(300);
    if (i < 2) { await p.shot('entree' + (i + 1)); }
    await p.key('KeyE', 'e', 60);
    const open = await p.until(\`MINEAGO.doors[\${i}].t === 1\`, 5000);
    await p.evaluate(place(dx, 0.8, dz, a)); await p.key('KeyW', 'z', 1800);
    check(open && await p.until(\`MINEAGO.placeOf(MINEAGO.player.head) === \${i}\`, 1500), \`Mine \${i + 1} : la porte s'ouvre et on peut entrer\`);
    if (i === 0) { await p.key('KeyB', 'b', 80); check(await p.until(goal('lamp'), 3000), 'Lampe torche dans la mine'); await p.key('KeyB', 'b', 80); }
    const room = await p.evaluate(\`(() => { const r = MINEAGO.layouts[\${i}].rooms[0]; return [r.x + 3, r.z + 6]; })()\`), [rx, rz] = await local(i, ...room);
    await p.evaluate(place(rx, 2.5, rz, a)); await wait(1800);
    const y = await p.evaluate(\`MINEAGO.player.head.y\`);
    check(y > -4 && y < 5, \`Mine \${i + 1} : le sol porte le joueur (\${y.toFixed(1)} m), \${await p.evaluate(\`MINEAGO.mines[\${i}].length\`)} cristaux\`);
    await p.shot('mine' + (i + 1));
  }

  // Miner, ramasser, recycler
  await p.evaluate(\`(() => { const M = MINEAGO, r = M.layouts[0].rooms[0], [cx, cz] = M.toWorld(M.FRAMES[0], r.x, r.z), n = window.cible = M.mines[0].find(n => n.size < 2 && Math.hypot(n.pos.x - cx, n.pos.z - cz) > 5 && Math.hypot(n.pos.x - cx, n.pos.z - cz) < 13);
    const l = Math.hypot(cx - n.pos.x, cz - n.pos.z); M.player.head.set(n.pos.x + (cx - n.pos.x) / l * 1.4, n.pos.y + 1, n.pos.z + (cz - n.pos.z) / l * 1.4); M.player.vel.set(0, 0, 0); })()\`);
  await wait(700);
  for (let k = 0; k < 9 && !await p.evaluate(goal('mine')); k++) { await p.evaluate(aim('cible.pos')); await wait(120); await p.click(900, 400); await wait(480); }
  check(await p.evaluate(goal('mine')), 'Casser un cristal à la pioche');
  await p.key('KeyW', 'z', 300);
  check(await p.until(goal('bag'), 5000), 'Ramasser un éclat');
  await p.evaluate(place(-5.9, 0.78, 5.9, Math.PI / 2)); await wait(700);
  await press('recycleur', 'Recycler');
  check(await p.until(goal('recycle') + ' && MINEAGO.profile.rust > 0', 2000), 'Recycler contre de la rouille');

`);
between('outils/tester.mjs', '  // Quest 3 émulé', "  await p.send('Page.addScriptToEvaluateOnNewDocument'", `  // Rôles
  for (const [role, staff, creators] of [['player', false, false], ['moderator', true, false]]) {
    await p.send('Page.navigate', { url: gameUrl + '?role=' + role });
    await wait(500);
    await p.until(ready, 40000);
    const access = await p.evaluate(\`['la Staff Room', 'la salle des créateurs'].map(n => MINEAGO.doors.find(d => d.name === n).check() === '')\`);
    check(access[0] === staff && access[1] === creators, \`Accès au staff pour le rôle \${role}\`);
  }

  // Quest 3 émulé
`);
for (const [path, text] of output) writeFileSync(path, text);
console.log('Mise à jour terminée :', output.size, 'fichiers');
