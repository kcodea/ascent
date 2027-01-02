import type { CardDef } from '@game/core';

/**
 * THE SHARD WEAVER'S SHARDS AND AWAKENINGS (owner 2026-12-27, the questions page). A Shard is a plain spell that goes straight into the Core when
 * bought: never a Shop spell, never in hand, never copied or repeated. `token` keeps it out of every pool; her own Shop
 * roll (`sim/nexusOffer.ts`) is the only thing that offers one. A Shard's number grows with your SHOP TIER and is fixed the
 * moment it is bought. Everyone gets the first five; each Awakening adds one of its own, the likeliest of all once it is awake.
 */
export interface CoreShard {
  id: string; name: string; tier: number; cost: number;
  /** its number at Shop Tier 1 to 6 */ num?: readonly number[];
  /** what the card says: `{N}` its number, `{S}` Surge's live total */ text: string;
  /** the Awakening that adds it to the Shop */ awake?: string;
}
const shard = (id: string, name: string, cost: number, text: string, num?: readonly number[], more: Partial<CoreShard> = {}): CoreShard =>
  ({ id: `shard_${id}`, name: `${name} Shard`, tier: 1, cost, text, num, ...more });
/** An Awakening's Shard: one number up to Tier 3, then one for each Tier. */
const late = (n: number, four: number, five: number, six: number): readonly number[] => [n, n, n, four, five, six];
export const SURGE_PER = 4;
export const CORE_SHARDS: readonly CoreShard[] = [
  shard('stone', 'Stone', 1, 'Give the Core **+{N}/+{N}**.', [3, 4, 6, 10, 15, 20]),
  shard('pulse', 'Pulse', 1, 'The Core gives **+{N}** more.', [1, 2, 3, 5, 7, 9]),
  shard('ember', 'Ember', 2, 'Give the Core "**Echo:** give your minions **+{N}/+{N}**".', [1, 2, 4, 6, 8, 10]),
  shard('battle', 'Battle', 2, 'Give the Core "**Rally:** give your minions **+{N}/+{N}**".', [2, 3, 5, 7, 9, 12]),
  shard('surge', 'Surge', 2, `Give the Core **+{S}/+{S}** (**+${SURGE_PER}/+${SURGE_PER}** for each Shard bought this game).`, undefined, { tier: 4 }),
  // Each Awakening's own.
  shard('mirror', 'Mirror', 1, 'Give the minions next to the Core **+{N}/+{N}**.', late(2, 4, 6, 8), { awake: 'mirror' }),
  shard('frothing', 'Frothing', 1, 'Get a random **Dwarven Ale**.', undefined, { awake: 'frothing' }),
  shard('spellbound', 'Spellbound', 1, 'Get a random Shop spell.', undefined, { awake: 'spellbound' }),
  shard('hungry', 'Hungry', 2, 'Minions in the Shop have **+{N}/+{N}** this game.', late(2, 3, 4, 5), { awake: 'hungry' }),
  shard('tampered', 'Tampered', 2, 'Your **Rubies** give **+{N}/+{N}** more this game.', late(1, 2, 2, 2), { awake: 'tampered' }),
  shard('giant', 'Giant', 2, 'Give the Core **+{N}/+{N}**.', late(10, 20, 30, 40), { awake: 'giant' }),
  shard('twin', 'Twin', 2, '**Discover** a **Shard**. It is added twice.', undefined, { awake: 'twin' }),
  shard('resonant', 'Resonant', 2, 'Give a random friendly **Echo** minion **Rise**, or a random **Rally** minion **Flurry**.', undefined, { awake: 'resonant' }),
  shard('boundless', 'Boundless', 2, 'Give the Core "**Echo and Rally:** give friendly and summoned minions **+{N}/+{N}**".', late(2, 3, 4, 5), { awake: 'boundless' }),
];
export const CORE_SHARD_INDEX: Readonly<Record<string, CoreShard>> = Object.fromEntries(CORE_SHARDS.map((s) => [s.id, s]));

/** A Shard's number at this Shop Tier (a Tier 7 Shop reads as 6). */
export const shardNumber = (id: string, shopTier: number): number => CORE_SHARD_INDEX[id]?.num?.[Math.max(0, Math.min(5, shopTier - 1))] ?? 0;
/** What Surge gives when `bought` Shards have been bought, itself included. */
export const surgeNumber = (bought: number): number => SURGE_PER * bought;
/** What the Shard's own card says at this Shop Tier, with `bought` Shards bought so far (the one being read comes on top). */
export const shardCardText = (id: string, shopTier: number, bought: number): string => (CORE_SHARD_INDEX[id]?.text ?? '')
  .replace(/\{N\}/g, String(shardNumber(id, shopTier))).replace(/\{S\}/g, String(surgeNumber(bought + 1)));
