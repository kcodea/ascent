import type { Moment } from '../choreo/compile';
import { DRAW } from './drawTiming';

/** The End of Turn a CHRONOS repeats in this fight moment (R-CHRONOS-DRAW-01): an End of Turn fired mid-fight (Roomworks) whose
 *  repeat he added. The engine marks it (`chronos` on the `shout` event); a repeat from anything else carries no mark. Pure. */
export function chronosRepeatOf(m: Moment | undefined): { chronos: string; target: string } | null {
  const e = m?.primary;
  return e?.type === 'shout' && e.eot && e.chronos ? { chronos: e.chronos, target: e.target } : null;
}

/** His lead-in plays in the LAST part of the wait before the repeat shows, so it adds no time: it starts this many real ms into
 *  a wait of `hold` at this speed, and is `lead` ms long on the effect's clock (450, shorter when the wait is). */
export function chronosLeadIn(hold: number, speed: number): { at: number; lead: number } {
  const lead = Math.min(-DRAW.in, Math.max(0, hold * speed));
  return { at: Math.max(0, hold - lead / speed), lead };
}
