import { cosmeticOf, type CosmeticDef, type PackCard, type ProgressionProfile } from '@game/progression';
import { equipCosmetic, equipTitle } from '../progressionStore';

/**
 * EQUIP FROM THE PACK'S END SCREEN (owner 2026-11-29: "under each card a button to say Equip (not for dupes)").
 *
 * Which pulled items get the button, whether one is already worn, and the one call that wears it, through the same
 * paths the Collection's Equip uses (`equipCosmetic` / `equipTitle`). No button on a duplicate, and none on an EMOTE
 * (owner 2026-11-29: emotes sit in an eight-position menu, so they are placed in the Collection; a new emote already
 * fills an empty position by itself).
 */

/** The end screen's per-card equip control: `null` = no button; else whether it is worn now. */
export type PackEquipState = 'equip' | 'equipped' | null;

export interface PackEquip {
  /** The button for this pulled card, from the current loadout. */
  state: (card: PackCard) => PackEquipState;
  /** Wear it. Resolves whether the server took it. */
  equip: (card: PackCard) => Promise<boolean>;
}

/** The pulled item when the end screen offers to equip it, else null (a duplicate, an emote, or an unknown id). */
export function equippableDef(card: PackCard): CosmeticDef | null {
  if (card.duplicate) return null;
  const def = cosmeticOf(card.rewardId);
  if (!def || def.category === 'emote') return null;
  if ((def.category === 'hero_skin' || def.category === 'minion_skin') && !def.target) return null;
  return def;
}

/** Whether `def` is what the profile wears in its slot right now. */
export function isWorn(def: CosmeticDef, profile: Pick<ProgressionProfile, 'equippedTitleId' | 'loadout'> | null | undefined): boolean {
  if (!profile) return false;
  const lo = profile.loadout ?? {};
  switch (def.category) {
    case 'title': return profile.equippedTitleId === def.id;
    case 'hero_skin': return !!def.target && lo.heroSkinByHeroId?.[def.target.id] === def.id;
    case 'minion_skin': return !!def.target && lo.minionSkinByCardId?.[def.target.id] === def.id;
    case 'hero_attack': return lo.heroAttack === def.id;
    case 'portrait_frame': return lo.portraitFrame === def.id;
    case 'card_plate': return lo.cardPlate === def.id;
    case 'announcer': return lo.announcer === def.id;
    default: return false;
  }
}

/** Wear `def`: a skin on its hero / card, a title in the title slot, anything else in its account-wide slot. */
export async function wearDef(def: CosmeticDef): Promise<boolean> {
  switch (def.category) {
    case 'title': return equipTitle(def.id);
    case 'hero_skin':
    case 'minion_skin': return def.target ? equipCosmetic(def.category, def.target.id, def.id) : false;
    case 'hero_attack':
    case 'portrait_frame':
    case 'card_plate':
    case 'announcer': return equipCosmetic(def.category, '', def.id);
    default: return false;
  }
}

/** The end screen's equip control for the given profile (the shop re-makes it whenever the profile changes). */
export function packEquipFor(profile: Pick<ProgressionProfile, 'equippedTitleId' | 'loadout'> | null | undefined): PackEquip {
  return {
    state: (card) => {
      const def = equippableDef(card);
      return def ? (isWorn(def, profile) ? 'equipped' : 'equip') : null;
    },
    equip: (card) => {
      const def = equippableDef(card);
      return def ? wearDef(def) : Promise.resolve(false);
    },
  };
}
