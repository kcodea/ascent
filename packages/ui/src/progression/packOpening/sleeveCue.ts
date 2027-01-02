/**
 * WHAT COMES NEXT (R-PROG-PACK-50, owner 2027-01-01, "Show me what comes next"): once the strip is torn off, a wrapper left
 * alone dips a little and an arrow points down, until the player takes hold of it. Pure, so the scene only draws it.
 */
export const SLEEVE_CUE = { waitMs: 1000, dipPx: 10, loopMs: 1400 } as const;

/** The cue `idleMs` after the wrapper was last touched, into `out`: the dip and the arrow's strength, each 0..1. */
export function sleeveCueInto(out: { dip: number; arrow: number }, idleMs: number): { dip: number; arrow: number } {
  const t = idleMs - SLEEVE_CUE.waitMs;
  if (t <= 0) { out.dip = 0; out.arrow = 0; return out; }
  const p = (t % SLEEVE_CUE.loopMs) / SLEEVE_CUE.loopMs;
  out.dip = Math.sin(Math.min(1, p * 1.6) * Math.PI);
  out.arrow = Math.sin(Math.min(1, p * 1.2) * Math.PI);
  return out;
}
