/**
 * RED RAKE, its times (R-FX-RED-RAKE-01, owner 2026-12-22: "Red Rake: Savage"). The one effect for anything that deals damage to
 * your OWN minions and has no effect of its own: a minion today (Hawg, Eatah), a rune, a spell or a hero power later. Damage only:
 * whatever the card does next (a buff, a summon, a death) plays its own effect.
 *
 * Pure and picture-free: the callers, the picture and the tests read it with nothing drawn behind it. All times are ms at 1x from the
 * moment the damage is dealt; all lengths are in the picture's units (a card's frame is 190 wide).
 *
 * The source flares, then throws one thin red streak at every damaged minion. The streaks are TIMED TO ARRIVE TOGETHER: the far ones
 * leave first, so the arrivals are only `snap` apart, nearest first (Mike: the cascade should look nearly instant). As a streak
 * arrives a blade of red light slices in across the card (`slice` ms), and when the blade is through the hit lands: that is `hit`,
 * and the moment the minion's Health goes down (R-REALTIME-STATS-01).
 */
import { RX, RY } from '../tribeBuff/tribeKit';

export const RAKE = {
  /** The source flares until here, then the streaks leave. */
  go: 140,
  /** A streak's speed, units per ms. */
  speed: 4.2,
  /** Arrivals are this far apart, nearest first. */
  snap: 18,
  /** The blade slices in across the card over this long; the hit lands as it ends. */
  slice: 125,
  /** After the last hit everything is gone by this much later. */
  tail: 460,
  /** A struck card is knocked this far back along the cut (units), and its flinch lasts this long. */
  kick: 17,
  flinch: 360,
  /** A minion that is the source swells this much as it flares. */
  swell: 0.07,
} as const;

/** Where the damage comes from: a point (a rune's badge, the pointer), or a minion (`k`: how big it is drawn, 1 = its own size). */
export interface RakeFrom { x: number; y: number; point: boolean; k?: number }
/** One cut. `i`: which target (the caller's order). `order`: nearest first. `t0`: its streak leaves; `land`: it arrives and the blade
 *  starts across the card; `hit`: the blade is through. `ang`: the cut's direction. `from`: where its streak leaves from, or null when
 *  the source cuts ITSELF (no streak: the blade starts on it). */
export interface RakeCut { i: number; order: number; x: number; y: number; t0: number; land: number; hit: number; ang: number; from: readonly [number, number] | null }
export interface RakePlan { cuts: readonly RakeCut[]; first: number; last: number; end: number }

/** The source's own slot, give or take: a target this close to a minion source IS the source. */
const SELF = 4;
/** The cut climbs away from the source: up and to the right for a minion on its right, up and to the left on its left. */
const CUT_ANGLE = -0.82;

/** Every cut of one cast. No targets: an empty plan, and nothing plays. */
export function planRake(S: RakeFrom, targets: readonly { x: number; y: number }[]): RakePlan {
  const k = S.k ?? 1;
  const leave = (c: { x: number; y: number }): readonly [number, number] | null => {
    if (S.point) return [S.x, S.y];
    if (Math.hypot(c.x - S.x, c.y - S.y) < SELF) return null;
    const a = Math.atan2(c.y - S.y, c.x - S.x);
    return [S.x + Math.cos(a) * RX * k * 1.02, S.y + Math.sin(a) * RY * k * 1.02];
  };
  const far = targets.map((c, i) => { const from = leave(c); return { c, i, from, dist: from ? Math.hypot(c.x - from[0], c.y - from[1]) : 0, mid: Math.hypot(c.x - S.x, c.y - S.y) }; })
    .sort((a, b) => a.mid - b.mid || a.i - b.i);
  const most = far.reduce((m, f) => Math.max(m, f.dist), 0);
  const cuts = far.map(({ c, i, from, dist }, order): RakeCut => {
    const t0 = RAKE.go + (most - dist) / RAKE.speed + order * RAKE.snap, land = t0 + dist / RAKE.speed;
    return { i, order, x: c.x, y: c.y, t0, land, hit: land + RAKE.slice, ang: (Math.sign(c.x - S.x) || 1) > 0 ? CUT_ANGLE : Math.PI - CUT_ANGLE, from };
  });
  const first = cuts.length ? cuts[0]!.hit : 0, last = cuts.length ? cuts[cuts.length - 1]!.hit : 0;
  return { cuts, first, last, end: cuts.length ? last + RAKE.tail : 0 };
}
/** When each target's Health goes down, in the caller's order. */
export const rakeHits = (p: RakePlan): number[] => { const out: number[] = []; for (const c of p.cuts) out[c.i] = c.hit; return out; };

