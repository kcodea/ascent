import type { CardDef } from './types';

/**
 * THE Gild guard (Cascades): may this card become Gilded at all?
 *
 * A card marked `noGild` ("This card can't be Gilded", Triple Seeker) is never Gilded by anything: three copies do not
 * combine, no Shop or combat effect Gilds it, no reward hands out a Gilded copy of it and no Gilded Discover offers it.
 * Every place a board, hand or Shop body becomes Gilded asks this ONE function first, in both phases, so a new Gild
 * source cannot skip the rule by setting `golden` on its own. `gildEntryPoints.test.ts` enumerates those places.
 */
export function canBeGilded(def: { noGild?: boolean } | undefined): boolean {
  return !def?.noGild;
}

/** Does a Gilded copy of this card wear its own run-wide death bonus (`cardBuffs`) DOUBLED? Spear Warden (owner 2026-12-24,
 *  R-SPEARWARDEN-GILD-01): the passive `cardDeathScaler` marker says so with `gildedDouble`. */
const gildDoublesEnchant = (def: Pick<CardDef, 'effects'> | undefined): boolean =>
  !!def?.effects.some((e) => e.on === 'passive' && e.do === 'cardDeathScaler' && e.params?.gildedDouble === true);

/** How many times a body of `def` wears its card's run-wide enchant: 2 for a Gilded Spear Warden, else 1. The ONE rule every
 *  site that hands the enchant to a body reads (Shop, combat, a Rise, the card text). */
export function enchantMul(def: Pick<CardDef, 'effects'> | undefined, golden: boolean | undefined): number {
  return golden && gildDoublesEnchant(def) ? 2 : 1;
}

/** The enchant a body gains AT the moment it is Gilded, on top of its printed stats: one more helping, or nothing. */
export function gildEnchantGain(def: Pick<CardDef, 'effects'> | undefined, enchant: { attack: number; health: number } | undefined): { attack: number; health: number } {
  return enchant && gildDoublesEnchant(def) ? { attack: enchant.attack, health: enchant.health } : { attack: 0, health: 0 };
}
