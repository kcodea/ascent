import type { Moment } from '../compile';
import { BEAT } from '../../drakkoBeat/beatTiming';

/** The Shout a DRAKKO makes go off again in this moment (R-DRAKKO-BEAT-01): who he is, and whose Shout it is. The engine marks
 *  it (`drakko` on the event); a repeat from anything else carries no mark. Pure. */
export function drakkoRepeatOf(m: Moment | undefined): { drakko: string; target: string } | null {
  const e = m?.primary;
  if (e?.type === 'shout' && e.drakko) return { drakko: e.drakko, target: e.target };
  return e?.type === 'sc' && e.drakko ? { drakko: e.drakko, target: e.source } : null;
}

/** His heart beats in the LAST part of the wait before the repeat shows, so it adds no time: this many real ms into a wait of
 *  `hold`, at this speed. A shorter wait is made just long enough. */
export function drakkoBeatLead(hold: number, speed: number): { at: number; hold: number } {
  const need = BEAT.payout / speed;
  return hold >= need ? { at: hold - need, hold } : { at: 0, hold: need };
}
