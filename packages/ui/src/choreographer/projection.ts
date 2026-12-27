/**
 * BEAT CHOREOGRAPHER PR 4 — the presentation projection (blueprint §6).
 *
 * The prepared transaction (PR 3) already holds the FINAL End-of-Turn state. Rendering that directly would
 * make every number snap the instant End Turn is pressed — the exact "gameplay state becomes visible too
 * early" risk in §21. So the recruit scene keeps rendering `before`, and this projection layers the
 * consequences on top **as their delivery markers fire**.
 *
 * Two rules keep it from becoming a second gameplay model (the §25 trap):
 *
 *   1. It stores **visual deltas and previews only** — never a cloned `RunState`. There is nothing here to
 *      drift from gameplay because there is no gameplay here.
 *   2. It is a **pure fold**. Seeking backward rebuilds from zero by re-folding the deliveries up to the
 *      target time, so scrubbing can never leave a half-applied state.
 *
 * What it is NOT: a place to run effects. Applying a consequence to the projection mutates nothing outside
 * the returned object, and dispatches nothing.
 */
import type { ConsequenceEvent } from '@game/core';
import type { CompiledTimeline } from './timelineTypes';

export interface StatDelta { attack: number; health: number }

export interface ProjectedCardGrant {
  uid: string;
  cardId: string;
  /** Where it landed — 'hand' (a conjure/grant) or 'board' (a summon). Lets the UI show a board arrival on the
   *  board and a hand arrival in the hand, instead of conflating both into the hand preview. */
  zone: 'hand' | 'board';
  /** The consequence that produced it, so a presenter can anchor the arrival animation. */
  eventId: string;
  /** Board summons only: the slot the minion was inserted at (from the emitted consequence), so the ghost
   *  renders adjacent to its summoner during playback instead of appended right-most. Absent = append. */
  index?: number;
}

/** A fresh Shop offer an End-of-Turn trigger put in the row (Shop Madness's refill), in delivery order. */
export interface ProjectedShopRefill {
  uid: string;
  cardId: string;
  /** Its slot in the sim's row right after the trigger that made it. */
  index: number;
  /** The offer whose slot it took (the eaten minion), when it took one. */
  replaces?: string;
}

/** The Shop as an End-of-Turn REFRESH left it: it replaces the row and the spell slot (R-SHOP-EOT-REFRESH-01). */
export interface ProjectedShopRefresh {
  /** The refresh itself: a second one (Chronos) is a new row. */
  eventId: string;
  offers: NonNullable<Extract<ConsequenceEvent, { type: 'shopChanged' }>['offers']>;
  spell: { uid: string; cardId: string } | null;
}

export interface PresentationProjection {
  deliveredEventIds: ReadonlySet<string>;
  boardStats: ReadonlyMap<string, StatDelta>;
  handStats: ReadonlyMap<string, StatDelta>;
  shopStats: ReadonlyMap<string, StatDelta>;
  keywordChanges: ReadonlyMap<string, ReadonlySet<string>>;
  grantedCards: readonly ProjectedCardGrant[];
  destroyedUids: ReadonlySet<string>;
  transformedCards: ReadonlyMap<string, string>;
  /** Deltas against the pre-action value: Gold, max Gold, upgrade cost, … */
  resources: ReadonlyMap<string, number>;
  /** Two-axis auras (spell power, imp aura) as accumulated deltas. */
  auras: ReadonlyMap<string, StatDelta>;
  counters: ReadonlyMap<string, number>;
  /** Rubies delivered per target uid, so the gem cascade fires with the right count. */
  rubies: ReadonlyMap<string, number>;
  /** Shop offers that ENTERED the row (Shop Madness refills), so each appears on its own beat (R-SHOPMADNESS-REALTIME-01). */
  shopRefills: readonly ProjectedShopRefill[];
  /** The last REFRESH of the row, when one played. `shopStats` and `shopRefills` then count from that row. */
  shopRefresh: ProjectedShopRefresh | null;
  /** Whether the Shop is frozen after these beats; null = as it was. */
  shopFrozen: boolean | null;
}

export const EMPTY_PROJECTION: PresentationProjection = {
  deliveredEventIds: new Set(),
  boardStats: new Map(),
  handStats: new Map(),
  shopStats: new Map(),
  keywordChanges: new Map(),
  grantedCards: [],
  destroyedUids: new Set(),
  transformedCards: new Map(),
  resources: new Map(),
  auras: new Map(),
  counters: new Map(),
  rubies: new Map(),
  shopRefills: [],
  shopRefresh: null,
  shopFrozen: null,
};

