// MINEAGO : Vibrations des manettes.

function pulse(h, strength, ms) {
  try { h.pad?.hapticActuators?.[0]?.pulse?.(strength, ms); } catch (e) {}
}

export { pulse };
