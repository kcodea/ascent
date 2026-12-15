import { inRunTribes, type CardDef, type RuneDef, type Tribe } from '@game/core';
import { CARD_INDEX, DUOS_WHISPERS, EPIC_RUNES, GIFTS, RUNES, SETS, duosPoolFor, poolFor, runeOfferedIn, type SetId } from '@game/content';
import { HEROES, isArchivedHero } from '@game/sim';
import { runeRewardCardsFor } from '../compendiumRewards';
import { relatedCardIds } from '../cardRefs';

/**
 * WHAT THE COMPENDIUM LISTS, as one pure function (`bookContentsFor`). The book component (MinionBook.tsx) builds its
 * lists from it, adding its own run scoping (a run's active tribes, "findable this run") on top; the book exporter
 * reads the same result for the public website. Membership rules live HERE, once: the component must not re-derive
 * them. The helpers below moved here from MinionBook.tsx, which re-exports them under their old names.
 */

/** Evolution units — non-buyable tokens a minion ascends/transforms into (Spirit Pup → Spirit Worgen,
 *  Tara → Taragosa). Detected from the SOURCE cards actually in the given set's pool (ascend targets +
 *  `spellCastTransform` destinations), so the Compendium can show these "secret" payoff forms even though they
 *  never appear in the shop.
 *
 *  Scanning the set's pool rather than the global `CARD_INDEX` is load-bearing: the index is set-agnostic by
 *  design (id→def needs no set), so the old global walk leaked every set's evolution targets into every other
 *  set — Spirit Worgen showed up under a Set-2 run's Beasts even though Spirit Pup, the only card that can
 *  transform into it, isn't in Set 2 at all (owner report 2026-07-24). An evolution form is in scope exactly
 *  when the card that evolves into it is. */
const evolutionCardsFor = (buyable: readonly CardDef[]): CardDef[] => {
  const ids = new Set<string>();
  for (const c of buyable) {
    if (c.ascendInto) ids.add(c.ascendInto);
    for (const e of c.effects) {
      if (e.do === 'spellCastTransform' && typeof e.params?.into === 'string') ids.add(e.params.into);
    }
  }
  return [...ids].map((id) => CARD_INDEX[id]).filter((c): c is CardDef => !!c);
};

// Quest-reward and rune-reward cards are SET-SCOPED: see `compendiumRewards.ts` (owner report 2026-10-26, a
// Set-1-only rune's Reconfigurator listed in a Set-2 book). The component reads them per shown set.
/** Gifts — the hand spells a rune or hero hands out (a card class outside every set, never drawable). Shown in
 *  their own left-rail section under Spells (owner ask 2026-09-18). Un-scoped: a random Gift draws from the whole
 *  class (`grantRandomGift`), and Happy Birthday has no set restriction. */
export const GIFT_IDS = new Set(GIFTS.map((c) => c.id));
/** THE DUOS TOGGLE (owner ask 2026-10-30: "add a duos flag next to gilded in compendium to view duos cards in addition to
 *  regular"). Off, the book is a regular run's codex. On, it reads the shown set's DUOS pool (`duosPoolFor`, the same
 *  by-tribe rule a Duos run draws from), lists the Duos Whispers (CueBee's Pass) under Gifts, and the Duos-only runes in
 *  the Runes tab and their cards in Rune Rewards. Every Duos-only thing wears a small "Duos" tag (`isDuosOnly`). */
export const DUOS_GIFTS: readonly CardDef[] = DUOS_WHISPERS;
const DUOS_GIFT_IDS = new Set(DUOS_GIFTS.map((c) => c.id));
export const ALL_GIFT_IDS = new Set([...GIFT_IDS, ...DUOS_GIFT_IDS]);
/** A card that exists only in a Duos run: a `duos` card (minions, spells, the Megamimic token) or a Duos Whisper. */
export function isDuosOnly(c: CardDef): boolean {
  return !!c.duos || DUOS_GIFT_IDS.has(c.id);
}
/** Cards that belong in the MINION gallery: buyable minions + evolution units. A card can *also* be a quest
 *  reward (Badgington is a normal Tier-4 Beast that Apex Hunt grants) — it then shows in BOTH its tribe and the
 *  Quest Rewards category. Membership sets keep those overlaps correct instead of hiding a real minion. */
