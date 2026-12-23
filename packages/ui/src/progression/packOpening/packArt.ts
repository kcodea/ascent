import type { CrateRarity, PackLook } from '@game/progression';
import { packGlowRarity } from './packGlow';

/**
 * PACK WRAPPER ART (owner 2026-11-23: a wrapper per pack rarity). Which pack wears a painted wrapper: the whole pack
 * (tear strip + sleeve body) as one image cut on the `packGeom.ts` template, 600 x 900 webp (2x the pack's 300 x 450
 * base). The strip is the art above the tear line, the body the rest. A look with no entry keeps the placeholder
 * painting (packTextures.ts): the category packs with art are named in `CATEGORY_PACKS`, the themed ones in
 * `THEMED_PACK_ART` (the Launch Pack, owner 2026-11-25). The owner's Secret wrapper ships as a THEMED look
 * (`SECRET_PACK_LOOK_ID`): Secret is not a rarity yet (its role is undecided), so it hangs off the look's id.
 *
 * Each wrapper has a greyscale SHINE MASK (`packShineFor` below) limiting where the holo sheen shows (packHoloMesh.ts).
 */
const BASE = import.meta.env.BASE_URL;

/** A rarity pack's wrapper art, `packs/<rarity>-pack.webp`. */
export const RARITY_PACK_ART: Readonly<Record<CrateRarity, string>> = {
  common: `${BASE}packs/common-pack.webp`,
  rare: `${BASE}packs/rare-pack.webp`,
  epic: `${BASE}packs/epic-pack.webp`,
  legendary: `${BASE}packs/legendary-pack.webp`,
  ancient: `${BASE}packs/ancient-pack.webp`,
};

/** The Secret pack's look id (a themed look until Secret's role is decided) and its wrapper. */
export const SECRET_PACK_LOOK_ID = 'themed-secret';
export const SECRET_PACK_SRC = `${BASE}packs/secret-pack.webp`;

/** The Launch Pack's look id and its wrapper (owner 2026-11-25: wine red, the compass star, the first island at sunrise). */
export const LAUNCH_PACK_LOOK_ID = 'themed-launch';
export const LAUNCH_PACK_SRC = `${BASE}packs/launch-pack.webp`;

/** The Scribble Pack's look id and its wrapper (owner 2026-11-26: crayon purple, the googly-eyed star). */
export const SCRIBBLE_PACK_LOOK_ID = 'themed-scribble';
export const SCRIBBLE_PACK_SRC = `${BASE}packs/scribble-pack.webp`;

/**
 * THE STYLE PACKS (owner 2026-11-26): a wrapper per cosmetic art style, painted in that style. `file` names the art,
 * `packs/<file>-pack.webp`. (The Scribble Pack above is one of them; it keeps its own constants.)
 */
export const STYLE_PACKS: readonly { id: string; file: string; name: string }[] = [
  { id: 'themed-plushie', file: 'plushie', name: 'Plushie Pack' },
  { id: 'themed-8bit', file: 'eightbit', name: '8 Bit Pack' },
  { id: 'themed-voxel', file: 'voxel', name: 'Voxel Pack' },
  { id: 'themed-low-poly', file: 'lowpoly', name: 'Low Poly Pack' },
  { id: 'themed-sketchbook', file: 'sketchbook', name: 'Sketchbook Pack' },
  { id: 'themed-encore', file: 'encore', name: 'Encore Pack' }, // owner 2026-11-27: "here is the art for the encore pack"
  { id: 'themed-crayon', file: 'crayon', name: 'Crayon Pack' }, // owner 2026-11-27: "here is the crayon pack wrapper"
  { id: 'themed-sports', file: 'sports', name: 'Sports Pack' }, // owner 2026-11-27: "here is the sports pack wrapper"
  { id: 'themed-stained-glass', file: 'stainedglass', name: 'Stained Glass Pack' }, // owner 2026-11-27: "i want it stained glass themed"
  { id: 'themed-scifi', file: 'scifi', name: 'Sci-Fi Pack' }, // owner 2026-11-27: "here is the wrapper" (the Sci-Fi Pack)
  { id: 'themed-watercolor', file: 'watercolor', name: 'Watercolor Pack' }, // owner 2026-12-06: "here is the watercolor card pack art"
  { id: 'themed-chibi', file: 'chibi', name: 'Chibi Pack' }, // owner 2026-12-07: "here is the pack zip" (wrapper + hand-made shine mask)
  { id: 'themed-32bit', file: 'thirtytwobit', name: '32 Bit Pack' }, // owner 2026-12-12: "heres the pack art" (shine mask and relief map generated)
  { id: 'themed-holiday', file: 'holiday', name: 'Holiday Pack' }, // owner 2026-12-22, wrapper + hand-made shine mask
];

