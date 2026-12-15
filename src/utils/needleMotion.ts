/** Visual movement only. The detector, note labels and pitch history stay live. */
export function stepNeedle(current: number, target: number, elapsedMs: number): number {
  'worklet';
  const dt = Math.max(0, Math.min(32, elapsedMs));
  const delta = Math.max(-50, Math.min(50, target)) - current;
  const distance = Math.abs(delta);
  // Ignore sub-cent tremor. Still settle exactly at the centre.
  if (distance < 0.6 && target !== 0) return current;
  if (distance < 0.02) return target;
  const tau = 125 - 60 * Math.min(1, distance / 16);
  const step = Math.min(0.20 * dt, distance * (1 - Math.exp(-dt / tau)));
  return current + Math.sign(delta) * step;
}
