// Test automatique : lance MINEAGO dans un Chrome invisible, sur PC puis avec un Quest 3 émulé.
// Utilisation : npm test (captures dans outils/captures)
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, writeFileSync, mkdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const chromePath = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  join(process.env.LOCALAPPDATA || '', 'Google/Chrome/Application/chrome.exe'),
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
].find(p => p && existsSync(p));
if (!chromePath) { console.error('Chrome ou Edge introuvable.'); process.exit(1); }

// Les comptes de test vont dans un dossier temporaire, jamais dans les vrais comptes
process.env.MINEAGO_DONNEES = mkdtempSync(join(tmpdir(), 'mineago-donnees-'));
process.env.MINEAGO_CODE_CREATEUR = 'CODE-DE-TEST';
const { createServer } = await import('vite');
const { WebSocket: Socket } = await import('ws');
const wait = ms => new Promise(r => setTimeout(r, ms));
const vite = await createServer({ server: { port: 5199, open: false }, logLevel: 'error' });
await vite.listen();
const gameUrl = vite.resolvedUrls.local[0], port = 9333;
const chrome = spawn(chromePath, ['--headless=new', `--remote-debugging-port=${port}`, '--no-first-run',
  '--enable-unsafe-swiftshader', '--window-size=1280,720', '--disable-extensions', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required', '--no-default-browser-check',
  '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows',
  `--user-data-dir=${mkdtempSync(join(tmpdir(), 'mineago-test-'))}`, 'about:blank'], { stdio: 'ignore' });

let failed = false;
setTimeout(() => { console.log('ECHEC  Test interrompu : plus de 14 minutes'); chrome.kill(); process.exit(1); }, 840000).unref();
const check = (ok, label) => { console.log(`${ok ? 'OK    ' : 'ECHEC '} ${label}`); if (!ok) failed = true; };

