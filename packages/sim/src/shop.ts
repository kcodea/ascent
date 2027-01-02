import { inRunTribes, makeRng, type CardDef, type Rng, type Tribe } from '@game/core';
import { runSpells } from './spellPool';
import { CARD_INDEX } from '@game/content';
import { discoverElevateCeiling, poolOf } from './cardPool';
import { CIA_ENCHANT_CHANCE, POOL_QUANTITIES } from './config';
import { hasPower } from './heroes';
import type { RunState, ShopCard } from './state';
import { addOfferBuff, defIsTribe, rightmostShopMinion, stampVeinstormRubies } from './recruit';
import { buffStarform, starformOf, starformRefreshLand, withStarformPinned } from './starform';
import { mixSeed } from './runTribes';
import { FULL_ROW, rollCoreSpell, rollShardOffer, shopShards } from './nexusOffer';

/** END OF QUARTER (Set 2 Basic rune, owner design 2026-11-13): every card in the Shop has a 30% chance to cost 1 less. */
export const END_OF_QUARTER_CHANCE = 0.3;

/** A stable number for an offer uid (`s123`), for the per-card roll seed. */
function uidKey(uid: string): number {
  let h = 0;
  for (let i = 0; i < uid.length; i++) h = mixSeed(h, uid.charCodeAt(i));
  return h;
}

/**
 * END OF QUARTER: roll each card ENTERING the Shop (owner ruling 2026-11-13): minions, row spells and the spell slot,
 * whatever path served them. One independent roll PER COPY held (`quarterRolls` records how many copies have rolled for
 * this card), each a 30% chance at 1 Gold off (`quarterCut`), so two copies can take 2 off. A card never re-rolls while
 * it stays in the Shop (a frozen card keeps its cut); a second copy taken later rolls only its own roll for the cards
 * already there. Seeded from the RUN SEED and the card's uid, not the shared cursor, so holding the rune never shifts
 * any other draw (the Shop rows are byte-identical with and without it) and replays stay exact. Held (Displacement)
 * offers and the Starform keep their own prices and never roll. A no-op without the rune.
 */
export function rollEndOfQuarter(state: RunState, offers: readonly (ShopCard | null | undefined)[]): void {
  if (!state.questFlags?.runeEndOfQuarter) return;
  const copies = Math.max(1, state.flagCopies?.runeEndOfQuarter ?? 1);
  for (const o of offers) {
    if (!o || o.held || o.starform || !CARD_INDEX[o.cardId]) continue;
    const done = o.quarterRolls ?? 0;
    for (let k = done; k < copies; k++) {
      if (makeRng(mixSeed(state.seed, uidKey(o.uid), k, 0x0e0f)).next() < END_OF_QUARTER_CHANCE) o.quarterCut = (o.quarterCut ?? 0) + 1;
    }
    if (copies > done) o.quarterRolls = copies;
  }
}

/** The Gold End of Quarter takes off this card (0 without a hit). Read by every Shop price. */
export const quarterCutOf = (o: Pick<ShopCard, 'quarterCut'> | null | undefined): number => o?.quarterCut ?? 0;

/**
 * Croupier Ayse (Lucky Seat): roll every freshly-served offer for the Enchanted mark.
 *
 * EVERY card rolls `CIA_ENCHANT_CHANCE` on its own (owner change 2026-08-22, from "a 50% chance the shop seats
 * exactly ONE"), and the right-hand SPELL SLOT rolls alongside the minion row — `ciaBuyEnchanted` already
 * fires from every buy path including that slot, so an Enchanted spell counted toward the prize the moment one
 * could exist; it just never could, because only the minion row was rolled.
 *
 * Lives HERE, beside `rollShop`, because there are two fill paths and both must roll: the reducer's
 * `refreshTavern` (turn setup + every paid reroll) and `createRun`, which rolls the opening shop directly and
 * so used to serve a guaranteed-plain first shop (owner change 2026-08-22: the first shop can be lucky too).
 *
 * The mark is purely cosmetic on the card (owner ruling 2026-08-16: "it does nothing to the card") — buying it
 * is the only thing it does. One draw per offer ALWAYS, never short-circuited on an already-marked card, so
 * the stream advances by a fixed count and stays reproducible.
 */
export function rollCiaEnchants(state: RunState, only?: readonly ShopCard[]): void {
  if (!hasPower(state, 'luckySeat')) return; // a MIMICKED Lucky Seat enchants too — behaviour follows the wielded power
  // `only`: roll just these freshly-served offers (a spell refresh, a single offer added to the row) — never the
  // offers already sitting there, and never the spell slot, which that path did not serve.
  const offers = only ?? state.shop;
  const spell = only ? null : state.spell;
  if (offers.length === 0 && !spell) return;
  const rng = makeRng(state.rngCursor);
  for (const offer of offers) {
    if (rng.next() < CIA_ENCHANT_CHANCE) offer.enchanted = true;
  }
  if (spell && rng.next() < CIA_ENCHANT_CHANCE) spell.enchanted = true;
  state.rngCursor = rng.state();
}

