// MINEAGO : niveau de graphismes, choisi au chargement. 0 : casque autonome et mobile, 1 : élevé, 2 : ultra.
import { settings } from './settings.js';
import { mobile } from './touch.js';

const NAMES = ['Léger', 'Élevé', 'Ultra'];
const standalone = mobile || /OculusBrowser|Quest|Android|Mobile/i.test(navigator.userAgent);
const automatic = standalone ? 0 : 2;
const asked = settings.quality;
const level = asked >= 0 && asked <= 2 ? asked : automatic;
// pick(casque, élevé, ultra) choisit une valeur selon le niveau
const Q = { level, high: level > 0, ultra: level > 1, name: NAMES[level], pick: (...values) => values[level] };
const qualityText = () => settings.quality < 0 ? `Auto (${NAMES[automatic]})` : NAMES[settings.quality];

export { Q, qualityText };
