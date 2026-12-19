/**
 * THE ARCS ON SCREEN (R-FX-SUNMANE-WAVE-01): which combat units wear Sunmane's arc, how many stacks it shows, and the
 * one-shot cues it plays (its draw-on, the "x2" tag on a landing, the flare when its carrier attacks).
 *
 * The engine's truth is a `rallyStack` stamp on each receiving `buff`. What is SHOWN waits for the wave: a Beast's
 * arc draws on, and its plate counts up, only when the ring reaches it (`land`). A unit-keyed store so only the card
 * whose arc changed re-renders (`useSunArc`), never the board. Combat only, both sides; a death clears its unit, a seek
 * rebuilds from the log (`rebuildSunArcs`), a new fight clears all.
 */
import { useSyncExternalStore } from 'react';
import type { CombatEvent } from '@game/core';

export interface SunArcView {
  /** Times this unit has been given the spreading Rally this fight (0 = no arc yet: a flare only). */
  stack: number;
  /** What it carries (its arc's weight). */
  carried: number;
  /** Bumped on each landing: the "x2" tag and the plate's pop replay. */
  hit: number;
  /** Bumped each time its carrier attacks: the flare replays. */
  flare: number;
  /** The arc first appeared on THIS change (it draws on); false once anything else happens to it. */
  drawOn: boolean;
}

const views = new Map<string, SunArcView>();
const listeners = new Map<string, Set<() => void>>();
const tell = (uid: string): void => { for (const l of listeners.get(uid) ?? []) l(); };
const put = (uid: string, v: SunArcView | null): void => {
  if (v) views.set(uid, v); else if (!views.delete(uid)) return;
  tell(uid);
};

/** The ring reached this unit: it now carries `stack` stacks worth `carried`. */
export function landSunArc(uid: string, stack: number, carried: number): void {
  const v = views.get(uid);
  put(uid, { stack, carried, hit: (v?.hit ?? 0) + 1, flare: v?.flare ?? 0, drawOn: !v || v.stack === 0 });
}
/** Its carrier attacks: the arc flares. A unit with no arc (Sunmane itself) has nothing to flare. */
export function flareSunArc(uid: string): void {
  const v = views.get(uid);
  if (!v || v.stack <= 0) return;
  put(uid, { ...v, flare: v.flare + 1, drawOn: false });
}
/** The unit died: its stacks go with it (a Rise starts again from none, as the engine does). */
export function dropSunArc(uid: string): void { put(uid, null); }
/** A new fight, or the end of one. */
export function clearSunArcs(): void {
  const uids = [...views.keys()];
  views.clear();
  for (const u of uids) tell(u);
}
/** A seek: every arc as the log stands before event `upto`, drawn in place (no draw-on, no tag). */
export function rebuildSunArcs(events: readonly CombatEvent[], upto: number): void {
  const next = sunArcsAt(events, upto);
  for (const uid of [...views.keys()]) if (!next.has(uid)) put(uid, null);
  for (const [uid, v] of next) put(uid, { stack: v.stack, carried: v.carried, hit: 0, flare: 0, drawOn: false });
}
/** The engine's arcs before event `upto`: the last stamp per unit and what it carries, reset by its death. Pure. */
export function sunArcsAt(events: readonly CombatEvent[], upto: number): Map<string, { stack: number; carried: number }> {
  const out = new Map<string, { stack: number; carried: number }>();
  for (let i = 0; i < Math.min(upto, events.length); i++) {
    const e = events[i];
    if (e?.type === 'buff' && e.rallyStack !== undefined) out.set(e.target, { stack: e.rallyStack, carried: (out.get(e.target)?.carried ?? 0) + e.attack });
    else if (e?.type === 'death') out.delete(e.target);
  }
  return out;
}
/** What a unit carries once this landing is in (its arc's weight): what it carried + this gift. */
export function carriedAfter(uid: string, gift: number): number { return (views.get(uid)?.carried ?? 0) + gift; }

/** This unit's arc (`null`: none). Re-renders only when THIS unit's arc changes. */
export function useSunArc(uid: string | undefined): SunArcView | null {
  return useSyncExternalStore(
    (cb) => {
      if (!uid) return () => {};
      let s = listeners.get(uid);
      if (!s) listeners.set(uid, s = new Set());
      s.add(cb);
      return () => { s!.delete(cb); if (s!.size === 0) listeners.delete(uid); };
    },
    () => (uid ? views.get(uid) ?? null : null),
    () => null,
  );
}

/** Tests and the bench. */
export const sunArcOf = (uid: string): SunArcView | null => views.get(uid) ?? null;
export const sunArcCount = (): number => views.size;
