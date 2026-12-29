// Crack 1 is the wall hit. The first three clicks still belong to the
// theme control. The fourth enters transit without cycling the theme again.
export function nextChargeState(charge) {
  const nextCharge = Math.min(3, charge + 1);
  return { nextCharge, nextCrack: nextCharge + 1 };
}

export function collapseStage(crack, charge) {
  return crack === 0 ? 0 : Math.min(4, charge + 1);
}

// Infinity owns its animation timeline. Observe only the public idle state,
// then hand back the precise pre-snap charge once, without replaying impact.
export function suspendForInfinity(infinity, saved, restore) {
  const restored = new MutationObserver(() => {
    if (infinity.dataset.stage !== '0' || infinity.dataset.mode !== 'idle') return;
    restored.disconnect();
    restore(saved);
  });
  restored.observe(infinity, { attributes: true, attributeFilter: ['data-stage', 'data-mode'] });
}