/** THE RUBIES in a set's Spells gallery (owner ask 2026-09-24: "the ruby types should show in the spells section of
 *  the compendium as well"). Rubies are `token: true` (minted, never drawn), so `poolFor(...).spells` drops them
 *  with every other token. The rule that brings them back is narrow on purpose: a card is listed here only when it
 *  is a RUBY (`ruby: true`), and only in a set whose pool can actually make one, i.e. at least one of the set's
 *  cards previews a Ruby (`relatedCardIds`, the same link the hover previews follow). Every Ruby type is listed
 *  once a set makes any Ruby, because "a random Ruby" draws from all of them. Hidden casts that merely TALK about
 *  Rubies (Ruby Blast, Blast Pump's payload) carry no `ruby` flag, so they stay out, as do all other tokens. */
const RUBY_CARDS: readonly CardDef[] = Object.values(CARD_INDEX).filter((c) => !!c.ruby);
export function rubyCardsFor(all: readonly CardDef[]): CardDef[] {
  const makesRubies = all.some((c) => relatedCardIds(c.id).some((id) => CARD_INDEX[id]?.ruby));
  return makesRubies ? [...RUBY_CARDS] : [];
}

/** Which gallery a card belongs to, per SET — the Compendium shows the pool of the set the player is
 *  actually in (title screen = the live set), not a hardcoded one. Memoized; sets are immutable at runtime.
 *  `spells` is the Spells gallery's membership: the set's tavern spells plus its Rubies. */
type PoolIds = { minions: Set<string>; spells: Set<string>; evolutions: CardDef[]; rubies: CardDef[] };
const poolIdsBySet = new Map<string, PoolIds>();
export function poolIds(setId: Parameters<typeof poolFor>[0], duos = false): PoolIds {
  const key = `${setId}:${duos ? 'duos' : 'reg'}`;
  const hit = poolIdsBySet.get(key);
  if (hit) return hit;
  const p = duos ? duosPoolFor(setId) : poolFor(setId);
  const evolutions = evolutionCardsFor(p.buyable);
  const rubies = rubyCardsFor(p.all);
  const ids = {
    minions: new Set([...p.buyable, ...evolutions].map((c) => c.id)),
    spells: new Set([...p.spells, ...rubies].map((c) => c.id)),
    evolutions,
    rubies,
  };
  poolIdsBySet.set(key, ids);
  return ids;
}

/** Left-rail category: a real tribe, the tribe-less "spells" bucket, the "rewards" (quest-reward cards) bucket,
 *  or the "quests" bucket (the quest DEFINITIONS themselves — objective + art, rendered as QuestCards). */
export type Category = Tribe | 'spells' | 'gifts' | 'rewards' | 'quests' | 'runes' | 'runeRewards' | 'heroes';

export const CAT_META: Record<Category, { label: string; icon: string }> = {
  beast: { label: 'Beasts', icon: 'paw' },
  celestial: { label: 'Celestials', icon: 'clock' },
  spirit: { label: 'Spirits', icon: 'clock' }, // set 3 (owner 2026-09-09); placeholder glyph
  dragon: { label: 'Dragons', icon: 'flame' },
  mech: { label: 'Mechs', icon: 'gear' },
  undead: { label: 'Undead', icon: 'skull' },
  demon: { label: 'Demons', icon: 'eye' },
  dwarf: { label: 'Dwarves', icon: 'anvil' },
  kobold: { label: 'Kobolds', icon: 'crown' },
  neutral: { label: 'Neutral', icon: 'star' },
  spells: { label: 'Spells', icon: 'sc' },
  gifts: { label: 'Gifts', icon: 'gift' },
  rewards: { label: 'Quest Rewards', icon: 'gift' },
  quests: { label: 'Quests', icon: 'target' },
  runes: { label: 'Runes', icon: 'anvil' },
  runeRewards: { label: 'Rune Rewards', icon: 'gift' },
  heroes: { label: 'Heroes', icon: 'shield' },
};

/** A hero row of the Heroes tab. */
export type HeroRow = (typeof HEROES)[number];

