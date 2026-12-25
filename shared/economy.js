// MINEAGO : règles de l'économie. Sans affichage, pour être reprises telles quelles par le futur serveur.
import { MINES } from './mines.js';
import { findCosmetic } from './cosmetics.js';
import { newQuests, questTalk, questDrop, questEvent } from './quests.js';

const MAX_LEVEL = 70;
const CRYSTAL_HP = [3, 5, 8]; // petit, moyen, gros
const PICKS = [
  { name: 'Pioche en bois', level: 1, price: 0, power: 1 },
  { name: 'Pioche en métal', level: 10, price: 25000, power: 1.5 },
  { name: "Pioche d'obsidienne", level: 20, price: 50000, power: 2 },
  { name: 'Pioche de verre', level: 30, price: 80000, power: 2.7 },
  { name: 'Pioche de diamant', level: 40, price: 120000, power: 4 },
  { name: "Pioche d'or", level: 50, price: 170000, power: 5 },
  { name: 'Pioche multicolore', level: 60, price: 250000, power: Infinity }
];
const BAGS = [{ name: 'Sac jaune et vert', capacity: 30, price: 0 }, { name: 'Sac noir et blanc', capacity: 90, price: 15000 }];
const levelPrice = level => Math.round(30000 * 1.03 ** (level - 1) / 100) * 100;
const hitsNeeded = (size, pick) => Math.max(1, Math.ceil(CRYSTAL_HP[size] / PICKS[pick].power));

const newSave = () => ({ level: 1, rust: 0, coins: 500, bag: [], bagType: 0, pick: 0, owned: ['turquoise', 'casque'], look: { color: 'turquoise', hat: 'casque', arms: null, extra: null }, bonusDay: '', quests: newQuests() });
const yes = message => ({ ok: true, message }), no = message => ({ ok: false, message });
const bagValue = s => s.bag.reduce((sum, [mine, size]) => sum + MINES[mine].values[size], 0);

const RULES = {
  collect(s, mine, size) {
    if (s.bag.length >= BAGS[s.bagType].capacity) return no('Ton sac est plein : va au recycleur le plus proche (chalet ou comptoir).');
    s.bag.push([mine, size]);
    questEvent(s, { mine });
    return yes('');
  },
  recycle(s) {
    if (!s.bag.length) return no('Ton sac est vide.');
    const value = bagValue(s), coins = Math.ceil(s.bag.length / 2);
    s.rust += value; s.coins += coins; s.bag = [];
    return yes(`+${value} rouilles et +${coins} pièces`);
  },
  buyLevel(s) {
    const price = levelPrice(s.level);
    if (s.level >= MAX_LEVEL) return no('Niveau maximum atteint.');
    if (s.rust < price) return no(`Il te manque ${price - s.rust} rouilles.`);
    s.rust -= price; s.level++;
    return yes(`Niveau ${s.level} !`);
  },
  buyPick(s) {
    const next = PICKS[s.pick + 1];
    if (!next) return no('Tu as déjà la meilleure pioche.');
    if (s.level < next.level) return no(`Niveau ${next.level} nécessaire.`);
    if (s.rust < next.price) return no(`Il te manque ${next.price - s.rust} rouilles.`);
    s.rust -= next.price; s.pick++;
    return yes(`${next.name} obtenue !`);
  },
  buyBag(s) {
    const next = BAGS[s.bagType + 1];
    if (!next) return no('Tu as déjà le plus grand sac.');
    if (s.rust < next.price) return no(`Il te manque ${next.price - s.rust} rouilles.`);
    s.rust -= next.price; s.bagType++;
    return yes(`${next.name} obtenu !`);
  },
  buyCosmetic(s, id) {
    const item = findCosmetic(id);
    if (!item || s.owned.includes(id)) return no('Déjà acheté.');
    if (s.coins < item.price) return no(`Il te manque ${item.price - s.coins} pièces.`);
    s.coins -= item.price; s.owned.push(id); s.look[item.slot] = id;
    return yes(`${item.name} acheté !`);
  },
  equip(s, id) {
    const item = findCosmetic(id);
    if (!item || !s.owned.includes(id)) return no('Tu ne possèdes pas cet objet.');
    const remove = s.look[item.slot] === id;
    if (remove && item.slot === 'color') return no('Choisis une autre couleur pour la remplacer.');
    s.look[item.slot] = remove ? null : id;
    return yes(remove ? 'Retiré' : 'Équipé');
  },
  questTalk, questDrop,
  dailyBonus(s, day) {
    if (s.bonusDay === day) return no('Bonus déjà pris, reviens demain.');
    s.bonusDay = day; s.coins += 100;
    return yes('+100 pièces !');
  }
};

export { MAX_LEVEL, CRYSTAL_HP, PICKS, BAGS, RULES, levelPrice, hitsNeeded, newSave, bagValue };
