import { cosmeticOf, type CosmeticDef, type PackCard, type ProgressionProfile } from '@game/progression';
import { equipCosmetic, equipTitle } from '../progressionStore';

/**
 * EQUIP FROM THE PACK'S END SCREEN (owner 2026-11-29: "under each card a button to say Equip (not for dupes)").
 *
 * Which pulled items get the button, whether one is already worn, and the one call that wears it, through the same
 * paths the Collection's Equip uses (`equipCosmetic` / `equipTitle`). No button on a duplicate. An EMOTE gets no Equip
 * (owner 2026-11-29: emotes sit in an eight-position menu, so they are placed in the Collection) but an "Assign emote"
 * button instead (owner 2026-11-29: "brings the player simply to the emote section with the 'new' tab selected").
 */

/** The end screen's per-card control: `null` = no button; `assign` = a new emote (go place it); else whether it is worn now. */
export type PackEquipState = 'equip' | 'equipped' | 'assign' | null;

export interface PackEquip {
  /**
   * The button for this pulled card, from the current loadout. `anyCopy`: a duplicate counts too (the session grid,
   * owner 2026-12-04: "we need the option to equip under each card"; the player owns it either way).
   */
  state: (card: PackCard, anyCopy?: boolean) => PackEquipState;
  /** Wear it. Resolves whether the server took it. */
  equip: (card: PackCard, anyCopy?: boolean) => Promise<boolean>;
  /** Leave the shop for the Collection's emotes on the New tab (the `assign` button). */
  assignEmote?: () => void;
}

/** Whether the end screen offers "Assign emote" for this pulled card: a new (not duplicate) emote. */
export function isNewEmote(card: PackCard): boolean {
  return !card.duplicate && cosmeticOf(card.rewardId)?.category === 'emote';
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

/** A pulled card read as owned whether or not it was a duplicate. */
const asNew = (card: PackCard): PackCard => (card.duplicate ? { ...card, duplicate: null } : card);

/**
 * The Pack Lab's stand-in (no account): every known, wearable pull offers Equip, and wearing one marks it (and only it) worn
 * in its slot, locally, so the session grid's buttons can be tried there.
 */
export function labPackEquip(): PackEquip {
  const worn = new Map<string, string>();
  const slot = (d: CosmeticDef): string => `${d.category}:${d.target?.id ?? ''}`;
  return {
    state: (card, anyCopy) => {
      const def = equippableDef(anyCopy ? asNew(card) : card);
      return def ? (worn.get(slot(def)) === def.id ? 'equipped' : 'equip') : null;
    },
    equip: (card, anyCopy) => {
      const def = equippableDef(anyCopy ? asNew(card) : card);
      if (def) worn.set(slot(def), def.id);
      return Promise.resolve(!!def);
    },
  };
}

/** The end screen's equip control for the given profile (the shop re-makes it whenever the profile changes). */
export function packEquipFor(profile: Pick<ProgressionProfile, 'equippedTitleId' | 'loadout'> | null | undefined, assignEmote?: () => void): PackEquip {
  return {
    state: (card, anyCopy) => {
      const c = anyCopy ? asNew(card) : card;
      if (assignEmote && isNewEmote(c)) return 'assign';
      const def = equippableDef(c);
      return def ? (isWorn(def, profile) ? 'equipped' : 'equip') : null;
    },
    assignEmote,
    equip: (card, anyCopy) => {
      const def = equippableDef(anyCopy ? asNew(card) : card);
      return def ? wearDef(def) : Promise.resolve(false);
    },
  };
}
