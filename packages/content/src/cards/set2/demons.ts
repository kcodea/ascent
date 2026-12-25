import type { CardDef } from '@game/core';

/**
 * Set 2's DEMON tribe (owner roster 2026-07-25). The tribe's identity is **Consume from the Shop** — eight cards
 * eat a tavern minion for its stats — braided with an **Imp** swarm line. Set 1's Demons consume FODDER; these
 * eat any Shop minion, which is what `consumeShopMinion` adds.
 *
 * A recurring Gilded rider, "and gain double its stats", is the shared primitive's `times` multiplier rather than
 * a separate effect — so the golden text is a number change, not a second code path.
 */
export const SET2_DEMONS: CardDef[] = [
  {
    id: 'dm_butcher',
    name: 'Contract Butcher',
    tribe: 'demon',
    tier: 3,
    attack: 3, // owner 2026-11-25 (R-BALANCE-1125-01): was 4/3
    health: 2,
    keywords: [],
    // Owner balance 2026-08-18: +1/+1 → +2/+1. Owner balance 2026-10-10: +2/+1 -> +2/+2 (gilded +4/+4).
    effects: [{ on: 'onPlay', do: 'buffShopPermanent', params: { attack: 2, health: 2 } }],
    text: '**Shout:** give minions in the Shop **+2/+2**.',
    goldenText: '**Shout:** give minions in the Shop **+4/+4**.',
  },
  {
    // The eater is the TARGET, not this card — so it can feed whichever Demon you want to grow.
    // Owner ruling 2026-08-03: DEMONS ONLY. `targetTribe` is enforced by the reducer on every Battlecry
    // target path and mirrored by the aim UI, so an off-tribe pick is refused rather than silently eaten.
    id: 'dm_agent',
    name: 'Appetite Agent',
    tribe: 'demon',
    tier: 2, // owner balance 2026-08-04: T3 → T2
    attack: 3,
    health: 2,
    keywords: [],
    target: 'friendly',
    targetTribe: 'demon',
    effects: [{ on: 'onPlay', do: 'battlecryTargetConsumesShop', params: { count: 1 } }],
    text: '**Shout:** target a friendly **Demon**. It Consumes a minion in the Shop.',
    goldenText: '**Shout:** target a friendly **Demon**. It Consumes **2** minions in the Shop.',
  },
  {
    id: 'dm_hungerling',
    name: 'Demon Horse',
    tribe: 'demon',
    tier: 3,
    attack: 4, // owner 2026-11-25 (R-BALANCE-1125-01): was 3/3
    health: 5,
    keywords: ['RL'],
    // Owner fix 2026-07-29: the TEXT described a different card entirely — "End of Turn: Consume the right-most
    // Shop minion" — while the effect has always been a Rally shop-buff. The effect was right; the text is now
    // what it actually does, and the gild doubles (the factory already scales on `gold(self)`).
    // Owner balance 2026-11-06: +1/+2 → +2/+3 (gilded +4/+6).
    // Owner balance 2026-12-10: +2/+3 -> +4/+4 (Gilded +8/+8).
    effects: [{ on: 'onAttack', do: 'rallyBuffShopPermanent', params: { attack: 4, health: 4 } }],
    text: '**Rally:** give minions in the Shop **+4/+4**.',
    goldenText: '**Rally:** give minions in the Shop **+8/+8**.',
  },
  {
    // PERMANENT means the buff rides the OFFER into the bought minion (via `offerBuyStats`) rather than
    // expiring with the shop — not that it is run-wide on every copy of that card id.
    id: 'dm_tormentor',
    name: 'Market Tormentor',
    tribe: 'demon',
    tier: 4,
    attack: 4,
    health: 4,
    keywords: [],
    // THIRD SHAPE, and this one is the owner's full spec (2026-07-31): a SHOUT that buffs the right-most Shop
    // SLOT for the rest of the run. The buff lands on the current shop when played, RE-lands on every fresh
    // roll's right-most, STACKS across plays (two normals + a gilded = +28/+28), and does NOT need the
    // Tormentor to stay on board — the slot remembers, not the minion. The first shape (per-refresh watcher)
    // died with the body; the second (one-shot Shout) buffed exactly one offer ever. Both were wrong.
    // Owner balance 2026-08-12: +4/+2 → +7/+7 (gild +14/+14). Owner balance 2026-08-14: +7/+7 → +7/+6.
    // Owner balance 2026-10-10: +4/+5 -> +8/+8 (gilded +16/+16).
    effects: [{ on: 'onPlay', do: 'buffRightmostSlotPermanent', params: { attack: 8, health: 8 } }],
    // Owner retext 2026-08-12: the simpler "minion + permanently" phrasing (matches Right Hand Hank). The
    // MECHANIC is unchanged — it's still the slot accumulator that re-lands on every refresh and stacks.
    text: '**Shout:** give the **right-most Shop minion +8/+8** permanently.',
    goldenText: '**Shout:** give the **right-most Shop minion +16/+16** permanently.',
  },
  {
    // Owner rework 2026-09-23: "End of Turn: Cast Staff of Guel." — the shared "minion casts a named spell"
    // primitive (`castSpell`, Rope Wrangler's), so it does whatever the Staff does today (the permanent buy-buff
    // channel) and the spell's own hover preview carries the live value (the sanctioned named-spell exception).
    // Gilded casts twice. Replaces the 2026-08-18 escalating, alternating shop buff (`buffShopPermanent` +
    // `improve`), which no live card uses any more.
    id: 'dm_curator',
    name: 'Soul Defiler',
    tribe: 'demon',
    tier: 5,
    attack: 5,
    health: 5,
    keywords: [],
    // Owner balance 2026-10-10: "End of Turn: Cast Staff of Guel and Picnic." Two `castSpell` effects on the same
    // primitive, in the printed order (Staff first, then Picnic), each its own End-of-Turn root trigger and beat.
    // Gilded casts BOTH twice (the factory's `gold(self)` loop).
    // Owner balance 2026-12-10: "make soul defiler end of turn cast staff of guel" (the Picnic is gone).
    effects: [
      { on: 'endOfTurn', do: 'castSpell', params: { spellId: 'staffofguel' } },
    ],
    text: '**End of Turn:** cast **Staff of Guel**.',
    goldenText: '**End of Turn:** cast **Staff of Guel** **twice**.',
  },
  {
    // A Demon eats every time you play a Demon — the tribe's engine card.
    id: 'dm_glutton',
    name: 'Chipper',
    tribe: 'demon',
    tier: 5, // owner balance 2026-08-14: T4 4/4 → T5 8/7
    attack: 4,
    health: 5,
    keywords: ['T'], // Taunt
    effects: [{ on: 'onSummon', do: 'onTribePlayedConsumeShop', params: { tribe: 'demon', times: 1, self: true } }],
    text: '**Taunt.** Whenever you play a **Demon**, this Consumes a minion in the Shop.',
    goldenText: '**Taunt.** Whenever you play a **Demon**, this Consumes a minion in the Shop and gains **double** its stats.',
  },
  {
    // Owner rework 2026-08-14: Blart now EATS the offer instead of copying its stats — same right-most target,
    // but it leaves the row (and fires the consume payoffs: Avarice, Pactstone, Bottomless Banquet). Stats and
    // tier came down with it (T5 7/7 → T4 6/5) because the eat is the stronger half of the trade.
    // (The old copy-don't-eat shape is still live on `endOfTurnGainRightmostShopStats`, which Hellrider uses.)
    id: 'dm_gourmand',
    name: 'Bob Blart',
    tribe: 'demon',
    tier: 3, // owner balance 2026-08-11: T4 → T5; 2026-08-14: back to T4; 2026-08-18: T4 → T3
    attack: 3,
    health: 3,
    keywords: [],
    effects: [{ on: 'endOfTurn', do: 'consumeShopRightmost', params: { times: 1 } }],
    text: '**End of Turn:** Consume the **right-most** minion in the Shop.',
    goldenText: '**End of Turn:** Consume the **right-most** minion in the Shop and gain **double** its stats.',
  },
  {
    id: 'dm_velvet',
    name: 'Big Huggies',
    tribe: 'demon',
    tier: 4,
    attack: 5,
    health: 2,
    keywords: ['T'], // keeps Taunt (owner ruling on PR #2018, 2026-10-10)
    // `cardId`, NOT `spellId` — the factory reads `params.cardId`, so the wrong key granted the EMPTY string and
    // the hand-grant preview then crashed on `CARD_INDEX['']` (owner report 2026-07-25). `count` is likewise not
    // a param here: the factory grants `mul(self)` copies, which is already the golden "2 Staves".
    // Owner balance 2026-10-10: "Echo: Get 2 Picnics." (was a Staff of Guel). `count` is read by the shared body
    // and doubled by a gilded copy: 2, gilded 4.
    // Owner balance 2026-10-24: "big huggies -> taunt. echo: get 2 staff of guels" (Picnics -> Staff of Guel, Gilded 4).
    // Owner balance 2026-12-10: "make big huggies echo get a staff of guel" (2 -> 1, Gilded 2).
    effects: [{ on: 'onDeath', do: 'deathrattleGrantSpell', params: { cardId: 'staffofguel', count: 1 } }],
    text: '**Taunt.** **Echo:** get a **Staff of Guel**.',
    goldenText: '**Taunt.** **Echo:** get **2 Staves of Guel**.',
  },
  {
    // Owner rework 2026-08-18: a straight run-wide Imp lord — its Echo buffs every Imp this game and leaves a
    // fresh Imp behind. Both halves are onDeath; `deathrattleBuffImps` carries the +5/+5 back to RunState.impBuff.
    id: 'dm_shepherd',
    name: 'Legion Shepherd',
    tribe: 'demon',
    tier: 5,
    attack: 6,
    health: 6,
    keywords: [],
    effects: [
      { on: 'onDeath', do: 'deathrattleBuffImps', params: { attack: 5, health: 5 } },
      { on: 'onDeath', do: 'deathrattleSummon', params: { tokenId: 'impscrap', count: 2 } }, // owner balance 2026-09-23: 1 Imp → 2 (gilded 4)
    ],
    text: '**Echo:** your Imps gain **+5/+5** this game. Summon **2 Imps**.',
    goldenText: '**Echo:** your Imps gain **+10/+10** this game. Summon **4 Imps**.',
  },
  {
    // The tribe capstone: a Choose One splitting the two halves of the tribe — Feast is the Consume line,
    // Legion is the Imp line. Gilded doubles whichever you picked.
    id: 'dm_malphas',
    name: 'Malphas', // was 'Malphas, Lord of Want', then 'Lord of Want' (owner 2026-10-09); id unchanged
    tribe: 'demon',
    tier: 7,
    attack: 10,
    health: 6,
    keywords: [],
    // Owner rework 2026-08-18: a Shout+Echo shop juicer.
    effects: [
      { on: 'onPlay', do: 'buffShopPermanent', params: { attack: 8, health: 8 } },
      { on: 'onDeath', do: 'deathrattleBuffShopPermanent', params: { attack: 8, health: 8 } },
    ],
    text: '**Shout and Echo:** give minions in the Shop **+8/+8**.',
    goldenText: '**Shout and Echo:** give minions in the Shop **+16/+16**.',
  },
  {
    // Owner add 2026-08-12. A glass-cannon 4/1 built to die: its Echo feeds your shop. The buff is a combat→run
    // carry-back (`grantRightmostSlotBuff`) onto Market Tormentor's right-most-slot accumulator, so it survives
    // into the next recruit phase and re-lands on every fresh roll. Owner balance 2026-08-14: +6/+3 → +3/+2
    // (gild +6/+4) — the Echo stacked far too fast on a body this cheap to replay.
    id: 'dm_hank',
    name: 'Right Hand Hank',
    tribe: 'demon',
    tier: 2,
    attack: 4, // owner balance 2026-09-23: 3/1 → 4/1
    health: 1,
    keywords: [],
    // Owner balance 2026-10-10: +3/+2 -> +4/+3 (gilded +8/+6).
    effects: [{ on: 'onDeath', do: 'deathrattleBuffRightmostSlot', params: { attack: 4, health: 3 } }],
    text: '**Echo:** give the **right-most Shop minion +4/+3** permanently.',
    goldenText: '**Echo:** give the **right-most Shop minion +8/+6** permanently.',
  },
  {
    // Owner add 2026-08-14. The tribe's Avenge body-refiller: a fat T4 stat-line that turns friendly deaths into
    // more Demons in hand. `avengeGrantRandomTribeMinion` picks from the run's BUYABLE pool at settle (≤ tavern
    // tier, pinned set), so an early Grobbus hands you Tier-1s and a late one hands you the real thing. No
    // keyword pill, matching every other Avenge card. Golden grants 2 per proc.
    id: 'dm_grobbus',
    name: 'Grobbus',
    tribe: 'demon',
    tier: 4,
    attack: 3, // owner balance 2026-09-23: 3/6 → 3/7
    health: 7,
    keywords: [],
    // Owner balance 2026-10-10: 1 -> 2 Demons per proc (gilded 4). Owner balance 2026-11-06: back to 1 (gilded 2).
    effects: [{ on: 'avenge', do: 'avengeGrantRandomTribeMinion', params: { count: 3, tribe: 'demon', grant: 1 } }],
    text: '**Avenge (3):** get a **random Demon**.',
    goldenText: '**Avenge (3):** get **2 random Demons**.',
  },
  {
    // Set 2 — Impossible Todd (owner add 2026-08-18): the demon-damage capstone. Every time a friendly Demon
    // deals combat damage he swells AND showers your Imps. Reacts even to his own hits. Golden doubles.
    // Owner balance 2026-09-23: +1/+2 to himself (was +4/+4) and +2/+1 to the Imps (was +2/+2) per instance;
    // the Ward keyword is untouched (the owner restated the ability line only).
    id: 'dm_todd',
    name: 'Impossible Todd',
    tribe: 'demon',
    tier: 6,
    attack: 7,
    health: 8,
    // Owner balance 2026-10-10: the self-buff is gone and so is WARD (owner ruling); the Imp aura stays +2/+1, and a
    // PUMMEL (20) joins: every 20 damage THIS body has dealt (the shared lifetime meter, `noteDamageDealt`) summons an
    // Imp beside it, once per combat. Gilded: Imps +4/+2 and 2 Imps per payout.
    keywords: [],
    effects: [
      { on: 'friendlyDemonDealtDamage', do: 'onFriendlyDemonDamageBuffSelf', params: { impAttack: 2, impHealth: 1 } },
      { on: 'passive', do: 'dealtDamageSummonToken', params: { every: 20, tokenId: 'impscrap', count: 1 } },
    ],
    text: 'When a friendly **Demon** deals damage, give your **Imps +2/+1**. **Pummel (20):** Summon an **Imp**. (Once per combat.)',
    goldenText: 'When a friendly **Demon** deals damage, give your **Imps +4/+2**. **Pummel (20):** Summon **2 Imps**. (Once per combat.)',
  },
  {
    // Set 2 — Knocked (owner add 2026-08-18): a cheap Echo Imp-maker. Golden summons 2.
    id: 'dm_knocked',
    name: 'Knocked',
    tribe: 'demon',
    tier: 1,
    attack: 2,
    health: 2, // Owner planner 2026-12-23: 2/1 -> 2/2 (2026-12-10: 2/2 -> 2/1)
    keywords: ['T'],
    effects: [{ on: 'onDeath', do: 'deathrattleSummon', params: { tokenId: 'impscrap', count: 1 } }],
    text: '**Taunt.** **Echo:** summon an **Imp**.',
    goldenText: '**Taunt.** **Echo:** summon **2 Imps**.',
  },
  {
    // Set 2 — Grevlin & Co. (owner add 2026-08-18): a sell-fed eater. Every 3 minions sold, a RANDOM friendly Demon
    // (Grevlin included; owner fix 2026-10-22) consumes the right-most Shop minion (golden: the 2 right-most, each
    // bite its own pick). The sell tally is per-instance and carries round to round.
    id: 'dm_grevlin',
    name: 'Grevlin & Co.',
    tribe: 'demon',
    tier: 6,
    attack: 8,
    health: 5,
    keywords: [],
    effects: [{ on: 'minionSold', do: 'minionSoldConsumeRightmost', params: { count: 3 } }],
    text: 'When you **Sell 3 minions**, a **Demon** consumes the right-most minion in the **Shop**.',
    goldenText: 'When you **Sell 3 minions**, a **Demon** consumes the **2 right-most** minions in the **Shop**.',
  },
  {
    // Set 2 — Enigma (owner add 2026-08-18): every meal fattens the whole Shop (any friendly consume), for THIS TURN
    // only since 2026-11-23 (R-ENIGMA-TURN-01; it was permanent). Golden doubles the buff.
    id: 'dm_jumbo',
    name: 'Enigma',
    tribe: 'demon',
    tier: 5,
    attack: 4,
    health: 6,
    keywords: [],
    // Owner balance 2026-10-10: +2/+1 -> +4/+5 (gilded +8/+10). Owner 2026-11-22: +4/+5 -> +3/+3 (gilded +6/+6).
    // Owner 2026-11-23: +3/+3 permanently -> +6/+7 for this turn (gilded +12/+14).
    // Owner balance 2026-12-10: +6/+7 -> +4/+5 (gilded +8/+10).
    effects: [{ on: 'onConsume', do: 'onConsumeBuffShop', params: { attack: 4, health: 5 } }],
    text: 'When you **consume** a minion, give minions in the **Shop +4/+5** for this turn.',
    goldenText: 'When you **consume** a minion, give minions in the **Shop +8/+10** for this turn.',
  },
  {
    // Set 2 — Leech (owner add 2026-08-18): a cheap demon-damage body that just grows Attack off your Demons'
    // hits. Golden doubles.
    id: 'dm_leech',
    name: 'Leech',
    tribe: 'demon',
    tier: 1,
    attack: 1,
    health: 4,
    keywords: [],
    effects: [{ on: 'friendlyDemonDealtDamage', do: 'onFriendlyDemonDamageBuffSelf', params: { attack: 1, health: 0 } }],
    text: 'When a friendly **Demon** deals damage, gain **+1 Attack** permanently.',
    goldenText: 'When a friendly **Demon** deals damage, gain **+2 Attack** permanently.',
  },
  {
    // Set 2 — Fel Spikes (owner add 2026-08-18): a Taunt whose Echo sprays the board — friendly Demons are
    // spared, but enemy Demons are NOT (the exclusion is friendly-only, see `deathrattleDamageAllExceptTribe`).
    id: 'dm_felspikes',
    name: 'Fel Spikes',
    tribe: 'demon',
    tier: 5, // owner balance 2026-08-18: T3 → T5 (the damage jumped 1 → 4)
    attack: 4,
    health: 2,
    keywords: ['T'],
    effects: [{ on: 'onDeath', do: 'deathrattleDamageAllExceptTribe', params: { amount: 4, exceptTribe: 'demon' } }],
    text: '**Taunt.** **Echo:** deal **4 damage** to all minions except friendly **Demons**.',
    goldenText: '**Taunt.** **Echo:** deal **4 damage** to all minions except friendly **Demons**, **twice**.',
  },
  {
    // Set 2 — Axeman (owner add 2026-08-18): the mid-tier demon-damage body. Golden doubles.
    id: 'dm_chosenfiend',
    name: 'Axeman',
    tribe: 'demon',
    tier: 4,
    attack: 2, // owner balance 2026-09-23: 4/4 → 2/2
    health: 2,
    keywords: ['CR'],
    critChance: 0.5,
    // Owner balance 2026-11-06: +3/+3 → +3/+2 (gilded +6/+4).
    effects: [{ on: 'friendlyDemonDealtDamage', do: 'onFriendlyDemonDamageBuffSelf', params: { attack: 3, health: 2 } }],
    text: '**Critical Strike (50%).** When a friendly **Demon** deals damage, gain **+3/+2** permanently.',
    goldenText: '**Critical Strike (50%).** When a friendly **Demon** deals damage, gain **+6/+4** permanently.',
  },
  {
    // -- RUNE-ONLY (Source: Rune), owner batch 2026-08-20 --------------------------------------------------
    // NIGHT MARKET HORROR - it doesn't buff YOUR board, it buffs the SHOP, so the payoff is a second purchase
    // this turn. THIS TURN, not this ROW (owner correction 2026-08-20): the grant is banked in the per-turn
    // shop-wide channel `tavernBuyBonusTurn` (Rune of the Merchant's Chorus's), so it survives ROLLING the
    // shop - every fresh offer inherits it - and it is gone at the turn rollover, after combat. The permanent
    // sibling is `tavernBuyBonus`, which is what "minions in the Shop" with no qualifier would mean.
    //
    // Subscribed to BOTH buy events: `onBuy` is minions-only by contract, and the card says "a card", so the
    // spell-buy half rides `spellBought` rather than widening what every other buy watcher sees.
    id: 'dm_nightmarket',
    name: 'Night Market Horror',
    tribe: 'demon',
    tier: 5,
    attack: 4,
    health: 4,
    keywords: [],
    token: true, // forge-only: Source = Rune
    effects: [
      { on: 'onBuy', do: 'buffShopOffersThisTurn', params: { attack: 2, health: 2 } },
      { on: 'spellBought', do: 'buffShopOffersThisTurn', params: { attack: 2, health: 2 } },
    ],
    text: 'After you buy a card, give minions in the shop **+2/+2 this turn**.',
    goldenText: 'After you buy a card, give minions in the shop **+4/+4 this turn**.',
  },
  {
    // ARCANE BEHEMOTH (rune-only, owner batch 2026-08-20; effect REPLACED by the owner 2026-08-20) - the
    // Demon build's cash-out: every Demon you sell rides into it. The watcher side of the sale
    // (`minionSold`, fired by `fireOnMinionSold` for every BOARD minion) rather than the sold card's own
    // `onSell`, because the reactor is a bystander. "A Demon" is `isTribe`, the ONE membership test - so a
    // second tribe and an "All types" body both count (owner: "this would work with all types as well").
    id: 'dm_behemoth',
    name: 'Arcane Behemoth',
    tribe: 'demon',
    tier: 6,
    attack: 6,
    health: 10,
    keywords: [],
    token: true, // forge-only: Source = Rune
    effects: [{ on: 'minionSold', do: 'minionSoldDemonGainStats', params: { tribe: 'demon' } }],
    text: 'When you **Sell** a **Demon**, this gains its stats.',
    goldenText: 'When you **Sell** a **Demon**, this gains **double** its stats.',
  },
];

