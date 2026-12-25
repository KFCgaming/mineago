// MINEAGO : estimation de la taille à partir de l'envergure (distance entre les manettes, bras en T).
const REFERENCE_SPAN = 1.5; // envergure entre manettes d'un adulte moyen, en mètres
const LIMITS = { eye: [0.45, 1.1], arm: [0.8, 1.6] };
const clamp = (v, [min, max]) => Math.min(max, Math.max(min, v));

function calibrate(span) {
  if (!(span > 0.7 && span < 2.3)) return null; // mesure impossible : bras pas tendus
  const arm = clamp(REFERENCE_SPAN / span, LIMITS.arm);
  const armLength = (span - 0.38) / 2 * arm;
  return {
    arm: Math.round(arm * 100) / 100,
    // Hauteur des yeux qui laisse les mains atteindre le sol sans se pencher
    eye: Math.round(clamp(0.25 + armLength * 0.62, LIMITS.eye) * 100) / 100,
    // Les manettes sont tenues environ 10 cm avant le bout de chaque main
    height: Math.round((span + 0.2) * 100) / 100
  };
}

export { calibrate, LIMITS, clamp };
