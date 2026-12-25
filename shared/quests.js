// MINEAGO : habitants et quêtes. Règles sans affichage : le serveur les applique en ligne, le navigateur seulement en solo.
import { MINES, FRAMES, toWorld } from './mines.js';
import { HOUSES, SHOPS, MILL, CHAPEL, BARN, SAWMILL, stops, heightAt } from './valley.js';
import { BAKERY, CAMP, CASCADE, front, placeById } from './places.js';

const MAX_ACTIVE = 6, TALK_RANGE = 6, VISIT_RANGE = 14;
const look = (color, hat = null, extra = null, arms = null) => ({ color, hat, extra, arms });
const stand = (id, name, p, a, wear, lines) => ({ id, name, x: p.x, y: p.y ?? heightAt(p.x, p.z), z: p.z, a, look: wear, lines });
const before = (o, d, side) => ({ ...front(o, d, side) });
const station = name => { const s = stops.find(s => s.name === name).platform; return { x: s.x + Math.sin(s.a) * 4.6, y: s.y + 0.6, z: s.z + Math.cos(s.a) * 4.6 }; };
const MINERS = ['Ferrand', 'Garance', 'Octave', 'Diane', 'Brasco', 'Émeline', 'Ambroise'];

// Chacun reste immobile devant sa porte ou son lieu, dos à la façade
const NPCS = [
  stand('rosalie', 'Rosalie, guide', { x: 3.7, z: 0.4 }, 0, look('mandarine', 'bonnet', 'echarpe'), ['La vallée est grande : ouvre la carte dans le menu pour t\'y repérer.', 'Le train fait le tour complet. Installe-toi et profite de la vue !']),
  stand('marcelline', 'Marcelline, boulangère', before(BAKERY, 4.2, -1.3), BAKERY.a, look('neige', 'hautdeforme', 'noeud'), ['Tout est cuit au feu de bois ce matin.', 'Mmh, tu sens cette odeur ? C\'est la deuxième fournée.']),
  stand('gaston', 'Papi Gaston', before(HOUSES[4], 3.6, -1.3), HOUSES[4].a, look('neige', 'bonnet', 'lunettes'), ['À mon âge, on regarde passer les trains.', 'De mon temps, on descendait à la mine sans lampe !']),
  stand('lila', 'Lila, campeuse', { x: CAMP.x - 3.2, z: CAMP.z - 3 }, 2.6, look('foret', null, 'cape', 'bandages'), ['Rien ne vaut une nuit sous les étoiles.', 'Le feu est chaud, reste un moment.']),
  stand('anatole', 'Anatole, chef de gare', station('Grande Prairie'), stops.find(s => s.name === 'Grande Prairie').platform.a, look('nuit', 'hautdeforme', 'noeud', 'bracelets'), ['Le prochain train ne va pas tarder.', 'Éloigne-toi de la voie, s\'il te plaît !']),
  stand('basile', 'Basile, meunier', before(MILL, 3.7, 1.5), MILL.a, look('neige', 'bonnet', null, 'moufles'), ['Bon vent aujourd\'hui : les ailes tournent bien.', 'La farine, il y en a jusque dans mes oreilles.']),
  stand('anselme', 'Frère Anselme', before(CHAPEL, 6.1, 1.4), CHAPEL.a, look('lavande', null, 'cape'), ['Écoute : d\'ici, on entend le fleuve.', 'La paix sur toi, mineur.']),
  stand('odile', 'Odile, fermière', before(BARN, 4.6, 2.4), BARN.a, look('rubis', 'bonnet', 'echarpe', 'moufles'), ['Attention aux bottes de foin, je viens de les ranger.', 'Les bêtes sont au chaud. Moi, un peu moins.']),
  stand('bastien', 'Bastien, scieur', before(SAWMILL, 4, -2), SAWMILL.a, look('mandarine', 'casque', null, 'bandages'), ['Garde tes doigts loin de la lame.', 'Un bon rondin, ça se choisit à l\'oreille.']),
  stand('hector', 'Hector, forgeron', before(SHOPS[0], 4, 3.8), SHOPS[0].a, look('nuit', 'cornes', null, 'gantelets'), ['Une pioche, ça s\'entretient !', 'Reviens quand tu auras de la rouille.']),
  stand('nour', 'Nour, marchande', before(SHOPS[3], 4, 3.8), SHOPS[3].a, look('or', 'couronne', 'echarpe', 'bracelets'), ['J\'ai de tout, sauf du temps.', 'La confluence ? Le plus bel endroit de la vallée.']),
  ...MINES.map((m, i) => { const [x, z] = toWorld(FRAMES[i], 5.2, 7.5); return stand('mineur' + i, `${MINERS[i]}, contremaître`, { x, z }, FRAMES[i].a + Math.PI, look(['turquoise', 'rubis', 'lavande', 'neige', 'mandarine', 'foret', 'or'][i], 'casque', null, 'bandages'), [`${m.title} : garde ta lampe allumée.`, 'Reste près des rails, et tu retrouveras la sortie.']); })
];
const npcById = id => NPCS.find(n => n.id === id);

