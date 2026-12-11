import type { CardDef } from '@game/core';

/**
 * Dwarves (set 3) — the owner's set-3 Dwarf roster, 2026-09-09.
 *
 * Twenty-two cards on the sheet; FOURTEEN are set-2 Dwarves carried over unchanged (see
 * `SET2_DWARVES_IN_SET3` in `sets.ts` — shared definitions, not forks, exactly like the Kobolds). This file
 * holds the roster's EIGHT NEW cards, and only those.
 *
 * The tribe keeps its two set-2 axes — Gold SPENT and Dwarven ALES — and adds a third: **"when a Dwarf gains
 * Attack"** (Kneel, Tankerchief). The owner's rulings for that watcher (2026-09-09):
 *  - fires in BOTH phases — a Coinfire threshold in the shop and a Thane Rally in combat both count;
 *  - board only, never a Dwarf in hand;
 *  - PER DWARF: a Coinfire proc that lifts four Dwarves fires the watcher four times;
 *  - the watcher never counts its OWN gain, and a watcher's grant never re-fires other watchers (two
 *    Tankerchiefs would otherwise ping-pong forever).
 *
 * NOTE ON ORDER. A set's pool order is load-bearing — shop draws are `rng.int(pool.length)` over it — so new
 * cards are APPENDED here and opted into `SETS.set3.own` in declaration order. Never insert in the middle.
 */
