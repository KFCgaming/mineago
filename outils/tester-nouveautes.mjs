// Teste dans un vrai navigateur : menu en véhicule, carte, habitants, réglages, modes de jeu, puis les mêmes choses en VR émulée. Utilisation : node outils/tester-nouveautes.mjs
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const chromePath = [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  join(process.env.LOCALAPPDATA || '', 'Google/Chrome/Application/chrome.exe'), 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(p => p && existsSync(p));
if (!chromePath) { console.error('Chrome ou Edge introuvable.'); process.exit(1); }
const temp = name => mkdtempSync(join(tmpdir(), name)), wait = ms => new Promise(r => setTimeout(r, ms)), PORT = 9335;
process.env.MINEAGO_DONNEES = temp('mineago-neuf-');
process.env.MINEAGO_CODE_CREATEUR = 'CODE-DE-TEST';
const { createServer } = await import('vite');
const vite = await createServer({ server: { port: 5197, open: false }, logLevel: 'error' });
await vite.listen();
const url = vite.resolvedUrls.local[0];
const chrome = spawn(chromePath, ['--headless=new', `--remote-debugging-port=${PORT}`, '--no-first-run', '--enable-unsafe-swiftshader', '--window-size=1280,720', '--disable-extensions', '--no-default-browser-check', '--autoplay-policy=no-user-gesture-required', '--disable-backgrounding-occluded-windows', `--user-data-dir=${temp('mineago-chrome-')}`, 'about:blank'], { stdio: 'ignore' });
let failed = false;
const check = (ok, text) => { console.log(`${ok ? 'OK    ' : 'ECHEC '} ${text}`); if (!ok) failed = true; };
setTimeout(() => { console.log('ECHEC  Test interrompu : plus de 12 minutes'); chrome.kill(); process.exit(1); }, 720000).unref();

try {
  let page;
  for (let i = 0; i < 60 && !page; i++) { try { page = (await (await fetch(`http://127.0.0.1:${PORT}/json`)).json()).find(t => t.type === 'page'); } catch {} if (!page) await wait(250); }
  const ws = new WebSocket(page.webSocketDebuggerUrl), pending = new Map(), errors = [];
  await new Promise(r => { ws.onopen = r; });
  let id = 0;
  ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id) { pending.get(m.id)?.(m.result ?? m); pending.delete(m.id); } if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text); };
  const send = (method, params = {}) => new Promise(r => { pending.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  const run = async expression => { const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result?.value; };
  const until = async (expression, ms) => { for (const end = Date.now() + ms; Date.now() < end; await wait(100)) { try { if (await run(expression)) return true; } catch (e) {} } return false; };
  const shot = async name => { const { data } = await send('Page.captureScreenshot', { format: 'png' }); mkdirSync('outils/captures', { recursive: true }); writeFileSync(`outils/captures/${name}.png`, Buffer.from(data, 'base64')); };
  const key = async (code, k, ms = 60) => { await send('Input.dispatchKeyEvent', { type: 'keyDown', code, key: k }); await wait(ms); await send('Input.dispatchKeyEvent', { type: 'keyUp', code, key: k }); };
  const click = async (x, y) => { for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 }); };
  const spotOf = (panel, label) => `(() => { const q = MINEAGO.panels.find(q => q.name === '${panel}'), b = q.buttons.find(b => b.label.startsWith(${JSON.stringify(label)})); if (!b) return null; q.mesh.updateWorldMatrix(true, false); return q.mesh.localToWorld(q.mesh.position.clone().set(((b.x + b.w / 2) / q.canvas.width - 0.5) * q.w, (0.5 - (b.y + b.h / 2) / q.canvas.height) * q.h, 0)); })()`;
  const menu = async label => { const at = await run(`(() => { const v = ${spotOf('pause', label)}; if (!v) return null; v.project(MINEAGO.camera); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]; })()`); if (!at) throw new Error('Bouton introuvable : ' + label); await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: at[0], y: at[1] }); await wait(150); await click(...at); await wait(300); };
  const aimAt = v => run(`(() => { const p = MINEAGO.player, t = ${v}, x = t.x - p.head.x, y = t.y - p.head.y, z = t.z - p.head.z; p.yaw = Math.atan2(-x, -z); p.pitch = Math.atan2(y, Math.hypot(x, z)); })()`);
  const press = async (panel, label) => { await aimAt(spotOf(panel, label)); await wait(250); await click(640, 360); await wait(300); };
  const place = (x, z, yaw = 0) => run(`(() => { const p = MINEAGO.player; p.head.set(${x}, MINEAGO.heightAt(${x}, ${z}) + 0.8, ${z}); p.vel.set(0, 0, 0); p.yaw = ${yaw}; p.pitch = 0; MINEAGO.state.vrReady = false; })()`);
  const pause = async () => { await key('KeyP', 'p'); const ok = await until('MINEAGO.state.paused', 2500); await wait(250); return ok; };
  const resume = async () => { await menu('Partie').catch(() => {}); await menu('Reprendre'); if (await run('MINEAGO.state.paused')) { await wait(1300); if (await run('MINEAGO.state.paused')) await menu('Reprendre'); } return until('!MINEAGO.state.paused', 2000); };
  const ready = "window.MINEAGO_READY && !document.getElementById('playPC').disabled";
  const visible = "MINEAGO.panels.find(q => q.name === 'pause').mesh.visible";
  // Le menu est-il bien devant les yeux ? Écart entre son centre et le centre de l'image, en mètres
  const gap = "(() => { const q = MINEAGO.panels.find(q => q.name === 'pause').mesh.position, h = MINEAGO.player.head; return Math.hypot(q.x - h.x, q.y - h.y, q.z - h.z); })()";

  await send('Runtime.enable'); await send('Page.enable');
  await send('Page.navigate', { url });
  check(await until(ready, 40000), 'Chargement');
  { const r = await run("(() => { const b = document.getElementById('playPC').getBoundingClientRect(); return [b.x + 40, b.y + 20]; })()"); await click(...r); }
  check(await until('MINEAGO.state.playing && MINEAGO.net.online && !!MINEAGO.net.room', 9000), 'En jeu et en ligne');
  await run("MINEAGO.send('staff', { code: 'CODE-DE-TEST' })"); await until("MINEAGO.access.role === 'owner'", 3000); // pour poser le joueur où l'on veut

  // Aucun habitant ne touche un mur, un arbre ou un objet
  const stuck = await run("MINEAGO.people.filter(n => { const M = MINEAGO; return M.airAt(n.x, n.y + 0.5, n.z) < 0.1; }).map(n => n.id).join(' ')"); check(stuck === '', 'Habitants à l\'air libre ' + stuck);

  /* ---------- Menu ouvert dans un véhicule en marche ---------- */
  await place(-39, 60, Math.PI); await wait(600); await key('KeyF', 'f'); await until('MINEAGO.ride.cart === MINEAGO.quad', 2000);
  await send('Input.dispatchKeyEvent', { type: 'keyDown', code: 'KeyW', key: 'z' }); await wait(1600); check(await run('MINEAGO.quad.v') > 6, 'Quad lancé');
  check(await pause(), 'Menu ouvert sur le quad en marche'); const far = await run(gap); await wait(1500);
  check(far < 0.95 && await run('Math.abs(MINEAGO.quad.v)') < 0.5, `Le menu reste devant le joueur (${far.toFixed(2)} m) et le quad s'arrête`); await shot('neuf-menu-quad');
  check(await resume(), 'Reprendre fonctionne sur le quad'); await send('Input.dispatchKeyEvent', { type: 'keyUp', code: 'KeyW', key: 'z' }); await key('KeyF', 'f'); await wait(300);
  await until("(() => { const s = MINEAGO.seats.find(s => s.v === 0); if (!s) return false; MINEAGO.player.head.copy(s.pos); MINEAGO.player.vel.set(0, 0, 0); window.siege = s; return true; })()", 60000); await run('MINEAGO.board(siege)');
  await until('siege.v > 9', 25000); await pause(); let worst = 0; for (let k = 0; k < 12; k++) { worst = Math.max(worst, await run(gap)); await wait(200); }
  check(await run('siege.v') > 3 && worst < 0.95, `Train en marche : menu toujours à portée (${worst.toFixed(2)} m)`); await shot('neuf-menu-train'); check(await resume(), 'Reprendre fonctionne dans le train');
  await key('KeyE', 'e'); await wait(500);

  /* ---------- Carte ---------- */
  await pause(); await menu('Carte'); check(await until("(() => { const q = MINEAGO.panels.find(q => q.name === 'pause'), g = q.canvas.getContext('2d').getImageData(300, 700, 1, 1).data; return q.buttons.length > 40 && g[3] > 0; })()", 4000), 'Onglet Carte'); await wait(2500); await shot('neuf-carte');
  await menu('Mines'); await menu('MINE 7'); await menu("S'y téléporter");
  const m7 = await run('(() => { const [x, z] = MINEAGO.toWorld(MINEAGO.FRAMES[6], 0, 8); return Math.hypot(MINEAGO.player.head.x - x, MINEAGO.player.head.z - z); })()'); check(m7 < 4 && await until('!MINEAGO.state.paused', 1500), `Téléportation devant la mine 7 (à ${m7.toFixed(1)} m), menu refermé`);
  if (await run('MINEAGO.state.paused')) await resume();
  await wait(1400); await pause(); await menu('Carte'); await menu('Zoomer'); await wait(500); await shot('neuf-carte-zoom'); await menu('Toute la carte');

  /* ---------- Réglages ---------- */
  await menu('Réglages'); await menu('Général'); const fov = await run('MINEAGO.camera.fov'); for (let k = 0; k < 2; k++) { const at = await run("(() => { const q = MINEAGO.panels.find(q => q.name === 'pause'), b = q.buttons.filter(b => b.label === '+')[2], v = q.mesh.position.clone().set(((b.x + b.w / 2) / q.canvas.width - 0.5) * q.w, (0.5 - (b.y + b.h / 2) / q.canvas.height) * q.h, 0); q.mesh.updateWorldMatrix(true, false); q.mesh.localToWorld(v).project(MINEAGO.camera); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]; })()"); await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: at[0], y: at[1] }); await wait(120); await click(...at); await wait(300); }
  check(await run('MINEAGO.camera.fov') === fov + 10, `Champ de vision : ${fov}° puis ${await run('MINEAGO.camera.fov')}°`); await shot('neuf-reglages');
  await run("document.getElementById('fov').value = 110; document.getElementById('fov').dispatchEvent(new Event('input'))"); await wait(200); const large = await run(`(() => { const v = ${spotOf('pause', 'Fermer')}.project(MINEAGO.camera); return Math.abs(v.x) < 1 && Math.abs(v.y) < 1; })()`); await run("document.getElementById('fov').value = 60; document.getElementById('fov').dispatchEvent(new Event('input'))"); await wait(200);
  check(large && await run(`(() => { const v = ${spotOf('pause', 'Fermer')}.project(MINEAGO.camera); return Math.abs(v.x) < 1 && Math.abs(v.y) < 1; })()`), 'Menu entier à l\'écran de 60° à 110°'); await run("document.getElementById('fov').value = 75; document.getElementById('fov').dispatchEvent(new Event('input'))");
  await wait(400); await menu('Commandes'); await menu('Gauche'); check(await run('MINEAGO.player.main === MINEAGO.player.hands[0]'), 'Main principale : gauche'); check(await resume(), 'Reprendre');
  await run("(() => { const i = MINEAGO.items[0].pos, p = MINEAGO.player; p.head.set(i.x, i.y + 0.55, i.z + 1.1); p.vel.set(0, 0, 0); p.yaw = 0; p.pitch = -0.45; })()"); await wait(500); await click(640, 360); await wait(400);
  check(await run('!!MINEAGO.player.hands[0].held && !MINEAGO.player.hands[1].held'), 'Gaucher : l\'objet est pris de la main gauche'); await shot('neuf-gaucher'); await click(640, 360); await wait(200);
  await run("document.getElementById('hand').value = 'droite'; document.getElementById('hand').dispatchEvent(new Event('change'))");

  /* ---------- Quête de la baguette ---------- */
  const visit = async who => { const n = await run(`(() => { const n = MINEAGO.people.find(n => n.id === '${who}'); return [n.x - Math.sin(n.a) * 1.7, n.z - Math.cos(n.a) * 1.7, n.a + Math.PI, n.y]; })()`); await run(`(() => { const p = MINEAGO.player; p.head.set(${n[0]}, ${n[3]} + 0.75, ${n[1]}); p.vel.set(0, 0, 0); p.yaw = ${n[2]}; p.pitch = 0; MINEAGO.state.vrReady = false; })()`); await until(`!!MINEAGO.people.find(n => n.id === '${who}').avatar`, 12000); await wait(900); };
  await visit('gaston'); check(/parler à Papi Gaston/.test(await run("document.getElementById('prompt').textContent")), 'E : parler à Papi Gaston');
  { // immobile, même quand on tourne autour de lui et qu'on lui parle
    const still = "(() => { const a = MINEAGO.people.find(n => n.id === 'gaston').avatar; return JSON.stringify([a.head.quaternion.toArray(), a.head.position.toArray(), ...a.arms.map(b => b.hand.position.toArray())]); })()", s0 = await run(still), h0 = await run('MINEAGO.player.head.toArray()');
    await run('MINEAGO.player.head.x += 1; MINEAGO.player.head.z += 1'); await wait(1500); const s1 = await run(still); await run(`MINEAGO.player.head.set(${h0})`); await wait(300); check(s0 === s1, 'Les habitants restent immobiles');
  }
  await key('KeyE', 'e'); await wait(400); await shot('neuf-gaston'); await press('dialogue', "D'accord"); check(await until('!!MINEAGO.profile.quests.active.baguette', 2000), 'Quête acceptée en visant le bouton');
  await visit('marcelline'); await shot('neuf-boulangerie'); await key('KeyE', 'e'); await wait(300); await key('KeyE', 'e'); check(await until('MINEAGO.profile.quests.active.baguette?.k === 1', 2000), 'Baguette reçue à la boulangerie'); await wait(600);
  check(/Baguette/.test(await run("document.getElementById('quest').textContent")), 'Objectif affiché : ' + await run("document.getElementById('quest').textContent"));
  await visit('gaston'); const coins = await run('MINEAGO.profile.coins'); await key('KeyE', 'e'); await wait(300); await key('KeyE', 'e'); check(await until(`MINEAGO.profile.coins === ${coins} + 60`, 2000), 'Baguette livrée, récompense reçue');
  await pause(); await menu('Quêtes'); await wait(300); await shot('neuf-quetes');

  /* ---------- Modes ---------- */
  await menu('Modes'); await wait(300); await shot('neuf-modes'); await menu('Sandbox privé'); check(await until("MINEAGO.mode.name === 'sandbox' && MINEAGO.mode.isHost", 3000), 'Salon Sandbox');
  if (!await run('MINEAGO.state.paused')) { await wait(1400); await pause(); } await menu('Modes'); await menu('Ajouter un robot'); await menu('Ajouter un robot'); check(await until('MINEAGO.players.size === 2', 2000), 'Deux robots ajoutés'); await shot('neuf-sandbox'); await menu('Voler'); check(await run('MINEAGO.state.fly'), 'Voler en Sandbox'); await menu('Arrêter de voler');
  await menu('Me suivre'); await resume(); await place(4, -18, 0); await wait(4500); await aimAt("[...MINEAGO.players.values()][0].head"); await wait(300); await shot('neuf-robots');
  await wait(1200); await pause(); await menu('Modes'); await menu('Mode Monstre'); check(await until("MINEAGO.mode.name === 'monstre'", 3000), 'Mode Monstre rejoint'); if (await run('MINEAGO.state.paused')) await resume();
  check(await until('MINEAGO.mode.running && MINEAGO.players.size === 4', 25000), 'Manche lancée avec quatre robots'); await wait(2500); check(!await run('MINEAGO.mode.hunting'), 'Première manche en solo : tu es survivant'); await shot('neuf-monstre-fuite');
  await run("(() => { const a = MINEAGO.mode.arena, p = MINEAGO.player; p.head.set(a.x + a.r - 9, MINEAGO.heightAt(a.x + a.r - 9, a.z) + 0.9, a.z); p.vel.set(0, 0, 0); p.yaw = -Math.PI / 2; p.pitch = 0; })()"); await wait(700); await shot('neuf-arene'); await run("MINEAGO.scene.getObjectByName('arene').visible = false"); await wait(300); await shot('neuf-arene-sans');
  // Le robot attrape le joueur immobile, qui devient monstre et attrape à son tour
  check(await until('MINEAGO.mode.hunting', 60000), 'Attrapé : tu deviens monstre'); await wait(2200);
  const caught = await (async () => { for (let k = 0; k < 40; k++) { if (!await run('MINEAGO.mode.hunting')) return true; const ok = await run("(() => { const p = [...MINEAGO.players.values()].find(p => p.seen && !MINEAGO.mode.monsters.has(p.id)); if (!p) return false; const h = MINEAGO.player.head, d = h.clone().sub(p.head).setY(0).normalize(); h.copy(p.head).addScaledVector(d, 1.2); h.y += 0.1; MINEAGO.player.vel.set(0, 0, 0); const x = p.head.x - h.x, z = p.head.z - h.z; MINEAGO.player.yaw = Math.atan2(-x, -z); MINEAGO.player.pitch = 0; window.avant = MINEAGO.mode.monsters.size; return true; })()"); if (!ok) return true; await wait(180); if (k === 1) await shot('neuf-monstre'); await click(640, 360); await wait(350); if (await run('MINEAGO.mode.monsters.size > window.avant')) return true; } return false; })();
  check(caught, 'Monstre : attraper un survivant d\'un clic');
  await run("MINEAGO.send('join', { auto: 1 })"); check(await until("MINEAGO.mode.name === 'normal' && !document.getElementById('mode').textContent", 3000), 'Retour en exploration');
  // Téléphone, gaucher : rien ne se recouvre
  await run("document.getElementById('hand').value = 'gauche'; document.getElementById('hand').dispatchEvent(new Event('change')); MINEAGO.touch.on = true"); await send('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 2, mobile: true }); await wait(700);
  const layout = await run("(() => { const l = [...document.querySelectorAll('#touch button')].map(b => [b.id, b.getBoundingClientRect()]).filter(b => b[1].width), bad = []; const m = l.find(b => b[0] === 'touchMain')?.[1]; if (!m || m.x > innerWidth / 2) bad.push('bouton principal à droite'); l.forEach(([a, r], i) => { if (r.left < 0 || r.right > innerWidth) bad.push(a + ' hors écran'); for (const [b, s] of l.slice(i + 1)) if (Math.hypot(r.x + r.width / 2 - s.x - s.width / 2, r.y + r.height / 2 - s.y - s.height / 2) < (Math.min(r.width, r.height) + Math.min(s.width, s.height)) / 2) bad.push(a + ' sur ' + b); }); return bad.join(', '); })()"); check(layout === '', 'Mobile gaucher : boutons à gauche, sans recouvrement ' + layout); await shot('neuf-mobile-gaucher');
  await send('Emulation.clearDeviceMetricsOverride'); await run("MINEAGO.touch.on = false; localStorage.setItem('mineago.settings', JSON.stringify({ calibrated: true, vrMove: 'joystick' }))");

  /* ---------- VR ---------- */
  await send('Page.addScriptToEvaluateOnNewDocument', { source: readFileSync('node_modules/iwer/build/iwer.min.js', 'utf8') + ';if (window.top === window) { window.casque = new IWER.XRDevice(IWER.metaQuest3); casque.installRuntime({ forceInstall: true }); casque.position.set(0, 1.1, 0); }' });
  await send('Page.navigate', { url }); await wait(500); await until("window.MINEAGO_READY && !document.getElementById('playVR').disabled && MINEAGO.net.online", 40000); await run("document.getElementById('playVR').click()");
  check(await until('MINEAGO.state.inVR && MINEAGO.player.hands[1].tracked', 9000), 'VR assise (casque à 1,10 m du sol)');
  const hold = (side, name, v) => run(`casque.controllers.${side}.updateButtonValue('${name}', ${v})`), tapVR = async (side, name) => { await hold(side, name, 1); await wait(250); await hold(side, name, 0); await wait(300); }, stick = (side, x, y) => run(`casque.controllers.${side}.updateAxes('thumbstick', ${x}, ${y})`);
  await run('casque.controllers.left.position.set(-0.3, 0.8, -0.3); casque.controllers.right.position.set(0.3, 0.8, -0.3)'); await place(-39, 60, Math.PI); await wait(1200);
  const eye = await run('({ y: MINEAGO.player.head.y - MINEAGO.heightAt(MINEAGO.player.head.x, MINEAGO.player.head.z), want: MINEAGO.settings.eye })'); check(Math.abs(eye.y - eye.want) < 0.12, `Assis : yeux à ${eye.y.toFixed(2)} m du sol virtuel`);
  const spot = () => run('MINEAGO.player.head.toArray()'), dist = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]);
  const p0 = await spot(); await stick('left', 0, -1); await wait(1800); await stick('left', 0, 0); const p1 = await spot(); check(dist(p0, p1) > 3, `Joystick gauche : ${dist(p0, p1).toFixed(1)} m`); await wait(400);
  const y0 = (await spot())[1]; await hold('right', 'a-button', 1); await wait(260); const y1 = (await spot())[1]; await hold('right', 'a-button', 0); check(y1 > y0 + 0.2, `A : sauter (${(y1 - y0).toFixed(2)} m)`); await wait(900);
  const p2 = await spot(); await run('casque.controllers.left.position.set(-0.3, 0.2, -0.3); casque.controllers.right.position.set(0.3, 0.2, -0.3)'); await wait(300); await run('casque.controllers.left.position.set(-0.3, 0.2, 0.2); casque.controllers.right.position.set(0.3, 0.2, 0.2)'); await wait(500); check(dist(p2, await spot()) < 0.4, 'Les mains ne poussent plus le corps'); await run('casque.controllers.left.position.set(-0.3, 0.8, -0.3); casque.controllers.right.position.set(0.3, 0.8, -0.3)');
  // Menu en véhicule, VR
  await place(-39, 60, Math.PI); await wait(900); await tapVR('left', 'thumbstick'); check(await until('MINEAGO.ride.cart === MINEAGO.quad', 2000), 'Quad en VR'); await hold('right', 'trigger', 1); await wait(1600); await tapVR('left', 'x-button'); const g1 = await run(gap); await wait(700); const g2 = await run(gap); await hold('right', 'trigger', 0);
  check(await run(visible) && g1 < 1 && g2 < 1, `VR : menu collé au joueur sur le quad (${g1.toFixed(2)} m, ${g2.toFixed(2)} m)`); await wait(1200);
  const point = async (panel, label, hand = 1) => { const q = await run(`(() => { const t = ${spotOf(panel, label)}, p = MINEAGO.player, h = p.hands[${hand}], d = t.clone().sub(h.pos).normalize().applyAxisAngle(t.clone().set(0, 1, 0), -p.yaw), q = p.headQ.clone().setFromUnitVectors(d.clone().set(0, 0, -1), d); return [q.x, q.y, q.z, q.w]; })()`); await run(`casque.controllers.${hand ? 'right' : 'left'}.quaternion.set(${q})`); await wait(350); };
  await point('pause', 'Reprendre'); console.log('INFO   bouton visé :', await run("(() => { const q = MINEAGO.panels.find(q => q.name === 'pause'); return q.buttons[q.hover]?.label; })()")); await shot('neuf-vr-menu-quad'); await tapVR('right', 'trigger'); check(await until('!MINEAGO.state.paused', 1500), 'VR : Reprendre à bord du quad'); await tapVR('right', 'a-button'); check(await until('!MINEAGO.ride.cart', 1500), 'VR : descendre');
  // Gaucher : les rôles des manettes sont échangés
  await run("document.getElementById('hand').value = 'gauche'; document.getElementById('hand').dispatchEvent(new Event('change'))"); await place(-39, 60, Math.PI); await wait(900); const p3 = await spot(); await stick('right', 0, -1); await wait(1300); await stick('right', 0, 0); check(dist(p3, await spot()) > 2, 'Gaucher : on avance avec le stick droit'); await tapVR('right', 'a-button'); check(await run('MINEAGO.state.paused'), 'Gaucher : menu sur la manette droite'); await tapVR('right', 'a-button');
  await run("document.getElementById('hand').value = 'droite'; document.getElementById('hand').dispatchEvent(new Event('change'))");
  // Parler en VR
  await visit('lila'); await run('MINEAGO.state.vrReady = false'); await wait(700); await run('casque.controllers.right.quaternion.set(0, 0, 0, 1)'); await wait(200); await tapVR('right', 'trigger'); check(await until("MINEAGO.panels.find(q => q.name === 'dialogue').mesh.visible", 1500), 'VR : parler à la gâchette'); await point('dialogue', "D'accord"); await shot('neuf-vr-dialogue'); await tapVR('right', 'trigger'); check(await until('!!MINEAGO.profile.quests.active.randonnee', 2000), 'VR : accepter une quête');
  // Mode Monstre en VR : attraper en touchant un survivant de la main, sans gâchette
  await run("MINEAGO.send('join', { create: 'private', mode: 'monstre' })"); check(await until('MINEAGO.mode.running', 25000), 'VR : manche lancée');
  check(await until('MINEAGO.mode.hunting', 90000), 'VR : attrapé, tu deviens monstre'); await wait(2000); await shot('neuf-vr-monstre');
  await run('casque.controllers.right.quaternion.set(0, 0, 0, 1); casque.controllers.right.position.set(0.05, 1.05, -0.62)');
  await run(`(() => {  window.chasse = setInterval(() => {
    const M = MINEAGO, p = [...M.players.values()].find(p => p.seen && !M.mode.monsters.has(p.id)); if (!p || !M.mode.hunting) return;
    const h = M.player.head, d = h.clone().sub(p.head).setY(0); if (d.length() > 0.55 && d.length() < 0.9) return; d.normalize(); h.copy(p.head).addScaledVector(d, 0.72); M.state.vrReady = false; M.player.vel.set(0, 0, 0); M.player.yaw = Math.atan2(d.x, d.z);
  }, 30); })()`);
  check(await until('MINEAGO.mode.catches > 0', 75000), 'VR : survivant attrapé en le touchant de la main'); await run('clearInterval(window.chasse)');
  check(errors.length === 0, 'Aucune erreur JavaScript'); [...new Set(errors)].slice(0, 5).forEach(e => console.log('   ', e));
} catch (e) { check(false, e.stack); } finally { chrome.kill(); await vite.close(); process.exit(failed ? 1 : 0); }