/* Étapes : talk (parler à npc), mine (n cristaux de la mine), visit (aller dans un lieu).
   say : ce que dit l'habitant quand l'étape est faite ; item : objet porté pendant l'étape. Toute quête finit par un dialogue. */
const talk = (npc, label, say, item = null) => ({ t: 'talk', npc, label, say, item }), visit = place => ({ t: 'visit', place });
const QUESTS = [
  { id: 'baguette', giver: 'gaston', title: 'La baguette de Papi Gaston', daily: true, coins: 60, rust: 200,
    text: 'Dis, mon petit, mes genoux ne descendent plus la rue. Tu irais me chercher une baguette à la boulangerie ?', start: 'Merci ! La boulangerie est de l\'autre côté de la grand-route.',
    steps: [talk('marcelline', 'Une baguette pour Papi Gaston, s\'il te plaît', 'Pour Gaston ? Bien cuite, comme il l\'aime. Tiens, elle est encore chaude !'), talk('gaston', 'Voilà ta baguette', 'Ah, elle croustille ! Tu es un brave mineur. Tiens, c\'est pour toi.', 'Baguette')] },
  { id: 'farine', giver: 'marcelline', title: 'Plus de farine !', after: 'baguette', coins: 120, rust: 500,
    text: 'Catastrophe, mon dernier sac de farine est vide ! Basile, le meunier, habite sur la rive ouest. Tu peux lui en demander ?', start: 'Le moulin se voit de loin. Le train t\'en rapproche.',
    steps: [talk('basile', 'Marcelline a besoin de farine', 'Fraîchement moulue ! Porte-la à deux mains, elle pèse son poids.'), talk('marcelline', 'Voilà la farine', 'Tu sauves la fournée de demain ! Merci mille fois.', 'Sac de farine')] },
  { id: 'lettre', giver: 'anatole', title: 'Une lettre oubliée', coins: 90, rust: 300,
    text: 'Un voyageur a laissé cette lettre dans le train. Elle est adressée à Frère Anselme, à la chapelle. Tu la lui portes ?', start: 'Ne la plie pas !',
    steps: [talk('anselme', 'J\'ai une lettre pour toi', 'De ma sœur ! Je n\'avais plus de nouvelles. Dis merci à Anatole pour moi.', 'Lettre'), talk('anatole', 'Anselme te remercie', 'Une lettre remise à temps, comme mes trains !')] },
  { id: 'cloche', giver: 'anselme', title: 'La cloche muette', after: 'lettre', coins: 150, rust: 800,
    text: 'La cloche ne sonne plus : son battant est fendu. Hector, au Comptoir du Nord, saurait en forger un neuf.', start: 'Va, et sois prudent en chemin.',
    steps: [talk('hector', 'Il faut un battant de cloche', 'Un battant ? Donne-moi une minute... Voilà, du solide !'), talk('anselme', 'Voici le battant neuf', 'Ding ! Toute la vallée va l\'entendre. Merci, mon ami.', 'Battant de cloche')] },
  { id: 'planches', giver: 'odile', title: 'Le toit de la grange', coins: 130, rust: 700,
    text: 'Il pleut dans ma grange ! Bastien, à la scierie, m\'a promis des planches. Tu irais les prendre ?', start: 'La scierie est sur l\'autre rive, au sud-ouest.',
    steps: [talk('bastien', 'Je viens pour les planches d\'Odile', 'Elles sont prêtes, bien sèches. Attention à la tête !'), talk('odile', 'Tes planches sont là', 'Parfait ! Les bêtes dormiront au sec cette nuit.', 'Planches')] },
  { id: 'casse-croute', giver: 'bastien', title: 'Une faim de scieur', after: 'planches', coins: 110, rust: 500,
    text: 'J\'ai le ventre vide et la scie ne peut pas s\'arrêter. Nour vend de bons casse-croûtes au Comptoir de la Confluence.', start: 'Dis-lui que c\'est pour moi, elle connaît mon appétit.',
    steps: [talk('nour', 'Un casse-croûte pour Bastien', 'Pour Bastien ? Je double la portion !'), talk('bastien', 'Bon appétit !', 'Mmmh ! Me voilà reparti pour dix rondins.', 'Casse-croûte')] },
  { id: 'randonnee', giver: 'lila', title: 'La grande randonnée', coins: 200, rust: 1000,
    text: 'Tu veux voir le plus beau de la vallée ? Va à la Tour du Village, puis à la Tour de l\'Ouest, puis au pied de la Grande Cascade. Et raconte-moi !', start: 'Prends ton temps, et ouvre bien les yeux.',
    steps: [visit('tour0'), visit('tour1'), visit('cascade'), talk('lila', 'J\'ai tout vu !', 'Alors, cette cascade ? Tu fais partie des vrais explorateurs maintenant.')] },
  { id: 'visite', giver: 'rosalie', title: 'Bienvenue dans la vallée', coins: 80, rust: 200,
    text: 'Tu es nouveau ? Fais un petit tour : le campement, la boulangerie, puis l\'entrée de la Mine 1. Reviens me voir après !', start: 'Le campement est derrière le chalet.',
    steps: [visit('campement'), visit('boulangerie'), visit('mine0'), talk('rosalie', 'J\'ai fait le tour', 'Te voilà chez toi ! Papi Gaston cherche souvent un coup de main.')] },
  ...MINES.map((m, i) => ({ id: 'filon' + i, giver: 'mineur' + i, title: `Les filons de la ${m.name}`, daily: true, level: m.levels[0], coins: 40 + i * 10, rust: m.values[0] * 12,
    text: `J'ai une commande à livrer ce soir. Ramasse 8 cristaux dans la ${m.name} et je te paie une prime, en plus de ce que donne le recycleur.`, start: 'Vise les petits cristaux pour aller plus vite.',
    steps: [{ t: 'mine', mine: i, n: 8 }, talk('mineur' + i, 'Les 8 cristaux sont ramassés', 'Beau travail ! Voilà ta prime. Garde les cristaux, le recycleur les attend.')] }))
];
const questById = id => QUESTS.find(q => q.id === id);

