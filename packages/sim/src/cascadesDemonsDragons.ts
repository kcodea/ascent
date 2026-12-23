import { CARD_INDEX } from '@game/content';
import { HEALTH_TO_ATTACK_EFFECT, healthToAttackLanding, healthToAttackRate, makeRng, withHealthToAttack, type Tribe } from '@game/core';
import { addBuff, consumeShopMinion, improveReps, isTribe, queueDiscover } from './recruit';
import { runSpells } from './spellPool';
import type { BoardCard, RunState } from './state';

/**
 * ── CASCADES, DEMONS + DRAGONS (owner batch 2026-11-29): the Shop halves ─────────────────────────────────
 *
 * One home for this batch's Shop-side bodies, so each chokepoint in `recruit.ts` / `reducer.ts` is a one-line call.
 * The cross-phase bodies (the Lantern Light casts, Sunscale's gain) are in `core/effects/cascadesDemonsDragons.ts`;
 * the combat halves are in `core/effects/factories.ts` and `simulate.ts` under the same heading.
 *
 *  - Napkin (Fine Dining), Soul Jar (Jargus), Hoard (Keeper Crumb): the three Equipment effects.
 *  - Feast Master: a friendly Demon's Consume pays your other minions.
 *  - Backdraft: a friendly Demon's hit on your own minion (a Shop-fired Gasket Rally or Fel Spikes Echo).
 *  - Flashover (its becomes-form): a board Dragon's Health gain also gives Attack, read in `addBuff`.
 *  - Sunscale: the cards-played improve.
 */

const num = (v: unknown, fallback = 0): number => (typeof v === 'number' ? v : fallback);
const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const nameOf = (card: BoardCard): string => CARD_INDEX[card.cardId]?.name ?? card.cardId;

/** Is this Shop offer a MINION (something a Consume can eat, something a Shop-aimed Equipment can take)? Never a spell
 *  or a Ruby standing in the row. The Starform counts: it is a Shop minion for Demon consumes. */
export function shopOfferIsMinion(offer: { cardId: string } | undefined): boolean {
  const def = offer ? CARD_INDEX[offer.cardId] : undefined;
  return !!def && !def.spell && !def.ruby;
}

/** The indexes of the edible minions in the Shop row, left to right. */
function edibleShopIndexes(state: RunState): number[] {
  return state.shop.map((_, i) => i).filter((i) => shopOfferIsMinion(state.shop[i]));
}

/**
 * NAPKIN (Fine Dining): "choose a minion in the Shop. A random friendly Demon Consumes it." `offerUid` is the aimed
 * offer. With none aimed, or once it is gone (the second trigger of an Amplified use, a free re-fire), the meal is a
 * random Shop minion (R-TARGET-07). The eater is one seeded pick among the board's `tribe` minions, drawn before the
 * meal (Gold for Grub's order). `times` is the Equipment's own gilding (2 = "gains double its stats"). Returns whether
 * anything was eaten.
 */
export function equipmentDemonConsumesShopTarget(state: RunState, params: Record<string, unknown>, offerUid: string | undefined): boolean {
  const tribe = (str(params.tribe) || 'demon') as Tribe;
  const eaters = state.board.filter((c) => isTribe(c, tribe));
  const edible = edibleShopIndexes(state);
  if (eaters.length === 0 || edible.length === 0) return false;
  const rng = makeRng(state.rngCursor);
  const eater = eaters[rng.int(eaters.length)]!;
  const aimed = offerUid ? edible.find((i) => state.shop[i]!.uid === offerUid) : undefined;
  const meal = aimed ?? edible[rng.int(edible.length)]!;
  state.rngCursor = rng.state();
  return consumeShopMinion(state, eater, meal, Math.max(1, num(params.times, 1)));
}

/**
 * SOUL JAR (Jargus): "a friendly Demon Consumes every minion in the Shop." `eater` is the aimed Demon. It eats
 * the minions standing in the Shop when this fires, left to right, each its own Consume (its own `onConsume`, Quest
 * tick and eat record). The list is fixed first, by uid: a minion that enters the row mid-feast (Rune of Shop Madness
 * refills an eaten slot at once) is not eaten, so the feast always ends; one that already left (Bottomless Banquet's
 * bonus bite) is skipped. Stops if the eater leaves the board.
 */
export function equipmentTargetConsumesShopAll(state: RunState, params: Record<string, unknown>, eater: BoardCard | undefined): void {
  if (!eater) return;
  const times = Math.max(1, num(params.times, 1));
  let meals = edibleShopIndexes(state).map((i) => state.shop[i]!.uid);
  // NAPKIN (owner 2026-12-11: "target a demon, it consumes a random minion in the shop"): `random` meals, each one
  // seeded pick off the run cursor (R-TARGET-07), instead of the whole row.
  const random = num(params.random, 0);
  if (random > 0 && meals.length > 0) {
    const rng = makeRng(state.rngCursor);
    const picked: string[] = [];
    for (let i = 0; i < random && meals.length > 0; i++) picked.push(meals.splice(rng.int(meals.length), 1)[0]!);
    state.rngCursor = rng.state();
    meals = picked;
  }
  for (const uid of meals) {
    if (!state.board.includes(eater)) return;
    const i = state.shop.findIndex((o) => o.uid === uid);
    if (i >= 0) consumeShopMinion(state, eater, i, times);
  }
}