export const CORE_SHARD_CARDS: readonly CardDef[] = CORE_SHARDS.map((s) => ({
  id: s.id, name: s.name, tribe: 'neutral', tier: s.tier as CardDef['tier'], attack: 0, health: 1, keywords: [], effects: [], token: true, spell: true, cost: s.cost, text: shardCardText(s.id, 1, 0),
}));

/**
 * HER OWN SHOP SPELLS (owner 2026-12-31, R-CORE-SPELLS-01). Shop spells in every rule (`mintedShopSpell`), but no set holds them: only her own Shop
 * offers one (`rollCoreSpell`), so no random spell, Discover or other hero ever sees them. Ids must not start with `shard_`.
 */
export const CORE_SPELL_ONE_IN = 6;
export const SHARDFALL = 'sp_shardfall', MATCHING_CUT = 'sp_matchingcut';
export const SHARDFALL_SHARDS = 4;
export const MATCHING_CUT_COPIES = 2;
const coreSpell = (id: string, name: string, tier: CardDef['tier'], cost: number, effect: 'spellRefreshToShards' | 'spellAddLastShard', text: string): CardDef =>
  ({ id, name, tribe: 'neutral', tier, attack: 0, health: 1, keywords: [], effects: [{ on: 'cast', do: effect }], mintedShopSpell: true, spell: true, cost, text });
export const CORE_SPELLS: readonly CardDef[] = [
  coreSpell(MATCHING_CUT, 'Matching Cut', 3, 1, 'spellAddLastShard', `Add ${MATCHING_CUT_COPIES} copies of the last **Shard** you bought to the Shop.`),
  coreSpell(SHARDFALL, 'Shardfall', 5, 2, 'spellRefreshToShards', `Refresh the Shop with ${SHARDFALL_SHARDS} different **Shards**.`),
];
export const CORE_SPELL_IDS: ReadonlySet<string> = new Set(CORE_SPELLS.map((c) => c.id));
/** The Compendium's Shards page, in her runs only: the Shards, then her spells. */
export const CORE_BOOK_CARDS: readonly CardDef[] = [...CORE_SHARD_CARDS, ...CORE_SPELLS];
/** Matching Cut's text with the Shard it adds right now. Null for any other card. */
export const matchingCutText = (id: string, last: string | undefined): string | null => {
  const def = id === MATCHING_CUT ? CORE_SPELLS.find((c) => c.id === id) : undefined;
  return def ? def.text.replace(/\.$/, ` ({{${CORE_SHARD_INDEX[last ?? '']?.name ?? 'none yet'}}}).`) : null;
};

/** Shards before the Core awakens. The first Shop of a turn always holds a Shard; every refresh has this chance. Once awake, the Awakening's
 *  own Shard is always the first Shop's, and half of the ones after it (owner 2026-12-27: "the 2x chance to find the special ones is too low"). */
export const CORE_AWAKEN_AT = 6;
export const SHARD_CHANCE_PCT = 50;
export const AWAKE_SHARD_PCT = 50;
/** GENESIS: the chance a bought minion leaves a Shard in the Shop. */
export const GENESIS_SHARD_PCT = 50;
/** SPELLBOUND: Shop spells for each gift. */
export const SPELLBOUND_EVERY = 2;

/** THE AWAKENINGS: choose 1 of 3. `name` is also the Core's new name. `{P}` is what the Core gives right now. */
export interface CoreAwakening { id: string; name: string; text: string }
export const CORE_AWAKENINGS: readonly CoreAwakening[] = [
  { id: 'tampered', name: 'Tampered Core', text: 'When you play a minion to the left, give your minions **+{P}/+{P}**. To the right: get a **Ruby**.' },
  { id: 'mirror', name: 'Mirror Core', text: 'When an adjacent minion gains stats in the Shop, the one on the other side gains them too.' },
  { id: 'twin', name: 'Twin Core', text: 'Each **Shard** you buy is added twice.' },
  { id: 'resonant', name: 'Resonant Core', text: 'The minions next to the Core trigger their **Echoes** and **Rallies** an extra time.' },
  { id: 'hungry', name: 'Hungry Core', text: 'When you sell **3** minions, the Core **Consumes** a random minion in the Shop.' },
  { id: 'frothing', name: 'Frothing Core', text: 'Every **10 Gold** you spend, get a random **Dwarven Ale**. Casting an Ale triggers the Core\'s **End of Turn**.' },
  { id: 'spellbound', name: 'Spellbound Core', text: `Every **${SPELLBOUND_EVERY}** Shop spells you cast, give your minions **+{P}/+{P}**.` },
  { id: 'giant', name: 'Giant Core', text: '**Start of Combat:** give adjacent minions this minion\'s stats.' },
  { id: 'boundless', name: 'Boundless Core', text: 'The Core\'s **Echo** and **Rally** reach all friendly and summoned minions.' },
];
export const CORE_AWAKENING_INDEX: Readonly<Record<string, CoreAwakening>> = Object.fromEntries(CORE_AWAKENINGS.map((a) => [a.id, a]));
