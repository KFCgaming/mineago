// MINEAGO : progression et rôle. En ligne, le serveur décide de tout ; hors ligne, une sauvegarde solo séparée est utilisée.
import { RULES, newSave } from '../../../shared/economy.js';
import { newQuests, questEvent } from '../../../shared/quests.js';
import { isStaffRole } from '../../../shared/access.js';
import { net, on, send } from '../net/net.js';

function localSave() {
  const fresh = newSave();
  try {
    const saved = JSON.parse(localStorage.getItem('mineago.save') || 'null');
    if (saved) return { ...fresh, ...saved, look: { ...fresh.look, ...saved.look } };
  } catch (e) {}
  return fresh;
}
let profile = localSave();
const access = { role: 'player', pass: -1, get owner() { return this.role === 'owner'; }, get staff() { return isStaffRole(this.role); }, get level() { return profile.level; } };
const listeners = [];
const changed = () => listeners.forEach(fn => fn(profile));
function onProfile(fn) { listeners.push(fn); fn(profile); }
on('save', m => { profile = m.save; profile.quests ??= newQuests(); access.role = m.role; changed(); });
on('lost', () => { profile = localSave(); access.role = 'player'; access.pass = -1; changed(); });

// Achats et récompenses : la règle est essayée ici pour répondre tout de suite, puis appliquée par le serveur
function act(rule, ...args) {
  if (net.online) {
    const result = RULES[rule](structuredClone(profile), ...args);
    if (result.ok) send('act', { rule, id: args[0] });
    return result;
  }
  const result = RULES[rule](profile, ...args);
  if (result.ok) {
    try { localStorage.setItem('mineago.save', JSON.stringify(profile)); } catch (e) {}
    changed();
  }
  return result;
}

function keep() { try { localStorage.setItem('mineago.save', JSON.stringify(profile)); } catch (e) {} changed(); }
// Quêtes : même principe. npc : habitant à qui l'on parle
function quest(rule, message, ...args) {
  const r = RULES[rule](net.online ? structuredClone(profile) : profile, ...args);
  if (r.ok) { if (net.online) send('quest', message); else keep(); }
  return r;
}
const questTalk = (id, npc) => quest('questTalk', { q: id, n: npc }, id, npc, new Date().toDateString());
const questDrop = id => quest('questDrop', { q: id, drop: 1 }, id);
const questVisit = at => { if (questEvent(profile, { at })) keep(); };

export { questTalk, questDrop, questVisit, profile, access, onProfile, act };