/**
 * THE CATEGORY PACKS (owner 2026-11-27, the Hero Skin, Minion Skin, Emote and Card Plate wrappers): a wrapper per
 * cosmetic category, by look id (`category-<category>`). `file` names the art, `packs/<file>-pack.webp`.
 */
export const CATEGORY_PACKS: readonly { id: string; file: string; name: string }[] = [
  { id: 'category-hero_skin', file: 'heroskin', name: 'Hero Skin Pack' },
  { id: 'category-minion_skin', file: 'minionskin', name: 'Minion Skin Pack' },
  { id: 'category-emote', file: 'emote', name: 'Emote Pack' },
  { id: 'category-card_plate', file: 'cardplate', name: 'Card Plate Pack' },
  // (owner 2026-11-28, the Portrait Frame, Title and Attack Animation wrappers)
  { id: 'category-portrait_frame', file: 'portraitframe', name: 'Portrait Frame Pack' },
  { id: 'category-title', file: 'title', name: 'Title Pack' },
  { id: 'category-hero_attack', file: 'heroattack', name: 'Attack Animation Pack' },
];
const CATEGORY_PACK_ART: Readonly<Record<string, string>> = Object.fromEntries(CATEGORY_PACKS.map((p) => [p.id, `${BASE}packs/${p.file}-pack.webp`]));

/** Themed looks that wear their own wrapper, by look id. */
export const THEMED_PACK_ART: Readonly<Record<string, string>> = {
  [SECRET_PACK_LOOK_ID]: SECRET_PACK_SRC,
  [LAUNCH_PACK_LOOK_ID]: LAUNCH_PACK_SRC,
  [SCRIBBLE_PACK_LOOK_ID]: SCRIBBLE_PACK_SRC,
  ...Object.fromEntries(STYLE_PACKS.map((p) => [p.id, `${BASE}packs/${p.file}-pack.webp`])),
};

/** The wrapper art for `look`, or null (the placeholder painting): every rarity pack, and the category and themed packs with art. */
export function packArtFor(look: PackLook): string | null {
  if (look.kind === 'themed') return THEMED_PACK_ART[look.id] ?? null;
  if (look.kind === 'category') return CATEGORY_PACK_ART[look.id] ?? null;
  if (look.kind !== 'rarity') return null;
  return RARITY_PACK_ART[packGlowRarity(look)];
}

/** Wrappers (by art file id, `packs/<id>-pack.webp`) that open with NO holo sheen, so ship no shine mask (owner 2026-12-06,
 *  the Watercolor Pack: "this doesnt need a shine"). */
export const NO_SHINE_WRAPPERS: readonly string[] = ['watercolor'];

/**
 * A wrapper's greyscale SHINE MASK (light = the holo shows, dark = matte), or null: `packs/<id>-pack-shine.webp`, 300 x
 * 450 (half the wrapper, aligned 1:1 with it), for every look that wears wrapper art. A first pass is generated from the
 * art by `scripts/pack-shine-masks.cjs`; a hand-painted mask may replace any of them. The holo mesh (packHoloMesh.ts)
 * multiplies its gradient by it.
 */
export function packShineFor(look: PackLook): string | null {
  const art = packArtFor(look);
  if (!art || NO_SHINE_WRAPPERS.some((id) => art.endsWith(`packs/${id}-pack.webp`))) return null;
  return art.replace(/\.webp$/, '-shine.webp');
}