/** The Shop-spell tier Hoard Discovers from: your Shop tier, or the nearest lower tier that has Shop spells in this
 *  run (so a tier with no spells never opens an empty offer). 0 = the run has no Shop spell at or below your tier. */
export function hoardDiscoverTier(state: RunState): number {
  const spells = runSpells(state);
  for (let t = state.tier; t >= 1; t--) if (spells.some((c) => c.tier === t)) return t;
  return 0;
}

/** HOARD (Keeper Crumb): "Discover a Shop spell of your Shop Tier", `count` Discovers. Each is a Discover over the
 *  run's Shop spells at exactly `hoardDiscoverTier`, queued like every other Discover (they open one after another). */
export function equipmentDiscoverShopSpellOfTier(state: RunState, params: Record<string, unknown>): void {
  const tier = hoardDiscoverTier(state);
  if (tier <= 0) return;
  // TEXTBOOK (owner 2026-12-11: "discover a shop spell"): `upTo` offers every Shop spell at or below your Shop tier.
  const upTo = num(params.upTo, 0) > 0;
  const ids = runSpells(state).filter((c) => (upTo ? c.tier <= state.tier : c.tier === tier)).map((c) => c.id);
  for (let i = 0; i < Math.max(1, num(params.count, 1)); i++) queueDiscover(state, { kind: 'pool', ids, spells: true });
}

/** FEAST MASTER: "After a friendly Demon Consumes, give your other minions +4/+6." `eater` is the body that just
 *  Consumed (a Shop minion or Fodder). It must be a `tribe` minion: the Starform's eat and an off-type eater a rune
 *  allows are not a Demon Consuming. Every board minion except THIS Feast Master is paid (the eater too, unless it is
 *  this card). A Shop buff, so permanent. Gilded doubles. */
export function onConsumeBuffOthers(state: RunState, self: BoardCard, params: Record<string, unknown>, eater: BoardCard | undefined): void {
  const tribe = (str(params.tribe) || 'demon') as Tribe;
  if (!eater || !isTribe(eater, tribe)) return;
  const g = self.golden ? 2 : 1;
  const a = num(params.attack, 0) * g;
  const h = num(params.health, 0) * g;
  if (!a && !h) return;
  for (const c of state.board) if (c.uid !== self.uid) addBuff(c, nameOf(self), a, h);
}

/** BACKDRAFT, Shop half (owner rework 2026-11-30): a landed hit on board minion `victim` (any Shop damage: a Fel Spikes
 *  Echo, a Hawg / Eatah self-wound, Backdraft itself, all through `fireShopDamaged`). That minion gains +a/+h, permanent
 *  like every Shop buff. It lands right after the hit, before the Shop's death check, so a minion the hit took to 0 is
 *  buffed first (R-BACKDRAFT-01). The Backdraft must still be on the board; a hit on a hand card never counts. */
export function onFriendlyDamagedBuffVictim(state: RunState, self: BoardCard, params: Record<string, unknown>, victim: BoardCard | undefined, amount: number | undefined): void {
  if (!victim || (amount ?? 1) <= 0 || !state.board.includes(self) || !state.board.includes(victim)) return;
  // `tribe` (Season 1 Phil, "When a friendly Beast takes damage, give it +3/+3"): only that type's hits count.
  const tribe = typeof params.tribe === 'string' ? (params.tribe as Tribe) : undefined;
  if (tribe && !isTribe(victim, tribe)) return;
  const g = self.golden ? 2 : 1;
  const a = num(params.attack, 0) * g;
  const h = num(params.health, 0) * g;
  if (a || h) addBuff(victim, nameOf(self), a, h);
}

/** SUNSCALE's improve: "When you play 4 cards, improve this by +2/+2." Raises this copy's improve tally
 *  (`summonBonus`, the per-instance accrual its Shout gain reads) by the step, once per Rune of Mastery rep. The
 *  improve is one number for both stats (`attack` is the step). The every-4 meter is the `cardsPlayed` dispatcher's. */
export function cardsPlayedImproveSelf(state: RunState, self: BoardCard, params: Record<string, unknown>): void {
  const step = num(params.attack, 0);
  if (step > 0) self.summonBonus = (self.summonBonus ?? 0) + step * improveReps(state);
}

/**
 * FLASHOVER (its becomes-form), Shop half: "When a friendly Dragon gains Health, it gains that much Attack." Called
 * from `addBuff`, the one place every run-side stat gain lands, with the live run (`state`, null outside an action)
 * and the Health `card` just gained. Only a BOARD minion of the marker's tribe counts (never a hand card, never a
 * Gild's doubled base). One per Flashover on the board, two for a Gilded one. The grant is Attack only and runs under
 * `withHealthToAttack`, so nothing it sets off is answered by a Flashover again. Permanent, like every Shop buff.
 */
export function flashoverShopGain(state: RunState | null, card: BoardCard, health: number, source: string): void {
  if (!state || health <= 0 || source === 'Gild' || healthToAttackLanding() || !state.board.includes(card)) return;
  const rate = healthToAttackRate(state.board, (c) => CARD_INDEX[c.cardId]?.effects ?? [], (tribe) => isTribe(card, tribe as Tribe));
  if (rate <= 0) return;
  const giver = state.board.find((c) => CARD_INDEX[c.cardId]?.effects.some((e) => e.do === HEALTH_TO_ATTACK_EFFECT));
  withHealthToAttack(() => { addBuff(card, giver ? nameOf(giver) : 'Flashover', health * rate, 0); });
}
