import type { CardDef } from '@game/core';

/**
 * SET 2 — DWARVES. The Gold-and-Ale tribe: it converts *throughput* (Gold spent, cards bought, spells cast)
 * into permanent Attack and a stream of **Ales** — the five cheap Tier-3 Shop spells in `set2/spells.ts`.
 *
 * The tribe's shape, so a new card lands in the right place: Dwarves pay you for SHOPPING rather than for
 * board-building. Kobolds want Rubies cast; Dragons want spells recurred; Dwarves want Gold moving. That is why
 * so many of them hang off `goldSpent` / `cardsBought` thresholds rather than Shout/Echo.
 *
 * COMPLETE as of 2026-07-29 — the whole roster ships. The machinery the last five needed:
 *   · Paymaster Pimm    — none, as it turned out: `bonusEmbersNextTurn` already existed and pays at turn start
 *   · Mountainbond      — a new `cardsPlayed` event + `applyCardsPlayed`, the twin of the buy-count meter
 *   · Edward Keg-hands  — an Ale-scoped branch inside `spellCasts`, the one place cast counts are computed
 *   · Chef Gary Toast    — `alesCastThisTurn`, reset with the other per-turn tallies
 *   · High King Mykel          — a per-instance `spellProgress` threshold reusing Moira's `replayBattlecry` path
 */