const newQuests = () => ({ active: {}, done: {} });
const quests = s => s.quests ??= newQuests();
const current = (s, id) => { const a = quests(s).active[id], q = questById(id); return a && q ? q.steps[a.k] : null; };
const open = (s, q, day) => { const { active, done } = quests(s); return !active[q.id] && s.level >= (q.level || 1) && (!q.after || !!done[q.after]) && (!done[q.id] || (q.daily && done[q.id] !== day)); };
// Ce que l'habitant propose à ce joueur : { text, choices: [{ label, q }] }
function dialogue(s, npc, day) {
  const n = npcById(npc), ready = QUESTS.filter(q => { const st = current(s, q.id); return st?.t === 'talk' && st.npc === npc; }), fresh = QUESTS.filter(q => q.giver === npc && open(s, q, day));
  if (ready.length) return { text: 'Alors, quoi de neuf ?', choices: ready.map(q => ({ label: current(s, q.id).label, q: q.id })) };
  if (fresh.length) return { text: fresh[0].text, title: fresh[0].title, reward: fresh[0], choices: [{ label: 'D\'accord, je m\'en occupe', q: fresh[0].id }] };
  const waiting = QUESTS.find(q => q.giver === npc && quests(s).active[q.id]);
  if (waiting) return { text: `Tu en es où ? ${objective(s, waiting.id)}.`, choices: [] };
  const later = QUESTS.find(q => q.giver === npc && s.level < (q.level || 1));
  if (later) return { text: `Reviens au niveau ${later.level} : j'aurai du travail pour toi.`, choices: [] };
  return { text: n.lines[Math.floor(Math.random() * n.lines.length)], choices: [] };
}
// Marque au-dessus de l'habitant : '?' il attend le joueur, '!' il propose une quête
function mark(s, npc, day) {
  if (QUESTS.some(q => { const st = current(s, q.id); return st?.t === 'talk' && st.npc === npc; })) return '?';
  return QUESTS.some(q => q.giver === npc && open(s, q, day)) ? '!' : '';
}
function objective(s, id) {
  const st = current(s, id), a = quests(s).active[id];
  if (!st) return '';
  return st.t === 'talk' ? `Parle à ${npcById(st.npc).name}` : st.t === 'mine' ? `Ramasse des cristaux dans la ${MINES[st.mine].name} : ${a.n} / ${st.n}` : `Va ici : ${placeById(st.place).name}`;
}
// Point à atteindre pour l'étape en cours
function goalOf(s, id) {
  const st = current(s, id);
  return !st ? null : st.t === 'talk' ? npcById(st.npc) : placeById(st.t === 'mine' ? 'mine' + st.mine : st.place);
}
function advance(s, q, day) {
  const a = quests(s).active[q.id];
  a.k++; a.n = 0;
  if (a.k < q.steps.length) return '';
  delete quests(s).active[q.id];
  quests(s).done[q.id] = day;
  s.rust += q.rust; s.coins += q.coins;
  return `Quête terminée : +${q.rust} rouilles et +${q.coins} pièces`;
}
// Accepter une quête ou valider une étape de dialogue auprès d'un habitant
function questTalk(s, id, npc, day) {
  const q = questById(id), step = q && current(s, id);
  if (!q) return { ok: false, message: 'Quête inconnue.' };
  if (step) {
    if (step.t !== 'talk' || step.npc !== npc) return { ok: false, message: objective(s, id) };
    return { ok: true, say: step.say, message: advance(s, q, day) || `Nouvel objectif : ${objective(s, id)}` };
  }
  if (q.giver !== npc || !open(s, q, day)) return { ok: false, message: 'Cette quête n\'est pas disponible.' };
  if (Object.keys(quests(s).active).length >= MAX_ACTIVE) return { ok: false, message: 'Termine d\'abord une de tes quêtes.' };
  quests(s).active[id] = { k: 0, n: 0 };
  return { ok: true, say: q.start, message: `Nouvelle quête : ${q.title}` };
}
function questDrop(s, id) {
  if (!Object.hasOwn(quests(s).active, id)) return { ok: false, message: 'Cette quête n\'est pas en cours.' };
  delete quests(s).active[id];
  return { ok: true, message: 'Quête abandonnée. Tu pourras la reprendre.' };
}
// Cristal ramassé (mine) ou position du joueur ([x, y, z]) : vrai si une quête a avancé
function questEvent(s, { mine = -1, at = null }) {
  let changed = false;
  for (const id of Object.keys(quests(s).active)) {
    const st = current(s, id), a = quests(s).active[id];
    if (st?.t === 'mine' && st.mine === mine) { changed = true; if (++a.n >= st.n) advance(s, questById(id)); }
    else if (at && st?.t === 'visit') { const p = placeById(st.place); if (Math.hypot(p.x - at[0], p.z - at[2]) < VISIT_RANGE && Math.abs(p.y - at[1]) < 9) { changed = true; advance(s, questById(id)); } }
  }
  return changed;
}

export { NPCS, QUESTS, TALK_RANGE, CASCADE, npcById, questById, newQuests, quests, current, dialogue, mark, objective, goalOf, questTalk, questDrop, questEvent };