/** How a struck card moves `b` ms after its hit: knocked back along the cut, and a small shake. */
export function flinchAt(b: number, ang: number): { x: number; y: number; rot: number } {
  if (b < 0 || b >= RAKE.flinch) return { x: 0, y: 0, rot: 0 };
  const kk = RAKE.kick * Math.exp(-b * 0.014) * Math.cos(b * 0.034);
  return { x: Math.cos(ang) * kk, y: Math.sin(ang) * kk, rot: 0.022 * Math.exp(-b * 0.014) * Math.sin(b * 0.05) };
}
/** How red a struck card is `b` ms after its hit, 0 to 1. */
export const flushAt = (b: number): number => (b < 0 ? 0 : 0.55 * Math.exp(-b * 0.016));
/** A minion source's size at `t`: a small swell as it flares. */
export const swellAt = (t: number): number => { const u = (t - (RAKE.go - 70)) / 190; return u <= 0 || u >= 1 ? 1 : 1 + RAKE.swell * Math.sin(Math.PI * u); };

// ───────────────────────────────────────────── its sound ─────────────────────────────────────────────
/**
 * ONE SET OF SOUNDS FOR THE WHOLE CAST, never one per minion (Mike 2026-12-22: layered thuds rattled). A quiet whoosh as the source
 * flares, one slice just before the first hit, one axe thud on the first hit. Mike chose them by ear on the concept page ("Slice and
 * axe"); the levels are the page's, brought to the game's the way the tribe buffs' are (`tribeMix.ts`).
 *
 * `[ms at 1x from the cast, clip, level, rate, seconds into the clip]`: each starts early enough that what is HEARD (the clip's
 * loudest moment, or its first sound) is where the page has it. A clip that would have to start before the cast is entered part way in.
 */
export type RakeCue = readonly [number, string, number, number, number];
/** clip → [first sound, loudest moment, loudness], as measured for the page. */
const CLIPS = { 'fx/flurry-whoosh': [0.04, 0.12, 0.31], 'fx/execute-slice': [0.14, 0.28, 0.34], 'fx/axe-thud-b': [0, 0, 0.38] } as const;
export const RAKE_CLIPS = Object.keys(CLIPS) as readonly (keyof typeof CLIPS)[];
const cue = (ms: number, clip: keyof typeof CLIPS, level: number, rate: number, onLoudest: boolean): RakeCue => {
  const [first, loud, rms] = CLIPS[clip], at = ms - ((onLoudest ? loud : first) / rate) * 1000;
  return [Math.max(0, at), clip, level * Math.min(3.2, 0.17 / Math.max(0.02, rms)) * 0.62, rate, at < 0 ? (-at / 1000) * rate : 0];
};
/** The cast's three sounds, from when its first hit lands. */
export function rakeCues(firstHit: number): readonly RakeCue[] {
  const h = Math.round(firstHit / 30) * 30;
  return [cue(RAKE.go, 'fx/flurry-whoosh', 0.2, 1.15, true), cue(h - 30, 'fx/execute-slice', 0.62, 1, true), cue(h, 'fx/axe-thud-b', 0.85, 1, false)];
}