export const SET2_DWARVES: CardDef[] = [
  {
    id: 'dw_orin',
    name: 'Oathshield Orin',
    tribe: 'dwarf',
    tier: 1,
    attack: 2,
    health: 2,
    keywords: [],
    effects: [{ on: 'onPlay', do: 'battlecryGainKeyword', params: { keyword: 'DS' } }],
    text: '**Shout:** gain **Ward**.',
    // A keyword doesn't stack, so the gild is deliberately no stronger — matches the owner's identical text.
    goldenText: '**Shout:** gain **Ward**.',
  },
  {
    id: 'dw_ironlung',
    name: 'Warhorn Captain',
    tribe: 'dwarf',
    tier: 2,
    attack: 3,
    health: 2,
    keywords: [],
    // Owner balance 2026-11-06: +3 Attack -> +3/+2.
    effects: [{ on: 'onPlay', do: 'battlecryBuffTribeOthersAttack', params: { tribe: 'dwarf', attack: 3, health: 2 } }],
    text: '**Shout:** give your other **Dwarves +3/+2**.',
    goldenText: '**Shout:** give your other **Dwarves +6/+4**.',
  },
  {
    id: 'dw_brunni',
    name: 'Brunni',
    tribe: 'dwarf',
    tier: 3, // owner balance 2026-08-04: T2 → T3, 2/1 → 3/1; 2026-09-24: T3 → T2 (stats unchanged); 2026-10-07: T2 → T3 (both sets)
    attack: 3,
    health: 2,
    keywords: ['T'],
    // Owner balance 2026-10-10: the End of Turn Ale became an ECHO Ale (`combatGrantAle`, the Echo body Doubletap
    // Brewer used); Taunt stays (owner ruling). The gilded text now keeps Taunt too (it had dropped it).
    effects: [{ on: 'onDeath', do: 'combatGrantAle', params: { guard: 'self', count: 1 } }],
    text: '**Taunt.** **Echo:** get a **Dwarven Ale**.',
    goldenText: '**Taunt.** **Echo:** get **2 Dwarven Ales**.',
  },
  {
    // Reuses the Set 1 spell-power channel, so a Dwarf and a Dragon raising your Shop spells are the same
    // mechanic — one number on the run, shown in the run-buffs panel.
    id: 'dw_wardkeeper',
    name: 'Wardkeeper',
    tribe: 'dwarf',
    tier: 3,
    attack: 6,
    health: 4,
    keywords: [],
    effects: [{ on: 'onPlay', do: 'battlecryGrantSpellPowerRun', params: { attack: 1, health: 0 } }],
    text: '**Shout:** your **Shop spells** gain **+1 Attack**.',
    goldenText: '**Shout:** your **Shop spells** gain **+2 Attack**.',
  },
  {
    // The `every` threshold is applied by `applyGoldSpent` itself — the factory only does the buff.
    id: 'dw_coinfire',
    name: 'Coinfire', // was 'Coinfire Forewoman' (owner 2026-10-09); id unchanged
    tribe: 'dwarf',
    tier: 3,
    attack: 3,
    health: 5,
    keywords: [],
    // Owner balance 2026-11-06: +2 Attack per 5 Gold -> +2/+1 per 6 Gold.
    effects: [{ on: 'goldSpent', do: 'goldSpentBuffTribeAttack', params: { every: 6, tribe: 'dwarf', attack: 2, health: 1 } }],
    text: 'Every **6 Gold** spent, give your **Dwarves +2/+1**.',
    goldenText: 'Every **6 Gold** spent, give your **Dwarves +4/+2**.',
  },
  {
    id: 'dw_brakka',
    name: 'Broad-Axe Brakka',
    tribe: 'dwarf',
    tier: 4,
    attack: 5,
    health: 3,
    keywords: ['C'],
    effects: [],
    text: '**Cleave**.',
    goldenText: '**Cleave**.',
  },
  {
    // Targeted Shout: the target arrives on the payload via `applyBattlecryTarget`. Its magnitude is live, so
    // shopping BEFORE playing it is the play — and the printed number has to fold that in (see `cardText`).
    id: 'dw_dorrin',
    name: 'Baby Gastrid', // renamed from Quartermaster Dorrin (owner 2026-08-02); the id stays — saved runs store ids
    tribe: 'dwarf',
    tier: 4,
    attack: 2,
    health: 4,
    keywords: [],
    target: 'friendly',
    targetTribe: 'dwarf', // owner ruling 2026-08-04: Dwarves only — enforced by the reducer, mirrored by the aim UI
    effects: [{ on: 'onPlay', do: 'battlecryBuffTargetPerGoldSpent', params: { health: 2 } }],
    text: '**Shout:** give a friendly **Dwarf** **+2 Health** for each Gold spent this turn.',
    goldenText: '**Shout:** give a friendly **Dwarf** **+4 Health** for each Gold spent this turn.',
  },
  {
    // The two ENDS of your line rather than targeted, so you pick the recipients by ARRANGING it —
    // deterministic, no RNG. Owner change 2026-08-28: left-most only → left AND right-most Dwarf. With a single
    // Dwarf on board both ends ARE that Dwarf, and it is buffed ONCE: the card names two bodies, not two grants.
    // THE REPEAT PATTERN (owner 2026-09-22, R-REPEAT-01): the base +1/+2 lands once, then once more per card
    // played — n cards → n + 1 ticks, each its own beat (was n × the rate as one lump).
    id: 'dw_foreman',
    name: 'Kringle', // renamed from Closing-Time Foreman (owner 2026-08-02); the id stays
    tribe: 'dwarf',
    tier: 5,
    attack: 5,
    health: 7,
    keywords: [],
    effects: [{ on: 'endOfTurn', do: 'endOfTurnBuffEndsTribePerCard', params: { tribe: 'dwarf', attack: 1, health: 2 } }], // owner balance 2026-08-04: +1 Attack → +1/+1; 2026-08-15: → +1/+2
    text: '**End of Turn:** give your **left and right-most Dwarves +1/+2**. Repeat for every card you played this turn.',
    goldenText: '**End of Turn:** give your **left and right-most Dwarves +2/+4**. Repeat for every card you played this turn.',
  },
  {
    // Owner balance 2026-10-10 (T5 4/3 -> T4 4/2): the Shout and Echo are gone; it is an End of Turn Ale with a
    // SHOP TIER condition. `bonusAtTier` / `bonusCount` on the shared `grantRandomAle`: at Shop Tier 5+ the grant is
    // `count + bonusCount` (both doubled gilded: 2, and 4 at Tier 5+). The owner chose this wording.
    id: 'dw_brewer',
    name: 'Doubletap Brewer',
    tribe: 'dwarf',
    tier: 4,
    attack: 4,
    health: 2,
    keywords: [],
    effects: [{ on: 'endOfTurn', do: 'grantRandomAle', params: { count: 1, bonusAtTier: 5, bonusCount: 1 } }],
    text: '**End of Turn:** get a **Dwarven Ale**. Get another if you are **Shop Tier 5+**.',
    goldenText: '**End of Turn:** get **2 Dwarven Ales**. Get **2** more if you are **Shop Tier 5+**.',
  },
  {
    id: 'dw_tapkeeper',
    name: 'Tapkeeper',
    tribe: 'dwarf',
    tier: 6,
    attack: 6,
    health: 10,
    keywords: [],
    effects: [{ on: 'goldSpent', do: 'grantRandomAle', params: { every: 10, count: 1 } }],
    text: 'Every **10 Gold** spent, get a **Dwarven Ale**.',
    goldenText: 'Every **10 Gold** spent, get **2 Dwarven Ales**.',
  },
  {
    // Tier 7, so it only appears once the run has Tier 7 access. Reuses the spell path's gild, so a Shout-gild
    // and a spell-gild are one operation.
    id: 'dw_runemaster',
    name: 'Auric Runemaster',
    tribe: 'dwarf',
    tier: 7,
    attack: 8,
    health: 9,
    keywords: [],
    target: 'friendly',
    effects: [{ on: 'onPlay', do: 'battlecryGildTarget' }],
    text: '**Shout: Gild** a target friendly minion.',
    goldenText: '**Shout: Gild** a target friendly minion.',
  },
  {
    id: 'dw_bladethrower',
    name: 'Blade Thrower',
    tribe: 'dwarf',
    tier: 4,
    attack: 6,
    health: 5,
    keywords: ['RL'],
    effects: [{ on: 'onAttack', do: 'combatGrantAle', params: { guard: 'rally', count: 1 } }],
    text: '**Rally:** get a **Dwarven Ale**.',
    goldenText: '**Rally:** get **2 Dwarven Ales**.',
  },
  {
    // The token's printed 3 Attack is a FLOOR — it inherits the Smith's Attack when that's higher, so buffing
    // the Smith buffs what its death produces.
    id: 'dw_anvilshade',
    name: 'Anvilshade', // was 'Anvilshade Smith' (owner 2026-10-09); id unchanged
    tribe: 'dwarf',
    tier: 5,
    attack: 7,
    health: 3,
    keywords: [],
    effects: [{ on: 'onDeath', do: 'echoSummonInheritAttackAndCharge', params: { token: 'dw_soldier', count: 1 } }],
    text: "**Echo:** summon a **Charging Soldier** that gains this minion's **Attack** and attacks immediately.",
    goldenText: "**Echo:** summon **2 Charging Soldiers** that gain this minion's **Attack** and attack immediately.",
  },
  {
    id: 'dw_thane',
    name: 'Lieutenant Thane',
    tribe: 'dwarf',
    tier: 6,
    attack: 9,
    health: 5,
    keywords: ['RL'],
    // Owner 2026-08-11: 3 → 2 recipients, and it can no longer feed OTHER Lieutenant Thanes (the id is
    // excluded in `rallyGiveAttackToOthers`) — so two Thanes don't pump each other into a runaway loop.
    // Owner 2026-09-10 (R-TARGET-02): that is "DIFFERENT" — no copy of the same-named card — so the text says so.
    effects: [{ on: 'onAttack', do: 'rallyGiveAttackToOthers', params: { count: 2, excludeId: 'dw_thane' } }],
    text: "**Rally:** give this minion's **Attack** to **2 different** friendly minions.",
    goldenText: "**Rally:** give this minion's **Attack** to **2 different** friendly minions **twice**.",
  },
  {
    // `bonusEmbersNextTurn` already existed and is paid at turn start — no new run state was needed after all.
    id: 'dw_pimm',
    name: 'Paymaster Pimm',
    tribe: 'dwarf',
    tier: 1,
    attack: 3,
    health: 1,
    keywords: [],
    effects: [{ on: 'onPlay', do: 'battlecryGainGoldNextTurn', params: { amount: 1 } }],
    text: '**Shout:** gain **1 Gold** next turn.',
    goldenText: '**Shout:** gain **2 Gold** next turn.',
  },
  {
    // Owner rework 2026-11-14 (R-EDWARD-01): no longer adds CASTS (extra casts broke the "Shop spell cast" payoffs).
    // A Dwarven Ale cast from hand is cast once with its NUMBERS x2 (any Gilded Edward: x3; extra copies add nothing),
    // read by `aleHandMagnitude` / `aleCastMagnitude` in recruit.ts. No effect of his own: the rule lives at the cast.
    id: 'dw_edward',
    name: 'Edward Keg-hands',
    tribe: 'dwarf',
    tier: 5,
    attack: 5,
    health: 7,
    keywords: [],
    effects: [],
    text: 'Your **Dwarven Ales** cast from hand have **double** effect.',
    goldenText: 'Your **Dwarven Ales** cast from hand have **triple** effect.',
  },
  {
    // A flat per-Dwarf-played tribe pump. Owner balance 2026-08-28: +3/+3 → +4/+4 (golden +8/+8); 2026-10-07: +5/+5 (golden +10/+10);
    // 2026-10-10: +6/+5 (golden +12/+10), the first split line, so the factory reads a separate `health` param.
    id: 'dw_chef',
    name: 'Chef Gary Toast',
    tribe: 'dwarf',
    tier: 6,
    attack: 6,
    health: 7,
    keywords: [],
    effects: [{ on: 'onSummon', do: 'onTribeSummonedBuffTribe', params: { tribe: 'dwarf', attack: 6, health: 5 } }],
    text: 'Whenever you play a **Dwarf**, give your **Dwarves +6/+5**.',
    goldenText: 'Whenever you play a **Dwarf**, give your **Dwarves +12/+10**.',
  },
  {
    // The Ale payoff banked a turn late (owner 2026-08-07): Start of Combat reads the Ales you cast LAST
    // shop turn, so the fight's opening is decided by how hard you brewed before it, not during it.
    // Rune-exclusive (`token: true`), the same shape as Quil.
    id: 'dw_bucky',
    name: 'Bucky',
    tribe: 'dwarf',
    tier: 6,
    attack: 6,
    health: 10,
    keywords: ['SC'],
    token: true,
    effects: [{ on: 'startOfCombat', do: 'scTribeBuffPerAle', params: { tribe: 'dwarf', attack: 5, health: 5 } }],
    text: '**Start of Combat:** give your Dwarves **+5/+5** for every **Dwarven Ale** you cast last turn.',
    goldenText: '**Start of Combat:** give your Dwarves **+10/+10** for every **Dwarven Ale** you cast last turn.',
  },
  {
    // The Dwarf/Kobold bridge: it pays the Ruby engine from the Dwarves' side. Owner rework 2026-08-14 — the
    // meter moved from cards PLAYED to Gold SPENT (every 8), and the payout is now split: 2 Rubies to HAND plus
    // one played on each Kobold. The `every` threshold is metered per-instance by `applyGoldSpent`.
    id: 'dw_mountainbond',
    name: 'Mountainbond',
    tribe: 'dwarf',
    tribe2: 'kobold',
    tier: 6, // owner 2026-10-13: back to T6 ("lets move mountainbond to a t6"); it was T6 → T5 on 2026-08-18
    attack: 7,
    health: 6,
    keywords: ['DS', 'CR'],
    critChance: 0.5,
    // Owner rework 2026-08-18: the hand-mint half is dropped and the board half now hits ALL your minions
    // (`tribe: 'all'`, `count: 0` = mint nothing). `every` still metered per-instance by `applyGoldSpent`.
    effects: [{ on: 'goldSpent', do: 'goldSpentGetRubiesPlayOnTribe', params: { every: 8, count: 0, play: 1, tribe: 'all' } }],
    text: '**Ward. Critical Strike (50%).** Every **8 Gold** spent, cast a **Ruby** on your minions.',
    goldenText: '**Ward. Critical Strike (50%).** Every **8 Gold** spent, cast **2 Rubies** on your minions.',
  },
  {
    // Set 2 — Billings (owner add 2026-08-18): every 5 Gold spent, two random Dwarves get a big +5/+5. The
    // recipient count is fixed; golden doubles the STAT (+10/+10).
    id: 'dw_billings',
    name: 'Billings',
    tribe: 'dwarf',
    tier: 5,
    attack: 5,
    health: 6,
    keywords: [],
    // Owner balance 2026-10-10: +5/+5 -> +6/+5 (gilded +12/+10).
    // Owner balance 2026-11-06: every 10 Gold (was 5), 3 Dwarves (was 2), +6/+6 (gilded +12/+12).
    effects: [{ on: 'goldSpent', do: 'goldSpentBuffRandomTribe', params: { every: 10, tribe: 'dwarf', count: 3, attack: 6, health: 6 } }],
    text: 'Every **10 Gold** spent, give **3 random** friendly **Dwarves +6/+6**.',
    goldenText: 'Every **10 Gold** spent, give **3 random** friendly **Dwarves +12/+12**.',
  },
  {
    // Set 2 — Gangplank (owner add 2026-08-18): every card added to your hand (an Ale, a conjured spell, a
    // granted minion, a minted Ruby) buffs a RANDOM friendly Dwarf. Golden doubles the grant.
    // (Owner fix 2026-08-20: it used to take the left-most match — a seating decision the card never claimed.)
    id: 'dw_gangplank',
    name: 'Gangplank',
    tribe: 'dwarf',
    tier: 3,
    attack: 3,
    health: 5,
    keywords: [],
    // Owner balance 2026-11-06: +1/+2 -> +2/+2.
    effects: [{ on: 'onGainCard', do: 'onGainCardBuffTribe', params: { tribe: 'dwarf', attack: 2, health: 2 } }],
    text: 'When a card is added to your hand, give a **random** friendly **Dwarf +2/+2**.',
    goldenText: 'When a card is added to your hand, give a **random** friendly **Dwarf +4/+4**.',
  },
];

