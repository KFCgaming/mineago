// MINEAGO : Objectifs du terrain d'entraînement.
import { tone } from '../audio/sounds.js';

function goal(name) {
  const li = document.querySelector(`[data-goal="${name}"]:not(.done)`);
  if (!li) return;
  li.classList.add('done');
  setTimeout(() => tone(660, 990, 0.18, 0.2), 90);
}

export { goal };
