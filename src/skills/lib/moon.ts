/** The real moon's phase at a moment: 0 new, 0.5 full, back to 1. */
export function moonPhase(at: number): number {
  const SYNODIC = 29.530588853;
  const NEW_MOON = Date.UTC(2000, 0, 6, 18, 14); // a known new moon
  const days = (at - NEW_MOON) / 86_400_000;
  return (((days / SYNODIC) % 1) + 1) % 1;
}