/** The Charging Soldier, the token Anvilshade Smith summons (and Chicken Brawl did, until it was archived 2026-10-10). */
export const SET2_DWARF_TOKENS: CardDef[] = [
  {
    id: 'dw_soldier',
    name: 'Charging Soldier',
    tribe: 'dwarf',
    tier: 1,
    attack: 3,
    health: 1,
    keywords: [],
    effects: [],
    // The charge lives on the TOKEN, not on the summoning effect. Anvilshade's factory
    // (`echoSummonInheritAttackAndCharge`) also forces it via `attackNow`, which is the same single deferred
    // strike — but Chicken Brawl summons through the plain `deathrattleSummon` factory, which has no such
    // lever and relies entirely on this flag. It was missing until 2026-08-06, so Chicken Brawl's soldier
    // just joined the back of the rotation instead of swinging (owner report).
    attackOnSummon: true,
    token: true,
    text: 'A 3/1 Dwarf that attacks immediately when summoned.',
  },
];

/**
 * Rune-granted minions — the roster marks these **Source: Rune**, so they are `token: true`: forge-only, never
 * in the tavern. That follows Goldcrafter (also rune-granted and flagged) rather than Pillager (rune-granted but
 * left buyable) — the codebase has both patterns, and "Source: Rune" is the deciding evidence.
 */
