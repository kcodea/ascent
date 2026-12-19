/**
 * THE ARCS ON SCREEN (R-FX-SUNMANE-WAVE-01): which combat units wear Sunmane's arc, how much it carries (its weight), and
 * the one-shot cues it plays (its draw-on, the flare when its carrier attacks). No count is shown: the arc alone says
 * "this minion has it" (owner + Mike, 2026-12-18).
 *
 * The engine's truth is a `rallySpread` mark on each receiving `buff`. What is SHOWN waits for the wave: a Beast's arc
 * draws on only when the ring reaches it (`landSunArc`). A unit-keyed store so only the card whose arc changed
 * re-renders (`useSunArc`), never the board. Combat only, both sides; a death clears its unit, a seek rebuilds from the
 * log (`rebuildSunArcs`), a new fight clears all.
 */
import { useSyncExternalStore } from 'react';
import type { CombatEvent } from '@game/core';

export interface SunArcView {
  /** What it carries from the spreading Rally this fight (its arc's weight). */
  carried: number;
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

/** The ring reached this unit: it now carries `carried`. Its arc draws on the first time. */
export function landSunArc(uid: string, carried: number): void {
  const v = views.get(uid);
  if (v && v.carried === carried) return;
  put(uid, { carried, flare: v?.flare ?? 0, drawOn: !v });
}
/** Its carrier attacks: the arc flares. A unit with no arc (Sunmane itself) has nothing to flare. */
export function flareSunArc(uid: string): void {
  const v = views.get(uid);
  if (!v) return;
  put(uid, { ...v, flare: v.flare + 1, drawOn: false });
}
/** The unit died: its arc goes with it (a Rise starts again from none, as the engine does). */
export function dropSunArc(uid: string): void { put(uid, null); }
/** A new fight, or the end of one. */
export function clearSunArcs(): void {
  const uids = [...views.keys()];
  views.clear();
  for (const u of uids) tell(u);
}
/** A seek: every arc as the log stands before event `upto`, drawn in place (no draw-on). */
export function rebuildSunArcs(events: readonly CombatEvent[], upto: number): void {
  const next = sunArcsAt(events, upto);
  for (const uid of [...views.keys()]) if (!next.has(uid)) put(uid, null);
  for (const [uid, carried] of next) if (views.get(uid)?.carried !== carried) put(uid, { carried, flare: 0, drawOn: false });
}
/** What each unit carries from the spreading Rally before event `upto`, reset by its death. Pure. */
export function sunArcsAt(events: readonly CombatEvent[], upto: number): Map<string, number> {
  const out = new Map<string, number>();
  for (let i = 0; i < Math.min(upto, events.length); i++) {
    const e = events[i];
    if (e?.type === 'buff' && e.rallySpread) out.set(e.target, (out.get(e.target) ?? 0) + e.attack);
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
