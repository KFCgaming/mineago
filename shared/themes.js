// MINEAGO : thèmes de la vallée. Le serveur décide, le menu affiche ce qui est possible.
const THEMES = { classique: { label: 'Classique' }, noel: { label: 'Noël', month: 11, when: 'en décembre' }, halloween: { label: 'Halloween', month: 9, when: 'en octobre' } };
const isTheme = name => typeof name === 'string' && Object.hasOwn(THEMES, name);
// Noël ne s'active qu'en décembre, Halloween qu'en octobre
const themeAllowed = (name, date = new Date()) => isTheme(name) && (THEMES[name].month === undefined || THEMES[name].month === date.getMonth());
export { THEMES, isTheme, themeAllowed };
