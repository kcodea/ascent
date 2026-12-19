import type { CardDef } from '@game/core';

/**
 * SET 3 — HAND SPELLS (owner design 2026-09-09): spells a CARD mints into your hand, cast by aiming at a
 * friendly minion. They are minted by CARDS (`battlecryGetHandSpell`), absent from every set manifest, so `poolOf()`
 * can never offer one in the shop or a spell Discover, and they stay out of `GIFT_IDS` (Merry Christmas never offers one).
 *
 * In every RULE they are SHOP SPELLS (`mintedShopSpell`, owner 2026-12-02: "keep it as a shop spell but give it the
 * shop spell name and icon"; 2026-12-03: "tower shields are not getting shop spell buffs"). Until 2026-12-03 they were
 * the Gift class (`gift: true`, flat, never multiplied but by Yazzus). Now they cast down the normal Shop-spell path:
 * spell power, every cast multiplier and repeat, the copy effects, and every "when you cast a Shop spell" watcher
 * (R-HANDSPELL-SHOPBUFF-01). `attack`/`health` are the schema's required stat fields; a spell's are inert.
 */
export const SET3_HAND_SPELLS: CardDef[] = [
  {
    // Defender's Shout mints two. +2/+1 (plus spell power) and Taunt. `target: 'friendly'`: Taunt needs a real body.
    id: 'tower_shield',
    name: 'Tower Shield',
    tribe: 'neutral',
    tier: 1,
    attack: 0,
    health: 1,
    keywords: [],
    spell: true,
    mintedShopSpell: true,
    cost: 0,
    target: 'friendly',
    effects: [{ on: 'cast', do: 'spellBuffTarget', params: { attack: 2, health: 1, keyword: 'T' } }],
    text: 'Give a friendly minion **+2/+1** and **Taunt**.',
  },
  {
    // Inspector Pell's Magnifying Glass mints two. A Clue grants the run's CURRENT Clue value (base 1/1 plus
    // `clueBonus`) plus spell power, then raises that value by one — so every later Clue, held or minted, is bigger. The value
    // is read at CAST from run state rather than baked per instance (the Ruby shape), which is what lets every
    // Clue in hand print the live number through `spellDisplayText` with no per-card bookkeeping.
    id: 'clue',
    name: 'Clue',
    tribe: 'neutral',
    tier: 1,
    attack: 0,
    health: 1,
    keywords: [],
    spell: true,
    mintedShopSpell: true,
    cost: 0,
    target: 'friendly',
    effects: [{ on: 'cast', do: 'clueBuffTarget', params: {} }],
    text: 'Give a friendly minion **+1/+1**. Improve your Clues by **+1/+1**.',
  },
];