/**
 * Set 2 Demons added AFTER the set went live, kept in their own list so the set manifest can APPEND them at the very
 * end of set 2's `own` (declaration order drives seeded pool picks, so no existing position moves).
 */
export const SET2_DEMONS_LATE: CardDef[] = [
  {
    // HYDRASKUS (owner add 2026-10-10). "End of Turn: Your Demons consume a minion in the Shop." OWNER: EVERY friendly
    // Demon eats one Shop minion. Order: left to right along the board (Hydraskus included, it is a Demon). The meal is a
    // RANDOM edible Shop minion, the house default for "a minion in the Shop" (Appetite Agent, Chipper, Baal). Each
    // Demon's bite is its own End-of-Turn tick, so its own root trigger and beat (`eotTickCount`). The Shop running dry
    // ends the feast: later Demons eat nothing. Gilded: "and gain double its stats" (`times: 2`, the tribe's rider).
    id: 'dm_hydraskus',
    name: 'Hydraskus',
    tribe: 'demon',
    tier: 6,
    attack: 6,
    health: 8,
    keywords: [],
    effects: [{ on: 'endOfTurn', do: 'endOfTurnDemonsConsumeShop', params: { tribe: 'demon', times: 1 } }],
    text: '**End of Turn:** your **Demons** consume a minion in the Shop.',
    goldenText: '**End of Turn:** your **Demons** consume a minion in the Shop and gain **double** its stats.',
  },
];

