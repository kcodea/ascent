/**
 * BROAD-AXE BRAKKA'S CLEAN CUT (R-BRAKKA-CUT-01): its times, and who it cuts. Nothing is drawn here, and nothing is decided:
 * the fight's own events say who was struck, whose Ward took it and who dies of it.
 */
import type { CombatEvent } from '@game/core';
import { ownStrikeAt } from '../choreo/channels/rallyFired';
import { type Beat, meleePairOfImpact } from '../combatBeats';

/** The one card this belongs to. Another minion with Cleave keeps the Cleave it has. */
export const BRAKKA_ID = 'dw_brakka';

/** Every time in it, in ms at 1x from the start of the attack (the owner's approved concept, 2026-12-19). */
export const CUT = {
  /** Coiled right back. A Rally, a wind-up buff or a parked swing waits here. */ hold: 285,
  /** The kick, and the run into the one in the middle: a quarter of a second, like any long lunge, so the eye can follow it (R-BRAKKA-CUT-01). */
  kick: 300, bump: 550, /** The line starts across the row, and meets its far end. */ lineFrom: 495, lineTo: 565,
  /** The cards let go, and every number lands. */ open: 710, openBy: 790,
  /** The halves stop hovering, and are back together. */ close: 1095, shut: 1160,
  /** Brakka walks home. */ home: 760, homeBy: 1030,
  /** Brakka's card belongs to the board again. */ free: 1210,
  end: 1450,
} as const;

/** One minion this swing reaches. `ward`: a Ward took it, so it is never cut. `dies`: its halves never close. */
export interface CutHit { uid: string; ward: boolean; dies: boolean }

interface Span { start: number; end: number; primary: CombatEvent }
const LANDS = new Set<CombatEvent['type']>(['dmg', 'shield', 'wardDowngrade']);
/** Whether `b` is the rest of the blow `a` began. The log puts a Ward broken before the first wound in a moment of its own, so
 *  one swing into a Warded minion and a bare one is two moments; the Clean Cut lands them together. */
export const sameBlow = (a: Span | undefined, b: Span | undefined, events: readonly CombatEvent[]): boolean =>
  !!a && !!b && a.end === b.start && LANDS.has(a.primary.type) && LANDS.has(b.primary.type) && a.primary.wave === undefined && b.primary.wave === undefined
  && events[a.start]?.step !== undefined && events[a.start]!.step === events[b.start]?.step;

/** The Brakka whose blow moment `i` is, or null. */
export function cutterOf(beats: Beat[], i: number, events: readonly CombatEvent[], cardIds: ReadonlyMap<string, string>): string | null {
  const a = (meleePairOfImpact(beats, i) ?? (sameBlow(beats[i - 1], beats[i], events) ? meleePairOfImpact(beats, i - 1) : null))?.attacker;
  return a !== undefined && cardIds.get(a) === BRAKKA_ID ? a : null;
}

/** Where in the log this swing's own blow lies, looking from moment `from` on: right after the swing, or (one that waits for its
 *  Rally) later. Null when it never lands. */
export function cutBlow(moments: readonly Span[], from: number, events: CombatEvent[], attacker: string, defender: string): { start: number; end: number } | null {
  for (let k = from; k < moments.length; k++) {
    const m = moments[k]!;
    if (m.primary.type === 'attack' && m.primary.attacker === attacker) return null; // its next swing already
    for (let i = m.start; i < m.end; i++) {
      const e = events[i]!;
      if (!ownStrikeAt(events, i, attacker, defender) && !(e.type === 'wardDowngrade' && e.target === defender && e.wave === undefined)) continue;
      let a = k, z = k;
      while (a > from && sameBlow(moments[a - 1], moments[a], events)) a--;
      while (sameBlow(moments[z], moments[z + 1], events)) z++;
      return { start: moments[a]!.start, end: moments[z]!.end };
    }
  }
  return null;
}

/** Everyone the blow in `[start, end)` reaches, as the engine logged it. */
export function cutHits(events: readonly CombatEvent[], start: number, end: number, attacker: string): CutHit[] {
  const out = new Map<string, CutHit>();
  const dead = new Set<string>();
  for (let i = start; i < end; i++) {
    const e = events[i]!;
    if (e.type === 'death') { dead.add(e.target); continue; }
    if (e.wave !== undefined) continue; // a thrown volley is not the blow
    if (e.type === 'dmg' && e.source === attacker && e.target !== attacker) {
      const was = out.get(e.target);
      out.set(e.target, { uid: e.target, ward: false, dies: (was?.dies ?? false) || e.remainingHp <= 0 });
    } else if ((e.type === 'shield' || e.type === 'wardDowngrade') && e.target !== attacker && !out.has(e.target)) {
      out.set(e.target, { uid: e.target, ward: true, dies: false });
    }
  }
  return [...out.values()].map((h) => (dead.has(h.uid) ? { ...h, dies: true } : h));
}
