// Test automatique : lance MINEAGO dans un Chrome invisible, sur PC puis avec un Quest 3 émulé.
// Utilisation : npm test (captures dans outils/captures)
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, writeFileSync, mkdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'vite';

const chromePath = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  join(process.env.LOCALAPPDATA || '', 'Google/Chrome/Application/chrome.exe'),
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
].find(p => p && existsSync(p));
if (!chromePath) { console.error('Chrome ou Edge introuvable.'); process.exit(1); }

const wait = ms => new Promise(r => setTimeout(r, ms));
const vite = await createServer({ server: { port: 5199, open: false }, logLevel: 'error' });
await vite.listen();
const gameUrl = vite.resolvedUrls.local[0], port = 9333;
const chrome = spawn(chromePath, ['--headless=new', `--remote-debugging-port=${port}`, '--no-first-run',
  '--enable-unsafe-swiftshader', '--window-size=1280,720', '--disable-extensions', '--no-default-browser-check',
  '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows',
  `--user-data-dir=${mkdtempSync(join(tmpdir(), 'mineago-test-'))}`, 'about:blank'], { stdio: 'ignore' });

let failed = false;
const check = (ok, label) => { console.log(`${ok ? 'OK    ' : 'ECHEC '} ${label}`); if (!ok) failed = true; };

async function openPage() {
  let page;
  for (let i = 0; i < 60 && !page; i++) {
    try { page = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t => t.type === 'page'); } catch {}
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
  const shot = async name => {
    const { data } = await send('Page.captureScreenshot', { format: 'png' });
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
      return { mean: Math.round(sum / 1152), black: Math.round(black / 11.52), white: Math.round(white / 11.52), rgb: rgb.map(Math.round), map, calls: r.calls, triangles: r.triangles };
    })()`);
    check(s.mean > 14 && s.mean < 225 && s.black < 70 && s.white < 45, `Image « ${name} » : luminosité ${s.mean}, noir ${s.black} %, blanc ${s.white} %, couleur ${s.rgb}, ${s.calls} appels, ${s.triangles} triangles`);
    if (process.argv.includes('--apercu')) console.log(s.map);
  };
  return { send, evaluate, until, key, click, shot, errors };
}
const goal = name => `document.querySelector('[data-goal=${name}]').classList.contains('done')`;
const place = (x, y, z, yaw = 0, pitch = 0) => `(() => { const p = MINEAGO.player; p.head.set(${x}, ${y}, ${z}); p.vel.set(0, 0, 0); p.yaw = ${yaw}; p.pitch = ${pitch}; })()`;
// Tourne le regard du joueur vers un point
const aim = target => `(() => { const p = MINEAGO.player, t = ${target}, x = t.x - p.head.x, y = t.y - p.head.y, z = t.z - p.head.z; p.yaw = Math.atan2(-x, -z); p.pitch = Math.atan2(y, Math.hypot(x, z)); })()`;
const button = (panel, label) => `(() => { const q = MINEAGO.panels.find(q => q.name === '${panel}'), b = q.buttons.find(b => b.label.startsWith('${label}')); return q.mesh.localToWorld(q.mesh.position.clone().set(((b.x + b.w / 2) / q.canvas.width - 0.5) * q.w, (0.5 - (b.y + b.h / 2) / q.canvas.height) * q.h, 0)); })()`;
const ready = `window.MINEAGO_READY && !document.getElementById('playPC').disabled`;

try {
  const p = await openPage();
  // Quest 3 émulé
  await p.send('Page.addScriptToEvaluateOnNewDocument', { source: readFileSync('node_modules/iwer/build/iwer.min.js', 'utf8') +
    `;if (window.top === window) { window.casque = new IWER.XRDevice(IWER.metaQuest3); casque.installRuntime({ forceInstall: true }); casque.position.set(0, 1.6, 0); }` });
  await p.send('Page.navigate', { url: gameUrl });
  await wait(500);
  check(await p.until(`${ready} && !document.getElementById('playVR').disabled`, 40000), 'VR détectée');
  await p.evaluate(`document.getElementById('playVR').click()`);
  check(await p.until(`MINEAGO.state.inVR && MINEAGO.player.hands[0].tracked`, 8000), 'Session VR démarrée');
  const hands = (lx, ly, lz, rx, ry, rz) => `casque.controllers.left.position.set(${lx}, ${ly}, ${lz}); casque.controllers.right.position.set(${rx}, ${ry}, ${rz}); casque.controllers.left.quaternion.set(0,0,0,1); casque.controllers.right.quaternion.set(0,0,0,1);`;
  await p.evaluate(hands(-0.4, 1.5, 0.1, 0, 1.816, -0.25));
  await wait(1500);
  const heights = `({ y: MINEAGO.player.head.y, eye: MINEAGO.settings.eye, arm: MINEAGO.settings.arm })`;
  let h = await p.evaluate(heights);
  check(Math.abs(h.y - h.eye) < 0.08, `Hauteur des yeux : ${h.y.toFixed(2)} m pour ${h.eye} m demandés`);

  console.log('INFO  ', await p.evaluate(`(() => { const q = MINEAGO.panels.find(q => q.name === 'vr'), h = MINEAGO.player.hands[1], f = v => v.toArray().map(n => +n.toFixed(2)).join(' ');
    return 'menu VR visible ' + q.mesh.visible + ', position ' + f(q.mesh.position) + ', tête ' + f(MINEAGO.player.head) + ', main ' + f(h.pos) + ', rayon ' + f(h.ray) + ', bouton visé ' + q.hover; })()`));
  for (let k = 0; k < 6; k++) {
    console.log('MESURE', await p.evaluate(`(async () => { const M = MINEAGO, q = M.panels.find(q => q.name === 'vr'), f0 = M.renderer.info.render.frame, t0 = Date.now();
      await new Promise(r => setTimeout(r, 500));
      return JSON.stringify({ imagesParSeconde: Math.round((M.renderer.info.render.frame - f0) / (Date.now() - t0) * 1000), calibre: M.settings.calibrated, stocke: localStorage.getItem('mineago.settings'),
        visible: q.mesh.visible, position: q.mesh.position.toArray().map(v => +v.toFixed(2)), joue: M.state.playing, vr: M.state.inVR, pret: M.state.vrReady, boutons: q.buttons.length, vise: q.hover }); })()`));
  }
  // Calibration : on vise le bouton, gâchette, puis bras en T avec une envergure de 1,20 m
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

  check(p.errors.length === 0, 'Aucune erreur JavaScript');
  [...new Set(p.errors)].slice(0, 5).forEach(e => console.log('   ', e));
} catch (e) {
  check(false, e.message);
} finally {
  chrome.kill();
  await vite.close();
  process.exit(failed ? 1 : 0);
}