/** Fallback copy count for a tier not listed in POOL_QUANTITIES (defensive — every tier 1–7 is set). */
const POOL_FALLBACK = 6;

/** Shop size by tier (handoff A.2): 3 @ T1, 4 @ T2–3, 5 @ T4–5, 6 @ T6. */
export const tierSlots = (tier: number): number =>
  tier >= 6 ? 6 : tier >= 4 ? 5 : tier >= 2 ? 4 : 3;

/**
 * Stock a fresh shared minion pool for a run: every buyable minion of the run's active tribes
 * (+ neutral) gets `POOL_QUANTITIES[tier]` copies. Tokens/spells aren't in `BUYABLE_CARDS`, so they
 * are never pooled (and so are ignored by the return/take helpers). This is what makes copies a
 * contested resource — the shop draws from it and sell/reroll return to it.
 */
export function stockPool(tribes: Tribe[], buyable: readonly CardDef[]): Record<string, number> {
  const pool: Record<string, number> = {};
  for (const card of buyable) {
    if (inRunTribes(card, tribes)) {
      pool[card.id] = POOL_QUANTITIES[card.tier] ?? POOL_FALLBACK;
    }
  }
  return pool;
}

/** Buyable cards at/below tier, of an active (or neutral) tribe, that still have copies left. */
const availableOffers = (state: RunState): CardDef[] =>
  poolOf(state).buyable.filter(
    (card) =>
      card.tier <= state.tier &&
      inRunTribes(card, state.tribes) &&
      (state.pool[card.id] ?? 0) > 0,
  );

// ── SHOP MADNESS (Set 2 Basic rune, owner 2026-11-13): "Minions in your Shop have +3/+3. Your Shop always has 6 minions."
// The +3/+3 is the permanent run-wide Shop buff (`applyRunShopBuff`, on pickup). The "always 6" half lives here: while
// the rune is held the row is built to SHOP_MADNESS_MINIONS minion offers at every Tier (a Refresh, the turn's roll, a
// frozen top-up), and `refillShopMadness` puts a fresh minion back the moment one leaves (bought, consumed, stolen,
// Discovered, ...). Spells in the row (Scroll Drake), Rubies and the Starform are not minions and are never counted.
export const SHOP_MADNESS_MINIONS = 6;
/** Shop Madness's run-wide Shop buff, per copy taken. */
export const SHOP_MADNESS_BUFF = { attack: 3, health: 3 } as const;
export const shopMadness = (state: Pick<RunState, 'questFlags'>): boolean => !!state.questFlags?.runeShopMadness;
/** A minion offer: not a spell, not a Ruby, not the Starform. */
const isMinionOffer = (o: ShopCard): boolean => { const d = CARD_INDEX[o.cardId]; return !!d && !d.spell && !d.ruby && !o.starform; };
export const shopMinionCount = (state: Pick<RunState, 'shop'>): number => state.shop.filter(isMinionOffer).length;

/**
 * SHOP MADNESS: fill the row back up to 6 minion offers from the run's seeded pool (the ordinary draw: Tier ceiling,
 * run tribes, copy limits; each copy taken from the pool). `vacated` lists the slots that just emptied, in row order:
 * each new offer lands in the next one, so a bought or eaten minion is replaced where it stood; any further offer goes
 * after the last minion (left of a row spell or the Starform). Never removes anything itself, so a refill can never
 * trigger another refill; it stops when the pool is dry. A no-op without the rune.
 */
export function refillShopMadness(state: RunState, vacated: number[] = []): void {
  if (!shopMadness(state)) return;
  const need = SHOP_MADNESS_MINIONS - shopMinionCount(state);
  if (need <= 0) return;
  const slots = [...vacated].sort((x, y) => x - y);
  const rng = makeRng(state.rngCursor);
  const added: ShopCard[] = [];
  for (let k = 0; k < need; k++) {
    const id = drawOfferId(rng, availableOffers(state), state.pool);
    if (!id) break; // the pool is dry: fewer offers, like any roll
    state.pool[id] -= 1;
    const offer: ShopCard = { uid: `s${state.uidSeq++}`, cardId: id };
    const at = slots.shift();
    if (at !== undefined) state.shop.splice(Math.min(at, state.shop.length), 0, offer);
    else {
      let end = 0;
      state.shop.forEach((o, i) => { if (isMinionOffer(o)) end = i + 1; });
      state.shop.splice(end, 0, offer);
    }
    added.push(offer);
  }
  state.rngCursor = rng.state();
  if (added.length > 0) stampNewShopOffers(state, added, { onRefresh: false, inPlace: true, cia: true });
}