const bumpStat = (map: ReadonlyMap<string, StatDelta>, uid: string, attack: number, health: number): Map<string, StatDelta> => {
  const next = new Map(map);
  const cur = next.get(uid) ?? { attack: 0, health: 0 };
  next.set(uid, { attack: cur.attack + attack, health: cur.health + health });
  return next;
};
const bumpNum = (map: ReadonlyMap<string, number>, key: string, by: number): Map<string, number> => {
  const next = new Map(map);
  next.set(key, (next.get(key) ?? 0) + by);
  return next;
};

/**
 * Fold ONE consequence into the projection. Pure: returns a new projection, never mutates the input.
 *
 * An unknown consequence type is deliberately a no-op rather than an error — a new gameplay consequence must
 * never be able to break End Turn. It shows up as a coverage gap (no presenter), which is the honest place
 * for it, instead of as a crash mid-animation.
 */
export function applyConsequenceToProjection(
  projection: PresentationProjection,
  c: ConsequenceEvent,
): PresentationProjection {
  if (projection.deliveredEventIds.has(c.id)) return projection; // idempotent: a re-crossed marker changes nothing
  const delivered = new Set(projection.deliveredEventIds);
  delivered.add(c.id);
  return foldUndelivered({ ...projection, deliveredEventIds: delivered }, c);
}

/**
 * Fold MANY consequences in order: the same result as folding them one at a time with `applyConsequenceToProjection`,
 * but the delivered-id set is copied ONCE for the whole batch instead of once per consequence (R-REPEAT-05). Copying it
 * per delivery made a long repeat chain quadratic: four Kringles at 480 cards played (3,848 deliveries) spent 74 ms in
 * one frame copying the set. The input is never mutated.
 */
export function applyConsequencesToProjection(
  projection: PresentationProjection,
  cs: readonly ConsequenceEvent[],
): PresentationProjection {
  let p = projection;
  let owned: Set<string> | null = null;
  for (const c of cs) {
    if (p.deliveredEventIds.has(c.id)) continue;
    if (!owned) owned = new Set(p.deliveredEventIds);
    owned.add(c.id);
    p = foldUndelivered({ ...p, deliveredEventIds: owned }, c);
  }
  return p;
}

