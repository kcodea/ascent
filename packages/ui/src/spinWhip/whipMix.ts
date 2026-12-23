/**
 * SPINETAIL'S SPIN WHIP IN SOUND, the owner-picked "Arrow, heal and pulse" (R-SPINETAIL-WHIP-01, 2026-12-22). Arrows fly as each
 * side's needles leave his tail, an arrow lands with a low thump as each ally's first needle goes in, and two soft heal puffs and a
 * pulse sound as the spines burst. Picked by ear: the clips and the balance between them are the concept's, unchanged.
 *
 * A cue says when its clip is HEARD (ms at 1x from the Shout): the concept starts a clip early by how long it takes to reach its
 * loudest moment (`lead`, seconds), and plays it at its level x .17 / its loudness. Every gain is then 1.2 of that, level with the
 * game's other special effects (the same step Dawnclaw's concept took, owner 2026-12-19).
 *
 * In this folder, not in sfx.ts, so a phone decodes these ahead only when Spinetail is in play (`CARD_FX_CLIPS`).
 */
import { whipRelease } from './whipTiming';

/** When the clip starts (ms at 1x), the clip, gain, rate. */
export type WhipCue = readonly [number, string, number, number];
const LEVEL = 1.2;
/** The clip, .17 / its loudness, and how long into it its loudest moment is (0: it is heard from its start). */
const FLY = ['fx/arrow-fly-a', 0.17 / 0.598, 0.14] as const, THUMP = ['fx/arrow-thump-a', 0.17 / 0.81, 0.02] as const, LOW = ['fx/sonic-thump', 0.17 / 0.33, 0.08] as const;
const PUFF_E = ['fx/heal-puff-e', 0.17 / 0.856, 0] as const, PUFF_F = ['fx/heal-puff-f', 0.17 / 0.552, 0] as const, PULSE = ['triggerpulse', 0.17 / 0.385, 0.22] as const;
export const WHIP_CLIPS: readonly string[] = [FLY, THUMP, LOW, PUFF_E, PUFF_F, PULSE].map((c) => c[0]);
const cue = (at: number, c: readonly [string, number, number], level: number, rate: number): WhipCue => [Math.max(0, at - (c[2] * 1000) / rate), c[0], level * c[1] * LEVEL, rate];
/** At most this many landings sound in one cast, and this many bursts. */
export const MOST_THUMPS = 6, MOST_BURSTS = 2;

/** One cast. `sides`: the sides he has an ally on (-1 left, 1 right). `hits`: when each ally's first needle lands, and `bursts`: when
 *  each one's spines burst, both in row order. */
export function whipMix(sides: readonly number[], hits: readonly number[], bursts: readonly number[]): WhipCue[] {
  const hs = [...new Set(hits.map((h) => Math.round(h / 16) * 16))].slice(0, MOST_THUMPS), bs = [...new Set(bursts.map((b) => Math.round(b / 40) * 40))].slice(0, MOST_BURSTS);
  return [
    ...sides.flatMap((d) => [cue(whipRelease(d) + 24, FLY, 0.5, 1.12), cue(whipRelease(d) + 50, FLY, 0.22, 1.3)]),
    ...hs.flatMap((h, i) => [cue(h, THUMP, 0.78, 0.86 + 0.05 * (i % 3)), cue(h, LOW, 0.4, 0.8)]),
    ...bs.flatMap((b, i) => [cue(b - 20, PUFF_E, 0.2 - 0.06 * i, 1 + 0.05 * i), cue(b - 20, PUFF_F, 0.2 - 0.06 * i, 1 + 0.05 * i), cue(b, PULSE, 0.46 - 0.14 * i, 1 + 0.06 * i)]),
  ];
}