/**
 * Draw one offer id from the available pool, WEIGHTED BY THE COPIES LEFT (owner ruling 2026-09-10: "the number of
 * copies should directly impact how likely a card is to be found"). Every remaining copy is one ticket, so a
 * card with one copy left is one-fifteenth as likely as a fully stocked one and the odds slide as the shared
 * pool drains — a trackable, gradual shift rather than the cliff the old uniform-by-identity draw produced
 * (a last copy was as likely as a full stack until it hit zero). The caller decrements the pool. Returns null
 * only when the pool is exhausted. (The Practice tribe surge that once doubled a tribe's tickets was replaced on
 * 2026-09-27 by Practice's picked run tribes, which narrow `state.tribes` itself.)
 *
 * Seeds: this changed every shop roll from the old `rng.int(len)` draw (2026-09-10) — replays and goldens that
 * pinned specific offers were re-pinned in the same PR.
 */
export function drawOfferId(rng: Rng, pool: CardDef[], stock: Readonly<Record<string, number>>): string | null {
  if (pool.length === 0) return null;
  const weight = (c: CardDef): number => Math.max(0, stock[c.id] ?? 0);
  let total = 0;
  for (const c of pool) total += weight(c);
  if (total <= 0) return null;
  let roll = rng.int(total);
  for (const c of pool) {
    roll -= weight(c);
    if (roll < 0) return c.id;
  }
  return pool[pool.length - 1]!.id; // unreachable — the weights sum to `total`
}

/** A spell offer respects the tavern tier — like minions, a spell can only appear once you're at least
 *  its tier. Uniform among the eligible spells. */
const drawSpellId = (rng: Rng, tier: number, state: RunState, avoid?: string): string | null => {
  const all = runSpells(state).filter((c) => c.tier <= tier);
  // `avoid` (the extra row spell): prefer a spell other than the slot's, unless it is the only one eligible.
  const eligible = avoid && all.some((c) => c.id !== avoid) ? all.filter((c) => c.id !== avoid) : all;
  return eligible.length > 0 ? eligible[rng.int(eligible.length)]!.id : null;
};

/** SCROLL DRAKE (Set 3, Dragon/Spirit, owner design 2026-10-30): while on your board, the first Shop spell bought
 *  each turn costs 1 less (2 Gilded; `spellCostReduction`, owner 2026-11-10) and every Shop roll serves one extra spell in the minion row IN PLACE OF a minion. */
export const SCROLL_DRAKE_ID = 'd3_scrolldrake';

/**
 * How many spells the MINION ROW should carry on a roll: 1 while a Scroll Drake is on the board, else 0. Capped at
 * ONE however many copies (or a Gilded one) you hold: "adds a second spell to every shop", never a third. The row
 * keeps its normal size, so the spell takes a minion's place and the total offer count never grows ("so that the
 * shop doesn't have more total offers").
 */
export function extraRowSpells(state: RunState): number {
  return state.board.some((c) => c.cardId === SCROLL_DRAKE_ID) ? 1 : 0;
}

const isSpellOffer = (o: ShopCard): boolean => !!CARD_INDEX[o.cardId]?.spell;

/** The Scroll Drake's row spells still owed by a row: the target less the spells the row already holds (a frozen
 *  or Layaway-kept spell offer already counts, so a kept spell never makes room for another). */
const rowSpellsOwed = (state: RunState, row: readonly ShopCard[]): number =>
  Math.max(0, extraRowSpells(state) - row.filter(isSpellOffer).length);

/** Serve the Scroll Drake's extra spell at the right end of the minion row when the row has room for it. */
function pushRowSpell(state: RunState, rng: Rng, slots: number): ShopCard | null {
  if (state.shop.length >= slots) return null;
  const id = drawSpellId(rng, state.tier, state, state.spell?.cardId);
  if (!id) return null;
  const offer: ShopCard = { uid: `s${state.uidSeq++}`, cardId: id };
  state.shop.push(offer);
  return offer;
}

/**
 * Return a minion's copies to the shared pool (sell, or a discarded reroll offer). Tokens / Fodder /
 * spells aren't pooled, so they're silently ignored. `n` is 3 for a golden (it ate three copies).
 */
export function returnToPool(state: RunState, cardId: string, n = 1): void {
  if (state.pool && cardId in state.pool) state.pool[cardId] += n;
}

/** Take one copy out of the pool for a *conjured* minion (Discover / Buddy Buddy), so selling it
 *  later returns correctly. Floors at 0 — a conjure from an exhausted pool can't go negative. */
export function takeFromPool(state: RunState, cardId: string): void {
  if (state.pool && cardId in state.pool && state.pool[cardId]! > 0) state.pool[cardId] -= 1;
}

