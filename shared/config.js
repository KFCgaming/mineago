// MINEAGO : Tous les réglages du gameplay sont ici.

const CONFIG = {
  gravity: 9.8,
  spawn: [0, 1.2, 7],
  // drop : distance entre la tête et le corps. En VR, elle suit la taille choisie par le joueur.
  body: { headRadius: 0.2, radius: 0.28, drop: 0.45, pcDrop: 0.45 },
  pc: { speed: 5, sprint: 7.5, jump: 5.3, accelGround: 12, accelAir: 3, reach: 3, throwSpeed: 9 },
  vr: {
    handRadius: 0.06,     // taille de contact de la main
    maxArm: 1.4,   // longueur maximale du bras
    unstick: 1.0,  // distance à laquelle une main bloquée se libère
    jumpMultiplier: 1.15, // puissance des poussées
    maxSpeed: 7,
    walk: 4.2,     // vitesse au joystick (mode assis ou sur place)
    minPush: 0.4,  // vitesse minimale pour déclencher un élan
    history: 8,    // nombre d'images utilisées pour lisser l'élan
    grabRadius: 0.17
  },
  lamp: { intensity: 42, distance: 46, angle: 0.6 },
  playerColor: 0x2f9fb5
};

export { CONFIG };
