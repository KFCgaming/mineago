// Diagnostic du menu VR : node outils/diagnostic.mjs
import { readFileSync, writeFileSync } from 'node:fs';
let s = readFileSync('outils/tester.mjs', 'utf8').replace(/\r\n/g, '\n');
// Garde uniquement la partie VR du test
const a = s.indexOf('  const start = Date.now();'), b = s.indexOf('  // Quest 3 émulé');
if (a < 0 || b < 0) throw new Error('Repères absents');
s = s.slice(0, a) + s.slice(b);
const mark = '  // Calibration : on vise le bouton';
if (!s.includes(mark)) throw new Error('Repère calibration absent');
s = s.replace(mark, () => `  for (let k = 0; k < 6; k++) {
    console.log('MESURE', await p.evaluate(\`(async () => { const M = MINEAGO, q = M.panels.find(q => q.name === 'vr'), f0 = M.renderer.info.render.frame, t0 = Date.now();
      await new Promise(r => setTimeout(r, 500));
      return JSON.stringify({ imagesParSeconde: Math.round((M.renderer.info.render.frame - f0) / (Date.now() - t0) * 1000), calibre: M.settings.calibrated, stocke: localStorage.getItem('mineago.settings'),
        visible: q.mesh.visible, position: q.mesh.position.toArray().map(v => +v.toFixed(2)), joue: M.state.playing, vr: M.state.inVR, pret: M.state.vrReady, boutons: q.buttons.length, vise: q.hover }); })()\`));
  }
` + mark);
writeFileSync('outils/diagnostic-tmp.mjs', s);
await import('./diagnostic-tmp.mjs');