async function openPage(target = null) {
  let page;
  for (let i = 0; i < 60 && !page; i++) {
    try { page = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t => t.type === 'page' && (!target || t.id === target)); } catch {}
    if (!page) await wait(250);
  }
  if (!page) throw new Error('Chrome ne répond pas.');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = () => j(new Error('Connexion à Chrome impossible.')); });
  let id = 0;
  const pending = new Map(), errors = [];
  ws.onmessage = e => {
    const m = JSON.parse(e.data);
    if (m.id) { pending.get(m.id)?.(m.result ?? m); pending.delete(m.id); }
    if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push(m.params.args.map(a => a.value || a.description).join(' '));
  };
  const send = (method, params = {}) => new Promise(r => { pending.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  await send('Runtime.enable');
  await send('Page.enable');
  const evaluate = async expression => {
    const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result?.value;
  };
  const until = async (expression, ms) => {
    for (const end = Date.now() + ms; Date.now() < end; await wait(150)) if (await evaluate(expression)) return true;
    return false;
  };
  const key = async (code, k, ms) => {
    await send('Input.dispatchKeyEvent', { type: 'keyDown', code, key: k });
    await wait(ms);
    await send('Input.dispatchKeyEvent', { type: 'keyUp', code, key: k });
  };
  const click = async (x, y, button = 'left') => {
    for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x, y, button, clickCount: 1 });
  };
  // Capture et mesure de la luminosité : repère une image noire ou surexposée
  const shot = async (name, dark = false) => {
    const gap = await evaluate('window.ecart ?? 0'), { data } = await send('Page.captureScreenshot', { format: 'png' });
    mkdirSync('outils/captures', { recursive: true });
    writeFileSync(`outils/captures/${name}.png`, Buffer.from(data, 'base64'));
    const s = await evaluate(`(async () => {
      const i = new Image(); i.src = 'data:image/png;base64,${data}'; await i.decode();
      const c = document.createElement('canvas'); c.width = 64; c.height = 18;
      const g = c.getContext('2d'); g.drawImage(i, 0, 0, 64, 18);
      const d = g.getImageData(0, 0, 64, 18).data; let sum = 0, black = 0, white = 0, map = '', rgb = [0, 0, 0];
      for (let p = 0; p < d.length; p += 4) {
        const l = d[p] * .3 + d[p + 1] * .59 + d[p + 2] * .11;
        sum += l; if (l < 8) black++; if (l > 247) white++;
        for (let k = 0; k < 3; k++) rgb[k] += d[p + k] / 1152;
        map += ' .:-=+*#%@'[Math.min(9, Math.floor(l / 25.6))]; if (p / 4 % 64 === 63) map += '\\n';
      }
      const r = MINEAGO.renderer.info.render;
      return { mean: Math.round(sum / 1152), black: Math.round(black / 11.52), white: Math.round(white / 11.52), rgb: rgb.map(Math.round), map, calls: r.calls, triangles: r.triangles, ecart: window.ecart ?? 0 };
    })()`);
    check(dark ? s.mean > 1.5 && s.mean < 62 : s.mean > 14 && s.mean < 225 && s.black < 70 && s.white < 45, `Image « ${name} » : luminosité ${s.mean}, noir ${s.black} %, blanc ${s.white} %, couleur ${s.rgb}, ${s.calls} appels, ${s.triangles} triangles, pire image ${gap} ms`);
    await evaluate('window.ecart = 0');
    if (process.argv.includes('--apercu')) console.log(s.map);
  };
  return { send, evaluate, until, key, click, shot, errors, id: page.id };
}
// Avance à 18 m/s, comme un joueur normal rapide : le serveur ne doit pas le replacer
const glide = (p, x, z) => p.evaluate(`(async () => { const M = MINEAGO, h = M.player.head, ax = h.x, az = h.z, n = Math.ceil(Math.hypot(${x} - ax, ${z} - az) / 3); for (let k = 1; k <= n; k++) { const X = ax + (${x} - ax) * k / n, Z = az + (${z} - az) * k / n; h.set(X, M.heightAt(X, Z) + 1.6, Z); M.player.vel.set(0, 0, 0); await new Promise(r => setTimeout(r, 165)); } return Math.hypot(h.x - (${x}), h.z - (${z})); })()`);
// Transports pris par un joueur sans aucun rôle : le serveur doit les accepter
async function normalRides(p) {
  check(await p.until(online, 8000) && await p.evaluate("MINEAGO.access.role !== 'owner'"), 'Joueur normal connecté');
  await p.evaluate(place(0, 1.6, 7)); await wait(600);
  await glide(p, 0, 24); await glide(p, -39, 60); await wait(500);
  await p.evaluate('MINEAGO.player.yaw = Math.PI'); await p.key('KeyF', 'f', 60);
  const pos = () => p.evaluate('MINEAGO.player.head.toArray()'), away = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]);
  const a = await pos(); await p.key('KeyW', 'z', 3000); const b = await pos();
  check(away(a, b) > 15, `Joueur normal, quad : ${away(a, b).toFixed(0)} m en 3 s`);
  await p.key('KeyF', 'f', 60); await wait(400);
  const stop = await p.evaluate("(() => { const h = MINEAGO.player.head, d = s => Math.hypot(s.platform.x - h.x, s.platform.z - h.z), s = MINEAGO.valley.stops.reduce((m, s) => d(s) < d(m) ? s : m); return [s.platform.x, s.platform.z]; })()");
  await glide(p, ...stop);
  const got = await p.until("(() => { const h = MINEAGO.player.head, s = MINEAGO.seats.find(s => s.v === 0 && s.pos.distanceTo(h) < 25); if (!s) return false; window.siege = s; return true; })()", 90000);
  if (got) { const s = await p.evaluate('[siege.pos.x, siege.pos.z]'); await glide(p, ...s); await p.evaluate('MINEAGO.board(siege)'); }
  const c = await pos(); if (got) { await p.until('siege.v > 9', 25000); await wait(4000); } const d = await pos();
  check(got && away(c, d) > 25 && await p.evaluate('MINEAGO.ride.cart === siege'), `Joueur normal, train : ${away(c, d).toFixed(0)} m sans être replacé`);
  await p.key('KeyE', 'e', 60); await wait(500);
}
// Vallée : relief, vues, eau, transports, stabilité des mains, thèmes
async function valley(p) {
  const M = 'MINEAGO';
  const holes = await p.evaluate(`(() => { let bad = 0, where = ''; const M = MINEAGO, B = M.valley.BOUNDS; for (let i = 0; i < 60000; i++) { const x = B.x0 + 1.5 + (i * 0.754877666 % 1) * (B.x1 - B.x0 - 3), z = B.z0 + 1.5 + (i * 0.569840291 % 1) * (B.z1 - B.z0 - 3), h = M.heightAt(x, z);
    if (M.FRAMES.some(f => Math.hypot(x - f.x, z - f.z) < 16)) continue; if (M.airAt(x, h - 0.6, z) > 0 || M.airAt(x, h + 0.9, z) < 0) { bad++; if (bad < 4) where += ' ' + x.toFixed(0) + ',' + z.toFixed(0); } } return bad + where; })()`);
  check(holes === '0', `Relief sans trou (${holes} sur 60 000 points)`);
  console.log('INFO  ', await p.evaluate("MINEAGO.trees.length + ' arbres'"));
  const hour = v => p.evaluate(`MINEAGO.send('admin', { a: 'hour', v: MINEAGO.clock.shift + ${v} - MINEAGO.timeOfDay() })`);
  await p.evaluate(ground(6, -22, Math.PI * 0.95, 0.05)); await hour(0.98); await wait(2000); await p.shot('v-nuit', true);
  await hour(0.42); await wait(1500);
  // Vues [nom, x, z, cap, inclinaison]
  for (const [name, x, z, yaw, pitch] of [['place', 6, -22, Math.PI * 0.95, 0.05], ['village', -33, 44, 0.1, 0], ['vue-sud', -34, 60, Math.PI, 0.04], ['gare', -46, 0, 0.7, 0], ['campement', 11, 36, 1.05, -0.08], ['pont', -98, 28, -1.3, 0], ['prairie', 20, 140, 2.6, 0.03], ['confluence', 12, 380, 2.2, 0.02], ['foret', -170, 200, 1.5, 0.1], ['comptoir', 61, 135, 0.4, 0]]) {
    await p.evaluate(ground(x, z, yaw, pitch)); await wait(1300); await p.shot('v-' + name);
  }
  // Au pied de la plus haute cascade
  const f = await p.evaluate("(() => { const f = MINEAGO.valley.FALLS.reduce((m, f) => f.top - f.bottom > m.top - m.bottom ? f : m); return { ...f }; })()");
  await p.evaluate(`MINEAGO.player.head.set(${f.x + f.dx * 16 - f.dz * 4}, ${f.bottom + 3}, ${f.z + f.dz * 16 + f.dx * 4}); MINEAGO.player.vel.set(0, 0, 0)`); await p.evaluate(aim(`({ x: ${f.x}, y: ${(f.top + f.bottom) / 2}, z: ${f.z} })`)); await wait(600); await p.shot('v-cascade');
  // Fleuve : flotter et dériver vers l'aval
  const w = await p.evaluate("MINEAGO.valley.waters[0].points[120]");
  await p.evaluate(place(w[0], w[1] + 0.4, w[2])); await wait(6000);
  const s = await p.evaluate("({ x: MINEAGO.player.head.x, y: MINEAGO.player.head.y, z: MINEAGO.player.head.z, s: MINEAGO.player.swimming })");
  check(s.s && Math.abs(s.y - w[1] - 0.2) < 0.35 && s.z < w[2] - 0.4, `Nager dans le fleuve, le courant emporte vers l'aval (${(w[2] - s.z).toFixed(1)} m)`);
  // Bord de la carte
  await p.evaluate(ground(-33, -160, 0)); await p.key('KeyW', 'z', 2600);
  check(await p.evaluate("MINEAGO.player.head.z > MINEAGO.valley.BOUNDS.z0 - 0.5"), 'La fin de la carte est infranchissable');
  // Mains : tourner la vue ne doit pas les décaler
  await p.evaluate(ground(-26, -20, 0)); await wait(700);
  const drift = await p.evaluate("new Promise(done => { const p = MINEAGO.player, h = p.hands[1], q = h.pos.clone(), rel = () => q.copy(h.pos).sub(p.head).applyAxisAngle(q.clone().set(0, 1, 0), -p.yaw).clone(); let n = 0, first = null, worst = 0; const f = () => { if (n > 2) { const r = rel(); first ??= r; worst = Math.max(worst, r.distanceTo(first)); } if (++n > 40) return done(worst); requestAnimationFrame(() => { p.yaw += 0.12; requestAnimationFrame(f); }); }; f(); })");
  check(drift < 0.13, `Mains stables quand on tourne (écart maximal ${(drift * 100).toFixed(1)} cm)`);
  // Quad
  await p.evaluate(ground(-39, 60, Math.PI)); await wait(500); await p.key('KeyF', 'f', 60);
  check(await p.evaluate("MINEAGO.ride.cart === MINEAGO.quad"), 'Quad : monter');
  const q0 = await p.evaluate("MINEAGO.player.head.toArray()"); await p.key('KeyW', 'z', 3000);
  const q1 = await p.evaluate("MINEAGO.player.head.toArray()"), far = Math.hypot(q1[0] - q0[0], q1[2] - q0[2]);
  check(far > 15, `Quad : ${far.toFixed(0)} m en 3 s`); await p.shot('v-quad');
  await p.key('KeyF', 'f', 60); check(await p.until('!MINEAGO.ride.cart', 1500), 'Quad : descendre');
  // Train : attendre son arrêt, monter, rouler, descendre
  const wait4 = await p.until("(() => { const s = MINEAGO.seats.find(s => s.v === 0); if (!s) return false; MINEAGO.player.head.set(s.pos.x, s.pos.y, s.pos.z); MINEAGO.player.vel.set(0, 0, 0); window.siege = s; return true; })()", 60000);
  await p.shot('v-train');
  await p.evaluate("MINEAGO.board(siege)"); const t0 = await p.evaluate("MINEAGO.player.head.toArray()"); await p.until("siege.v > 9", 25000); await wait(2500);
  const t1 = await p.evaluate("MINEAGO.player.head.toArray()"), rolled = Math.hypot(t1[0] - t0[0], t1[2] - t0[2]);
  check(wait4 && rolled > 20, `Train : ${rolled.toFixed(0)} m parcourus à bord`); await p.shot('v-a-bord');
  await p.key('KeyE', 'e', 60); await wait(900);
  check(await p.evaluate("!MINEAGO.ride.cart && MINEAGO.airAt(...MINEAGO.player.head.toArray()) > 0"), 'Train : descendre sur un sol solide');
  // Téléphérique
  await p.until("(() => { const c = MINEAGO.cabins.find(c => c.v === 0); if (!c) return false; window.cabine = c; MINEAGO.board(c); return true; })()", 40000);
  await p.until("cabine.at.moving && cabine.at.k > 0.35 && cabine.at.k < 0.65", 60000); await p.shot('v-telepherique');
  check(await p.until("!cabine.at.moving && cabine.at.end !== cabine.from", 60000), 'Téléphérique : arrivée en haut');
  await p.key('KeyE', 'e', 60); await wait(1200);
  check(await p.evaluate("!MINEAGO.ride.cart && Math.min(...cabine.line.ends.map(e => Math.hypot(e[0] - MINEAGO.player.head.x, e[2] - MINEAGO.player.head.z))) < 5"), 'Téléphérique : descendre sur le quai');
  // Comptoir éloigné : panneaux déplacés
  const shop = await p.evaluate("(() => { const s = MINEAGO.valley.SHOPS[2], q = [0.6, -0.6]; return [s.x - Math.sin(s.a) * 0.6, s.y + 0.95, s.z - Math.cos(s.a) * 0.6, s.a + Math.PI]; })()");
  await p.evaluate(place(...shop)); await wait(900); await p.shot('v-comptoir-dedans');
  check(await p.evaluate("['recycleur', 'forge', 'boutique'].every(n => MINEAGO.panels.find(q => q.name === n).mesh.position.distanceTo(MINEAGO.player.head) < 6)"), 'Comptoir : recycleur, forge et boutique présents');
  // Thèmes (rendu seul ; les règles de date sont testées côté serveur)
  if (process.argv.includes('--poids')) console.log(await p.evaluate(`(() => { const l = []; MINEAGO.scene.traverseVisible(o => { if (!o.isMesh) return; const g = o.geometry, n = (g.index?.count ?? g.attributes.position.count) / 3, c = o.isInstancedMesh ? o.count : 1; l.push([Math.round(n * c), Math.round(n), c, o.name || o.parent?.name || o.material.name || o.material.type, o.castShadow ? 'ombre' : '', o.frustumCulled ? '' : 'toujours']); }); l.sort((a, b) => b[0] - a[0]); return l.length + ' objets\\n' + l.slice(0, 45).map(x => x.join(' ')).join('\\n'); })()`));
  for (const name of ['noel', 'halloween', 'classique']) { await p.evaluate(`MINEAGO.applyTheme('${name}')`); if (name === 'classique') break; await p.evaluate(ground(10, -20, Math.PI * 0.87, 0.04)); await wait(1200); await p.shot('v-theme-' + name); }
}
// Bâtons, onglet Admin et thème appliqué par le serveur
async function staffTests(p, bob, press, menuClick) {
  await p.evaluate(ground(-26, -20, 0)); await wait(300);
  await p.key('KeyP', 'p', 60); await p.until("MINEAGO.panels.find(q => q.name === 'pause').mesh.visible", 2500); await wait(400);
  await menuClick('Admin'); await wait(300); await p.shot('menu-admin');
  await menuClick('Outils'); await menuClick('Noël');
  const december = new Date().getMonth() === 11;
  check(await p.evaluate("MINEAGO.theme.name") === (december ? 'noel' : 'classique'), december ? 'Onglet Admin : thème Noël activé par le serveur (décembre)' : 'Noël refusé hors décembre');
  await p.shot('menu-admin-outils'); await menuClick('Halloween');
  check(await p.evaluate("MINEAGO.theme.name") !== 'halloween' || new Date().getMonth() === 9, 'Halloween refusé hors octobre');
  await menuClick('Classique');
  if (await p.evaluate("MINEAGO.stick.kind !== 'moderator'")) await menuClick('Bâton feuillu');
  await menuClick('Reprendre').catch(() => {}); await menuClick('Partie').catch(() => {}); await menuClick('Reprendre').catch(() => {});
  if (await p.evaluate('MINEAGO.state.paused')) { await wait(1300); await menuClick('Reprendre'); }
  bob.send('join', { friend: await p.evaluate('MINEAGO.net.code') }); await wait(300);
  const at = await p.evaluate("[MINEAGO.player.head.x, MINEAGO.player.head.y, MINEAGO.player.head.z]");
  bob.stand(0, 1.2, 7, 0); await wait(60);
  for (let k = 1; k <= 6; k++) { bob.stand(at[0] * k / 6, 1.2 + (at[1] - 1.2) * k / 6, 7 + (at[2] - 2 - 7) * k / 6, Math.PI); await wait(320); }
  await p.key('KeyT', 't', 60); await p.evaluate(aim(`({ x: ${at[0]}, y: ${at[1]}, z: ${at[2] - 2} })`)); await wait(600); await p.shot('baton');
  await p.click(900, 400);
  check(await (async () => { for (let k = 0; k < 20; k++) { if (bob.last('bye')) return true; await wait(100); } return false; })(), 'Coup de bâton feuillu : le joueur est expulsé');
  await p.key('KeyT', 't', 60);
}
const goal = name => `document.querySelector('[data-goal=${name}]').classList.contains('done')`;
const place = (x, y, z, yaw = 0, pitch = 0) => `(() => { const p = MINEAGO.player; p.head.set(${x}, ${y}, ${z}); p.vel.set(0, 0, 0); p.yaw = ${yaw}; p.pitch = ${pitch}; })()`;
// Debout sur le sol, où qu'il soit
const ground = (x, z, yaw = 0, pitch = 0) => place(x, `MINEAGO.heightAt(${x}, ${z}) + 0.8`, z, yaw, pitch);
// Tourne le regard du joueur vers un point
const aim = target => `(() => { const p = MINEAGO.player, t = ${target}, x = t.x - p.head.x, y = t.y - p.head.y, z = t.z - p.head.z; p.yaw = Math.atan2(-x, -z); p.pitch = Math.atan2(y, Math.hypot(x, z)); })()`;
const button = (panel, label) => `(() => { const q = MINEAGO.panels.find(q => q.name === '${panel}'), b = q.buttons.find(b => b.label.startsWith('${label}')); return q.mesh.localToWorld(q.mesh.position.clone().set(((b.x + b.w / 2) / q.canvas.width - 0.5) * q.w, (0.5 - (b.y + b.h / 2) / q.canvas.height) * q.h, 0)); })()`;
const ready = `window.MINEAGO_READY && !document.getElementById('playPC').disabled`;
const online = "MINEAGO.net.online && !!MINEAGO.net.room";
// Faux joueur : même langage que le navigateur
async function fakePlayer(name) {
  const base = new URL(gameUrl), ws = new Socket(`ws://${base.host}/jeu`, { origin: base.origin }), log = [];
  ws.on('message', m => log.push(JSON.parse(m)));
  await new Promise((r, j) => { ws.on('open', r); ws.on('error', j); });
  const p = { ws, log, send: (t, d = {}) => ws.send(JSON.stringify({ t, ...d })), last: t => log.findLast(m => m.t === t) };
  p.stand = (x, y, z, yaw, f = 0) => { const q = [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)], c = Math.cos(yaw), s = Math.sin(yaw), h = (a, b, d) => [x + a * c + d * s, y + b, z - a * s + d * c]; p.send('s', { p: [x, y, z, ...q, ...h(-0.42, -0.35, -0.25), ...q, ...h(0.42, -0.2, -0.35), ...q], f, e: 0.73 }); };
  p.send('hello', { name });
  await wait(150);
  return p;
}