export const SET3_DWARVES: CardDef[] = [
  {
    // "When you sell a minion, gain +1 Attack" — any minion, any tribe (owner 2026-09-09). Board sells only,
    // because a card in hand cannot be sold. Rides the same `minionSold` broadcast Voicekeeper watches.
    // Owner 2026-10-21 (Set 3 Dwarf rework): +1 -> +2 Attack (Gilded +4); same tier and stats.
    id: 'dw3_shiftbroker',
    name: 'Shift Broker',
    tribe: 'dwarf',
    tier: 1,
    attack: 1,
    health: 4,
    keywords: [],
    effects: [{ on: 'minionSold', do: 'minionSoldBuffSelf', params: { attack: 2 } }],
    text: 'When you **Sell** a minion, gain **+2 Attack**.',
    goldenText: 'When you **Sell** a minion, gain **+4 Attack**.',
  },
  {
    // Kringle's shape pointed at its neighbours: the same `playedThisTurn` counter (minions AND spells), any
    // tribe on either side, and Striker's own play counts if it was played this turn (owner 2026-09-09).
    // Owner 2026-09-24: moved from the LUMP form ("+1 Attack for each card") to the REPEAT form (R-REPEAT-01):
    // the base +1 Attack once, then once more per card played this turn, each its own tick and beat.
    id: 'dw3_striker',
    name: 'Striker',
    tribe: 'dwarf',
    tier: 2,
    attack: 3,
    health: 3,
    keywords: [],
    effects: [{ on: 'endOfTurn', do: 'endOfTurnBuffAdjacentPerCard', params: { attack: 1 } }],
    text: '**End of Turn:** give adjacent minions **+1 Attack**. Repeat for every card played this turn.',
    goldenText: '**End of Turn:** give adjacent minions **+2 Attack**. Repeat for every card played this turn.',
  },
  {
    // An EQUIP Dwarf: the Keg is an Equipment (`equipment.ts`), and this card is one SOURCE of it. Every Ale
    // is untargeted, so the Keg aims at nothing; the cast goes through the real Shop-spell pipeline, so
    // Edward's extra trigger and every Ale-watcher see it exactly as a hand-cast Ale.
    id: 'dw3_pourman',
    name: 'Pourman',
    tribe: 'dwarf',
    tier: 2, // owner balance 2026-12-11, every set (back to 2; it was 3 from 2026-11-29)
    attack: 2,
    health: 4,
    keywords: [],
    effects: [{ on: 'equip', do: 'grantEquipment', params: { equipmentId: 'pourmans_keg' } }],
    text: "**Equip Pourman's Keg (1):** cast a random **Dwarven Ale**.",
    goldenText: "**Equip Pourman's Keg (1):** cast **2 random Dwarven Ales**.",
  },
  {
    // Owner rework 2026-10-21: the trigger moved from "when you play a Dwarf" to "when you Sell a minion" (any
    // minion, any tribe). Three RANDOM other Dwarves on the BOARD (All-types count) gain +1/+1, permanently (a Shop
    // buff); fewer when fewer exist. Hank never buffs himself. Gilded doubles the STAT, not the count (the Billings /
    // pre-rework Hank convention).
    id: 'dw3_hankpepe',
    name: 'Hank Pepe',
    tribe: 'dwarf',
    tier: 3,
    attack: 2,
    health: 7,
    keywords: [],
    effects: [{ on: 'minionSold', do: 'minionSoldBuffRandomTribeOthers', params: { tribe: 'dwarf', count: 3, attack: 1, health: 1 } }],
    text: 'When you **Sell** a minion, give **3 other Dwarves +1/+1**.',
    goldenText: 'When you **Sell** a minion, give **3 other Dwarves +2/+2**.',
  },
  {
    // Echo: Gold for the NEXT turn only, NOT capped at 10 (owner 2026-09-09) — it rides `bonusEmbersNextTurn`,
    // the same one-turn bank Pimm and Bounty Bot use, which sits on top of the cap by design. Every Echo
    // multiplier (Sylus, Funeral Engine, the Catacomb's first-Echo bonus…) pays it again.
    id: 'dw3_tromboneer',
    name: 'Tromboneer',
    tribe: 'dwarf',
    tier: 3, // T4 6/3 → T3 4/3 (owner 2026-09-24)
    attack: 4,
    health: 3,
    keywords: [],
    effects: [{ on: 'onDeath', do: 'deathrattleGoldNextTurn', params: { amount: 3 } }],
    text: '**Echo:** gain **3 Gold** next turn.',
    goldenText: '**Echo:** gain **6 Gold** next turn.',
  },
  {
    // The tribe's new watcher, Health-only: a Health grant never raises Attack, so Kneel can never wake itself
    // or another watcher. See the header for the rulings.
    id: 'dw3_kneel',
    name: 'Kneel',
    tribe: 'dwarf',
    tier: 4,
    attack: 4,
    health: 6,
    keywords: [],
    effects: [{ on: 'onGainAttack', do: 'onTribeGainAttackBuffSelf', params: { tribe: 'dwarf', attack: 0, health: 2 } }],
    text: 'When a **Dwarf** gains Attack, this gains **+2 Health**.',
    goldenText: 'When a **Dwarf** gains Attack, this gains **+4 Health**.',
  },
  {
    // An EQUIP Dwarf whose Equipment reads the CLOCK rather than the board (owner rework 2026-10-21): cards
    // sell for +1 Gold for the next 8 seconds of the turn clock (gilded 16). See `RunState.sellBonusWindow` —
    // the window is anchored to the clock reading the activation carries.
    id: 'dw3_thymes',
    name: 'Thymes',
    tribe: 'dwarf',
    tier: 5, // T6 8/10 -> T5 5/7 (owner 2026-10-23: "Thymes -> T5 and 5/7 stats")
    attack: 5,
    health: 7,
    keywords: [],
    effects: [{ on: 'equip', do: 'grantEquipment', params: { equipmentId: 'thymepiece' } }],
    text: '**Equip Thymepiece (3):** cards **Sell** for **+1** Gold for the next **8 seconds**.',
    goldenText: '**Equip Thymepiece (3):** cards **Sell** for **+1** Gold for the next **16 seconds**.',
  },
  {
    // Kneel's Tier-7 sibling, and the reason the watcher has a re-entrancy guard: its grant carries +1 Attack,
    // which is itself "a Dwarf gaining Attack". Its own gain is excluded, and a watcher's grant never re-fires
    // the other watchers (owner 2026-09-09).
    id: 'dw3_tankerchief',
    name: 'Tankerchief',
    tribe: 'dwarf',
    tier: 7,
    attack: 8,
    health: 14,
    keywords: [],
    effects: [{ on: 'onGainAttack', do: 'onTribeGainAttackBuffSelf', params: { tribe: 'dwarf', attack: 1, health: 4 } }],
    text: 'When a **Dwarf** gains Attack, this gains **+1/+4**.',
    goldenText: 'When a **Dwarf** gains Attack, this gains **+2/+8**.',
  },
  {
    // Owner handoff 2026-09-18; PUMMEL keyword 2026-09-21; carry-over ruling later that day. Dwarf/Undead:
    // "Pummel (40): Get a Dwarven Ale. (Once per combat)". A PASSIVE marker the combat damage site reads
    // (`noteDamageDealt` in simulate.ts): every landed hit this body deals — attack, retaliation, incidental —
    // adds to its per-instance `damageDealt` tally, which is LIFETIME: seeded from the run card into every
    // combat, carried back whole at settle, snapshotted with a served board, kept through a Rise (owner
    // 2026-09-21: "it needs to carry over from turn to turn and combat to shop etc."). Each time the tally
    // crosses a multiple of 40 it grants a random Dwarven Ale (the same pool-scoped pick Pourman's Keg / Rune of
    // Last Call use) via `grantToHand`, so the card flies to hand in the replay and lands in the real hand at
    // settle — but at most ONCE per combat (`pummelFired`, the "(Once per combat)" rider): a second crossing in
    // the same fight, or the extra multiples of one enormous hit, are spent, not banked (120 in one hit → the
    // next payout waits for 160). The "(Max 2 per hit)" cap of 2026-09-19 stays retired. Gilded pays 2 Ales and
    // doubles nothing else. Progress shows on the step-counter badge as `total mod 40` (47 → 7/40) on every
    // surface, never clamped (the Avenge-style meter every every-N card wears; owner ruling 2026-09-11:
    // trackers, not fractions in the text). The `pummelTrigger` event + the owner's `pummel-trigger` def present
    // the fire.
    id: 'dw3_hangover',
    name: 'Han Gover',
    tribe: 'dwarf',
    tribe2: 'undead',
    tier: 4,
    attack: 4,
    health: 7,
    keywords: [],
    // Owner 2026-09-24: "(Max 5 per combat.)" replaces "(Once per combat)" — `maxPerCombat: 5`, the per-combat
    // payout cap `noteDamageDealt` counts on the instance (`pummelFires`).
    effects: [{ on: 'passive', do: 'dealtDamageAleMeter', params: { every: 40, count: 1, maxPerCombat: 5 } }],
    text: '**Pummel (40):** Get a **Dwarven Ale**. (Max 5 per combat.)',
    goldenText: '**Pummel (40):** Get **2 Dwarven Ales**. (Max 5 per combat.)',
  },
  {
    // GOLDILOX (owner batch 2026-09-24) — Dwarf/Spirit. "When you cast a Shop Spell, gain +3/+2. Gains 2x while in
    // hand." Owner clarification: "shop spells cast from anywhere count, not rubies, clues or generic spells. just a
    // heads up - ales ARE shop spells. they do count. also, this should work in combat, so if spells are cast in
    // combat, goldilox gains stats and those stats are permanent per our rules for hand granted stats in combat."
    //  - a qualifying spell is one from the set's Shop-spell POOL (`isShopPoolSpell`), cast by ANY source;
    //  - it listens on the board AND in the hand (`alsoInHand`), `handMult` × the gain in hand;
    //  - shop: `noteSpellCast` (every shop cast path); combat: `castInCombat` → `ctx.spellResolved`. Every gain is
    //    permanent: the shop's by nature, combat's through permaGain (board) / `buffHand` (hand, R-HAND-02).
    id: 'dw3_goldilox',
    name: 'Goldilox',
    tribe: 'dwarf',
    tribe2: 'spirit',
    tier: 3,
    attack: 2,
    health: 2,
    keywords: [],
    effects: [{ on: 'spellCast', do: 'shopSpellCastGrowSelf', params: { attack: 3, health: 2, handMult: 2, alsoInHand: true } }],
    text: 'When you cast a **Shop spell**, gain **+3/+2**. Gains **2x** while in hand.',
    goldenText: 'When you cast a **Shop spell**, gain **+6/+4**. Gains **2x** while in hand.',
  },
  // ── Owner batch 2026-10-21 ("create these set 3 dwarf minions"), appended in declaration order. ──
  {
    // "After you play a Dwarf, gain +1/+1." A PLAY watcher (`onTribePlayed`, the dispatcher `fireOnTribePlayed`
    // runs on a real play only, never a token summon), board-side. The tribe test is the dispatcher's `defIsTribe`,
    // so an All-types minion counts as a Dwarf. Its own play does not count (the dispatcher skips the played card).
    // A shop gain, so permanent (R-BUFF-PERM). Gilded doubles.
    id: 'dw3_coincounter',
    name: 'Coin Counter',
    tribe: 'dwarf',
    tier: 1,
    attack: 1,
    health: 3,
    keywords: [],
    effects: [{ on: 'onTribePlayed', do: 'tribePlayedBuffSelfInHand', params: { tribe: 'dwarf', attack: 1, health: 1 } }],
    text: 'After you play a **Dwarf**, gain **+1/+1**.',
    goldenText: 'After you play a **Dwarf**, gain **+2/+2**.',
  },
  {
    // Hoard Whelp's sell primitive (`onSellGainGold`): the extra Gold on top of the normal sell value. Gilded doubles.
    id: 'dw3_kegrunner',
    name: 'Keg Runner',
    tribe: 'dwarf',
    tier: 2,
    attack: 3,
    health: 2,
    keywords: [],
    effects: [{ on: 'onSell', do: 'onSellGainGold', params: { amount: 2 } }],
    text: '**Sell:** gain **2** additional **Gold**.',
    goldenText: '**Sell:** gain **4** additional **Gold**.',
  },
  {
    // "After you cast a Dwarven Ale, give your Dwarves +2/+2." Scalechanter's `spellCastBuffAll` with `aleOnly`: only
    // an `ALE_IDS` cast wakes it (any caster: hand, Pourman's Keg, a rune). Shop (`noteSpellCast`, per repetition, so
    // Edward's extra trigger pays again) and combat (`spellResolved`). Includes itself, like Chef Gary Toast's "your
    // Dwarves". Shop gains are permanent, combat gains last the fight (R-BUFF-PERM). Gilded doubles.
    id: 'dw3_championinu',
    name: 'Champion Inu',
    tribe: 'dwarf',
    tier: 5,
    attack: 6,
    health: 8,
    keywords: [],
    effects: [{ on: 'spellCast', do: 'spellCastBuffAll', params: { tribe: 'dwarf', attack: 2, health: 2, aleOnly: true } }],
    text: 'After you cast a **Dwarven Ale**, give your **Dwarves +2/+2**.',
    goldenText: 'After you cast a **Dwarven Ale**, give your **Dwarves +4/+4**.',
  },
  {
    // "The first time this loses Ward each combat, gain +10/+10 and Ward." Rides the real Ward break
    // (`onLoseDivineShield`, emitted only when a hit pops the Ward; a Resilient Ward's first layer is not a loss).
    // Once per body via `wardRegainFired`; a Rise / Rebirth return resets it (owner 2026-10-21, R-DWARF-1021-02). The stats
    // are a combat gain (R-BUFF-PERM). Gilded doubles the stats, not the regain count.
    id: 'dw3_foamguard',
    name: 'Foamguard',
    tribe: 'dwarf',
    tier: 5,
    attack: 4,
    health: 8,
    keywords: ['T', 'DS'],
    effects: [{ on: 'onLoseDivineShield', do: 'onLoseWardOnceBuffSelfRegain', params: { attack: 10, health: 10 } }],
    text: '**Taunt.** **Ward.** The first time this loses **Ward** each combat, gain **+10/+10** and **Ward**.',
    goldenText: '**Taunt.** **Ward.** The first time this loses **Ward** each combat, gain **+20/+20** and **Ward**.',
  },
  // ── Owner Sell batch 2026-10-21: four Dwarves that pay off on the Sell keyword. ──
  {
    // Its OWN Sell (it is the card being sold): your Dwarves on the board gain +2/+3. It has already left the board when
    // `onSell` fires, so it never buffs itself (`includeSelf: false` says so explicitly). The shared Shout body
    // (`battlecryBuffTribe`): All-types count through `arena.isTribe`, Gilded doubles. A Shop buff, so permanent.
    id: 'dw3_salezarsails',
    name: 'Sailsey',
    tribe: 'dwarf',
    tier: 2,
    attack: 3,
    health: 1,
    keywords: [],
    effects: [{ on: 'onSell', do: 'battlecryBuffTribe', params: { tribe: 'dwarf', attack: 2, health: 3, includeSelf: false } }],
    text: '**Sell:** Give your **Dwarves +2/+3**.',
    goldenText: '**Sell:** Give your **Dwarves +4/+6**.',
  },
  {
    // Runic Archivist's every-N sell meter (`minionSoldGrantSpell`): a per-instance `soldProgress` of the minions you
    // Sell while this is on the board, carried round to round; every 4 pays a random Shop Spell from the run's legal
    // spell pool (`runSpells`: set-pinned, tribe-gated, no tokens / Gifts / Rubies) at or below your Shop tier. Gilded
    // follows the Archivist: TWO spells per payout (not a halved counter). The live text counts down the sales owed.
    id: 'dw3_marketing',
    name: 'Mariet',
    tribe: 'dwarf',
    tier: 3,
    attack: 2,
    health: 6,
    keywords: [],
    // Owner 2026-10-23 ("Mariet -> When you sell 4 minions, get a Dwarven Ale"): the payout is now a random Dwarven
    // Ale (`ale: true`: the run's Ale pool, the Rune of Last Call / Gold-spent Ale recipe; a set without Ales grants
    // nothing). The every-4 meter, its carry and the gilded double are unchanged.
    effects: [{ on: 'minionSold', do: 'minionSoldGrantSpell', params: { count: 4, ale: true } }],
    text: 'When you **Sell** **4 minions**, get a **Dwarven Ale**.',
    goldenText: 'When you **Sell** **4 minions**, get **2 Dwarven Ales**.',
  },
  {
    // Shift Broker's sale watcher (`minionSoldBuffSelf`) with Health and an every-`count` Gold payout: +3/+3 on every
    // sale while on the board (permanent), and every 4th sale also pays 2 Gold now. The meter is `soldProgress`
    // (reduced, carried round to round). Gilded doubles the stats AND the Gold (Keg Runner / Hoard Whelp convention).
    id: 'dw3_valyou',
    name: 'Valyou',
    tribe: 'dwarf',
    tier: 6, // owner card notes 2026-11-29, every set (was 5)
    attack: 6,
    health: 9,
    keywords: [],
    effects: [{ on: 'minionSold', do: 'minionSoldBuffSelf', params: { attack: 3, health: 3, count: 4, gold: 2 } }],
    text: 'When you **Sell** a minion, gain **+3/+3**. Every **4** triggers also grants **2 Gold**.',
    goldenText: 'When you **Sell** a minion, gain **+6/+6**. Every **4** triggers also grants **4 Gold**.',
  },
  {
    // "When you play a Dwarf, give your Dwarves +2/+2. Improves when you Sell 4 minions." Two halves: the play
    // watcher (`tribePlayedBuffTribeSellImproving`) and the sale meter (`minionSoldTally`, lifetime `soldProgress`
    // while on the board). The "Improves" convention: each step adds the base grant again (+2/+2 -> +4/+4 -> +6/+6),
    // as Aspect / Flowing Monk / Archmagus Guel do. Gilded doubles the base and every step. The live text prints
    // the current grant and the sales owed to the next step.
    id: 'dw3_leeds',
    name: 'Leeds',
    tribe: 'dwarf',
    tier: 6,
    attack: 6,
    health: 8,
    keywords: [],
    effects: [
      { on: 'onTribePlayed', do: 'tribePlayedBuffTribeSellImproving', params: { tribe: 'dwarf', attack: 2, health: 2, sellEvery: 4 } },
      { on: 'minionSold', do: 'minionSoldTally', params: { count: 4 } },
    ],
    text: 'When you play a **Dwarf**, give your **Dwarves +2/+2**. Improves when you **Sell** **4 minions**.',
    goldenText: 'When you play a **Dwarf**, give your **Dwarves +4/+4**. Improves when you **Sell** **4 minions**.',
  },  {
    // BEER GUT BUD (owner Set 3 list 2026-10-27), T5 6/2: "Shout and Echo: Get a Dwarven Ale". The owner's sheet named no
    // tribe; it is a Dwarf (the Ale axis is the Dwarf tribe's). Both halves are the old Doubletap Brewer's (before its
    // 2026-10-10 End of Turn rework): the Shout pours in the Shop (`grantRandomAle`, the run's set-pooled Ale draw), the
    // Echo pours from combat via the hand grant (`combatGrantAle`, Brunni's Echo). Gilded: 2 Ales each time.
    id: 'dw3_beergutbud',
    name: 'Beer Gut Bud',
    tribe: 'dwarf',
    tier: 5,
    attack: 6,
    health: 2,
    keywords: [],
    effects: [
      { on: 'onPlay', do: 'grantRandomAle', params: { count: 1 } },
      { on: 'onDeath', do: 'combatGrantAle', params: { guard: 'self', count: 1 } },
    ],
    text: '**Shout and Echo:** Get a **Dwarven Ale**.',
    goldenText: '**Shout and Echo:** Get **2 Dwarven Ales**.',
  },
];
