// Teste la version mobile (doigts émulés) puis l'application installable (PWA). Utilisation : npm run build, puis node outils/tester-mobile.mjs
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const chromePath = [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  join(process.env.LOCALAPPDATA || '', 'Google/Chrome/Application/chrome.exe'), 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(p => p && existsSync(p));
if (!chromePath) { console.error('Chrome ou Edge introuvable.'); process.exit(1); }
const temp = name => mkdtempSync(join(tmpdir(), name));
process.env.MINEAGO_DONNEES = temp('mineago-mobile-');
process.env.MINEAGO_CODE_CREATEUR = 'CODE-DE-TEST';
const { createServer } = await import('vite');
const wait = ms => new Promise(r => setTimeout(r, ms)), PORT = 9334, PROD = 'http://localhost:8098';
const vite = await createServer({ server: { port: 5198, open: false }, logLevel: 'error' });
await vite.listen();
const url = vite.resolvedUrls.local[0];
const chrome = spawn(chromePath, ['--headless=new', `--remote-debugging-port=${PORT}`, '--no-first-run', '--enable-unsafe-swiftshader', '--window-size=1280,720', '--disable-extensions', '--no-default-browser-check', '--autoplay-policy=no-user-gesture-required', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--disable-backgrounding-occluded-windows', `--user-data-dir=${temp('mineago-chrome-')}`, 'about:blank'], { stdio: 'ignore' });
let failed = false, server = null;
const check = (ok, text) => { console.log(`${ok ? 'OK    ' : 'ECHEC '} ${text}`); if (!ok) failed = true; };
setTimeout(() => { console.log('ECHEC  Test interrompu : plus de 9 minutes'); chrome.kill(); server?.kill(); process.exit(1); }, 540000).unref();

try {
  let page;
  for (let i = 0; i < 60 && !page; i++) { try { page = (await (await fetch(`http://127.0.0.1:${PORT}/json`)).json()).find(t => t.type === 'page'); } catch {} if (!page) await wait(250); }
  const ws = new WebSocket(page.webSocketDebuggerUrl), pending = new Map(), errors = [];
  await new Promise(r => { ws.onopen = r; });
  let id = 0;
  ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id) { pending.get(m.id)?.(m.result ?? m); pending.delete(m.id); } if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text); };
  const send = (method, params = {}) => new Promise((r, j) => { const late = setTimeout(() => j(new Error('Sans réponse : ' + method + ' ' + JSON.stringify(params).slice(0, 160))), 45000); pending.set(++id, m => { clearTimeout(late); r(m); }); ws.send(JSON.stringify({ id, method, params })); });
  const run = async expression => { const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result?.value; };
  const until = async (expression, ms) => { for (const end = Date.now() + ms; Date.now() < end; await wait(120)) { try { if (await run(expression)) return true; } catch (e) {} } return false; };
  const shot = async name => { const { data } = await send('Page.captureScreenshot', { format: 'png' }); mkdirSync('outils/captures', { recursive: true }); writeFileSync(`outils/captures/${name}.png`, Buffer.from(data, 'base64')); };
  // Doigts posés sur l'écran : { numéro: [x, y] }
  const fingers = {};
  const touch = type => send('Input.dispatchTouchEvent', { type, touchPoints: Object.entries(fingers).map(([id, [x, y]]) => ({ id: +id, x, y })) });
  const down = (n, x, y) => { fingers[n] = [x, y]; return touch('touchStart'); };
  const move = (n, x, y) => { fingers[n] = [x, y]; return touch('touchMove'); };
  const up = n => { delete fingers[n]; return touch('touchEnd'); };
  const tap = async (x, y, ms = 70) => { await down(9, x, y); await wait(ms); await up(9); await wait(120); };
  const middle = id => run(`(() => { const r = document.getElementById('${id}').getBoundingClientRect(); return r.width ? [r.x + r.width / 2, r.y + r.height / 2] : null; })()`);
  const press = async (id, ms) => { const c = await middle(id); if (!c) throw new Error('Bouton invisible : ' + id); await tap(...c, ms); };
  const tapPanel = async (panel, label) => { const c = await run(`(() => { const q = MINEAGO.panels.find(q => q.name === '${panel}'), b = q.buttons.find(b => b.label.startsWith(${JSON.stringify(label)})); if (!b) return null; q.mesh.updateWorldMatrix(true, false); const v = q.mesh.localToWorld(q.mesh.position.clone().set(((b.x + b.w / 2) / q.canvas.width - 0.5) * q.w, (0.5 - (b.y + b.h / 2) / q.canvas.height) * q.h, 0)).project(MINEAGO.camera); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]; })()`); if (!c) throw new Error('Bouton introuvable : ' + label); await tap(...c); await wait(250); };
  const spot = (x, z, yaw = 0) => run(`(() => { const p = MINEAGO.player; p.head.set(${x}, MINEAGO.heightAt(${x}, ${z}) + 0.8, ${z}); p.vel.set(0, 0, 0); p.yaw = ${yaw}; p.pitch = 0; })()`);
  const screen = (width, height) => send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 3, mobile: true, screenOrientation: { type: width > height ? 'landscapePrimary' : 'portraitPrimary', angle: width > height ? 90 : 0 } });
  // Aucun bouton visible ne doit en recouvrir un autre ni sortir de l'écran
  const layout = () => run(`(() => { const l = [...document.querySelectorAll('#touch button')].map(b => [b.id, b.getBoundingClientRect()]).filter(b => b[1].width), bad = []; l.forEach(([a, r], i) => { if (r.left < 0 || r.top < 0 || r.right > innerWidth + .5 || r.bottom > innerHeight + .5) bad.push(a + ' hors écran'); for (const [b, s] of l.slice(i + 1)) { const round = r.width === r.height && s.width === s.height, d = Math.hypot(r.x + r.width / 2 - s.x - s.width / 2, r.y + r.height / 2 - s.y - s.height / 2); if (round ? d < (r.width + s.width) / 2 : r.left < s.right && s.left < r.right && r.top < s.bottom && s.top < r.bottom) bad.push(a + ' sur ' + b); } }); return bad.join(', '); })()`);

  await send('Runtime.enable'); await send('Page.enable'); await send('Network.enable');
  await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await send('Emulation.setUserAgentOverride', { userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36' });
  await screen(844, 390);
  await send('Page.navigate', { url });
  check(await until("window.MINEAGO_READY && document.getElementById('playPC').textContent === 'Jouer'", 40000), 'Mobile détecté, le jeu se charge');
  check(await run("MINEAGO.Q.level === 0 && document.getElementById('playVR').hidden"), 'Graphismes légers, bouton VR masqué');
  await wait(600); await shot('mobile-accueil');
  await run("document.getElementById('playPC').scrollIntoView({ block: 'center' })"); await press('playPC');
  check(await until("MINEAGO.state.playing && !document.getElementById('touch').hidden && !document.getElementById('hud').hidden", 4000), 'La partie démarre au doigt, sans capture de la souris');
  await wait(700); await shot('mobile-jeu');
  check(await layout() === '', 'Boutons bien placés ' + await layout());

  // Deux pouces en même temps
  const a = await run('[MINEAGO.player.head.x, MINEAGO.player.head.z, MINEAGO.player.yaw]');
  await down(1, 110, 300); await move(1, 110, 262); await down(2, 600, 120);
  for (let k = 1; k <= 6; k++) { await move(2, 600 - k * 10, 120); await wait(60); }
  const walk = await run('({ z: MINEAGO.touch.z, run: MINEAGO.touch.run })'); await wait(500);
  const b = await run('[MINEAGO.player.head.x, MINEAGO.player.head.z, MINEAGO.player.yaw]');
  check(Math.hypot(b[0] - a[0], b[1] - a[1]) > 0.8 && b[2] - a[2] > 0.2 && walk.z < -0.5 && !walk.run, `Marcher (${Math.hypot(b[0] - a[0], b[1] - a[1]).toFixed(1)} m) et regarder en même temps`);
  await move(1, 110, 215); await wait(100); check(await run('MINEAGO.touch.run'), 'Pousser à fond : courir');
  await up(2); await up(1); await wait(100); check(await run('MINEAGO.touch.x === 0 && MINEAGO.touch.z === 0'), 'Lever le pouce : arrêt');

  await run('MINEAGO.player.head.set(0, 0.8, 7)'); await wait(500);
  const y = await run('MINEAGO.player.head.y'); await press('touchJump', 160);
  check(await run('MINEAGO.player.head.y') > y + 0.1, 'Sauter');
  await run("(() => { const i = MINEAGO.items[0].pos, p = MINEAGO.player; p.head.set(i.x, i.y + 0.55, i.z + 1.1); p.vel.set(0, 0, 0); p.yaw = 0; p.pitch = -0.45; })()"); await wait(450);
  check(await run("document.getElementById('touchMain').textContent") === 'Prendre', 'Le bouton principal annonce « Prendre »');
  await press('touchMain'); await wait(200);
  check(await run('!!MINEAGO.player.hands[1].held') && await middle('touchThrow') && await layout() === '', 'Prendre un objet, le bouton Lancer apparaît');
  await press('touchThrow'); check(await run('!MINEAGO.player.hands[1].held'), 'Lancer');

  // Panneaux et menu : on touche directement le bouton voulu
  await run('(() => { const p = MINEAGO.player; p.head.set(5.9, 0.78, 6.3); p.yaw = -Math.PI / 2; p.pitch = 0; })()'); await wait(700);
  await tapPanel('boutique', 'Rubis'); check(await run("!MINEAGO.player.hands[1].held && MINEAGO.panels.find(q => q.name === 'boutique').buttons.some(b => b.label.startsWith('Acheter') || b.label.startsWith('Équiper'))"), 'Boutique utilisable au doigt'); await shot('mobile-boutique');
  await press('touchPause'); check(await until('MINEAGO.state.paused', 1500), 'Ouvrir le menu'); await wait(500); await shot('mobile-menu');
  await tapPanel('pause', 'Partie'); check(await until("MINEAGO.net.online", 6000), 'Connecté au serveur');
  await tapPanel('pause', 'Entrer un code staff');
  check(await run("document.activeElement.id === 'typingText' && !document.getElementById('typing').hidden"), 'Le champ de saisie prend le clavier du téléphone'); await shot('mobile-saisie');
  await send('Input.insertText', { text: 'CODE-DE-TEST' }); await press('typingOk');
  check(await until("MINEAGO.access.role === 'owner' && document.getElementById('typing').hidden", 2500), 'Saisie validée par le bouton');
  await tapPanel('pause', 'Reprendre'); check(await until('!MINEAGO.state.paused', 1500), 'Reprendre la partie');
  await press('touchChat'); check(await run("!document.getElementById('typing').hidden"), 'Ouvrir le tchat'); await press('typingNo'); check(await run("document.getElementById('typing').hidden"), 'Annuler la saisie');

  // Quad au joystick
  await spot(-39, 60, Math.PI); await wait(500); await press('touchQuad');
  check(await until('MINEAGO.ride.cart === MINEAGO.quad', 1500), 'Monter sur le quad'); const q = await run('MINEAGO.player.head.toArray()');
  await down(1, 110, 300); await move(1, 110, 240); await wait(2200); await shot('mobile-quad'); const q2 = await run('({ p: MINEAGO.player.head.toArray(), yaw: MINEAGO.player.yaw })');
  check(Math.hypot(q2.p[0] - q[0], q2.p[2] - q[2]) > 8, `Quad : ${Math.hypot(q2.p[0] - q[0], q2.p[2] - q[2]).toFixed(0)} m au joystick`);
  await move(1, 165, 262); await wait(600); check(Math.abs(await run('MINEAGO.player.yaw') - q2.yaw) > 0.15, 'Tourner avec le quad'); await up(1);
  check(await run("document.getElementById('touchUse').textContent") === 'Descendre' && await layout() === '', 'Bouton « Descendre »'); await press('touchUse'); check(await until('!MINEAGO.ride.cart', 1500), 'Descendre du quad');

  // Nager
  await run("(() => { const w = MINEAGO.valley.waters[0].points[120], p = MINEAGO.player; p.head.set(w[0], w[1] + 0.3, w[2]); p.vel.set(0, 0, 0); })()");
  check(await until("MINEAGO.player.swimming && !document.getElementById('touchDive').hidden", 4000) && await layout() === '', 'Dans l\'eau, le bouton « Plonger » apparaît');
  const h = await run('MINEAGO.player.head.y'); await press('touchDive', 900); check(await run('MINEAGO.player.head.y') < h - 0.3, 'Plonger');

  // Mine 1 : porte, lampe, minage en gardant le doigt appuyé
  await until('!!MINEAGO.caves[0]', 30000);
  await run("(() => { const f = MINEAGO.FRAMES[0], [x, z] = MINEAGO.toWorld(f, 1.2, -2), p = MINEAGO.player; p.head.set(x, f.y + 0.8, z); p.vel.set(0, 0, 0); p.yaw = f.a; p.pitch = 0; })()"); await wait(600);
  const label = await run("document.getElementById('touchUse').textContent"); await press('touchUse');
  check(label === 'Ouvrir' && await until('MINEAGO.doors[0].t === 1', 6000), 'Ouvrir la porte d\'une mine');
  await run("(() => { const M = MINEAGO; for (const n of M.mines[0]) { if (n.size !== 0) continue; for (let a = 0; a < 6.3; a += 0.4) { const x = n.pos.x + Math.cos(a) * 1.5, z = n.pos.z + Math.sin(a) * 1.5, y = n.pos.y + 0.9; if (M.airAt(x, y, z) > 0.5 && M.airAt(x, y - 0.5, z) > 0.2 && M.airAt(x, y - 1.6, z) < 0) { window.cible = n; M.player.head.set(x, y, z); M.player.vel.set(0, 0, 0); return; } } } })()"); await wait(900);
  await run("(() => { const p = MINEAGO.player, t = cible.pos, x = t.x - p.head.x, y = t.y - p.head.y, z = t.z - p.head.z; p.yaw = Math.atan2(-x, -z); p.pitch = Math.atan2(y, Math.hypot(x, z)); })()"); await wait(250);
  await press('touchLamp'); check(await run('MINEAGO.player.lamp'), 'Lampe'); await shot('mobile-mine');
  const main = await middle('touchMain'); await down(1, ...main); const broken = await until('cible.dead > 0', 15000); await up(1);
  check(broken, 'Miner en gardant le doigt appuyé');

  await screen(390, 844); await wait(400);
  check(await run("getComputedStyle(document.getElementById('rotate')).display") === 'flex', 'En portrait, le jeu demande de tourner le téléphone');
  await screen(667, 375); await wait(400); check(await layout() === '', 'Petit écran (667 x 375) : rien ne se recouvre ' + await layout());
  await run('MINEAGO.player.head.set(0, 0.8, 7)'); await screen(1180, 820); await wait(400); check(await layout() === '', 'Tablette : rien ne se recouvre');
  await screen(844, 390); await run('setTimeout(() => history.back(), 50), 1'); check(await until('MINEAGO.state.paused', 1500), 'Le bouton Retour ouvre le menu');
  check(errors.length === 0, 'Aucune erreur JavaScript'); [...new Set(errors)].slice(0, 5).forEach(e => console.log('   ', e));

  /* ---------- Application installable ---------- */
  server = spawn(process.execPath, ['server/index.js'], { stdio: 'ignore', env: { ...process.env, PORT: '8098' } }); await wait(1300);
  const manifest = await fetch(PROD + '/manifest.webmanifest'), data = await manifest.json();
  check(manifest.headers.get('content-type').startsWith('application/manifest+json') && data.icons.length === 3, 'Fiche de l\'application servie');
  for (const i of data.icons) { const f = Buffer.from(await (await fetch(PROD + '/' + i.src)).arrayBuffer()); check(f.readUInt32BE(16) === +i.sizes.split('x')[0], `Icône ${i.sizes} (${i.purpose})`); }
  await send('Page.navigate', { url: PROD }); await until('window.MINEAGO_READY', 40000);
  check(await until("navigator.serviceWorker.controller && caches.keys().then(k => k.length === 1)", 20000), 'Fichiers du jeu gardés sur l\'appareil');
  const problems = (await send('Page.getInstallabilityErrors')).installabilityErrors || []; check(problems.length === 0, 'Chrome accepte l\'installation ' + problems.map(p => p.errorId).join(', '));
  server.kill(); server = null; await wait(500);
  check(await fetch(PROD).then(() => false, () => true), 'Serveur arrêté');
  await send('Page.navigate', { url: 'about:blank' }); await wait(300); await send('Page.navigate', { url: PROD });
  check(await until("window.MINEAGO_READY && location.port === '8098'", 40000), 'Le jeu s\'ouvre sans connexion');
  await press('playPC'); check(await until("!document.getElementById('touch').hidden", 4000), 'Partie solo sans connexion'); await wait(700); await shot('mobile-hors-ligne');
} catch (e) { check(false, e.stack); } finally { chrome.kill(); server?.kill(); await vite.close(); process.exit(failed ? 1 : 0); }