try {
  const p = await openPage();
  const start = Date.now();
  await p.send('Page.navigate', { url: gameUrl });
  const loaded = await p.until(ready, 40000);
  check(loaded, `Chargement en ${((Date.now() - start) / 1000).toFixed(1)} s`);
  if (!loaded) throw new Error(p.errors.join('\n') || 'Aucune erreur signalée');
  await wait(800);
  await p.shot('menu');

  const r = await p.evaluate(`(() => { const b = document.getElementById('playPC').getBoundingClientRect(); return { x: b.x + 40, y: b.y + 20 }; })()`);
  await p.click(r.x, r.y);
  check(await p.until(`!document.getElementById('hud').hidden`, 5000), 'La partie démarre');
  await p.evaluate('window.ecart = 0; (() => { let b = Date.now(); const f = () => { const n = Date.now(); window.ecart = Math.max(window.ecart, n - b); b = n; requestAnimationFrame(f); }; f(); })()');
  check(await p.evaluate("MINEAGO.Q.name === 'Ultra' && MINEAGO.effects() === 'complets'"), 'Graphismes Ultra avec effets complets par défaut sur PC');
  await p.key('KeyW', 'z', 900);
  check(await p.until(goal('move'), 2000), 'Déplacement au clavier');
  await wait(400);
  await p.key('Space', ' ', 120);
  check(await p.until(goal('jump'), 2000), 'Saut');

  // Prendre et lancer
  await p.evaluate(`(() => { const i = MINEAGO.items[0].pos; ${place('i.x', 'i.y + 0.55', 'i.z + 1.1', 0, -0.45)}; })()`);
  await wait(400);
  await p.click(900, 400);
  check(await p.until(goal('grab'), 2000), 'Prendre un objet');
  await wait(300);
  await p.click(900, 400, 'right');
  check(await p.until(goal('throw'), 2000), 'Lancer un objet');

  const soloLevels = process.argv.includes('--niveaux'), soloValley = process.argv.includes('--vallee');
  if (soloValley) {
    await normalRides(p);
    await p.evaluate("MINEAGO.send('staff', { code: 'CODE-DE-TEST' })");
    check(await p.until("MINEAGO.access.role === 'owner'", 3000), 'Rôle créateur pour visiter la vallée');
    await valley(p);
  }
  if (!soloLevels && !soloValley) {
  const press = async (panel, label) => { await p.evaluate(aim(button(panel, label))); await wait(250); await p.click(900, 400); await wait(300); };
  const local = async (i, x, z) => p.evaluate(`[...MINEAGO.toWorld(MINEAGO.FRAMES[${i}], ${x}, ${z}), MINEAGO.FRAMES[${i}].y]`);

  // Boutique
  await p.evaluate(place(5.9, 0.78, 6.3, -Math.PI / 2)); await wait(700);
  await press('boutique', 'Rubis'); await press('boutique', 'Acheter');
  check(await p.until(goal('shop') + ` && MINEAGO.profile.look.color === 'rubis'`, 2000), 'Acheter et équiper un cosmétique');
  await p.evaluate(place(5, 0.78, 8, -Math.PI / 2, 0.1)); await wait(500); await p.shot('boutique');
  await p.evaluate(place(0, 0.78, 15.5)); await wait(900); await p.shot('chalet');

  // En ligne : un autre joueur, tchat, amis, serveurs
  check(await p.until(online, 8000), 'Connecté au serveur');
  const bob = await fakePlayer('Bob');
  await p.evaluate(place(3, 0.78, 8, 0)); await wait(400);
  for (let k = 0; k < 6; k++) { bob.stand(1.7 + k * 0.1, 0.75, 5.4, Math.PI + 0.35, 1); await wait(90); }
  check(await p.until("MINEAGO.players.size === 1 && [...MINEAGO.players.values()][0].seen", 3000), 'Un autre joueur apparaît');
  bob.send('chat', { text: 'Salut, on descend dans la mine ?' });
  check(await p.until("document.getElementById('chat').textContent.includes('on descend')", 2000), 'Tchat de proximité reçu');
  await p.evaluate(aim('({ x: 2.2, y: 0.8, z: 5.4 })')); await wait(500); await p.shot('autre-joueur');
  await p.key('KeyP', 'p', 60);
  check(await p.until("MINEAGO.panels.find(q => q.name === 'pause').mesh.visible", 2500), 'Menu pause en 3D');
  // Souris libre : on clique au bon endroit de l'écran
  const menuClick = async (label, panel = 'pause') => {
    const at = await p.evaluate(`(() => { const q = MINEAGO.panels.find(q => q.name === '${panel}'), b = q.buttons.find(b => b.label.startsWith(${JSON.stringify(label)})); if (!b) return null; const v = ${button(panel, '§')}.project(MINEAGO.camera); return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight }; })()`.replace("startsWith('§')", `startsWith(${JSON.stringify(label)})`));
    if (!at) throw new Error('Bouton introuvable : ' + label);
    await p.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: at.x, y: at.y }); await wait(200);
    await p.click(at.x, at.y); await wait(350);
  };
  const type = async text => { await wait(150); await p.send('Input.insertText', { text }); await p.key('Enter', 'Enter', 30).catch(() => {}); await p.evaluate("document.getElementById('typing').requestSubmit?.()").catch(() => {}); await wait(300); };
  await wait(400); await p.shot('menu-pause');
  await menuClick('Joueurs'); await menuClick('Bob'); await menuClick('Ajouter en ami');
  check(bob.last('friends')?.requests.length === 1, 'Demande d\'ami envoyée depuis le menu');
  bob.send('friend', { code: bob.last('friends').requests[0].code });
  check(await p.until('MINEAGO.net.friends.length === 1 && MINEAGO.net.friends[0].online', 2000), 'Ami accepté et affiché en ligne');
  await menuClick('Amis'); await wait(300); await p.shot('menu-amis');
  bob.send('join', { create: 'public', name: 'Chez Bob' }); await wait(200);
  await menuClick('Amis'); await menuClick('Rejoindre');
  check(await p.until("MINEAGO.net.room.name === 'Chez Bob' && MINEAGO.players.size === 1", 2500), 'Rejoindre un ami sur un autre serveur');
  await menuClick('Serveurs'); await wait(300); await p.shot('menu-serveurs');

  // Sécurité : un joueur normal est arrêté par les lasers
  const guard = i => `(() => { const d = MINEAGO.doors[${i}]; return !!d.check() && d.gate.rays.visible && !d.gate.collider.off; })()`;
  check(await p.evaluate(`${guard(7)} && ${guard(9)} && ${guard(1)} && ${guard(6)} && !(${guard(0)})`), 'Lasers actifs au staff et aux mines 2 à 7, mine 1 ouverte');
  await p.evaluate(place(-21, 0.78, -10)); await wait(300);
  check(await p.evaluate('MINEAGO.placeOf(MINEAGO.player.head) !== -3'), 'Un joueur téléporté dans la Staff Room est repoussé');
  await menuClick('Partie'); await menuClick('Entrer un code staff'); await type('CODE-DE-TEST');
  check(await p.until("MINEAGO.access.role === 'owner'", 2500), 'Code créateur : le serveur donne le rôle');
  check(await p.evaluate(`!(${guard(9)}) && ${guard(6)}`), 'Créateur niveau 1 : staff ouvert, mine 7 toujours interdite');
  await menuClick('Reprendre'); await p.until('!MINEAGO.state.paused && document.pointerLockElement', 3000);
  if (await p.evaluate('MINEAGO.state.paused')) { await wait(1300); await menuClick('Reprendre'); }
  check(await p.until('!MINEAGO.state.paused', 2000), 'Reprendre la partie');

  // Laser vu de près : la porte de la mine 7 s'ouvre pour un ami, pas pour nous
  {
    const a = await p.evaluate('MINEAGO.FRAMES[6].a'), [x, z, fy] = await local(6, 0, 1.2);
    await p.evaluate(`MINEAGO.doors[6].open = true`); await p.until('MINEAGO.doors[6].t === 1', 30000);
    await p.evaluate(place(x, fy + 0.8, z, a)); await wait(500); await p.shot('laser');
    await p.key('KeyW', 'z', 2500);
    const deep = await p.evaluate(`(() => { const f = MINEAGO.FRAMES[6], h = MINEAGO.player.head; return (h.x - f.x) * f.sin + (h.z - f.z) * f.cos; })()`);
    check(deep > -5.1, 'Impossible de traverser le laser de la mine 7');
    // On s'éloigne d'abord : une porte se rouvre toute seule si quelqu'un est dessous
    await p.evaluate(place(-39, 1, 60)); await wait(300); await p.evaluate(`MINEAGO.doors[6].open = false`);
    check(await p.until('MINEAGO.doors[6].t === 0', 4000), 'La porte de la mine 7 se referme');
  }

  // Staff Room
  await p.evaluate(place(-21 - 1.45, 0.78, -14.84)); await wait(300); await p.evaluate(`MINEAGO.player.yaw = Math.PI`); await p.key('KeyE', 'e', 60);
  check(await p.until(`MINEAGO.doors[7].t === 1`, 4000), "La Staff Room s'ouvre pour un créateur");
  await p.evaluate(place(-21, 0.78, -14.94, Math.PI)); await p.key('KeyW', 'z', 700);
  check(await p.until(`MINEAGO.placeOf(MINEAGO.player.head) === -3`, 1500), 'Entrer dans la Staff Room');
  // Toujours à minuit, le cas le plus sombre : le résultat ne dépend plus de l'heure du test
  await p.evaluate(`MINEAGO.send('admin', { a: 'hour', v: MINEAGO.clock.shift - MINEAGO.timeOfDay() })`);
  check(await p.until('MINEAGO.timeOfDay() < 0.05', 2000), 'Minuit pour la Staff Room');
  await wait(2500); await p.shot('staff-room');
  await p.evaluate(place(-17.5, 0.78, -5.84, Math.PI)); await wait(500);
  await press('createur', '+1 000 pièces'); await press('createur', 'Sceptre');
  check(await p.until(`MINEAGO.profile.coins >= 1000 && MINEAGO.stick.kind === 'owner'`, 2000), 'Outils et bâton du créateur');
  await press('createur', 'Nuit'); await wait(500);
  check(await p.evaluate('MINEAGO.timeOfDay() > 0.9'), "L'heure change pour tout le serveur");
  await p.shot('salle-createurs');
  await p.evaluate(place(0, 1.2, -3)); await wait(1500); await p.shot('nuit', true);
  for (const [name, hour] of [['aube', 0.27], ['midi', 0.5]]) { await p.evaluate(`MINEAGO.send('admin', { a: 'hour', v: MINEAGO.clock.shift + ${hour} - MINEAGO.timeOfDay() })`); await wait(1500); await p.shot(name); }
  await p.evaluate(`MINEAGO.send('admin', { a: 'level', v: 69 })`);
  check(await p.until('MINEAGO.profile.level === 70', 2000), 'Niveau 70 : toutes les mines ouvertes');

  // Les sept mines
  check(await p.until(`MINEAGO.caves.every(Boolean)`, 90000), 'Les sept mines sont creusées');
  await staffTests(p, bob, press, menuClick);
  await valley(p);
  const rideTest = async i => {
    await p.evaluate(`MINEAGO.board(MINEAGO.carts[${i}][0])`); await wait(300);
    const s0 = await p.evaluate(`MINEAGO.carts[${i}][0].s`);
    await p.key('KeyW', 'z', 3200);
    const s1 = await p.evaluate(`MINEAGO.carts[${i}][0].s`);
    check(s1 - s0 > 8, `Wagon conduit sur ${(s1 - s0).toFixed(0)} m`);
    await p.shot('wagon', true);
    await p.key('KeyE', 'e', 60);
    check(await p.until('!MINEAGO.ride.cart', 1500), 'Descendre du wagon');
  };
  for (let i = 0; i < 7; i++) {
    const a = await p.evaluate(`MINEAGO.FRAMES[${i}].a`), [bx, bz, fy] = await local(i, 1.2, -2), [dx, dz] = await local(i, 0, -1.5);
    await p.send('Page.bringToFront');
    { const [ex, ez] = await local(i, 0, 14); await p.evaluate(place(ex, fy + 1.6, ez, a, 0.14)); await wait(700); await p.shot('entree' + (i + 1)); }
    await p.evaluate(place(bx, fy + 0.8, bz, a)); await wait(300);
    await p.key('KeyE', 'e', 60);
    const open = await p.until(`MINEAGO.doors[${i}].t === 1`, 5000);
    await p.evaluate(place(dx, fy + 0.8, dz, a)); await p.key('KeyW', 'z', 2000);
    const entered = await p.until(`MINEAGO.placeOf(MINEAGO.player.head) === ${i}`, 1500);
    check(open && entered, `Mine ${i + 1} : la porte s'ouvre et on peut entrer`);
    if (!open || !entered) console.log('        ' + await p.evaluate(`(() => { const d = MINEAGO.doors[${i}], h = MINEAGO.player.head; return JSON.stringify({ ouverte: d.open, avance: d.t, attente: d.cooldown, refus: d.check(), lieu: MINEAGO.placeOf(h), tete: [h.x, h.y, h.z], pause: MINEAGO.state.paused, wagon: !!MINEAGO.ride.cart, focus: document.hasFocus() }); })()`));
    if (i === 0) {
      const [x, z] = await local(0, 1, -30);
      await p.evaluate(place(x, `(() => { let y = -9; while (y < 2 && MINEAGO.airAt(${x}, y, ${z}) < 0.7) y += 0.2; return y; })()`, z, a)); await wait(1500); await p.shot('mine1-sans-lampe', true);
      await p.key('KeyB', 'b', 80); check(await p.until(goal('lamp'), 3000), 'Lampe torche dans la mine');
    }
    // Vue de la plus grande salle, lampe allumée
    const [rx, ry, rz, face] = await p.evaluate(`(() => { const L = MINEAGO.layouts[${i}], r = L.rooms.reduce((m, r) => r.rx * r.rz > m.rx * m.rz ? r : m), f = MINEAGO.FRAMES[${i}], z = r.z + r.rz * 0.62, [x, w] = MINEAGO.toWorld(f, r.x, z); let y = f.y + r.y - 12; const g = MINEAGO; while (y < f.y + r.y + 14 && g.airAt(x, y, w) < 0.8) y += 0.3; return [x, y + 0.6, w, f.a]; })()`);
    await p.evaluate(place(rx, ry, rz, face, -0.08)); await wait(1500);
    const y = await p.evaluate(`MINEAGO.player.head.y`);
    check(y > ry - 6 && await p.evaluate(`MINEAGO.placeOf(MINEAGO.player.head) === ${i}`), `Mine ${i + 1} : le sol porte le joueur (${y.toFixed(1)} m), ${await p.evaluate(`MINEAGO.mines[${i}].length`)} cristaux`);
    await p.shot('mine' + (i + 1), true);
    if (i === 0) await rideTest(0);
    if (i === 5) {
      const [px, py, pz] = await p.evaluate("(() => { const q = MINEAGO.layouts[5].pools.reduce((m, q) => q.r > m.r ? q : m), f = MINEAGO.FRAMES[5], [x, z] = MINEAGO.toWorld(f, q.x - q.r * 0.2, q.z); return [x, q.y + f.y, z]; })()");
      await p.evaluate(place(px, py + 0.6, pz, a, 0)); await wait(3500);
      const w = await p.evaluate('({ y: MINEAGO.player.head.y, s: MINEAGO.player.swimming })');
      check(w.s && Math.abs(w.y - py - 0.2) < 0.25, `Flotter dans l'eau (yeux à ${(w.y - py).toFixed(2)} m de la surface)`);
      await p.shot('eau', true);
      await p.key('KeyC', 'c', 1500);
      check(await p.evaluate('MINEAGO.player.head.y') < w.y - 0.6, 'Plonger'); await p.shot('sous-eau', true);
    }
    if (i === 4) {
      const [px, py, pz] = await p.evaluate("(() => { const q = MINEAGO.layouts[4].pools.reduce((m, q) => q.r > m.r ? q : m), f = MINEAGO.FRAMES[4], [x, z] = MINEAGO.toWorld(f, q.x + q.r * 0.4, q.z); return [x, q.y + f.y, z]; })()");
      await p.evaluate(place(px, py + 1, pz, a, 0)); await wait(2500);
      check(await p.evaluate('(() => { const h = MINEAGO.player.head, f = MINEAGO.FRAMES[4]; return MINEAGO.airAt(h.x, h.y, h.z) > 0 && Math.hypot(h.x - f.x, h.z - f.z) < 16; })()'), "La lave renvoie à l'entrée de la mine");
    }
  }

  // Miner, ramasser, recycler
  await p.evaluate(`MINEAGO.send('admin', { a: 'level', v: -69 })`); await p.until('MINEAGO.profile.level === 1', 2000);
  await p.evaluate(`(() => { const M = MINEAGO; for (const n of M.mines[0]) { if (n.size !== 0) continue; for (let a = 0; a < 6.3; a += 0.4) { const x = n.pos.x + Math.cos(a) * 1.5, z = n.pos.z + Math.sin(a) * 1.5, y = n.pos.y + 0.9; if (M.airAt(x, y, z) > 0.5 && M.airAt(x, y - 0.5, z) > 0.2 && M.airAt(x, y - 1.6, z) < 0) { window.cible = n; M.player.head.set(x, y, z); M.player.vel.set(0, 0, 0); return; } } } })()`);
  await wait(700);
  for (let k = 0; k < 14 && !await p.evaluate(goal('mine')); k++) { await p.evaluate(aim('cible.pos')); await wait(120); await p.click(900, 400); await wait(480); }
  check(await p.evaluate(goal('mine')), 'Casser un cristal à la pioche (validé par le serveur)');
  await wait(600); await p.key('KeyW', 'z', 350);
  check(await p.until(goal('bag') + ' && MINEAGO.profile.bag.length > 0', 5000), 'Ramasser un éclat');
  await p.evaluate(place(-5.9, 0.78, 5.9, Math.PI / 2)); await wait(700);
  await press('recycleur', 'Recycler');
  check(await p.until(goal('recycle') + ' && MINEAGO.profile.rust > 0', 2000), 'Recycler contre de la rouille');
  console.log('INFO  ', await p.evaluate(`document.getElementById('info').textContent`));

  // Micro : deux vrais navigateurs
  {
    const { targetId } = await p.send('Target.createTarget', { url: gameUrl + '?compte=2', newWindow: true }), q = await openPage(targetId);
    await q.until(`${ready} && ${online}`, 40000);
    await q.evaluate(`MINEAGO.send('join', { code: '${await p.evaluate('MINEAGO.net.room.code')}' }); MINEAGO.state.playing = true`);
    await p.until('MINEAGO.players.size >= 1', 4000);
    for (const o of [p, q]) await o.evaluate("dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyM' }))");
    const linked = 'MINEAGO.voice.on && [...MINEAGO.voice.peers.values()].some(v => v.pc.connectionState === "connected" && v.panner)';
    check(await p.until(linked, 12000) && await q.until(linked, 5000), 'Voix de proximité : deux navigateurs reliés');
    await p.evaluate("dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyM' }))");
    q.errors.forEach(e => p.errors.push('(2e joueur) ' + e));
    await p.send('Target.closeTarget', { targetId });
  }
  // Reconnexion automatique
  bob.ws.close();
  await p.send('Page.bringToFront');
  const nameBefore = await p.evaluate('MINEAGO.net.name');
  await p.send('Page.navigate', { url: gameUrl }); await wait(500);
  check(await p.until(`${ready} && ${online} && MINEAGO.net.name === ${JSON.stringify(nameBefore)} && MINEAGO.access.role === 'owner'`, 40000), 'Le compte et le rôle sont retrouvés après rechargement');

  }
  // Les trois niveaux de graphismes, mêmes endroits
  if (!soloValley) for (const [level, name] of [[2, 'Ultra'], [1, 'Élevé'], [0, 'Casque']]) {
    await p.evaluate(`localStorage.setItem('mineago.settings', JSON.stringify({ ...JSON.parse(localStorage.getItem('mineago.settings') || '{}'), quality: ${level} }))`);
    await p.send('Page.navigate', { url: gameUrl }); await wait(500);
    check(await p.until(ready + ' && MINEAGO.caves.every(Boolean)', 40000) && await p.evaluate(`MINEAGO.Q.level === ${level}`), `Graphismes ${name} chargés`);
    const b = await p.evaluate("(() => { const b = document.getElementById('playPC').getBoundingClientRect(); return { x: b.x + 40, y: b.y + 20 }; })()");
    await p.until(online, 8000); await p.click(b.x, b.y); await wait(500);
    await p.evaluate("MINEAGO.access.role === 'owner' || MINEAGO.send('staff', { code: 'CODE-DE-TEST' })"); await p.until("MINEAGO.access.role === 'owner'", 3000); // un joueur normal serait ramené au départ
    await p.evaluate("MINEAGO.send('admin', { a: 'hour', v: MINEAGO.clock.shift + 0.45 - MINEAGO.timeOfDay() })");
    const fps = async label => { const r = await p.evaluate("new Promise(done => { let n = 0, worst = 0, before = Date.now(); const t = before, f = () => { const now = Date.now(); worst = Math.max(worst, now - before); before = now; n++; if (Date.now() - t > 2000) done({ worst, fps: Math.round(n * 1000 / (Date.now() - t)), calls: MINEAGO.renderer.info.render.calls, tri: MINEAGO.renderer.info.render.triangles, fx: MINEAGO.effects() }); else requestAnimationFrame(f); }; f(); })"); if (label === 'village' && process.argv.includes('--poids')) console.log(await p.evaluate(`(() => { const f = {}; let k = 0; const seen = new Set(); MINEAGO.scene.traverseVisible(o => { if (!o.isMesh && !o.isSprite && !o.isPoints) return; let r = o; while (r.parent && r.parent !== MINEAGO.scene) r = r.parent; const n = r.type + r.children.length + ' ' + o.geometry?.type + (o.geometry?.index?.count ?? o.geometry?.attributes.position.count ?? '') + ' ' + o.material.type.slice(4, 10) + (o.isInstancedMesh ? ' inst' : ''); f[n] = (f[n] || 0) + 1; k++; }); return k + ' ' + JSON.stringify(Object.entries(f).sort((a, b) => b[1] - a[1]).slice(0, 25)); })()`)); console.log(`INFO   ${name}, ${label} : ${r.fps} images/s (pire image : ${r.worst} ms), ${r.calls} appels, ${r.tri} triangles, effets ${r.fx}`); };
    await p.evaluate(ground(-26, 40, Math.PI * 0.9, 0.03)); await wait(1800); await fps('village'); await p.shot('niveau' + level + '-vallee');
    await p.evaluate(ground(-10, 270, 2.6, 0.05)); await wait(1800); await fps('confluence'); await p.shot('niveau' + level + '-confluence');
    const [x, z, y0] = await p.evaluate("(() => { const r = MINEAGO.layouts[0].rooms.reduce((m, r) => r.rx * r.rz > m.rx * m.rz ? r : m); return [...MINEAGO.toWorld(MINEAGO.FRAMES[0], r.x, r.z + r.rz * 0.62), r.y + MINEAGO.FRAMES[0].y - 12]; })()");
    await p.evaluate(`(() => { let y = ${y0}; while (y < 30 && MINEAGO.airAt(${x}, y, ${z}) < 0.8) y += 0.3; const q = MINEAGO.player; q.head.set(${x}, y + 0.6, ${z}); q.vel.set(0, 0, 0); q.yaw = MINEAGO.FRAMES[0].a; q.pitch = -0.08; q.lamp = true; })()`);
    await wait(1500); await fps('mine 1'); await p.shot('niveau' + level + '-mine', true);
  }
  await p.evaluate("localStorage.setItem('mineago.settings', JSON.stringify({ ...JSON.parse(localStorage.getItem('mineago.settings')), quality: -1 }))");

  if (soloLevels || soloValley) { check(p.errors.length === 0, 'Aucune erreur JavaScript'); [...new Set(p.errors)].slice(0, 5).forEach(e => console.log('   ', e)); throw 'partiel'; }
  // Quest 3 émulé
  await p.send('Page.addScriptToEvaluateOnNewDocument', { source: readFileSync('node_modules/iwer/build/iwer.min.js', 'utf8') +
    `;if (window.top === window) { window.casque = new IWER.XRDevice(IWER.metaQuest3); casque.installRuntime({ forceInstall: true }); casque.position.set(0, 1.6, 0); }` });
  await p.send('Page.navigate', { url: gameUrl });
  await wait(500);
  check(await p.until(`${ready} && !document.getElementById('playVR').disabled`, 40000), 'VR détectée');
  await p.evaluate(`document.getElementById('playVR').click()`);
  check(await p.until(`MINEAGO.state.inVR && MINEAGO.player.hands[0].tracked`, 8000), 'Session VR démarrée');
  console.log('INFO   graphismes en VR :', await p.evaluate('MINEAGO.Q.name'));
  const hands = (lx, ly, lz, rx, ry, rz) => `casque.controllers.left.position.set(${lx}, ${ly}, ${lz}); casque.controllers.right.position.set(${rx}, ${ry}, ${rz}); casque.controllers.left.quaternion.set(0,0,0,1); casque.controllers.right.quaternion.set(0,0,0,1);`;
  await p.evaluate(hands(-0.4, 1.5, 0.1, 0, 1.816, -0.25));
  await wait(1500);
  const heights = `({ y: MINEAGO.player.head.y, eye: MINEAGO.settings.eye, arm: MINEAGO.settings.arm })`;
  let h = await p.evaluate(heights);
  check(Math.abs(h.y - h.eye) < 0.08, `Hauteur des yeux : ${h.y.toFixed(2)} m pour ${h.eye} m demandés`);

  console.log('INFO  ', await p.evaluate(`(() => { const q = MINEAGO.panels.find(q => q.name === 'pause'), h = MINEAGO.player.hands[1], f = v => v.toArray().map(n => +n.toFixed(2)).join(' ');
    return 'menu VR visible ' + q.mesh.visible + ', position ' + f(q.mesh.position) + ', tête ' + f(MINEAGO.player.head) + ', main ' + f(h.pos) + ', rayon ' + f(h.ray) + ', bouton visé ' + q.hover; })()`));
  check(await p.until(`MINEAGO.caves.every(Boolean) && MINEAGO.panels.find(q => q.name === 'pause').mesh.visible`, 90000), "Le menu de taille s'ouvre tout seul (rayon sur le bouton)");
  // Calibration : on vise le bouton, gâchette, puis bras en T avec une envergure de 1,20 m
  // Oriente la manette droite vers le bouton d'estimation
  await p.evaluate(`(() => { const M = MINEAGO, t = ${button('pause', 'Estimer')}, h = M.player.hands[1]; const d = t.clone().sub(h.pos).normalize(); const q = M.player.headQ.clone().setFromUnitVectors(d.clone().set(0, 0, -1), d); casque.controllers.right.quaternion.set(q.x, q.y, q.z, q.w); })()`);
  await wait(500); await p.shot('vr-menu');
  await p.evaluate(`casque.controllers.right.updateButtonValue('trigger', 1)`);
  await wait(200);
  await p.evaluate(`casque.controllers.right.updateButtonValue('trigger', 0); ${hands(-0.6, 1.35, 0, 0.6, 1.35, 0)}`);
  check(await p.until(`MINEAGO.settings.calibrated`, 9000), 'Estimation automatique terminée');
  await wait(800);
  h = await p.evaluate(heights);
  check(h.arm > 1.15 && Math.abs(h.y - h.eye) < 0.08, `Après estimation : yeux ${h.y.toFixed(2)} m, bras ${Math.round(h.arm * 100)} %`);

  await p.evaluate(`casque.controllers.left.updateButtonValue('x-button', 1)`);
  await wait(200);
  await p.evaluate(`casque.controllers.left.updateButtonValue('x-button', 0)`);
  // Pousser le sol vers l'arrière doit faire avancer
  const before = await p.evaluate(`MINEAGO.player.head.z`);
  await p.evaluate(hands(-0.25, 1.3, -0.4, 0.25, 1.3, -0.4));
  await wait(300);
  for (let i = 0; i <= 16; i++) { await p.evaluate(hands(-0.25, 1.05, -0.4 + i * 0.04, 0.25, 1.05, -0.4 + i * 0.04)); await wait(25); }
  await p.evaluate(hands(-0.25, 1.4, 0.1, 0.25, 1.4, 0.1));
  await wait(500);
  const moved = before - await p.evaluate(`MINEAGO.player.head.z`);
  check(moved > 0.25, `Avancer en poussant avec les bras : ${moved.toFixed(2)} m`);

  // Wagon en VR : Grip pour monter, gâchette pour avancer, A pour descendre
  check(await p.until(online, 5000), 'VR : connecté au serveur');
  await p.evaluate("(() => { const c = MINEAGO.carts[0][0], [x, z] = MINEAGO.toWorld(MINEAGO.FRAMES[0], MINEAGO.layouts[0].rooms[0].x, MINEAGO.layouts[0].rooms[0].z); MINEAGO.player.head.set(x, MINEAGO.layouts[0].rooms[0].y + 1.8, z); MINEAGO.state.vrReady = false; })()");
  await wait(700);
  await p.evaluate('MINEAGO.board(MINEAGO.carts[0][0])'); await wait(200);
  const cart0 = await p.evaluate('MINEAGO.carts[0][0].s');
  await p.evaluate("casque.controllers.right.updateButtonValue('trigger', 1)"); await wait(2500);
  await p.evaluate("casque.controllers.right.updateButtonValue('trigger', 0)");
  check(await p.evaluate('MINEAGO.carts[0][0].s') > cart0 + 4, 'VR : conduire un wagon à la gâchette');
  await p.evaluate("casque.controllers.right.updateButtonValue('a-button', 1)"); await wait(250);
  await p.evaluate("casque.controllers.right.updateButtonValue('a-button', 0)");
  check(await p.until('!MINEAGO.ride.cart', 1500), 'VR : descendre avec A');
  await p.evaluate(ground(-39, 60, 0)); await p.evaluate('MINEAGO.state.vrReady = false'); await wait(1200);
  await p.evaluate("casque.controllers.left.updateButtonValue('thumbstick', 1)"); await wait(250);
  await p.evaluate("casque.controllers.left.updateButtonValue('thumbstick', 0)");
  check(await p.until('MINEAGO.ride.cart === MINEAGO.quad', 2000), 'VR : monter sur le quad (clic du stick gauche)');
  const vq = await p.evaluate('MINEAGO.player.head.toArray()');
  await p.evaluate("casque.controllers.right.updateButtonValue('trigger', 1)"); await wait(2500);
  await p.evaluate("casque.controllers.right.updateButtonValue('trigger', 0)");
  const vr = await p.evaluate('MINEAGO.player.head.toArray()'), ridden = Math.hypot(vr[0] - vq[0], vr[2] - vq[2]);
  check(ridden > 6, `VR : quad conduit sur ${ridden.toFixed(0)} m`); await p.shot('vr-quad');
  await p.evaluate("casque.controllers.right.updateButtonValue('a-button', 1)"); await wait(250);
  await p.evaluate("casque.controllers.right.updateButtonValue('a-button', 0)");
  check(await p.until('!MINEAGO.ride.cart', 1500), 'VR : descendre du quad');
  console.log('INFO   triangles par joueur affiché :', await p.evaluate("(() => { let n = 0; MINEAGO.avatarOf(0.6).root.traverseVisible(o => { if (o.isMesh) n += (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3; }); return Math.round(n); })()"));
  check(p.errors.length === 0, 'Aucune erreur JavaScript');
  [...new Set(p.errors)].slice(0, 5).forEach(e => console.log('   ', e));
} catch (e) { if (e !== 'partiel') {
  check(false, e.message); }
} finally {
  chrome.kill();
  await vite.close();
  process.exit(failed ? 1 : 0);
}