/**
 * THE ONE NEW-OFFER STAMP (owner bug 2026-10-14: "sigil of kinship refreshes dont have minions with shop buffs -
 * this must be fixed as well").
 *
 * Every path that puts a freshly minted offer into the Shop — the ordinary roll, the turn-start roll, a frozen
 * top-up, Sigil of Kinship, Elevation Ritual, Spell Cart, Grand Larceny, Rune of the Muster, Membrance, the
 * Bargain Bin, Open Enrollment, Pete's contraband, Rune of Restocking, Albus' Empowerment pick, Indy's Golden
 * Monkey (`addCardToShop`) — runs its new offers through HERE, so a new offer carries the same per-offer shop
 * buffs whichever path served it. The bug was that each stamp lived inline in `rollShopRow`, so every other path
 * silently served bare offers (a Sigil row had no Veinstorm Rubies, no Attachment price, no slot enchant).
 *
 * What it stamps, per offer:
 *  1. Attachment Issues: a Magnetic offer with no price of its own takes the deal price.
 *  2. Veinstorm: the banked Ruby grant, as a REAL per-offer `Ruby` buff (recorded for the gem span).
 *  3. `inPlace` only — the offer REPLACED a living offer in its slot (Elevation, Pete, Open Enrollment / Indy on a
 *     full row, Albus): the right-most / left-most SLOT enchant (Market Tormentor, Picnic, Display Case) re-lands on
 *     it when it sits in that slot, so replacing the enchanted right-most never strips the slot's buff. A whole-row
 *     refresh does NOT pass it: `applyShopRefreshed` lands the slot enchants once per refresh.
 *  4. `cia` — Croupier Ayse's Enchanted roll for these offers. False only on the ordinary roll, whose row-wide roll
 *     runs in the reducer's refresh tail (keeping that rng stream byte-identical).
 *
 * Run-wide shop buffs (`tavernBuyBonus`, the this-turn layer, card-type buffs, auras) are NOT stamped: they are
 * read live by `offerBuyStats`, so every offer already shows them. Held (Displacement) and Starform offers are
 * skipped: a held body is a restoration, and the Starform has its own once-per-key latch (rule 4).
 */
export interface NewOfferOpts {
  cia?: boolean;
  inPlace?: boolean;
  /** The Veinstorm gem span waits for the row to slide in (a refresh) rather than playing at once. */
  onRefresh?: boolean;
}

export function stampNewShopOffers(state: RunState, offers: readonly ShopCard[], opts: NewOfferOpts = {}): void {
  const fresh = offers.filter((o) => !!CARD_INDEX[o.cardId] && !o.held && !o.starform);
  if (fresh.length === 0) return;
  for (const o of fresh) priceAttachmentOffer(state, o);
  const vs = state.veinstormRubies;
  if (vs && (vs.atk > 0 || vs.hp > 0)) {
    const stamped = fresh.filter((o) => stampVeinstormRubies(o, vs.atk, vs.hp)).map((o) => o.uid);
    if (stamped.length > 0) {
      const prev = state.veinstormStamped;
      state.veinstormStamped = { uids: [...(prev?.uids ?? []), ...stamped], onRefresh: opts.onRefresh ?? true, attack: vs.atk, health: vs.hp };
    }
  }
  if (opts.inPlace) {
    const uids = new Set(fresh.map((o) => o.uid));
    landRightmostSlotBuff(state, uids);
    landLeftmostSlotBuff(state, uids);
  }
  if (opts.cia) rollCiaEnchants(state, fresh);
  rollEndOfQuarter(state, fresh); // End of Quarter: every card entering the Shop rolls its discount once
}

/** Attachment Issues: price a Magnetic offer at the deal (an offer that already has its own price keeps it). */
function priceAttachmentOffer(state: RunState, offer: ShopCard): void {
  if (state.attachmentCost !== undefined && offer.cost === undefined && CARD_INDEX[offer.cardId]?.keywords.includes('M')) offer.cost = state.attachmentCost;
}

/** Market Tormentor / Picnic: land the accumulated right-most SLOT enchant on the right-most minion offer. `only`:
 *  land it only when that offer is one of these (a replacement), so a living enchanted offer is never paid twice.
 *  A Starform takes it once (rule 4). */
export function landRightmostSlotBuff(state: RunState, only?: ReadonlySet<string>): void {
  const slot = state.rightmostSlotBuff;
  if (!slot) return;
  const i = rightmostShopMinion(state);
  if (i < 0 || (only && !only.has(state.shop[i]!.uid))) return;
  if (starformRefreshLand(state.shop[i]!, 'tormentor')) addOfferBuff(state.shop[i]!, 'Market Tormentor', slot.attack, slot.health);
}

/** Rune of the Display Case: the same for the LEFT-most minion offer. */
export function landLeftmostSlotBuff(state: RunState, only?: ReadonlySet<string>): void {
  const lslot = state.leftmostSlotBuff;
  if (!lslot) return;
  const l = state.shop.findIndex((o) => { const d = CARD_INDEX[o.cardId]; return !!d && !d.spell && !d.ruby; });
  if (l < 0 || (only && !only.has(state.shop[l]!.uid))) return;
  if (starformRefreshLand(state.shop[l]!, 'displayCase')) addOfferBuff(state.shop[l]!, 'Market Tormentor', lslot.attack, lslot.health);
}

/** Rule 4: Veinstorm's per-refresh Ruby stamp lands on a Starform ONCE — the first refresh it sits through — and
 *  never again. Rides the Starform's own buff path (Twin Star hears it) under the same `Ruby` source name. Shared
 *  by every whole-row refresh (the ordinary roll, Sigil of Kinship). */
