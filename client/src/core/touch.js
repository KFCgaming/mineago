// MINEAGO : détection du mobile et état du joystick virtuel. L'affichage est dans ui/touch.js.
const agent = navigator.userAgent, headset = /OculusBrowser|Quest/i.test(agent);
// Un iPad se présente comme un Mac, mais avec un écran tactile
const ipad = /Macintosh/.test(agent) && navigator.maxTouchPoints > 1;
const mobile = !headset && (ipad || (navigator.maxTouchPoints > 0 && matchMedia('(pointer: coarse)').matches));
const ios = ipad || /iPhone|iPad|iPod/.test(agent);
// on : commandes tactiles actives ; x, z : joystick de -1 à 1 ; run : joystick poussé à fond
const touch = { on: mobile, x: 0, z: 0, run: false };

// Les aides parlent du clavier et de la souris : sur mobile, on nomme les boutons à l'écran
const WORDS = [
  [/Z et S : avancer, freiner, reculer\. E : descendre/, 'Joystick : avancer, freiner, reculer'],
  [/Avancer et reculer avec Z et S\. E : descendre\./, 'Joystick : avancer et reculer.'],
  [/Z, S : rouler\. Q, D : tourner\. F ou E : descendre/, 'Joystick : rouler et tourner'],
  [/Quad : Z et S pour rouler, Q et D pour tourner, F pour descendre\./, 'Quad : le joystick fait rouler et tourner.'],
  [/ E à l'arrivée : descendre/, ' Bouton Descendre à l\'arrivée'],
  [/ E ou A : descendre\./, ' Appuie sur Descendre.'],
  [/ E : descendre/, ' Bouton Descendre'],
  [/Clic gauche : poser, clic droit : lancer/, 'Poser ou lancer'],
  [/Clic gauche : choisir/, 'Touche un bouton du panneau'],
  [/ T : ranger/, ''],
  [/Clic gauche : |^E : /, '']
];
const say = text => {
  if (!touch.on || !text) return text;
  for (const [from, to] of WORDS) text = text.replace(from, to);
  return text.charAt(0).toUpperCase() + text.slice(1);
};

export { touch, mobile, ios, say };