/** The left rail's TRIBE rows, ALPHABETICAL by name (owner 2026-10-23: the run's tribe roll order made the rail look
 *  random). Neutral and the Library stay after them in their fixed order (`BOOK_FIXED_CATS`). */
export const railTribes = (tribes: readonly Tribe[]): Tribe[] =>
  [...tribes].sort((a, b) => CAT_META[a].label.localeCompare(CAT_META[b].label));

/** The rail rows after the tribes: Neutral (always findable), then Spells, Gifts, Runes, Rune Rewards and Heroes.
 *  QUESTS + QUEST REWARDS ARE HIDDEN (owner 2026-08-24: "not a system that's currently active"); see MinionBook.tsx. */
export const BOOK_FIXED_CATS = ['neutral', 'spells', 'gifts', 'runes', 'runeRewards', 'heroes'] as const satisfies readonly Category[];

/** What the book lists for a set, unscoped by any run (what it shows from the title screen). */
export interface BookContents {
  cats: { id: Category; label: string }[]; // rail order: tribes, neutral, spells, gifts, runes, runeRewards, heroes
  cards: { card: CardDef; cats: Category[] }[]; // every card the Cards view can list, with each category it is listed under
  runes: RuneDef[];
  heroes: HeroRow[];
}

export function bookContentsFor(setId: SetId, duos: boolean): BookContents {
  const tribes = railTribes(SETS[setId].tribes);
  const catIds: Category[] = [...tribes, ...BOOK_FIXED_CATS];

  const pool = duos ? duosPoolFor(setId) : poolFor(setId);
  const { minions: minionIds, spells: spellIds, evolutions, rubies } = poolIds(setId, duos);
  const gifts: readonly CardDef[] = duos ? [...GIFTS, ...DUOS_GIFTS] : GIFTS;
  const giftIds = duos ? ALL_GIFT_IDS : GIFT_IDS;
  const runeRewards = runeRewardCardsFor(setId, duos);
  const runeRewardIds = new Set(runeRewards.map((c) => c.id));

  // Every card the Cards view can list: the set's minions (whose tribe is neutral or the set's), its evolution units,
  // its spells and Rubies, its rune rewards and the Gifts. Quest rewards are not listed (their tab is hidden).
  const inScope = (c: CardDef): boolean => inRunTribes(c, tribes); // the engine's own run-tribe gate (dual types count)
  const railTribeIds = new Set<Category>([...tribes, 'neutral']);
  const seen = new Set<string>();
  const cards: BookContents['cards'] = [];
  for (const c of [...pool.buyable.filter(inScope), ...evolutions.filter(inScope), ...pool.spells, ...rubies, ...runeRewards, ...gifts]) {
    if (seen.has(c.id)) continue;
    seen.add(c.id);
    const cats: Category[] = [];
    // Minion gallery: a buyable minion or evolution shows under its tribe, and under either tribe of a dual body.
    if (minionIds.has(c.id)) for (const t of [c.tribe, c.tribe2]) if (t && railTribeIds.has(t) && !cats.includes(t)) cats.push(t);
    if (spellIds.has(c.id)) cats.push('spells');
    if (giftIds.has(c.id)) cats.push('gifts');
    if (runeRewardIds.has(c.id)) cats.push('runeRewards');
    cards.push({ card: c, cats });
  }

  // Every rune (both forges) the set's Runeforge can offer — Basic first, then Epic, each alphabetical. A rune with no
  // `sets` is offered everywhere; otherwise its scope must name this set. Duos-only runes ride the Duos toggle.
  const runes = [
    ...[...RUNES].sort((a, b) => a.name.localeCompare(b.name)),
    ...[...EPIC_RUNES].sort((a, b) => a.name.localeCompare(b.name)),
  ].filter((r) => (duos || !r.duos) && runeOfferedIn(r, setId));

  // Every shippable hero (archived ones are withheld, like the picker: `wip`, and while the Ancients switch is on a
  // hero with no pairings), alphabetical. Duos-only heroes ride the Duos toggle.
  const heroes = HEROES.filter((h) => !isArchivedHero(h) && (!h.duosOnly || duos)).sort((a, b) => a.name.localeCompare(b.name));

  return { cats: catIds.map((id) => ({ id, label: CAT_META[id].label })), cards, runes, heroes };
}
