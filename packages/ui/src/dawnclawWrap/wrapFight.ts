/**
 * DAWNCLAW'S WRAPPED IN SOUND in a fight (R-DAWNCLAW-WRAP-01): the beat clock around each call. Pure: the replay asks it, beat by
 * beat, how long to wait before a call's moment (both Shouts landing) and when within that wait the call itself starts.
 *
 *   its death                -> the call : the purple Echo skull to its burst (pulled home first when it died swinging), then
 *                                          the call, and the Shouts land `WRAP.hit` after it
 *   a Sylus's ring           -> the call : the ring closes (the usual wait), then the call
 *   the first call           -> the second (Gilded): `WRAP.again` after the first started
 *   anything else            -> the call : the usual wait, then the call (a living Dawnclaw lights up and calls)
 */
import type { CombatEvent } from '@game/core';
import type { Moment } from '../choreo/compile';
import { dawnclawCallOf, type DawnclawCall } from '../choreo/dawnclawCalls';
import { ECHO_BURST_MS } from '../grimSkull/skullTiming';
import { WRAP } from './wrapTiming';

type Span = Pick<Moment, 'start' | 'end'>;
/** A body that died swinging is pulled home first, and its purple skull goes up there. */
const PULL_HOME_MS = 340;

/** Where the body stands just before `at`: the last of its deaths, returns and summons. */
function lastLife(events: readonly CombatEvent[], uid: string, at: number): { death?: number } {
  for (let i = Math.min(at, events.length) - 1; i >= 0; i--) {
    const e = events[i]!;
    if (e.type === 'death' && e.target === uid) return { death: i };
    if ((e.type === 'reborn' && e.target === uid) || (e.type === 'summon' && e.minion.uid === uid)) return {};
  }
  return {};
}

const memo = new WeakMap<readonly CombatEvent[], Map<number, number>>();
/** The deaths whose Echo calls, by the log index of the death, with the index of its first call. Its slot is kept and its card
 *  fades for the spirit. */
export function callingDeaths(events: readonly CombatEvent[]): ReadonlyMap<number, number> {
  const had = memo.get(events);
  if (had) return had;
  const out = new Map<number, number>(), pending = new Map<string, number>();
  events.forEach((e, i) => {
    if (e.type === 'attack') { pending.clear(); return; }
    if (e.type === 'death') { pending.set(e.target, i); return; }
    const c = dawnclawCallOf(e);
    if (c && c.index === 0 && pending.has(c.source)) { out.set(pending.get(c.source)!, i); pending.delete(c.source); }
  });
  memo.set(events, out);
  return out;
}

export interface WrapPlan {
  call: DawnclawCall;
  /** ms at 1x into the wait before `next` that the call starts, and the whole wait (the Shouts land at its end). */
  at: number;
  exact: number;
  /** It has fallen: its spirit calls. */
  spirit: boolean;
}
/** The wait before `next` when `next` is one of Dawnclaw's calls (null otherwise). `usual` = the wait the clock would give it
 *  (ms at 1x); `diedSwinging` = the attacker of the swing `shown` belongs to. */
export function wrapHold(events: readonly CombatEvent[], shown: Span | null, next: Span, diedSwinging: string | null, usual: number): WrapPlan | null {
  const call = dawnclawCallOf(events[next.start]);
  if (!call) return null;
  const died = lastLife(events, call.source, next.start).death;
  let at = Math.max(0, usual);
  if (shown && call.index === 0 && died !== undefined && died >= shown.start && died < shown.end) {
    at = ECHO_BURST_MS + (call.source === diedSwinging ? PULL_HOME_MS : 0);
  } else if (shown && call.index > 0) {
    const prev = dawnclawCallOf(events[shown.start]);
    if (prev?.source === call.source && prev.index === call.index - 1) at = WRAP.again - WRAP.hit;
  }
  return { call, at, exact: at + WRAP.hit, spirit: died !== undefined };
}
