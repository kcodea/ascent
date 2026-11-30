/**
 * The RICOCHET channel (keyword `RC`, owner 2026-11-30, R-RICOCHET-01: "half of this minion's damage is also dealt to
 * 2 random enemy minions"): which hits inside a moment are a Ricochet's, from which swing, at which units.
 *
 * The engine applies a Ricochet's hits in the swing's clash, after the main hit and the retaliation, on ONE wave tag,
 * and stamps each hit's own event (its `dmg`, or the Ward pop / downgrade that absorbed it) with `key:
 * RICOCHET_HIT_KEY` + `srcCard: <attacker's card>` (`tagRicochetHit` in `simulate.ts`). So the splash compiles to a
 * moment of its own right after the impact (a wave moment, `compile.ts`), and every hit names its dealer (`source`).
 *
 * THE BEAT: the bounce LAUNCHES as the impact beat plays (from the struck target, the instant the hit lands), and the
 * clock holds the splash moment for the bounce's travel (`ricochetLeadMs`), so each number pops as its debris lands.
 * Each splash target is its own source-attributed consequence: `RicochetGroup.targets` names it, `source` the
 * attacker, `origin` the body the bounce leaves (the swing's target).
 *
 * Pure: this is the testable surface. `useCombatReplay` launches the FX and holds the beat; `score.ts` keeps the stock
 * hit burst off the struck units (the bounce's own landing is their hit).
 */
import { RICOCHET_HIT_KEY, type CombatEvent } from '@game/core';
import type { Moment } from '../compile';
import { RICOCHET_FX } from '../../ricochetFx/ricochetFxConfig';

/** Is `e` a Ricochet splash hit (its damage, or the Ward that absorbed it)? */
export function isRicochetHit(e: CombatEvent | undefined): boolean {
  return !!e && (e.type === 'dmg' || e.type === 'shield' || e.type === 'wardDowngrade') && e.key === RICOCHET_HIT_KEY;
}

/** Cheap: does the moment hold any Ricochet hit? (Almost every moment: no, after a scan of its few events.) */
export function hasRicochetHit(m: Pick<Moment, 'start' | 'end'>, events: readonly CombatEvent[]): boolean {
  for (let i = m.start; i < m.end; i++) if (isRicochetHit(events[i])) return true;
  return false;
}

export interface RicochetGroup {
  /** The attacker that dealt it (each hit's `source`). */
  source: string;
  /** The attacker's card (the hit's `srcCard`): its tribe colours the light. */
  cardId: string | null;
  /** The body the bounce leaves: the target of the attacker's swing (its last `attack` before the hits). Null when the
   *  log names none (never, for an engine log). */
  origin: string | null;
  /** The units it bounced to, in log order, de-duplicated (a Ward-absorbed hit included). */
  targets: string[];
  /** Per target: did a number land (a `dmg`), or did a Ward take it? */
  damaged: boolean[];
  /** The damage each target took (0 for a Ward-absorbed hit). */
  amounts: number[];
}

/** Every Ricochet in the moment, one group per attacker, in log order. */
export function ricochetHitsIn(m: Pick<Moment, 'start' | 'end'>, events: readonly CombatEvent[]): RicochetGroup[] {
  const out: RicochetGroup[] = [];
  for (let i = m.start; i < m.end; i++) {
    const e = events[i];
    if (!isRicochetHit(e)) continue;
    const hit = e as Extract<CombatEvent, { type: 'dmg' | 'shield' | 'wardDowngrade' }>;
    const source = hit.type === 'dmg' && typeof hit.source === 'string' ? hit.source : null;
    const src = source ?? originAttacker(events, i);
    if (!src) continue;
    let g = out.find((x) => x.source === src);
    if (!g) {
      g = { source: src, cardId: typeof hit.srcCard === 'string' ? hit.srcCard : null, origin: swingTarget(events, i, src), targets: [], damaged: [], amounts: [] };
      out.push(g);
    }
    const k = g.targets.indexOf(hit.target);
    if (k < 0) { g.targets.push(hit.target); g.damaged.push(hit.type === 'dmg'); g.amounts.push(hit.type === 'dmg' ? hit.amount : 0); }
    else if (hit.type === 'dmg') { g.damaged[k] = true; g.amounts[k] = (g.amounts[k] ?? 0) + hit.amount; }
  }
  return out;
}

/** The target of `attacker`'s most recent swing before `idx`. */
function swingTarget(events: readonly CombatEvent[], idx: number, attacker: string): string | null {
  for (let j = idx - 1; j >= 0; j--) {
    const e = events[j];
    if (e?.type === 'attack' && e.attacker === attacker) return e.defender;
  }
  return null;
}
/** A Ward-absorbed hit names no source: the attacker of the most recent swing before it. */
function originAttacker(events: readonly CombatEvent[], idx: number): string | null {
  for (let j = idx - 1; j >= 0; j--) {
    const e = events[j];
    if (e?.type === 'attack') return e.attacker;
  }
  return null;
}

/** The hold (ms, 1x speed) before a moment that carries a Ricochet: the bounce's flight to its last target's landing,
 *  plus a short read. 0 for every other moment. */
export function ricochetLeadMs(next: Pick<Moment, 'start' | 'end'>, events: readonly CombatEvent[]): number {
  if (!hasRicochetHit(next, events)) return 0;
  let most = 0;
  for (const g of ricochetHitsIn(next, events)) most = Math.max(most, g.targets.length);
  return most > 0 ? RICOCHET_FX.launchMs + RICOCHET_FX.travelMs + (most - 1) * RICOCHET_FX.staggerMs + RICOCHET_FX.readMs : 0;
}