function landStarformVeinstorm(state: RunState): void {
  const sf = starformOf(state);
  const vs = state.veinstormRubies;
  if (sf && vs && (vs.atk > 0 || vs.hp > 0) && starformRefreshLand(sf, 'veinstorm') && buffStarform(state, vs.atk, vs.hp, 'Ruby')) {
    const prev = state.veinstormStamped;
    state.veinstormStamped = { uids: [...(prev?.uids ?? []), sf.uid], onRefresh: true, attack: vs.atk, health: vs.hp };
  }
}

/**
 * Refill the shop from the shared pool. A full reroll first returns the current (discarded) offers
 * to the pool, then draws fresh — decrementing each drawn copy. Advances + persists the shop RNG
 * cursor so rerolls are reproducible.
 */
/** How many rolls this process has made. Presentation only (never run state): the trigger diff compares two readings to
 *  tell a REFRESH of the row from single offers being replaced (R-SHOP-EOT-REFRESH-01). */
let rollsMade = 0;
export const shopRollsMade = (): number => rollsMade;

export function rollShop(state: RunState): void {
  rollsMade++;
  // THE STARFORM (owner rule 3): the token is lifted out, the row is rebuilt one slot short, and it is put back
  // at its own index — so it survives every roll IN PLACE and the kept-offers-to-the-left rule never moves it.
  withStarformPinned(state, (slots) => rollShopRow(state, slots));
  landStarformVeinstorm(state);
}

function rollShopRow(state: RunState, slots: number): void {
  // TUTORIAL: a scripted shop serves authored offers instead of drawing from the pool, so a lesson always has
  // the cards it needs. Kept (frozen) offers still survive a refresh, exactly like the normal path. Nothing
  // here touches the shared pool. Returns early — the pool-draw below never runs for a scripted roll.
  if (state.mode === 'tutorial' && state.tutorialShopScript) {
    rollTutorialShop(state);
    return;
  }
  // Layaway: kept offers survive the reroll — they stay in place (never returned to the pool) and fill the
  // leftmost slots; the rest are returned and redrawn. No kept offers → identical to before (seeds unchanged).
  const kept = state.shop.filter((o) => o.kept);
  for (const offer of state.shop) if (!offer.kept) returnToPool(state, offer.cardId);
  const rng = makeRng(state.rngCursor);
  const offers: RunState['shop'] = [...kept];
  // Rune of the Guiding Candle: while the turn's allowance holds, the draw pool is narrowed to that tier.
  // Read here (the single draw site) rather than by post-filtering offers, so the pool bookkeeping stays honest.
  const candle = state.runeGuidingCandle;
  const lockTier = candle && candle.left > 0 ? candle.tier : undefined;
  // The lock IGNORES the tavern-tier ceiling (owner ruling 2026-08-08: "full shops of T6s regardless of player
  // tier"). `availableOffers` filters to `card.tier <= state.tier`, so below tier 6 the narrowed set was always
  // EMPTY and the code fell through to the unrestricted pool — the rune read as doing nothing at every tier it
  // was actually worth buying at. Drawn straight from the run's pinned pool instead, keeping only the tribe and
  // stock rules (a card you can't stock still can't appear).
  const candlePool = lockTier === undefined ? [] : poolOf(state).buyable.filter(
    (card) =>
      card.tier === lockTier &&
      inRunTribes(card, state.tribes) &&
      (state.pool[card.id] ?? 0) > 0,
  );
  // ANCIENT OF GENESIS × Frantic Frank: Clearance's refresh draws only your most common type (parked on the Ancient
  // state for exactly that roll). Narrowed here, at the single draw site, like the candle, so the pool stays honest;
  // a type with no stock left at your tier falls back to the ordinary draw.
  const rollTribe = state.ancientsEnabled ? state.ancients?.rollTribe : undefined;
  // SCROLL DRAKE: a spell owed to the row takes a MINION's place, so the row draws that many fewer minions.
  const spellsOwed = rowSpellsOwed(state, kept);
  // SHOP MADNESS: the row holds 6 minions at every Tier (kept minions count; a row spell sits beside them, not in place).
  const madness = shopMadness(state);
  const target = madness ? kept.length + Math.max(0, SHOP_MADNESS_MINIONS - kept.filter(isMinionOffer).length) : slots - spellsOwed;
  for (let i = kept.length; i < target; i++) {
    const pool = availableOffers(state);
    // Re-filtered per slot so the stock decrements below are respected; falls back only when the tier is
    // genuinely exhausted, which is the one case where a narrowed shop cannot be filled.
    const candled = lockTier === undefined ? pool : candlePool.filter((c) => (state.pool[c.id] ?? 0) > 0);
    const narrowed = rollTribe ? candled.filter((c) => !c.spell && !c.ruby && defIsTribe(c, rollTribe, state)) : candled;
    const id = drawOfferId(rng, narrowed.length > 0 ? narrowed : pool, state.pool);
    if (!id) break; // pool exhausted — fewer offers
    state.pool[id] -= 1;
    offers.push({ uid: `s${state.uidSeq++}`, cardId: id });
  }
  // Moe (counter) / Attachment Issues (permanent `alwaysAttachmentShop`): this shop must contain a Magnetic
  // (Attachment) offer — force one in if none rolled naturally (displacing a random offer, returning its copy to
  // the pool). The Moe counter decrements; Attachment Issues' flag is permanent.
  const moeCounter = (state.guaranteedAttachmentShops ?? 0) > 0;
  if (moeCounter) state.guaranteedAttachmentShops! -= 1;
  if (moeCounter || state.alwaysAttachmentShop) {
    const forcedCost = state.attachmentCost ?? 2; // Moe forces at 2 Gold; Attachment Issues uses its deal price
    if (!offers.some((o) => CARD_INDEX[o.cardId]?.keywords.includes('M'))) {
      const magnetics = availableOffers(state).filter((c) => c.keywords.includes('M'));
      if (magnetics.length > 0) {
        const pick = magnetics[rng.int(magnetics.length)]!;
        if (offers.length > 0) {
          const idx = rng.int(offers.length);
          returnToPool(state, offers[idx]!.cardId);
          offers[idx] = { uid: `s${state.uidSeq++}`, cardId: pick.id, cost: forcedCost };
        } else {
          offers.push({ uid: `s${state.uidSeq++}`, cardId: pick.id, cost: forcedCost });
        }
        state.pool[pick.id] -= 1;
      }
    }
  }
  // THE ONE NEW-OFFER STAMP (Attachment Issues' price on EVERY Magnetic offer, naturally rolled or forced;
  // Veinstorm's banked Rubies). Kept offers (Layaway) already hold theirs and must not be stamped twice — they
  // only re-check the Attachment price (idempotent: an offer with its own price keeps it). No Cia roll here: the
  // reducer's refresh tail rolls the whole row after injecting Fodder, and that rng order is pinned.
  for (const o of kept) priceAttachmentOffer(state, o);
  stampNewShopOffers(state, offers.filter((o) => !kept.includes(o)), { onRefresh: true });
  state.shop = offers;
  // Always offer one spell on the right (handoff). Spells are unlimited — not part of the pool — but
  // still gated by tavern tier (a T5 spell can't appear at T2).
  const spellId = drawSpellId(rng, state.tier, state);
  state.spell = spellId ? { uid: `s${state.uidSeq++}`, cardId: spellId } : null;
  rollEndOfQuarter(state, [state.spell]); // the spell slot is a card entering the Shop too
  // SCROLL DRAKE: the row's extra spell, drawn AFTER the slot spell so a run without the Drake keeps its exact
  // rng stream. Same tier gate as the slot spell; a different spell when one exists.
  if (spellsOwed > 0) {
    const extra = pushRowSpell(state, rng, madness ? state.shop.length + 1 : slots);
    if (extra) stampNewShopOffers(state, [extra], { onRefresh: true });
  }
  state.rngCursor = rng.state();
  rollShardOffer(state, (id) => returnToPool(state, id), false, FULL_ROW - (tierSlots(state.tier) - slots)); // NEXUS (nothing for any other hero)
  rollCoreSpell(state); // and her own Shop spells
}

