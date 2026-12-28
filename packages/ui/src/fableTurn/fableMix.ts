/**
 * FABLE'S SOUNDS (R-FX-FABLE-01), all from clips the game already has. Two mixes for each change: 0 leans on magic, 1 on the thing that
 * hits him. [ms, clip, level, rate, seconds into the clip, seconds played, fade out ms].
 */
import type { CutCue } from '../cleanCut/cutSound';
import type { FableScene } from './fableDraw';

const c = (at: number, clip: string, gain: number, rate = 1, len = 10): CutCue => [at, `fx/${clip}`, gain, rate, 0, len, 80];
/** His light comes on: every change starts with it. */
const lit = c(0, 'multicast-shimmer', 0.3, 1.1);
/** The legend is down. */
const down = (at: number, z = 1): CutCue[] => [c(at, 'evolve-land-b', 0.55 * z, 0.95), c(at + 5, 'evolve-reveal-b', 0.42 * z, 1)];

export const FABLE_MIX: Readonly<Record<FableScene, readonly [readonly CutCue[], readonly CutCue[]]>> = {
  dragonslayer: [[lit, c(300, 'reaping-slash', 0.45, 0.95), c(330, 'gen-ignite', 0.4, 1.1), ...down(540), c(820, 'evolve-land-b', 0.3, 1.2)], [lit, c(240, 'dragon-growl', 0.4, 1.15, 0.9), c(310, 'execute-slice', 0.5, 0.9), c(535, 'gen-ignite', 0.5, 0.9), ...down(545)]],
  king: [[lit, c(230, 'evolve-charge-b', 0.35, 1.2), c(430, 'glass-pop', 0.3, 1.5), ...down(640, 1.1), c(1000, 'reveal-shimmer', 0.25, 1.3)], [lit, c(215, 'evolve-whoosh-b', 0.35, 1), c(430, 'crit-shing', 0.3, 1.1), c(638, 'sonic-thump', 0.5, 0.95), ...down(642)]],
  undying: [[c(0, 'reaping-drain', 0.3, 1.1, 0.8), c(420, 'reaping-crack', 0.45, 0.9), c(440, 'rise-wisp', 0.4, 1), ...down(800, 1.1)], [c(0, 'evolve-whoosh-e', 0.3, 0.7), c(415, 'heavy-rock-impact', 0.45, 0.9), c(440, 'rise-wisp', 0.35, 0.8), c(800, 'sonic-thump', 0.55, 0.85), ...down(805)]],
  archmage: [[lit, c(60, 'stars-rise', 0.3, 1.2), c(420, 'glass-pop', 0.4, 0.8), ...down(700)], [lit, c(170, 'evolve-charge-b', 0.35, 1), c(415, 'mirrorwing', 0.4, 1), c(560, 'sonic-whoomp', 0.35, 1.1), ...down(700)]],
  merchantprince: [[lit, c(170, 'glass-pop', 0.4, 1.7), c(180, 'evolve-whoosh-e', 0.35, 1.3), c(420, 'evolve-whoosh-e', 0.25, 1.6), c(640, 'evolve-whoosh-e', 0.25, 1.5), ...down(860)], [lit, c(170, 'crit-shing', 0.35, 1.4), c(180, 'metal-woosh', 0.3, 1.4), c(860, 'metal-woosh', 0.25, 0.9), ...down(860, 1.1)]],
  bard: [[lit, ...[0, 1, 2, 3, 4].map((i) => c(330 + i * 46, 'glass-pop', 0.32, [0.75, 0.94, 1.12, 1.5, 1.88][i]!)), c(560, 'chorusdrake-chord', 0.5, 1, 1.2), c(565, 'evolve-land-b', 0.4, 1.1)], [lit, ...[0, 1, 2, 3, 4].map((i) => c(330 + i * 46, 'glass-sing', 0.25, [0.75, 0.94, 1.12, 1.5, 1.88][i]!, 0.4)), c(560, 'chorusdrake-rally', 0.45, 1, 1.2), ...down(565)]],
  avenger: [[lit, c(120, 'reaping-wind', 0.3, 1.2, 0.8), c(585, 'evolve-whoosh-b', 0.45, 0.9), ...down(610)], [lit, c(110, 'warhost-flap', 0.5, 0.9), c(585, 'warhost-flap', 0.6, 1.15), c(590, 'sonic-whoomp', 0.35, 1), ...down(630)]],
  inventor: [[lit, c(300, 'glass-pop', 0.4, 0.7), c(300, 'evolve-land-b', 0.3, 1.5), c(450, 'glass-pop', 0.45, 0.8), c(450, 'evolve-land-b', 0.35, 1.35), c(650, 'metal-woosh', 0.3, 1), ...down(650, 1.1)], [lit, c(300, 'lode-clang', 0.4, 1.25), c(450, 'lode-clang', 0.45, 1.12), c(650, 'lode-clang', 0.55, 0.95), c(652, 'sonic-thump', 0.4, 1), c(700, 'evolve-reveal-b', 0.4, 1)]],
  warlord: [[lit, c(230, 'taunt-whoosh', 0.35, 1.3), c(330, 'evolve-land-b', 0.35, 1.3), c(460, 'evolve-land-b', 0.4, 1.2), c(560, 'taunt-whoosh', 0.45, 0.9), ...down(680, 1.1)], [lit, c(60, 'warhost-gallop', 0.45, 1.3, 0.65), c(330, 'sonic-thump', 0.35, 1.3), c(460, 'sonic-thump', 0.4, 1.15), c(680, 'stars-howl', 0.4, 1.1, 1), ...down(682)]],
  gembaron: [[lit, c(70, 'glass-creak', 0.35, 1.2), c(500, 'glass-pop', 0.45, 0.8), c(620, 'glass-shatter', 0.45, 1.05), ...down(624)], [lit, c(70, 'prism-form', 0.35, 1.2), c(500, 'heavy-rock-impact', 0.45, 1.2), c(620, 'glass-crash', 0.4, 1.1, 0.9), ...down(624)]],
  innkeeper: [[lit, c(50, 'ink-flood', 0.35, 1.3, 0.5), c(610, 'ink-splat', 0.2, 1.4), c(790, 'ink-splat', 0.25, 1.2), ...down(940)], [lit, c(50, 'glass-swell', 0.3, 1.3, 0.5), c(470, 'ink-splat', 0.3, 1.1), c(935, 'ink-splat', 0.4, 0.8), ...down(942, 1.1)]],
  worldeater: [[lit, c(60, 'evolve-charge-b', 0.35, 0.8, 0.4), c(420, 'snap-bite', 0.55, 0.85), c(560, 'snap-bite', 0.25, 1.1), c(700, 'snap-bite', 0.25, 1.05), c(850, 'evolve-whoosh-b', 0.45, 1), ...down(880)], [lit, c(60, 'big-pull-boom', 0.25, 1.2, 0.4), c(415, 'sonic-thump', 0.5, 0.8), c(420, 'snap-bite', 0.55, 0.75), c(560, 'reaping-crack', 0.25, 0.8), c(700, 'reaping-crack', 0.25, 0.75), c(850, 'sonic-boom', 0.3, 1.1, 0.9), ...down(880)]],
  page: [[c(0, 'pack-card-flip', 0.3, 1.1), c(300, 'heal-puff-e', 0.35, 1.2), c(430, 'multicast-shimmer', 0.28, 1.2)], [c(0, 'pack-slide', 0.3, 1.2, 0.4), c(300, 'glass-pop', 0.3, 1.3), c(430, 'reveal-shimmer', 0.25, 1.3)]],
};
/** Every clip above, once. */
export const FABLE_CLIPS: readonly string[] = [...new Set(Object.values(FABLE_MIX).flatMap((m) => m.flatMap((x) => x.map((q) => q[1]))))];