export const SET2_DWARF_RUNE_MINIONS: CardDef[] = [
  {
    // Dwarf/Demon — the two set-2 economies in one body: the Demon side eats, and each meal pays out on the
    // DWARF side (a fatter shop row + an Ale). Forge-only, like High King Mykel above: reachable through
    // Rune of Baal and nowhere else, so `token: true` keeps it out of the drawable pool.
    //
    // "for this turn" is the offer buff, not the run-wide tavern bonus — see `onConsumeBuffShopOffers`.
    id: 'dw_baal',
    name: 'Baal',
    tribe: 'dwarf',
    tribe2: 'demon',
    tier: 6,
    attack: 8,
    health: 7,
    keywords: [],
    token: true, // forge-only: Source = Rune of Baal
    effects: [{ on: 'spellCast', do: 'spellCastDemonConsumesShop', params: { every: 2 } }],
    // Owner fix 2026-08-14: "2 spells" was under-specified. The meter is the SHOP-SPELL counter (`spellCast`) —
    // the same one Vaultkeeper and Runic Apprenticeship print as "Shop spells" — so the card now says so.
    // Text-only: the effect is unchanged.
    text: 'Whenever you cast **2 Shop spells**, a friendly **Demon** consumes a minion in the **Shop**.',
    goldenText: 'Whenever you cast **2 Shop spells**, a friendly **Demon** consumes **2 minions** in the **Shop**.',
  },
  {
    id: 'dw_brill',
    name: 'Dwarf King, Brill',
    tribe: 'dwarf',
    tier: 6,
    attack: 5,
    health: 8,
    keywords: [],
    effects: [{ on: 'goldSpent', do: 'goldSpentGrantTribeMinion', params: { every: 10, tribe: 'dwarf', count: 1 } }],
    // No longer a token (owner 2026-10-21): Brill is a BUYABLE Tier 6 in set 3's Dwarf pool. Set 2 kept it forge-only
    // by leaving it out of its manifest (`SET2_DWARF_RUNE_MINIONS_IN_SET2` in sets.ts) until the Outskirts roster of
    // 2026-11-29 made it buyable there too (`SET2_JOINED_1129`).
    text: 'Every **10 Gold** spent, get a random **Dwarf**.',
    goldenText: 'Every **10 Gold** spent, get **2** random **Dwarves**.',
  },
  {
    // Beast, not Dwarf — a Rune minion that happens to arrive with this batch. Owner rework 2026-09-23: it IS
    // the Rebirth keyword now ("replace text") — when it dies it returns once with its full current body (the
    // `RB` keyword, combat's `killOrReborn` + the shop's `rebirthReturn`; owner 2026-09-16). The 2026-08 "Echo:
    // summon an exact copy without Echo" is gone (that body, `echoSummonCopyNoEcho`, still serves Rune of
    // Living Treasure's graft). Gilded: a gilded body returns gilded; the keyword itself does not double.
    id: 'dw_exgalloper',
    name: 'Exgalloper',
    tribe: 'beast',
    tier: 5,
    attack: 6,
    health: 6,
    keywords: ['RB'],
    effects: [],
    token: true, // forge-only: Source = Rune
    text: '**Rebirth.**',
  },
  {
    // Dwarf/Dragon — the bridge between the Ale tribe and the spell tribe. Its meter is per-instance and carries
    // round to round, like every other "every N spells" card.
    id: 'dw_brisbane',
    name: 'High King Mykel',
    tribe: 'dwarf',
    tribe2: 'dragon',
    tier: 6,
    attack: 7,
    health: 7,
    keywords: [],
    effects: [{ on: 'spellCast', do: 'spellCastTriggerAdjacentShouts', params: { every: 8 } }],
    token: true, // forge-only: Source = Rune
    text: 'When you cast **8 Shop spells**, trigger an **adjacent Shout**.',
    goldenText: 'When you cast **8 Shop spells**, trigger **both adjacent Shouts**.',
  },
  {
    // Owner add 2026-08-19. The steal package's body: a Shout that hands over a Deep Delve Writ (steal a random
    // Dwarf from the Shop). Reuses the trigger-agnostic `battlecryGrantSpell`; golden hands over two.
    id: 'dw_sharpshooter',
    name: 'Sharpshooter', // was 'Dwarven Sharpshooter', then 'Dwarven Sniper' (owner 2026-10-09); id unchanged
    tribe: 'dwarf',
    tier: 4,
    attack: 4,
    health: 5,
    keywords: [],
    effects: [{ on: 'onPlay', do: 'battlecryGrantSpell', params: { spellId: 'deepdelvewrit', count: 1 } }],
    text: '**Shout:** get a **Deep Delve Writ**.',
    goldenText: '**Shout:** get **2 Deep Delve Writs**.',
  },
  {
    // KEGHEART DWARF (rune-only, owner batch 2026-08-20) - the Ale build's payoff body. It watches the shared
    // grant-to-hand chokepoint (`onGainCard`) and filters on the arriving card being one of the five Ales, so
    // Brunni's Shout, the Tapkeeper's End of Turn, a Gold-spent Ale and Rune of Last Call all feed it without
    // any of them knowing this card exists. GETTING the Ale is what pays - casting it is a separate reward.
    id: 'dw_kegheart',
    name: 'Kegheart Dwarf',
    tribe: 'dwarf',
    tier: 4,
    attack: 4,
    health: 5,
    keywords: [],
    token: true, // forge-only: Source = Rune
    effects: [{ on: 'onGainCard', do: 'onGainAleBuffSelf', params: { attack: 3, health: 3 } }],
    text: 'Whenever you get a **Dwarven Ale**, gain **+3/+3**.',
    goldenText: 'Whenever you get a **Dwarven Ale**, gain **+6/+6**.',
  },
  {
    // BIG BRAIN BILLY (owner add 2026-10-07): a T2 Dwarf that grows itself off Shop spells. A DRAWABLE card (no
    // `token`), appended LAST in this list (the set's final `own` slot) so no existing set-2 pool position moves.
    // `spellCast` + `spellCastBuffSelf`, the house "Shop spell" watcher: a Ruby does not count (no `includeRubies`;
    // Rune of the Spellstone's run-wide "a Ruby IS a Shop spell" rule still reaches it). Gilded +2/+2.
    id: 'dw_bigbrainbilly',
    name: 'Big Brain Billy',
    tribe: 'dwarf',
    tier: 2,
    attack: 2,
    health: 2,
    keywords: [],
    // Owner balance 2026-10-24: "big brain billy -> buff to +2/+2" (+1/+1 -> +2/+2; Gilded +4/+4).
    effects: [{ on: 'spellCast', do: 'spellCastBuffSelf', params: { attack: 2, health: 2 } }],
    text: 'When you cast a Shop spell, this gains **+2/+2**.',
    goldenText: 'When you cast a Shop spell, this gains **+4/+4**.',
  },
];