/**
 * Serve a tutorial's scripted offers for the current wave + roll. Frozen (kept) offers survive and fill the
 * leftmost slots exactly like a normal reroll; the remaining slots are the authored card ids, and the spell
 * slot is the authored spell (or empty). Bumps the per-wave roll cursor so the next refresh serves the next
 * authored roll. The course author owns the offer list, so no pool draw and no frozen-dedup is needed here —
 * an authored refresh simply doesn't re-list a card it froze the turn before.
 */
function rollTutorialShop(state: RunState): void {
  const rolls = state.tutorialShopScript![state.wave - 1] ?? [];
  const rollIdx = state.tutorialShopRoll ?? 0;
  const roll = rolls.length > 0 ? rolls[Math.min(rollIdx, rolls.length - 1)]! : { minions: [] as string[] };
  const kept = state.shop.filter((o) => o.kept);
  state.shop = [
    ...kept,
    ...roll.minions.map((cardId) => ({ uid: `s${state.uidSeq++}`, cardId })),
  ];
  state.spell = roll.spell ? { uid: `s${state.uidSeq++}`, cardId: roll.spell } : null;
  rollEndOfQuarter(state, [state.spell]);
  stampNewShopOffers(state, state.shop.filter((o) => !o.kept), { onRefresh: true }); // the one new-offer stamp
  state.tutorialShopRoll = rollIdx + 1;
}

/**
 * Spell Cart: refresh the tavern FULL of spells — replace the minion offers with up to `tierSlots` DISTINCT
 * random eligible spells (returning the current minion offers to the pool first). The right-hand spell slot is
 * left as-is. The NEXT normal roll (reroll / turn advance) restocks minions, so this is a one-shot.
 */
export function rollSpellShop(state: RunState): void {
  withStarformPinned(state, (slots) => rollSpellShopRow(state, slots)); // the Starform keeps its slot (rule 3)
}

