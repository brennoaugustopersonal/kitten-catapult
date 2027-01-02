const PULSES = {
  tick: 8,
  snap: 22,
  impact: 34,
  heavy: [24, 20, 42],
};

export function createHaptics() {
  let lastAt = -Infinity;
  let lastStrength = -1;
  return (kind: keyof typeof PULSES) => {
    const strength = kind === 'tick' ? 0 : kind === 'snap' ? 1 : kind === 'impact' ? 2 : 3;
    const now = performance.now();
    if (now - lastAt < 90 && strength <= lastStrength) return;
    if (typeof navigator.vibrate !== 'function' || navigator.userActivation?.hasBeenActive === false) return;
    navigator.vibrate(PULSES[kind]);
    lastAt = now;
    lastStrength = strength;
  };
}