/**
 * Set 2 Dwarves added AFTER the set went live, kept in their own list so the set manifest can APPEND them at the very
 * end of set 2's `own` (declaration order drives seeded pool picks, so no existing position moves).
 */
export const SET2_DWARVES_LATE: CardDef[] = [
  {
    // DRUNK DANIEL (owner add 2026-10-10). "End of Turn: Give your Shop Spells +2/+2." The run-wide spell-power channel
    // (`battlecryGrantSpellPowerRun`, Wardkeeper's Shout body) fired at End of Turn instead; it is trigger-agnostic, so the
    // same body serves a combat replay. Gilded +4/+4.
    // Owner balance 2026-10-13 ("drunk daniel should go from 2/2 to 1/1"): +1/+1 a turn, Gilded +2/+2. The body is unchanged.
    // Owner 2026-11-25 ("move drunk daniel to T5", R-DRUNKDANIEL-01): Tier 6 to 5, stats and text unchanged.
    id: 'dw_drunkdaniel',
    name: 'Drunk Daniel',
    tribe: 'dwarf',
    tier: 5,
    attack: 6,
    health: 6,
    keywords: [],
    effects: [{ on: 'endOfTurn', do: 'battlecryGrantSpellPowerRun', params: { attack: 1, health: 1 } }],
    text: '**End of Turn:** give your **Shop spells +1/+1**.',
    goldenText: '**End of Turn:** give your **Shop spells +2/+2**.',
  },
];