function rollSpellShopRow(state: RunState, slots: number): void {
  for (const offer of state.shop) returnToPool(state, offer.cardId);
  const rng = makeRng(state.rngCursor);
  const eligible = runSpells(state).filter((c) => c.tier <= state.tier).map((c) => c.id);
  for (let i = eligible.length - 1; i > 0; i--) { // Fisher–Yates shuffle (seeded) → distinct picks
    const j = rng.int(i + 1);
    [eligible[i], eligible[j]] = [eligible[j]!, eligible[i]!];
  }
  state.shop = eligible.slice(0, slots).map((id) => ({ uid: `s${state.uidSeq++}`, cardId: id }));
  state.rngCursor = rng.state();
  stampNewShopOffers(state, state.shop, { onRefresh: true, cia: true }); // the one new-offer stamp
}

/**
 * Refresh the MINION offers from a CUSTOM pool filter, decrementing the shared pool per draw exactly like a
 * normal reroll (duplicates allowed while copies remain). The right-hand spell slot is left untouched. Powers
 * the shop-rewrite spells — Sigil of Kinship (one tribe), Elevation Ritual (a fixed tier). An empty filtered
 * pool leaves the shop empty (the next normal roll restocks). Seeded + reproducible via the shop RNG cursor.
 */
export function refillShopFiltered(state: RunState, filter: (c: CardDef) => boolean): void {
  withStarformPinned(state, (slots) => refillShopFilteredRow(state, filter, slots)); // the Starform keeps its slot (rule 3)
  landStarformVeinstorm(state); // a refresh like any other (rule 4)
}

function refillShopFilteredRow(state: RunState, filter: (c: CardDef) => boolean, slots: number): void {
  // A REFRESH like any other: Layaway-kept offers survive it in the leftmost slots (never returned to the pool),
  // exactly as `rollShopRow` keeps them. The rest go back and the row is redrawn from the filtered pool.
  const kept = state.shop.filter((o) => o.kept);
  for (const offer of state.shop) if (!offer.kept) returnToPool(state, offer.cardId);
  const rng = makeRng(state.rngCursor);
  const pool = poolOf(state).buyable.filter((c) => filter(c) && (state.pool[c.id] ?? 0) > 0);
  const offers: RunState['shop'] = [...kept];
  for (let i = kept.length; i < slots && pool.length > 0; i++) {
    const idx = rng.int(pool.length);
    const pick = pool[idx]!;
    offers.push({ uid: `s${state.uidSeq++}`, cardId: pick.id });
    state.pool[pick.id] -= 1;
    if ((state.pool[pick.id] ?? 0) <= 0) pool.splice(idx, 1); // exhausted → can't be drawn again this refresh
  }
  state.shop = offers;
  state.rngCursor = rng.state();
  stampNewShopOffers(state, offers.filter((o) => !kept.includes(o)), { onRefresh: true, cia: true }); // the one new-offer stamp
}

/**
 * Elevation Ritual: upgrade EACH minion offer to a random minion ONE tier higher than ITSELF (a Tier-1 offer
 * becomes a random Tier-2, a Tier-3 → Tier-4, …), drawn from your active tribes + neutral.
 *
 * AT THE TIER CAP the offer is REFRESHED IN PLACE instead — a Tier-6 offer becomes a random Tier-6 (owner
 * 2026-07-24: it used to be left untouched, so the spell silently did nothing to the very offers it mattered
 * most for). `Math.min(tier + 1, cap)` expresses both cases: below the cap it steps up, at the cap it re-rolls
 * its own tier. The cap is `discoverElevateCeiling` — Tier 7 only while the Shop stands at Tier 7 (R-RANDOM-TIER7-02). No HERO raises it:
 * Brackus's `summitLock` grants a single turn-1 Tier-7 Discover, not a higher shop tier.
 *
 * A cap re-roll may legitimately land on the SAME minion, and that still counts as a refresh (owner ruling) —
 * which is why the outgoing copy is counted as an available candidate below, and why every slot gets a FRESH
 * uid even when the card id is unchanged, so the UI re-renders it as a new offer.
 *
 * Per-offer pool accounting: the replaced copy returns and the new copy is taken. When the pick IS the outgoing
 * card those two cancel out, which is exactly right.
 */