/**
 * Rune-granted Demons (owner add 2026-10-10): forge-only, so `token: true` (the `SET2_DRAGON_RUNE_MINIONS` /
 * `SET2_DWARF_RUNE_MINIONS` convention: "Source: Rune" is never drawn from the tavern). Appended at the very end of
 * set 2's `own`, so no seeded pool position moves.
 */
export const SET2_DEMON_RUNE_MINIONS: CardDef[] = [
  {
    // RUINOUS LORD (Rune of the Ruinous, owner 2026-10-10): "When a Demon deals damage, give your Demons +1/+1."
    // Impossible Todd's trigger (`friendlyDemonDealtDamage`: a LANDED hit by a friendly Demon, the Lord's own hits
    // included), paying every living friendly Demon (the Lord itself included: it is a Demon). OWNER RULING: the
    // buff lasts for THIS COMBAT ONLY (nothing carries back, Engraved aside). Gilded: +2/+2. Fixed numbers, so the
    // printed text is always current.
    id: 'dm_ruinouslord',
    name: 'Ruinous Lord',
    tribe: 'demon',
    tier: 4,
    attack: 4,
    health: 5,
    keywords: [],
    token: true, // forge-only: Source = Rune of the Ruinous
    // Owner balance 2026-12-10: +1/+1 -> +2/+2 (Gilded +4/+4).
    effects: [{ on: 'friendlyDemonDealtDamage', do: 'onFriendlyDemonDamageBuffTribe', params: { tribe: 'demon', attack: 2, health: 2 } }],
    text: 'When a **Demon** deals damage, give your **Demons +2/+2**.',
    goldenText: 'When a **Demon** deals damage, give your **Demons +4/+4**.',
  },
];