/** Set 2 Dwarves added after every list above was appended: a list of its own at the very end of set 2's `own`, so no position moves. */
export const SET2_DWARVES_1125: CardDef[] = [
  {
    // ALEUS (owner design 2026-11-25, R-ALEUS-01): every Dwarven Ale CAST, any caster, gives minions in the Shop +2/+2. "Give minions in
    // the Shop" is the permanent Shop buff (owner's standing rule of 2026-07-25, Contract Butcher's channel), in the Shop and for an
    // Ale cast in a fight. Gilded +4/+4.
    id: 'dw_aleus',
    name: 'Aleus',
    tribe: 'dwarf',
    tribe2: 'demon',
    tier: 4,
    attack: 1,
    health: 7,
    keywords: [],
    effects: [{ on: 'spellCast', do: 'aleCastBuffShop', params: { attack: 2, health: 2 } }],
    text: 'When you cast an **Ale**, give minions in the Shop **+2/+2**.',
    goldenText: 'When you cast an **Ale**, give minions in the Shop **+4/+4**.',
  },
];

/**
 * THE OUTSKIRTS, 2026-11-29 (owner roster): five Set 2 Dwarves, four of them Quest minions and one an Equip minion. A
 * list of its own, APPENDED at the very end of set 2's `own`, so no position moves. Quest rules: docs/GAME-RULES.md,
 * "Quest (minion keyword)". Dwarves count Gold SPENT, so their Quests do too.
 */