export function elevateShop(state: RunState, opts: {
  /** Leave a spell or Ruby in the row alone (PETE × TIME: "units"). */
  minionsOnly?: boolean;
  /** An offer already at the cap stays as it is, instead of being re-rolled within its tier (PETE × TIME: it was frozen). */
  keepAtCap?: boolean;
} = {}): void {
  const prior = [...state.shop];
  const cap = discoverElevateCeiling(state); // R-RANDOM-TIER7-02 (owner 2026-10-21): Tier 7 only from a Tier 7 Shop
  const rng = makeRng(state.rngCursor);
  const next: RunState['shop'] = [];
  for (const offer of state.shop) {
    const def = CARD_INDEX[offer.cardId];
    if (!def || offer.starform) { next.push(offer); continue; } // the Starform is never elevated away (rule 3)
    if (opts.minionsOnly && (def.spell || def.ruby)) { next.push(offer); continue; }
    if (opts.keepAtCap && def.tier >= cap) { next.push(offer); continue; }
    const target = Math.min(def.tier + 1, cap);
    // The outgoing copy counts as available: it's still held by this offer, so `state.pool` doesn't list it,
    // but a same-tier re-roll is allowed to pick it again.
    const avail = (id: string): number => (state.pool[id] ?? 0) + (id === offer.cardId ? 1 : 0);
    const pool = poolOf(state).buyable.filter(
      (c) => c.tier === target && inRunTribes(c, state.tribes) && avail(c.id) > 0,
    );
    if (pool.length === 0) { next.push(offer); continue; } // genuinely dry pool → keep the offer
    returnToPool(state, offer.cardId);
    const pick = pool[rng.int(pool.length)]!;
    state.pool[pick.id] -= 1;
    next.push({ uid: `s${state.uidSeq++}`, cardId: pick.id });
  }
  state.shop = next;
  state.rngCursor = rng.state();
  // The one new-offer stamp. `inPlace`: each new offer replaced one in its own slot, so an upgraded right-most /
  // left-most keeps that slot's enchant (a kept, dry-pool offer is not new and is never paid twice).
  const before = new Set(prior);
  stampNewShopOffers(state, next.filter((o) => !before.has(o)), { onRefresh: true, inPlace: true, cia: true });
}

/**
 * Top up a *frozen* tavern that carried over with empty slots (you bought some) or a missing spell.
 * Keeps every frozen offer in place (they stay out of the pool) and only fills the gaps from the
 * pool. Reproducible via the shop RNG cursor.
 *
 * THE RIGHT-MOST / LEFT-MOST SLOT ENCHANTS (owner ruling 2026-11-30, Right Hand Hank: "the minion that fills the empty
 * slot on right-most should have the buff"). They land AFTER the new Shop is fully assembled (frozen kept + gap
 * fillers), on whatever then sits in that slot:
 *  - a gap-filler in the slot is a fresh offer, so it takes the slot's full running total (`inPlace` below), exactly
 *    as a fresh roll's right-most does. A frozen offer that is no longer right-most never takes it.
 *  - a FROZEN offer still in the slot (a full frozen row, or a dry pool) already wore the total it was rolled or
 *    buffed with, so it takes only `slotGain`: what the slot grew by since (this combat's Right Hand Hank Echo).
 * The bug (Discord report 2026-11-30) was that the top-up stamped its fillers without the slot enchant and the
 * combat's carry-back never landed anywhere, so a frozen Shop opened with a bare right-most.
 */
export function topUpTavern(state: RunState, opts: { slotGain?: { attack: number; health: number }; /** places other Shards still hold (Matching Cut adds two) */ held?: number } = {}): void {
  const rng = makeRng(state.rngCursor);
  const held = opts.held ?? 0, shards = shopShards(state);
  // THE SHARD WEAVER: a Shard sits beside the minions only while the whole row is six cards or fewer (R-SHOP-01).
  const slots = Math.min(tierSlots(state.tier) - held, FULL_ROW - shards);
  const added: ShopCard[] = [];
  const spellsOwed = rowSpellsOwed(state, state.shop); // SCROLL DRAKE: a frozen row tops up its spell too
  const madness = shopMadness(state); // SHOP MADNESS: a frozen row tops up to 6 minions, whatever the Tier
  while (madness ? shopMinionCount(state) < SHOP_MADNESS_MINIONS - held : state.shop.length - shards < slots - spellsOwed) {
    const id = drawOfferId(rng, availableOffers(state), state.pool);
    if (!id) break;
    state.pool[id] -= 1;
    const offer: ShopCard = { uid: `s${state.uidSeq++}`, cardId: id };
    state.shop.push(offer);
    added.push(offer);
  }
  if (!state.spell) {
    const spellId = drawSpellId(rng, state.tier, state);
    if (spellId) { state.spell = { uid: `s${state.uidSeq++}`, cardId: spellId }; rollEndOfQuarter(state, [state.spell]); }
  }
  if (spellsOwed > 0) {
    const extra = pushRowSpell(state, rng, madness ? state.shop.length + 1 : slots + shards);
    if (extra) added.push(extra);
  }
  state.rngCursor = rng.state();
  // The one new-offer stamp — the frozen offers already wore theirs; only the gap-fillers are new. `inPlace`: the row
  // is fully assembled here, so a filler sitting in the right-most / left-most slot takes that slot's enchant.
  stampNewShopOffers(state, added, { onRefresh: true, cia: true, inPlace: true });
  const gain = opts.slotGain;
  if (gain && (gain.attack !== 0 || gain.health !== 0)) {
    const i = rightmostShopMinion(state);
    const r = i >= 0 ? state.shop[i]! : undefined;
    if (r && !added.includes(r)) addOfferBuff(r, 'Market Tormentor', gain.attack, gain.health);
  }
}