/** The fold of one consequence whose id `base.deliveredEventIds` already holds. */
function foldUndelivered(base: PresentationProjection, c: ConsequenceEvent): PresentationProjection {
  switch (c.type) {
    case 'statsChanged': {
      const zone = c.target.zone;
      const uid = c.target.uid;
      if (!uid) return base;
      if (zone === 'hand') return { ...base, handStats: bumpStat(base.handStats, uid, c.attack, c.health) };
      if (zone === 'shop' || zone === 'spellShop') return { ...base, shopStats: bumpStat(base.shopStats, uid, c.attack, c.health) };
      return { ...base, boardStats: bumpStat(base.boardStats, uid, c.attack, c.health) };
    }
    case 'shopChanged': {
      // The offers carry everything given to them so far, so earlier climbs and refills are dropped, never counted twice.
      if (c.change === 'refreshed') {
        return { ...base, shopStats: new Map(), shopRefills: [], shopFrozen: false, shopRefresh: { eventId: c.id, offers: c.offers ?? [], spell: c.spell ?? null } };
      }
      if (c.change === 'frozen') return { ...base, shopFrozen: true };
      const uid = c.target.uid;
      if (!uid) return base;
      if (c.change === 'consumed' || c.change === 'destroyed') {
        const gone = new Set(base.destroyedUids);
        gone.add(uid);
        return { ...base, destroyedUids: gone };
      }
      // A NEW offer (Shop Madness's refill): it arrives, it is not a stat climb. Its `attack`/`health` are the
      // card's full Shop stats, which the row already prints from the offer itself.
      if (c.change === 'refilled') {
        return { ...base, shopRefills: [...base.shopRefills, { uid, cardId: c.target.cardId ?? '', index: c.index ?? Number.MAX_SAFE_INTEGER, ...(c.replaces ? { replaces: c.replaces } : {}) }] };
      }
      return { ...base, shopStats: bumpStat(base.shopStats, uid, c.attack ?? 0, c.health ?? 0) };
    }
    case 'keywordChanged': {
      const uid = c.target.uid;
      if (!uid) return base;
      const next = new Map(base.keywordChanges);
      const cur = new Set(next.get(uid) ?? []);
      if (c.gained) cur.add(c.keyword); else cur.delete(c.keyword);
      next.set(uid, cur);
      return { ...base, keywordChanges: next };
    }
    case 'cardGranted':
      return {
        ...base,
        grantedCards: [...base.grantedCards, { uid: c.target.uid ?? c.id, cardId: c.cardId, zone: 'hand', eventId: c.id }],
      };
    case 'echoFired':
    case 'shopStrike':
    case 'shoutAgain':
    case 'echoAgain':
      return base; // the fire itself changes no projected state — its effects arrive as their own consequences
    case 'cardSummoned':
      // A summon is a BOARD arrival — tagged so the UI shows it on the board, not in the hand preview.
      // `index` rides through so the ghost renders in its committed slot (adjacent to its summoner).
      return {
        ...base,
        grantedCards: [...base.grantedCards, { uid: c.target.uid ?? c.id, cardId: c.cardId, zone: 'board', eventId: c.id, ...(c.index !== undefined ? { index: c.index } : {}) }],
      };
    case 'cardDestroyed': {
      const gone = new Set(base.destroyedUids);
      if (c.target.uid) gone.add(c.target.uid);
      return { ...base, destroyedUids: gone };
    }
    case 'cardTransformed': {
      if (!c.target.uid) return base;
      const next = new Map(base.transformedCards);
      next.set(c.target.uid, c.toCardId);
      return { ...base, transformedCards: next };
    }
    case 'resourceChanged':
      return { ...base, resources: bumpNum(base.resources, c.resource, c.amount) };
    case 'counterChanged':
      return { ...base, counters: bumpNum(base.counters, c.counter, c.amount) };
    case 'auraChanged': {
      const next = new Map(base.auras);
      const cur = next.get(c.aura) ?? { attack: 0, health: 0 };
      // Single-axis auras carry only `amount`; two-axis ones carry both parts.
      next.set(c.aura, { attack: cur.attack + (c.attack ?? c.amount), health: cur.health + (c.health ?? 0) });
      return { ...base, auras: next };
    }
    case 'rubyPlayed': {
      if (!c.target.uid) return base;
      // Rubies move BOTH channels: the gem cascade reads `rubies`, the numbers read the stat delta. Tracking
      // only the count meant the cascade played while the stats stayed frozen until commit.
      const withCount = { ...base, rubies: bumpNum(base.rubies, c.target.uid, c.count) };
      if (!c.attack && !c.health) return withCount;
      const zone = c.target.zone;
      const bumped = bumpStat(zone === 'hand' ? base.handStats : base.boardStats, c.target.uid, c.attack ?? 0, c.health ?? 0);
      return zone === 'hand' ? { ...withCount, handStats: bumped } : { ...withCount, boardStats: bumped };
    }
    case 'fodderEaten': {
      // The eater's stat gain arrives as its own `statsChanged`; this records the DEPARTURE so the token
      // stops rendering the moment it is eaten rather than at commit.
      const gone = new Set(base.destroyedUids);
      gone.add(`fodder:${c.fodderId}`);
      return { ...base, destroyedUids: gone };
    }
    default:
      return base; // spellResolved and anything new: no visual delta of its own
  }
}

/**
 * Rebuild the projection at an arbitrary time by folding every delivery at or before `ms`. Used for backward
 * seek and restart — cheaper to reason about than undoing, and batches are small enough that folding from
 * zero is imperceptible (§6.2). Deterministic: deliveries are already sorted by the compiler.
 */
export function projectionAt(timeline: CompiledTimeline, ms: number): PresentationProjection {
  const upTo: ConsequenceEvent[] = [];
  for (const d of timeline.consequenceDeliveries) {
    if (d.atMs > ms) break;
    upTo.push(d.consequence.payload as ConsequenceEvent);
  }
  return applyConsequencesToProjection(EMPTY_PROJECTION, upTo);
}

/** Convenience for tests + the hand-off check: the projection with everything delivered. */
export const finalProjection = (timeline: CompiledTimeline): PresentationProjection =>
  projectionAt(timeline, Number.POSITIVE_INFINITY);

/** Read helpers the render layer uses instead of scattering `?? 0` at every call site. */
export const projectedStat = (map: ReadonlyMap<string, StatDelta>, uid: string): StatDelta =>
  map.get(uid) ?? { attack: 0, health: 0 };
export const projectedResource = (p: PresentationProjection, resource: string, base: number): number =>
  base + (p.resources.get(resource) ?? 0);