export const SET2_DWARVES_1129: CardDef[] = [
  {
    // PIGGY: spend 20 Gold while it stands on your board, then +2 max Gold (above the cap). Gilded: +4.
    id: 'dw_piggy',
    name: 'Piggy',
    tribe: 'dwarf',
    tier: 1,
    attack: 1,
    health: 3,
    keywords: [],
    effects: [],
    quest: { goal: { kind: 'goldSpent', count: 20 }, reward: { kind: 'maxGold', amount: 2 } },
    text: '**Quest:** spend **20 Gold**. **Reward:** **+2 max Gold**.',
    goldenText: '**Quest:** spend **20 Gold**. **Reward:** **+4 max Gold**.',
  },
  {
    // GOLD MINER: spend 25 Gold, then Discover a Tier 5 Dwarf (exactly Tier 5). Gilded: two Discovers.
    id: 'dw_goldminer',
    name: 'Gold Miner',
    tribe: 'dwarf',
    tier: 3,
    attack: 3,
    health: 4,
    keywords: [],
    effects: [],
    quest: { goal: { kind: 'goldSpent', count: 25 }, reward: { kind: 'discover', tier: 5, tribe: 'dwarf' } },
    text: '**Quest:** spend **25 Gold**. **Reward:** **Discover** a **Tier 5 Dwarf**.',
    goldenText: '**Quest:** spend **25 Gold**. **Reward:** **Discover 2 Tier 5 Dwarves**.',
  },
  {
    // RECRUITER: Equip Enlistment (2 Gold): a random Dwarf from the run's pool, at or below your Shop Tier (Brill's
    // rule for "get a random Dwarf"). Gilded: two.
    id: 'dw_recruiter',
    name: 'Recruiter',
    tribe: 'dwarf',
    tier: 4,
    attack: 4,
    health: 4,
    keywords: [],
    effects: [{ on: 'equip', do: 'grantEquipment', params: { equipmentId: 'enlistment' } }],
    text: '**Equip Enlistment (2):** get a random **Dwarf**.',
    goldenText: '**Equip Enlistment (2):** get **2** random **Dwarves**.',
  },
  {
    // YOUNG THANE: 15 stat gains landing on THIS minion (Shop and combat, one per gain), then it evolves into War Thane
    // on the spot, keeping its body. The evolve is the same for a Gilded copy (a keyword does not double).
    id: 'dw_youngthane',
    name: 'Young Thane',
    tribe: 'dwarf',
    tier: 4,
    attack: 5,
    health: 4,
    keywords: [],
    effects: [],
    quest: { goal: { kind: 'buffed', count: 15 }, reward: { kind: 'evolve', into: 'dw_warthane' } },
    text: '**Quest:** buff this minion **15** times. **Reward:** evolve into **War Thane**: **Flurry. Ward.**',
    goldenText: '**Quest:** buff this minion **15** times. **Reward:** evolve into **War Thane**: **Flurry. Ward.**',
  },
  {
    // VAULT GUARD: Taunt. Spend 40 Gold, then it evolves into Vault Lord. The Quest is the same for a Gilded copy; the
    // Gilded Vault Lord it becomes gains +10/+10 per 10 Gold.
    id: 'dw_vaultguard',
    name: 'Vault Guard',
    tribe: 'dwarf',
    tier: 5,
    attack: 4,
    health: 8,
    keywords: ['T'],
    effects: [],
    quest: { goal: { kind: 'goldSpent', count: 40 }, reward: { kind: 'evolve', into: 'dw_vaultlord' } },
    text: '**Taunt.** **Quest:** spend **40 Gold**. **Reward:** evolve into **Vault Lord**: **Taunt. Ward.** Every **10 Gold** spent, gain **+5/+5**.',
    goldenText: '**Taunt.** **Quest:** spend **40 Gold**. **Reward:** evolve into **Vault Lord**: **Taunt. Ward.** Every **10 Gold** spent, gain **+10/+10**.',
  },
];

