/**
 * HYDRASKUS, DEEP BREATHS (R-FX-HYDRA-BREATH-01, owner 2026-12-21: "G deep breaths"), its times. Pure: the beat planner, the
 * picture and the tests read it with nothing drawn behind it.
 *
 * His End of Turn makes every friendly Demon eat a Shop minion, one bite after another. Each bite is Consume's own Shard Stream
 * (`shardStream/shardTiming.ts`), untouched; this is only HIS part: a soft violet aura under him for the whole feast that breathes
 * slowly, draws in to his rim before each bite and breathes out a soft wave as that bite's meal shatters. All times are ms at 1x
 * on the play's own clock, 0 = the first bite starts. A bite's `at` is when its Shard Stream starts.
 */
import { SHARD } from '../shardStream/shardTiming';
import { bump, eIO, eOut, lerp, seg, sst } from '../tribeBuff/tribeKit';

export const BREATH = {
  /** The aura opens over this long as the feast starts. */
  open: 300,
  /** Each bite: it draws in from the bite's start to here (the meal shatters)… */
  burst: SHARD.burst,
  /** …breathes out until here… */
  out: SHARD.burst + 300,
  /** …and is back in its slow breathing by here. */
  settle: 760,
  /** The bite's number goes up (the last of the mist lands in the eater). */
  hit: SHARD.hit,
  /** After the LAST bite's number goes up it starts to let go this much later, and is gone this much later. */
  letGoFrom: 120,
  letGo: 460,
  /** His card dips this much as he draws in, and swells this much as he breathes out. */
  dip: 0.025,
  swell: 0.05,
} as const;

/** One feast: when each bite starts, ms from the play's start (the first is 0, or how late the Consume starts). */
export interface BreathPlan { bites: readonly number[] }

/** When the last bite's number goes up. */
export const lastHit = (p: BreathPlan): number => (p.bites.length ? p.bites[p.bites.length - 1]! : 0) + BREATH.hit;
/** When the whole play is over. */
export const breathEnd = (p: BreathPlan): number => lastHit(p) + BREATH.letGo;

/** How strongly the aura is up at `t`, 0 to 1: it opens as the feast starts and lets go after the last number goes up. */
export function breathOn(p: BreathPlan, t: number): number {
  const L = lastHit(p);
  return sst(0, BREATH.open, t) * (1 - sst(L + BREATH.letGoFrom, L + BREATH.letGo, t));
}

/** How far out the aura breathes at `t`, 0 (drawn in tight to his rim) to 1 (breathed out). Slow breathing between bites. */
export function breathLevel(p: BreathPlan, t: number): number {
  let br = 0.5 + 0.5 * Math.sin(t * 0.0045);
  for (const b of p.bites) {
    const u = t - b;
    if (u < -60 || u > BREATH.settle) continue;
    br = u < BREATH.burst ? lerp(br, 0, eIO(seg(u, 0, BREATH.burst)))
      : u < BREATH.out ? eOut(seg(u, BREATH.burst, BREATH.out))
      : lerp(1, br, seg(u, BREATH.out, BREATH.settle));
  }
  return br;
}

/** His card's size at `t` (1 = its own): a small dip as he draws in to each bite, a small swell as he breathes it out. */
export function breathScale(p: BreathPlan, t: number): number {
  let s = 1;
  for (const b of p.bites) {
    const u = t - b;
    s *= 1 - BREATH.dip * bump(u, 0, BREATH.burst * 2) + BREATH.swell * bump(u, BREATH.burst, BREATH.out);
  }
  return s;
}

/** The ms after a bite's start at which its out-breath wave leaves his rim. */
export const waveAt = (b: number): number => b + BREATH.burst;
