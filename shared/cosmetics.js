// MINEAGO : catalogue de la boutique. Prix en pièces.
const RARITY = { commun: '#9fb2c8', rare: '#4da3ff', épique: '#c06bff', légendaire: '#ffb52e' };
const SLOTS = { color: 'Couleurs', hat: 'Chapeaux', arms: 'Bras', extra: 'Accessoires' };
const c = (slot, id, name, price, rarity, color) => ({ slot, id, name, price, rarity, color });
const COSMETICS = [
  c('color', 'turquoise', 'Turquoise', 0, 'commun', 0x2f9fb5), c('color', 'rubis', 'Rubis', 100, 'commun', 0xc23a34),
  c('color', 'foret', 'Forêt', 100, 'commun', 0x3f8f4f), c('color', 'lavande', 'Lavande', 150, 'commun', 0x8a6bd1),
  c('color', 'mandarine', 'Mandarine', 150, 'commun', 0xe07a28), c('color', 'nuit', 'Nuit noire', 300, 'rare', 0x2a2d38),
  c('color', 'neige', 'Neige', 350, 'rare', 0xdfe8f2), c('color', 'or', 'Or pur', 1500, 'légendaire', 0xffb11c),
  c('hat', 'casque', 'Casque de mineur', 0, 'commun'), c('hat', 'bonnet', 'Bonnet à pompon', 150, 'commun'),
  c('hat', 'noel', 'Bonnet de Noël', 250, 'rare'), c('hat', 'hautdeforme', 'Haut-de-forme', 300, 'rare'),
  c('hat', 'renne', 'Bois de renne', 350, 'rare'), c('hat', 'cornes', 'Cornes de cristal', 800, 'épique'),
  c('hat', 'halo', 'Halo', 900, 'épique'), c('hat', 'couronne', 'Couronne', 1400, 'légendaire'),
  c('arms', 'moufles', 'Moufles', 120, 'commun'), c('arms', 'bandages', 'Bandages', 100, 'commun'),
  c('arms', 'bracelets', "Bracelets d'or", 400, 'rare'), c('arms', 'gantelets', "Gantelets d'acier", 700, 'épique'),
  c('arms', 'cristaux', 'Bras de cristal', 1500, 'légendaire'),
  c('extra', 'noeud', 'Noeud papillon', 100, 'commun'), c('extra', 'echarpe', 'Écharpe', 120, 'commun'),
  c('extra', 'lunettes', 'Lunettes de soleil', 250, 'rare'), c('extra', 'cape', 'Cape', 750, 'épique'),
  c('extra', 'ailes', 'Ailes de cristal', 1600, 'légendaire')
];
const findCosmetic = id => COSMETICS.find(x => x.id === id);

export { RARITY, SLOTS, COSMETICS, findCosmetic };
