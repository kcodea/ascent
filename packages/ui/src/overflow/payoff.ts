/**
 * ONE ECHO'S OVERFLOW, SETTLED (R-SQUATIMUS-WRAITHS-01, R-OVERFLOW-PICKS-01): who pays, when each payout leaves, when it reaches each minion and how many
 * rings that minion shows for it. Pure: the picture, the numbers and the fight's clock all read this, so they can never disagree.
 *
 * TWO RINGS A MINION for one Echo, whoever pays: a minion that was picked while Squatimus is out gives up his second wave's ring for the
 * pick's own, and a card that pays shows only its own aura.
 */
import { type Payer, payersOf } from './overflowKind';
import { OVERFLOW, type Slam, slamOf, slamsFor, waveAt, WAVES_OUT_MS } from './overflowTiming';

export interface Gift { body: number; giver: string; to: string }
/** A ribbon to a minion a card picked: it leaves at `at` and lands at `hit`. */
export interface Pick { giver: string; to: string; at: number; hit: number; rings: number }
/** A card's own aura as it pays. `lead`: its first of this Echo. */
export interface OwnAura { uid: string; kind: 'pick' | 'self'; at: number; lead: boolean; rings: number }
export interface Settled {
  payers: readonly Payer[]; /** The Squatimuses, in order: `Slam.giver` counts these. */ squats: string[]; slams: Slam[];
  /** How many rings slam `s` gives this minion as its wave passes. */ waveRings: (s: number, uid: string) => number;
  picks: Pick[]; own: OwnAura[]; /** When the magic is all in, card by card. */ arrive: Map<string, number>;
  /** More than one Overflow card shares the magic: their ribbons are thinner and fainter. */ shared: boolean;
  /** When what `giver` gives for `body` reaches `to`, `dx` concept px from it. */
  at: (body: number, giver: string, dx: number) => number;
}

/** SEVERAL OVERFLOW CARDS ON ONE BOARD (Mike has seen this but not signed it off, 2026-12-21: keep it easy to change). They pay in the
 *  game's own order, this far apart and overlapping, and never more than `spread` between the first and the last. */
export const TOGETHER = { apart: 80, spread: 240, ribbon: 0.68 } as const;

/** When a card that is not Squatimus pays for a body: the first, or with everything after it. */
const payAt = (body: number): number => OVERFLOW.slam + Math.min(body, OVERFLOW.cap - 1) * OVERFLOW.step;

/** From the leap until the last of these gifts is out, for a clock that cannot see the row (End of Turn). 0: none of them has a payoff here. */
export function giftsOutMs(gifts: readonly { uid: string; cardId: string; n: number; to: string }[]): number {
  if (gifts.length === 0) return 0;
  const payers = payersOf(gifts.map((g) => ({ giver: g.uid, cardId: g.cardId, to: g.to })));
  if (payers.length === 0) return 0;
  const ns = [...new Set(gifts.map((g) => g.n))], s = settle(ns.length, payers, []), squat = s.squats[0];
  const waves = squat === undefined ? 0 : WAVES_OUT_MS + s.arrive.get(squat)! - OVERFLOW.land;
  return Math.max(waves, ...s.own.map((o) => o.at + (o.kind === 'pick' ? OVERFLOW.send : 0)));
}

export function settle(bodies: number, payers: readonly Payer[], gifts: readonly Gift[]): Settled {
  const squats = payers.filter((p) => p.kind === 'all').map((p) => p.uid);
  // Every Squatimus pays as one; every other card is on its own.
  const units: string[] = [];
  for (const p of payers) { const key = p.kind === 'all' ? '' : p.uid; if (!units.includes(key)) units.push(key); }
  const apart = Math.min(TOGETHER.apart, TOGETHER.spread / Math.max(1, units.length - 1));
  const off = (p: Payer): number => units.indexOf(p.kind === 'all' ? '' : p.uid) * apart;
  const late = squats.length ? units.indexOf('') * apart : 0;
  const slams = slamsFor(bodies, squats.length).map((s) => ({ ...s, at: s.at + late }));
  const pays = bodies > 1 ? [0, 1] : bodies === 1 ? [0] : [];

  const own: OwnAura[] = payers.flatMap((p) => (p.kind === 'all' ? [] : pays.map((b) => ({ uid: p.uid, kind: p.kind as 'pick' | 'self', at: payAt(b) + off(p), lead: b === 0, rings: bodies > 1 ? 1 : 2 }))));
  const picks: Pick[] = [];
  for (const p of payers) {
    if (p.kind !== 'pick') continue;
    for (const g of gifts) {
      if (g.giver !== p.uid) continue;
      const at = payAt(g.body) + off(p);
      if (!picks.some((k) => k.giver === p.uid && k.to === g.to && k.at === at)) picks.push({ giver: p.uid, to: g.to, at, hit: at + OVERFLOW.send, rings: 0 });
    }
  }
  picks.sort((a, b) => a.at - b.at);
  const paying = new Set(payers.map((p) => p.uid)), nth = new Map<string, number>(), hits = (uid: string): number => picks.filter((k) => k.to === uid).length;
  for (const k of picks) {
    const n = nth.get(k.to) ?? 0;
    nth.set(k.to, n + 1);
    k.rings = paying.has(k.to) ? 0 : slams.length ? (n === 0 ? 1 : 0) : hits(k.to) === 1 ? 2 : n < 2 ? 1 : 0;
  }
  return {
    payers, squats, slams, picks, own, shared: units.length > 1,
    arrive: new Map(payers.map((p) => [p.uid, OVERFLOW.land + off(p)])),
    waveRings: (s, uid) => {
      if (paying.has(uid) && !squats.includes(uid)) return 0; // it shows its own aura
      const slam = slams[s]!;
      return !squats.includes(uid) && nth.has(uid) ? (slams.length === 1 ? 1 : s === 0 ? 1 : 0) : slam.crests;
    },
    at: (body, giver, dx) => {
      const p = payers.find((x) => x.uid === giver);
      if (!p) return OVERFLOW.slam;
      if (p.kind === 'all') return waveAt(slams[slamOf(body, squats.indexOf(giver), bodies, squats.length)] ?? { at: OVERFLOW.slam }, dx);
      return payAt(body) + off(p) + (p.kind === 'pick' ? OVERFLOW.send : 0);
    },
  };
}
