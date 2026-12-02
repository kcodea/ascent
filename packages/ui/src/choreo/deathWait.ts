import type { CombatEvent } from '@game/core';
import { deathWaitMs, hitTier } from '../hitClatter/hitClatterConfig';
import type { Moment } from './compile';
import { hitStopRealMs, swingHitStopMs } from '../hitClatter/hitWeight';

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
    if (e?.type === 'dmg' && e.target !== attacker && dying.has(e.target)) wait = Math.max(wait, deathWaitMs(e.amount));
  }
  return wait;
}

export function hasMassiveHit(m: Moment, events: readonly CombatEvent[]): boolean {
  for (let i = m.start; i < m.end; i++) { const e = events[i]; if (e?.type === 'dmg' && hitTier(e.amount) === 'massive') return true; }
  return false;
}

/** A melee impact moment's hit-stop (ms, 1x) by what the swing landed on its defender; 0 when `pair` is null (not a
 *  swing's impact). A Ward-blocked swing (no damage) gets the lightest stop. */
export function momentHitStop(events: readonly CombatEvent[], start: number, end: number, pair: { attacker: string; defender: string } | null): number {
  if (!pair) return 0;
  let dmg = 0;
  for (let i = start; i < end; i++) {
    const e = events[i];
    if (e?.type === 'dmg' && e.source === pair.attacker && e.target === pair.defender) dmg = Math.max(dmg, e.amount);
  }
  return swingHitStopMs(dmg);
}

/** The real ms a moment's hit-stop lasts at this speed. `stopMs` (real ms) overrides it when the replay knows the swing's
 *  exact freeze (it built the lunge: a Cleave's own, the punch divisor). */
export function hitStopHoldMs(shown: Moment | undefined, speed: number, stopMs?: number): number {
  if (stopMs !== undefined) return Math.max(0, stopMs);
  return hitStopRealMs(shown?.hitStopMs ?? 0, speed);
}

/** How long after the moment shows its waiting deaths start: the hit-stop, then the ring-out. 0 = no wait. */
export function deathWaitHoldMs(shown: Moment | undefined, speed: number, stopMs?: number): number {
  if (!shown?.deathWaitMs) return 0;
  return hitStopHoldMs(shown, speed, stopMs) + shown.deathWaitMs / (speed > 0 ? speed : 1);
}

/** The extra hold a moment gets while it is on screen (R-HIT-OOMPH-01): its hit-stop, and its deaths' wait after it. */
export function impactHoldMs(shown: Moment | undefined, speed: number, stopMs?: number): number {
  return shown?.deathWaitMs ? deathWaitHoldMs(shown, speed, stopMs) : hitStopHoldMs(shown, speed, stopMs);
}
