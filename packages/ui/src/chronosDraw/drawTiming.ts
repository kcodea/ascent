/**
 * CHRONOS, DRAWING IN TIME (R-CHRONOS-DRAW-01), its times. The owner's pick (2026-12-20): Chronos channels each End of Turn
 * repeat he adds. All times are ms of the effect's own clock at 1x, relative to the moment the repeated effect starts (0).
 * The first, normal fire of an effect gets nothing; a repeat opens `IN` before it starts and lets go `OUT` after (or when the
 * repeated effect is really done, if that is later).
 */
export const DRAW = {
  /** He rises and the light starts flowing in. */
  in: -450,
  /** The faint second selves slide out of the minion… */
  selves: -420,
  /** …and fold back into it in four quick steps, a small ring each (the last one brighter). */
  ticks: [-200, -145, -90, -35] as const,
  /** He lets go (at the latest repeat's start + this, or when it is done). */
  out: 600,
  /** After letting go, his glow is gone in this long, and the one ring he lets out in `ringMs` from `out - 60`. */
  fade: 110,
  ringMs: 340,
} as const;

/** How long after the release everything is gone. */
export const TAIL_MS = DRAW.ringMs - 60;

/** One repeat in a channel: when it starts (ms from the channel's start), how long its lead-in is (450 at most: shorter when the
 *  repeat comes sooner after what played before it), and the minion it repeats (null: a rune, a quest or the hero). */
export interface DrawRepeat { at: number; lead: number; minion: string | null }
/** One channel: Chronos drawing in one or more repeats in a row, then letting go once at `release` (ms from its start). */
export interface DrawPlan { chronos: string; repeats: DrawRepeat[]; release: number }

/** The lead-in time `q` (ms before a repeat with a lead-in of `lead`) on the 450 ms clock the look was drawn on. */
export const onLeadClock = (q: number, lead: number): number => (q < 0 && lead > 0 && lead < -DRAW.in ? (q * -DRAW.in) / lead : q);

/** When the whole play is over, from its start. */
export const playEnd = (p: DrawPlan): number => p.release + TAIL_MS;

/** The repeat whose lead-in or effect is playing at `t`, and where in it (on the lead-in clock). */
export function repeatAt(p: DrawPlan, t: number): { i: number; q: number } | null {
  for (let i = p.repeats.length - 1; i >= 0; i--) {
    const r = p.repeats[i]!;
    if (t >= r.at - r.lead) return { i, q: onLeadClock(t - r.at, r.lead) };
  }
  return null;
}

/** The sound of one channel: `[ms from its start, clip, gain, rate]`, one swell before each repeat and its four quiet ticks. */
export function drawSounds(p: DrawPlan, mix: { swell: readonly [string, number]; ticks: ReadonlyArray<readonly [string, number, number]> }): Array<[number, string, number, number]> {
  const out: Array<[number, string, number, number]> = [];
  for (const r of p.repeats) {
    const k = Math.min(1, r.lead / -DRAW.in);
    out.push([r.at - r.lead, mix.swell[0], mix.swell[1], 1]);
    DRAW.ticks.forEach((h, i) => { const tk = mix.ticks[i]; if (tk) out.push([r.at + h * k, tk[0], tk[1], tk[2]]); });
  }
  return out.sort((a, b) => a[0] - b[0]);
}