/** The forms the 2026-11-29 Dwarf Quests evolve into. `token: true`: never drawable, reached only by the evolve. An
 *  evolve keeps the body (stats, buffs, Gilded) and adds the form's printed keywords, so these stats are only what a
 *  preview shows. */
export const SET2_DWARF_FORMS_1129: CardDef[] = [
  {
    id: 'dw_warthane',
    name: 'War Thane',
    tribe: 'dwarf',
    tier: 4,
    attack: 5,
    health: 4,
    keywords: ['W', 'DS'],
    effects: [],
    token: true,
    text: '**Flurry. Ward.**',
    goldenText: '**Flurry. Ward.**',
  },
  {
    // The per-instance Gold meter (`goldTick`, counted by `applyGoldSpent`) starts at 0 the moment it evolves. The buff
    // is the trigger-agnostic self buff Big Brain Billy uses.
    id: 'dw_vaultlord',
    name: 'Vault Lord',
    tribe: 'dwarf',
    tier: 5,
    attack: 4,
    health: 8,
    keywords: ['T', 'DS'],
    effects: [{ on: 'goldSpent', do: 'spellCastBuffSelf', params: { every: 10, attack: 5, health: 5 } }],
    token: true,
    text: '**Taunt. Ward.** Every **10 Gold** spent, gain **+5/+5**.',
    goldenText: '**Taunt. Ward.** Every **10 Gold** spent, gain **+10/+10**.',
  },
];