/**
 * Set 2 Demons added 2026-10-10/11 (Gasket, Rad Rachel), AFTER the rune-only Ruinous Lord went live: their own list so
 * the set manifest appends them at the very end of set 2's `own` and no existing position moves (declaration order
 * drives seeded pool picks).
 */
export const SET2_DEMONS_1011: CardDef[] = [
  {
    // GASKET (owner add 2026-10-10). "Rally: Deal 2 damage to all minions except friendly Demons." BOTH sides: every
    // enemy minion (enemy Demons included) and your non-Demons; your Demons are spared, Gasket too (it is one). The
    // same spray as Fel Spikes' Echo (`sprayDamageExceptFriendlyTribe`): a pass hits everything at once, deaths resolve
    // after the spray, and every landed hit counts as a Demon dealing damage (Pummel, Leech, Axeman, Impossible Todd).
    // Gilded: "deals 2 damage twice", two separate passes, each its own tick (the repeat rule). A forced Rally in the
    // Shop hits YOUR non-Demons only (no enemy there: Fel Spikes' shop ruling).
    id: 'dm_gasket',
    name: 'Gasket',
    tribe: 'demon',
    tier: 4,
    attack: 6, // owner 2026-11-25 (R-BALANCE-1125-01): was 7/3
    health: 3,
    keywords: ['RL'],
    effects: [{ on: 'onAttack', do: 'rallyDamageAllExceptTribe', params: { amount: 2, exceptTribe: 'demon' } }],
    text: '**Rally:** deal **2 damage** to all minions except friendly **Demons**.',
    goldenText: '**Rally:** deal **2 damage** to all minions except friendly **Demons**, **twice**.',
  },
  {
    // RAD RACHEL (owner add 2026-10-10). "When a Demon deals damage, give your minions +2/+1." Impossible Todd's
    // trigger (`friendlyDemonDealtDamage`: a LANDED hit by a friendly Demon, Rachel's own included), paying EVERY
    // living friendly minion, Rachel too. PERMANENCE (owner ruling 2026-10-11, R-BUFF-PHASE-01): combat-only when it
    // triggers in combat (an Engraved body carries it back), permanent when it triggers in the Shop (a Shop-fired
    // Gasket Rally / Fel Spikes Echo). Gilded: +4/+2. Fixed numbers, so the printed text is always current.
    id: 'dm_radrachel',
    name: 'Rad Rachel',
    tribe: 'demon',
    tier: 6,
    attack: 8,
    health: 10,
    keywords: [],
    effects: [{ on: 'friendlyDemonDealtDamage', do: 'onFriendlyDemonDamageBuffTribe', params: { attack: 2, health: 1 } }],
    text: 'When a **Demon** deals damage, give your minions **+2/+1**.',
    goldenText: 'When a **Demon** deals damage, give your minions **+4/+2**.',
  },
];
