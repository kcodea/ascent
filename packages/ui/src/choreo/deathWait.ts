import type { CombatEvent } from '@game/core';
import { deathWaitMs, hitTier } from '../hitClatter/hitClatterConfig';
import { isGiftHit } from '../jensenGift/giftTiming';
import type { Moment } from './compile';

/**
 * A BIG KILL RINGS OUT BEFORE THE DEATH PLAYS (R-HIT-CLATTER-01, owner 2026-11-30: "I'd be willing to delay a bit to let
 * the effect ring out first"). The moment carries one wait (ms at 1x): the longest among the bodies its damage kills.
 * Presentation only: damage still lands at contact, and the log is untouched.
 *
 * `attacker` is the swing's own attacker: killed by the counterblow it keeps its pull-home wait and sets none of its own.
 */
export function momentDeathWait(events: readonly CombatEvent[], start: number, end: number, attacker: string | null = null): number {
  let wait = 0;
  let dying: Set<string> | null = null;
  for (let i = start; i < end; i++) {
    const e = events[i];
    if (e?.type === 'death') (dying ??= new Set()).add(e.target);
  }
  if (!dying) return 0;
  for (let i = start; i < end; i++) {
    const e = events[i];
    if (isGiftHit(e)) continue; // Jensen & Fi's blast IS the death (R-JENSEN-GIFT-01)
    if (e?.type === 'dmg' && e.target !== attacker && dying.has(e.target)) wait = Math.max(wait, deathWaitMs(e.amount));
  }
  return wait;
}

export function hasMassiveHit(m: Moment, events: readonly CombatEvent[]): boolean {
  for (let i = m.start; i < m.end; i++) { const e = events[i]; if (e?.type === 'dmg' && hitTier(e.amount) === 'massive') return true; }
  return false;
}

/** The extra hold a waiting moment gets while it is on screen. */
export function deathWaitHoldMs(shown: Moment | undefined, speed: number): number {
  return (shown?.deathWaitMs ?? 0) / (speed > 0 ? speed : 1);
}
