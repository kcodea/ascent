/**
 * THE CORE'S SOUNDS (R-FX-CORE-SHARD-01), the "Crystal" mixes of the concept page: [ms, clip, level, rate, seconds into the clip, seconds
 * played, fade out ms]. A Shard ends on its own sound (`OWN`).
 */
import type { CutCue } from '../cleanCut/cutSound';
import { FEED, SHARD, STIR, WAKE } from './coreShardDraw';

const cue = (at: number, clip: string, gain: number, rate: number): CutCue => [at, clip, gain, rate, 0, 10, 60];
const OWN: Record<string, readonly [string, number, number]> = {
  shard_stone: ['fx/heavy-rock-impact', 0.3, 1.1], shard_pulse: ['fx/reveal-shimmer', 0.4, 1.1], shard_ember: ['fx/gen-ignite', 0.35, 1.1],
  shard_battle: ['fx/metal-woosh', 0.4, 1.15], shard_surge: ['fx/rr-zap', 0.35, 1], shard_giant: ['fx/sonic-thump', 0.4, 1],
  shard_mirror: ['fx/reveal-shimmer', 0.4, 1.35], shard_frothing: ['fx/multicast-shimmer', 0.35, 0.8],
  shard_spellbound: ['fx/multicast-shimmer', 0.4, 1.35], shard_hungry: ['fx/gen-ignite', 0.45, 0.8], shard_tampered: ['fx/reveal-shimmer', 0.4, 0.85],
  shard_twin: ['fx/reveal-shimmer', 0.4, 1.2], shard_resonant: ['fx/reaping-orb', 0.45, 1.1],
  shard_boundless: ['fx/multicast-shimmer', 0.4, 1],
};
export function shardMix(id: string): CutCue[] {
  const own = OWN[id];
  return [cue(0, 'fx/multicast-shimmer', 0.35, 1.1), cue(SHARD.out - 40, 'fx/evolve-whoosh-e', 0.35, 1.1), cue(SHARD.set, 'fx/glass-pop', 0.5, 1.1),
    cue(SHARD.climb - 10, 'fx/evolve-charge-b', 0.35, 1.4), cue(SHARD.land, 'fx/evolve-land-b', 0.5, 1),
    ...(own ? [cue(SHARD.land + 15, own[0], own[1], own[2])] : [])];
}
/** The row is full: one shimmer, on the pulse. */
export const stirMix = (): CutCue[] => [cue(STIR.beat, 'fx/reveal-shimmer', 0.4, 0.95)];
/** The Shop feeds the Shards: once for all of them (R-FX-SHARD-UP-01). The Upgrade button's own sound plays under it. */
export const feedMix = (): CutCue[] => [cue(0, 'fx/multicast-shimmer', 0.35, 1.1), cue(50, 'fx/evolve-whoosh-e', 0.32, 1.25), cue(FEED.hit, 'fx/glass-pop', 0.45, 1), cue(FEED.hit + 10, 'fx/reveal-shimmer', 0.35, 1.2)];
/** Shards a spell dealt into the Shop: once for all of them, `hit` is when the first lands. The deal's own thuds play under it. */
export const dealtMix = (cut: boolean, hit: number): CutCue[] => [...(cut ? [cue(0, 'fx/multicast-shimmer', 0.32, 1.15)] : []), cue(hit, 'fx/glass-pop', 0.42, cut ? 1 : 0.9), cue(hit + 20, 'fx/reveal-shimmer', 0.32, 1.1)];
export const wakeMix = (n: number): CutCue[] => [
  ...Array.from({ length: n }, (_, i) => cue(WAKE.first + i * WAKE.step, 'fx/glass-pop', 0.28, 0.85 + i * 0.09)),
  cue(420, 'fx/evolve-charge-b', 0.4, 1.1), cue(WAKE.rush, 'fx/taunt-whoosh', 0.4, 1.2), cue(WAKE.slam, 'fx/evolve-land-b', 0.6, 0.9), cue(WAKE.slam + 5, 'fx/evolve-reveal-b', 0.5, 1),
];
export const CORE_CLIPS: readonly string[] = [...new Set([...Object.keys(OWN).flatMap(shardMix), ...stirMix(), ...feedMix(), ...dealtMix(true, 0), ...wakeMix(6)].map((c) => c[1]))];
