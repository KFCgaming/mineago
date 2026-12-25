// MINEAGO : habille la vallée selon le thème choisi par les créateurs : classique, Noël ou Halloween. Changement en direct.
import { sun } from '../core/engine.js';
import { on } from '../net/net.js';
import { isTheme } from '../../../shared/themes.js';
import { season } from './materials.js';
import { seasonal } from './builder.js';
import { hideTheme } from './decor.js';

const theme = { name: '' };
const LOOK = { classique: [0, [1, 1, 1]], noel: [1, [0.62, 0.66, 0.6]], halloween: [0, [2.1, 0.92, 0.5]] };
function applyTheme(name) {
  if (!isTheme(name) || name === theme.name) return;
  theme.name = name;
  const [snow, tint] = LOOK[name];
  season.snow.value = snow;
  season.tint.value.setRGB(...tint);
  for (const s of seasonal) {
    const on = s.theme === 'snow' ? snow > 0 : s.theme === name;
    if (s.colliders) for (const c of s.colliders) c.off = !on;
    if (s.mesh) s.mesh.isGroup ? hideTheme(s.mesh, !on) : (s.mesh.visible = on);
  }
  sun.shadow.needsUpdate = true;
}
applyTheme('classique');
on('enter', m => applyTheme(m.theme || 'classique'));
on('theme', m => applyTheme(m.name));

export { theme, applyTheme };
