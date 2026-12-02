/**
 * SKIN FINISH (SPIKE): which skins wear a finish, and the maps each one reads. Keyed by the skin's ART URL, the one
 * thing `Card` already has in hand, so a finish follows the skin onto every surface that draws it (shop, board, hand,
 * combat, Inspect, the Collection's card preview) with one `Map.get` and no new prop.
 *
 * A finished skin needs three maps beside it in `./maps` (`<art key>-emboss|edges|shine.webp`), built from its art by
 * `node scripts/skin-finish-maps.cjs <art> packages/ui/src/skinFinish/maps`.
 */
import { cosmeticOf } from '@game/progression';
import { skinArtOf } from '../skins/skinArt';

export interface SkinFinishMaps { emboss: string; edges: string; shine: string; subject: string; background: string }

/** The skins under test. */
const FINISHED_SKINS: readonly string[] = ['skin_sylus_4']; // 8 Bit Sylus

const MAP_FILES = import.meta.glob('./maps/*.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const mapUrl = (key: string, kind: keyof SkinFinishMaps): string | undefined => MAP_FILES[`./maps/${key}-${kind}.webp`];

/** The shared fleck texture the holo's glitter layer shows through (scripts/skin-finish-glitter.cjs). */
export const GLITTER_URL: string | undefined = MAP_FILES['./maps/glitter.webp'];

let byArt: Map<string, SkinFinishMaps> | null = null;

function build(): Map<string, SkinFinishMaps> {
  const m = new Map<string, SkinFinishMaps>();
  for (const id of FINISHED_SKINS) {
    const def = cosmeticOf(id);
    const art = skinArtOf(def);
    const key = def?.assets.art;
    if (!art || !key) continue;
    const emboss = mapUrl(key, 'emboss'), edges = mapUrl(key, 'edges'), shine = mapUrl(key, 'shine');
    const subject = mapUrl(key, 'subject'), background = mapUrl(key, 'background');
    if (emboss && edges && shine && subject && background) m.set(art, { emboss, edges, shine, subject, background });
  }
  return m;
}

/** The finish maps for a piece of card art, or undefined when that art wears no finish (nearly always). */
export function skinFinishFor(artUrl: string | undefined): SkinFinishMaps | undefined {
  if (!artUrl) return undefined;
  return (byArt ??= build()).get(artUrl);
}

/** The art url of the first skin under test (the lab's preview card). */
export function finishSampleArt(): { skinId: string; cardId: string; art: string } | null {
  for (const id of FINISHED_SKINS) {
    const def = cosmeticOf(id);
    const art = skinArtOf(def);
    if (def?.target && art) return { skinId: id, cardId: def.target.id, art };
  }
  return null;
}
