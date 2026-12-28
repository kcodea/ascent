/** WHEN BLOODY ALE'S SWORDS RISE AND SLAM, how far each card lifts, and which minions each cast reached (R-FX-BLOODY-ALE-01). Pure. */
import { isCardOrFork } from '@game/core';
import { recastLandMs } from '../multicast/dropDraw';
import { eIn, eIO, lerp, seg, sst } from '../tribeBuff/tribeKit';

/** The spell, or a season's own copy of it. */
export const isBloodyAle = (spellId: string | null | undefined): boolean => isCardOrFork(spellId, 'wo_attack');

/** ms at 1x from the cast. `hit`: sword and card come down together, and the Attack goes up. */
export const SWORD = { arrive: 150, rise: 145, shown: 190, risen: 270, up: 155, top: 265, fall: 290, hit: 350, end: 880 } as const;
/** Outside your own hand, a cast repeated on one minion in one moment follows the one before by this much. */
export const SWORD_AGAIN = 200;
/** How much closer to you the card comes, how hard it lands, and how long until it has settled. */
export const LIFT = 0.2;
/** …and beside another card that is up: any higher and the two would cover each other's numbers. */
export const LIFT_BESIDE = 0.12;
const PUNCH = 0.15, SETTLE = 460;

/** How high the card is, 0 to 1, `t` ms into a cast. */
export const liftAt = (t: number): number => eIO(seg(t, SWORD.up, SWORD.top)) * (1 - eIn(seg(t, SWORD.fall, SWORD.hit)));
const landScale = (b: number): number => (b < 0 || b >= SETTLE ? 1 : 1 - PUNCH * Math.exp(-b * 0.0115) * Math.cos(b * 0.021) * (1 - sst(SETTLE - 100, SETTLE, b)));
/** The card under every cast on it, each begun at one of `casts`: the highest lift, and every landing. Never more than one lift high, and
 *  its own size again once the last has settled. */
export function cardScale(t: number, casts: readonly number[], lift = LIFT): number {
  let land = 1;
  for (const at of casts) land *= landScale(t - at - SWORD.hit);
  return (1 + lift * cardLift(t, casts)) * land;
}
export const cardLift = (t: number, casts: readonly number[]): number => casts.reduce((n, at) => Math.max(n, liftAt(t - at)), 0);
export const stillAt = (casts: readonly number[]): number => Math.max(...casts) + SWORD.hit + SETTLE;

/** The card's own white heat, `b` ms after it lands, and the step of the red it cools through (4 white, 1 deep). */
export const heatAt = (b: number): number => (b < 0 || b > 400 ? 0 : 0.57 * (b < 50 ? 1 : Math.exp(-(b - 50) * 0.017)));
export const heatTint = (b: number): number => lerp(4, 1.3, sst(35, 120, b));

/**
 * The minions each cast reached, from the records of the whole action (one a minion a cast, in the order they were cast). A record never
 * says which cast it is from; every cast of one action reaches equally many minions, and never the same one twice.
 */
export function splitCasts<T>(hits: readonly T[], casts: number, uidOf: (hit: T) => string): T[][] {
  const each = casts > 1 && hits.length % casts === 0 ? hits.length / casts : Infinity, out: T[][] = [];
  let seen = new Set<string>();
  for (const h of hits) {
    const last = out[out.length - 1];
    if (!last || last.length >= each || seen.has(uidOf(h))) { out.push([h]); seen = new Set([uidOf(h)]); } else { last.push(h); seen.add(uidOf(h)); }
  }
  return out;
}

export interface Gain { attack: number; health: number }
/** What is coming to one minion: when each cast on it begins (ms at 1x), and what that cast gave. */
export interface Coming { at: number[]; gains: Gain[] }
/** Your own cast's records as what is coming to each minion: the first cast now, each repeat as its copy comes down. */
export function comingOf<T extends { targetUid: string } & Gain>(hits: readonly T[], casts: number): Map<string, Coming> {
  const out = new Map<string, Coming>();
  splitCasts(hits, casts, (h) => h.targetUid).forEach((cast, k) => {
    for (const h of cast) {
      const c = out.get(h.targetUid) ?? { at: [], gains: [] };
      c.at.push(k > 0 ? recastLandMs(k, true) : 0);
      c.gains.push({ attack: Math.max(0, h.attack), health: Math.max(0, h.health) });
      out.set(h.targetUid, c);
    }
  });
  return out;
}

/** Everything one minion gained in an action, on the swords that brought it: each sword its own cast's part, and the first whatever else
 *  the action gave. `lead`: how long until the first of it plays. */
export function swordSteps(swords: readonly { at: number; gain: Gain }[], all: Gain, lead: number): { at: number; gain: Gain }[] {
  const rest = (k: keyof Gain): number => Math.max(0, all[k] - swords.reduce((n, s) => n + s.gain[k], 0));
  return swords.map((s, i) => ({ at: lead + s.at, gain: i > 0 ? s.gain : { attack: s.gain.attack + rest('attack'), health: s.gain.health + rest('health') } }));
}
