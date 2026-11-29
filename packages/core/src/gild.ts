/**
 * THE Gild guard (Outskirts 32): may this card become Gilded at all?
 *
 * A card marked `noGild` ("This card can't be Gilded", Triple Seeker) is never Gilded by anything: three copies do not
 * combine, no Shop or combat effect Gilds it, no reward hands out a Gilded copy of it and no Gilded Discover offers it.
 * Every place a board, hand or Shop body becomes Gilded asks this ONE function first, in both phases, so a new Gild
 * source cannot skip the rule by setting `golden` on its own. `gildEntryPoints.test.ts` enumerates those places.
 */
export function canBeGilded(def: { noGild?: boolean } | undefined): boolean {
  return !def?.noGild;
}
