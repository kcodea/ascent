/**
 * SPINETAIL'S SPIN WHIP, its clock (R-SPINETAIL-WHIP-01, owner 2026-12-22: the "Spin Whip" concept). Pure and picture-free: the Shop's
 * numbers, the fight's beat clock and the tests read it with nothing drawn behind it.
 *
 * One fire of his Shout, in ms at 1x from its start: he coils (0 to `go`), spins twice (`go` to `go + dur`), and on the second spin
 * his tail lets three bone needles go at every ally as it passes their side (left first). A needle flies dead straight at `speed`. An
 * ally loses its Health when its FIRST needle lands (`whipHitAt`) and gets its +1/+1 when its spines burst, `hold` after its LAST
 * needle (`whipBurstAt`). He takes his own hit half way round the spin and bursts `hold` after he stops.
 */
import type { CombatEvent } from '@game/core';
import type { Moment } from '../choreo/compile';

export const SPINETAIL_ID = 's6_b_spinetail';
/** A Season 1 card of its own, not a fork of an older one: its id is the whole of it. */
export const isWhipGiver = (cardId: string | null | undefined): boolean => cardId === SPINETAIL_ID;

/** The approved concept's numbers. Units: a card's frame is 190 wide. */
export const WHIP = {
  /** He starts to spin. */ go: 190, /** Both spins. */ dur: 270,
  /** Needles an ally. */ n: 3, /** Half the fan, radians. */ cone: 0.62, /** How far apart they land, up and down. */ land: 26, /** One after the other. */ stag: 14,
  /** A needle's length. */ size: 124, /** Stuck, before they burst. */ hold: 260, /** A trail, in needle lengths. */ trail: 1.25,
  lines: 5, spl: 5, /** Units a ms. */ speed: 3.8, kick: 10,
  /** How long after its last burst a play is gone. */ tail: 820,
  /** A second fire of the same Shout (Gilded, a repeat) starts this long after the one before: he has just stopped. */ fireGap: 520,
} as const;
export const WHIP_SPUN = WHIP.go + WHIP.dur;
/** When his tail passes that side (`d` -1 left, 1 right) on the second spin. */
export const whipRelease = (d: number): number => WHIP.go + WHIP.dur * (d < 0 ? 0.625 : 0.875);
export const WHIP_SELF_HIT = WHIP.go + WHIP.dur * 0.5, WHIP_SELF_BURST = WHIP_SPUN + WHIP.hold;

/** The sketch's own dice: the same needle is the same every time. */
export const dice = (a: number, b: number): number => { const s = Math.sin((a * 7919 + b * 104729 + 17) * 12.9898) * 43758.5453; return s - Math.floor(s); };
/** One needle: which side it flies to, the angle it leaves his rim at, where it lands from the ally's middle, and when. */
export interface NeedlePlan { d: number; a: number; jx: number; jy: number; size: number; t0: number; t1: number }
/** Needle `i` of the ally `gap` units along the row (negative: to his left). */
export function whipNeedle(gap: number, i: number): NeedlePlan {
  const d = gap < 0 ? -1 : 1, v = WHIP.n > 1 ? i / (WHIP.n - 1) - 0.5 : 0, sd = Math.round(Math.abs(gap)) + i * 7;
  const a = (d > 0 ? 0 : Math.PI) + v * WHIP.cone * 1.5 * d, jx = (dice(i, sd) - 0.5) * 10, jy = v * WHIP.land + (dice(i, sd + 1) - 0.5) * 8;
  const len = Math.hypot(gap + jx - Math.cos(a) * 90 * 1.02, jy - Math.sin(a) * 108 * 1.02), t0 = whipRelease(d) + i * WHIP.stag + 8 * dice(i, sd + 2);
  return { d, a, jx, jy, size: WHIP.size * (0.9 + 0.2 * dice(i, sd + 3)), t0, t1: t0 + len / WHIP.speed };
}
const needles = (gap: number): NeedlePlan[] => Array.from({ length: WHIP.n }, (_, i) => whipNeedle(gap, i));
/** The ally loses its Health: its first needle is in. */
export const whipHitAt = (gap: number): number => Math.min(...needles(gap).map((n) => n.t1));
/** The ally's spines burst: its number goes up. */
export const whipBurstAt = (gap: number): number => Math.max(...needles(gap).map((n) => n.t1)) + WHIP.hold;
/** A card's place in the row when nothing can be measured: cards stand about this far apart. */
export const WHIP_PITCH = 204;

// ───────────────────────────────────────────── in a fight ─────────────────────────────────────────────
/** What a moment of the fight is to a Spin Whip: his `hits`, or one of the two waves of his `gain`. */
export type WhipBeat = 'hits' | 'gain';
type Waved = CombatEvent & { wave?: number; source?: string };
/** Whose whip this moment is (his uid), and which part. Null: it is not one. His hits and gains are the only waved events he sources. */
export function whipBeatOf(m: { start: number; end: number }, events: readonly CombatEvent[], cardOf: (uid: string) => string | undefined): { giver: string; beat: WhipBeat } | null {
  const e = events[m.start] as Waved | undefined;
  if (!e || (e.type !== 'dmg' && e.type !== 'buff' && e.type !== 'shield') || e.wave === undefined || !e.source || !isWhipGiver(cardOf(e.source))) return null;
  return { giver: e.source, beat: e.type === 'buff' ? 'gain' : 'hits' };
}
/** Mark every moment of a fight that is part of a Spin Whip, so the beat clock can pace it (`whipHoldMs`). */
export function tagWhipBeats<T extends Moment>(beats: T[], events: readonly CombatEvent[], cardOf: (uid: string) => string | undefined): T[] {
  for (const m of beats) { const w = whipBeatOf(m, events, cardOf); if (w) m.whip = w; }
  return beats;
}
/** The fight's clock around one (ms at 1x): the Shout is called, the hits show `lead` into his spin (just before he is hit himself), the
 *  two waves of the gain `hits` and `gain` after that, and every number then waits for its own needle or its own burst. */
export const WHIP_CLOCK = { lead: 300, hits: 210, gain: 15, again: 500 } as const;
/** The wait before `next` shows when it or `shown` is part of a Spin Whip; null: the clock's own. Never longer than the clock's. */
export function whipHoldMs(next: Moment, shown: Moment | undefined, spd: number): number | null {
  if (!shown) return null;
  const a = shown.whip, b = next.whip;
  if (b?.beat === 'hits') return a?.giver === b.giver && a.beat === 'gain' ? WHIP_CLOCK.again / spd : null; // the same Shout again (Gilded): he spins again from here
  if (b?.beat === 'gain' && a?.giver === b.giver) return (a.beat === 'hits' ? WHIP_CLOCK.hits : WHIP_CLOCK.gain) / spd;
  return null;
}
