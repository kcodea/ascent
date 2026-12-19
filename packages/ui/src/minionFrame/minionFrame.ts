import type { Tribe } from '@game/core';
import cfg from './minionFrames.json';

/**
 * WHICH FRAME IMAGE A MINION WEARS (owner 2026-11-30: the new layered frames).
 *
 * Every non-Taunt minion wears one pre-built image: the ring (silver, or gold when Gilded) with a gem in its tribe's
 * colour on each side, and no top gem (owner 2026-12-01). A two-tribe minion shows both tribes on BOTH sides, as a
 * pair: its first tribe's gem above its second's, the two stones touching.
 * The images are built from the layered source art by `npm run frames:build` (scripts/build-minion-frames.mjs),
 * which reads the same `minionFrames.json` this module does, so the names here and the files on disk cannot drift
 * (minionFrame.test.ts checks every name this can return exists).
 *
 * The frame follows the `tribe` / `tribe2` the card VIEW carries, and never reads "all tribes". The view folds tribes
 * gained in play into those two fields, and a GAINED tribe shows on the side gems (owner 2026-12-02: "Yes a tribe
 * gained should be reflected in the gems on the side", R-FRAME-GEMS-GAINED-01), so the build makes an image for EVERY
 * two-tribe pairing (`builtPairs`): each printed order, plus one order of every pairing no card prints.
 */
const PAIRS: ReadonlySet<string> = new Set(builtPairs(cfg).map(([a, b]) => `${a}-${b}`));

/** Every two-tribe look the build makes, as [upper gem, lower gem]: each pairing a card prints (`cfg.pairs`, in its
 *  printed order), then, for every two named tribes no card prints together in either order, one image in the
 *  `gemColour` order. scripts/build-minion-frames.mjs mirrors this; minionFrame.test.ts checks every file exists. */
export function builtPairs(c: { pairs: string[][]; gemColour: Record<string, string> }): [string, string][] {
  const out = c.pairs.map(([a, b]) => [a, b] as [string, string]);
  const has = new Set(out.map(([a, b]) => `${a}-${b}`));
  const named = Object.keys(c.gemColour).filter((t) => t !== 'neutral');
  for (let i = 0; i < named.length; i++) for (let j = i + 1; j < named.length; j++) {
    const a = named[i]!, b = named[j]!;
    if (!has.has(`${a}-${b}`) && !has.has(`${b}-${a}`)) out.push([a, b]);
  }
  return out;
}

/** The built frame for a minion, as a public path (`frames/minion/silver-beast.webp`). Two tribes always show as a
 *  pair: the printed order when a card prints it, else the one order the build made. `style` is the player's frame
 *  setting (minionFrameStyle.ts): Classic wears the 0.2.30 oval of the same name from `frames/minion-classic/`. */
export function minionFrameFile(tribe: Tribe | undefined, tribe2: Tribe | undefined, golden: boolean, style: 'ring' | 'classic' = 'ring'): string {
  // each folder is written out whole so the public-art list (apps/web/publicArt.ts) sees both referenced
  return style === 'classic' ? `frames/minion-classic/${lookOf(tribe, tribe2, golden)}.webp` : `frames/minion/${lookOf(tribe, tribe2, golden)}.webp`;
}

/** The built TAUNT shield for a minion (`frames/taunt/silver-beast.webp`): the same looks and the same fallback as the
 *  oval, on the heater shield (owner 2026-12-01). */
export function tauntFrameFile(tribe: Tribe | undefined, tribe2: Tribe | undefined, golden: boolean): string {
  return `frames/taunt/${lookOf(tribe, tribe2, golden)}.webp`;
}

/** `<set>-<tribe>` or `<set>-<a>-<b>`. Neutral has no gem of its own, so a neutral minion with a second tribe wears
 *  that tribe alone. */
function lookOf(tribe: Tribe | undefined, tribe2: Tribe | undefined, golden: boolean): string {
  const set = golden ? 'gilded' : 'silver';
  let first: string = tribe ?? 'neutral';
  let second: string | undefined = tribe2 && tribe2 !== first && tribe2 !== 'neutral' ? tribe2 : undefined;
  if (first === 'neutral' && second) { first = second; second = undefined; }
  if (!second) return `${set}-${first}`;
  if (PAIRS.has(`${first}-${second}`)) return `${set}-${first}-${second}`;
  if (PAIRS.has(`${second}-${first}`)) return `${set}-${second}-${first}`;
  return `${set}-${first}`; // a tribe the frame config has no gem for
}

/** The tier badge for a card, as a public path (`frames/tier/silver-3.webp`), in the player's medallion style
 *  (R-TIER-BADGE-STYLE-01, `tierBadgeStyle.ts`; the numbered shield by default), gold when Gilded.
 *  Only tiers 1 to 7 have one (Card.tsx shows a text pill for anything else). Each style's path is written out whole so
 *  the public-art list (apps/web/publicArt.ts) sees every folder referenced. */
export function tierBadgeFile(tier: number, golden: boolean, style: 'shield' | 'metal' | 'orb' | 'plate' | 'pip' = 'shield'): string {
  const metal = golden ? 'gilded' : 'silver';
  switch (style) {
    case 'metal': return `frames/tier-metal/${metal}-${tier}.webp`;
    case 'orb': return `frames/tier-orb/${metal}-${tier}.webp`;
    case 'plate': return `frames/tier-plate/${metal}-${tier}.webp`;
    case 'pip': return `frames/tier-pip/${metal}-${tier}.webp`;
    default: return `frames/tier/${metal}-${tier}.webp`;
  }
}
