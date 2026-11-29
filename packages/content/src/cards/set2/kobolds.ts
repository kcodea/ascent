import type { CardDef } from '@game/core';

/**
 * Kobolds (set 2) — the RUBY tribe. Every Kobold is built around Rubies (the spell-like token in
 * `cards/set2/tokens.ts`, engine in `@game/sim`): mint them, play them onto minions, and scale off them.
 *
 * This file fills in as the Ruby engine grows. For now it holds only the recruit-phase (**Shout** = `onPlay`)
 * Kobolds the engine already supports; the combat-phase casters (Rally / Avenge / Start-of-Combat "Play a
 * Ruby"), the Gold-Pouch and Warding-Ruby cards, and the umbrella cast-triggers land with their primitives.
 */
export const SET2_KOBOLDS: CardDef[] = [
  {
    id: 'k_chipwick',
    name: 'Prospector', // was 'Chipwick Prospector' (owner 2026-10-09); id unchanged
    tribe: 'kobold',
    tier: 1,
    attack: 3,
    health: 1,
    keywords: [],
    // Owner balance 2026-10-10: "Shout: Get a random Ruby" (was 2 plain Rubies; the drop to one is confirmed).
    // Owner balance 2026-10-20: "prospector needs to change to get a ruby as well. they should not be random rubies"
    // (was a random Ruby). Plain Rubies again (`getRubies`); Gilded gets 2.
    effects: [{ on: 'onPlay', do: 'getRubies', params: { count: 1 } }],
    text: '**Shout:** Get a **Ruby**.',
    goldenText: '**Shout:** Get **2 Rubies**.',
  },
  {
    id: 'k_deepvein',
    name: 'Ruby Mender', // was 'Deepvein Tender' (owner 2026-10-09); id unchanged
    tribe: 'kobold',
    tier: 2,
    attack: 2, // owner balance 2026-09-23: 1/2 → 2/3
    health: 3,
    keywords: [],
    // Owner balance 2026-10-10: +1 -> +2 Health. Owner balance 2026-10-11 ("kobolds are overtuned"): back to +1.
    effects: [{ on: 'onPlay', do: 'rubyStatGain', params: { attack: 0, health: 1 } }],
    text: '**Shout:** Your Rubies gain **+1 Health**.',
    goldenText: '**Shout:** Your Rubies gain **+2 Health**.',
  },
  {
    // Avenge is a COMBAT trigger — every 2 friendly deaths, each of your Kobolds gets 3 Rubies, PERMANENT (carried
    // back to the run board) since 2026-10-13. `rubies` is per-minion.
    id: 'k_gemstorm',
    name: 'Party Crasher', // was 'Gemstorm Instigator', then 'Gemstorm Mage' (owner 2026-10-09); id unchanged
    tribe: 'kobold',
    tier: 6,
    attack: 5,
    health: 10,
    keywords: [], // Avenge has no keyword pill (matches set-1 Avenge cards); the text conveys it
    // Owner balance 2026-08-18: now Kobolds-only. Owner balance 2026-09-23: 2 Rubies → 3 (gilded 6).
    // Owner balance 2026-10-13 ("party crasher should apply permanent gems"): `permanent` rides `playRubyOn`'s
    // carry-back channel, the flag Boulderdash uses. Without it the header comment's "permanent" had been untrue
    // since combat Rubies became temporary (owner ruling 2026-07-31): these Rubies ended with the fight.
    effects: [{ on: 'avenge', do: 'avengePlayRubies', params: { count: 2, rubies: 3, tribe: 'kobold', permanent: true } }],
    text: '**Avenge (2):** Cast **3 permanent Rubies** on your **Kobolds**.',
    goldenText: '**Avenge (2):** Cast **6 permanent Rubies** on your **Kobolds**.',
  },
  {
    // Two Avenge effects at one trigger (both fire): get a Ruby (to hand) AND play Rubies on your left-most
    // minion. `count` = the Avenge threshold on each half.
    id: 'k_gemline',
    name: 'Gemling', // was 'Gemline Martyr' (owner 2026-10-09); id unchanged
    tribe: 'kobold',
    tier: 4,
    attack: 4, // owner balance 2026-09-23: 3/5 → 4/6
    health: 6,
    keywords: [],
    // Owner rework 2026-08-19: back to End of Turn, and the Ruby-improvement half is dropped — it is a plain
    // spell faucet again. `battlecryGrantSpell` is trigger-agnostic, so no End-of-Turn-specific factory is
    // needed; golden hands over two.
    // Owner balance 2026-10-10: "End of Turn: Cast Veinstorm 3 times" (was: get a Veinstorm). The shared
    // `castSpell` factory with `times`: every cast is a full Shop-spell cast AND its own End-of-Turn tick (one
    // beat per cast). Gilded doubles the TICKS (6 casts, 6 beats), since the owner asked for a beat per cast.
    // Owner balance 2026-10-11 ("kobolds are overtuned"): 3 casts -> 2 (Gilded 6 -> 4).
    // Owner balance 2026-10-13 ("gemling should cast veinstorm once and get a ruby transfer spell"): ONE cast (`times`
    // stays, so a Gilded Gemling's two casts are still one beat each), then a Ruby Transfer to hand through the
    // trigger-agnostic `battlecryGrantSpell` this card used before 2026-10-10. Gilded: 2 casts, 2 Ruby Transfers.
    effects: [
      { on: 'endOfTurn', do: 'castSpell', params: { spellId: 'veinstorm', times: 1 } },
      { on: 'endOfTurn', do: 'battlecryGrantSpell', params: { spellId: 'rubytransfer', count: 1 } },
    ],
    text: '**End of Turn:** Cast **Veinstorm** and get a **Ruby Transfer**.',
    goldenText: '**End of Turn:** Cast **Veinstorm** twice and get **2 Ruby Transfers**.',
  },
  {
    // Rally is a COMBAT trigger (on this minion's attack) — the Rubies are minted into hand for the next shop,
    // baked with the run's live rubyBonus.
    id: 'k_tunnelcharger',
    name: 'Tunneller Rik', // was 'Tunnelcharger Rikk' (owner 2026-10-09); id unchanged
    tribe: 'kobold',
    tier: 3,
    attack: 3,
    health: 4,
    keywords: ['RL'],
    // Owner balance 2026-10-10: "Rally: Get 2 random Rubies" (was 3 plain). `random` draws each Ruby's type.
    // Owner balance 2026-10-24: "tunneller rik -> rally: get a random ruby" (2 -> 1; Gilded 4 -> 2).
    effects: [{ on: 'onAttack', do: 'rallyGetRubies', params: { count: 1, random: true } }],
    text: '**Rally:** Get a **Special Ruby**.',
    goldenText: '**Rally:** Get **2 Special Rubies**.',
  },
  {
    // Avenge (combat): every 3 friendly deaths, raise your Ruby strength — grows held + future Rubies (carried
    // back from combat).
    id: 'k_veinbreaker',
    name: 'Cave Cutter', // was 'Veinbreaker' (owner 2026-10-09); id unchanged
    tribe: 'kobold',
    tier: 4,
    attack: 5,
    health: 3,
    keywords: [],
    // Owner rework 2026-07-27 — a Choose One between the long game (every future Ruby is bigger) and the
    // burst (four Rubies right now). Both halves reuse primitives that already exist.
    effects: [],
    // Owner balance 2026-10-10: +1/+1 -> +2/+2, and the burst is now 4 RANDOM Rubies (`getRandomRubies`).
    // Owner balance 2026-10-11 ("kobolds are overtuned"): +2/+2 -> +2/+1 (Gilded +4/+2). The burst is unchanged.
    chooseOne: [
      // Owner balance 2026-10-24: "give your rubies +1/+1 or get 4 rubies" (+2/+1 -> +1/+1; Gilded +2/+2).
      { text: 'Give your Rubies **+1/+1**.', goldenText: 'Give your Rubies **+2/+2**.',
        effects: [{ on: 'onPlay', do: 'rubyStatGain', params: { attack: 1, health: 1 } }] },
      // Owner balance 2026-10-20: "cave cutter needs to change to 4 rubies. they should not be the random rubies, but
      // just the standard rubies." Plain Rubies (`battlecryGetRubies`, its pre-10-10 burst primitive); Gilded 8.
      // Owner Outskirts roster 2026-11-29: "get 2 Special Rubies" (was 4 plain Rubies). The shared `getRandomRubies`
      // mint Ruby Shipment, Beggy and Dealski use (each drawn separately on the run cursor); Gilded 4.
      { text: 'Get **2 Special Rubies**.', goldenText: 'Get **4 Special Rubies**.',
        effects: [{ on: 'onPlay', do: 'getRandomRubies', params: { count: 2 } }] },
    ],
    text: '**Choose One:** give your Rubies **+1/+1**, or get **2 Special Rubies**.',
    goldenText: '**Choose One:** give your Rubies **+2/+2**, or get **4 Special Rubies**.',
  },
  {
    // Two Rally effects (both fire on this minion's attack): buff your Rubies AND play a Ruby on 2 Kobolds.
    id: 'k_crownvein',
    name: 'Crownvein', // 'Crownvein Vanguard' until 2026-10-09 (owner rename; id + art unchanged)
    tribe: 'kobold',
    tier: 5,
    attack: 4,
    health: 8,
    keywords: ['RL'],
    // Owner ruling 2026-07-29 (found by `npm run text:audit`): the Ruby-play half is CUT. The card is the stat
    // gain only — the extra clause was strictly more than the roster says, so the game was ahead of the sheet
    // rather than behind it, which is the rarer and easier-to-miss direction of drift.
    // Owner balance 2026-10-10: +1/+1 -> +2/+3. Owner balance 2026-10-11 ("kobolds are overtuned"): +2/+3 -> +1/+2.
    effects: [{ on: 'onAttack', do: 'rallyRubyStatGain', params: { attack: 1, health: 2 } }],
    text: '**Rally:** Give your Rubies **+1/+2**.',
    goldenText: '**Rally:** Give your Rubies **+2/+4**.',
  },
  {
    // Echo (owner change 2026-07-25, was an onDamaged trigger) → raise your Ruby strength for the rest of the
    // run. `deathrattleRubyStatGain` carries the gain back out of combat, so dying in the fight still pays.
    id: 'k_faultline',
    name: 'Scrapper', // was 'Faultline Scrapper' (owner 2026-10-09); id unchanged
    tribe: 'kobold',
    // Owner balance 2026-10-24: "Scrapper -> T2, stats to 3/1 echo: your rubies gain +1 attack" (was T3 5/1, +1/+1).
    // Owner Outskirts roster 2026-11-29: back to T3 5/1, and the Echo is +2 Attack (Gilded +4).
    tier: 3,
    attack: 5,
    health: 1,
    keywords: [],
    effects: [{ on: 'onDeath', do: 'deathrattleRubyStatGain', params: { attack: 2, health: 0 } }], // owner balance 2026-10-10: +1 Attack -> +1/+1; 2026-10-24: back to +1 Attack; 2026-11-29: +2 Attack
    text: '**Echo:** Your Rubies gain **+2 Attack**.',
    goldenText: '**Echo:** Your Rubies gain **+4 Attack**.',
  },
  {
    // Owner add 2026-10-11, REPLACING Frenzied Excavator (archived the same day; see `cards/archive.ts`). It sits
    // in the Excavator's slot on purpose: declaration order drives seeded pool picks, so a swap in place moves no
    // other set-2 card. Tier and body are the Excavator's (the owner gave only the name and the text).
    // `excludeSelf` is the "other": the Assembler never Rubies itself. Gilded doubles the count.
    id: 'k_assembler',
    name: 'Assembler',
    tribe: 'kobold',
    tier: 4,
    attack: 4,
    health: 3,
    keywords: [],
    effects: [{ on: 'endOfTurn', do: 'endOfTurnPlayRuby', params: { tribe: 'kobold', count: 2, excludeSelf: true } }],
    text: '**End of Turn:** Cast **2 Rubies** on your other **Kobolds**.',
    goldenText: '**End of Turn:** Cast **4 Rubies** on your other **Kobolds**.',
  },
  {
    // Echo (combat Deathrattle): summon a Gemheart Golem that is a 1/1 PLUS the Rubies played on THIS minion —
    // both the shop-phase ones (its `Ruby` buff entry) and any played mid-fight (`rubyGain`). Golden doubles
    // the whole Shard, base included. It always summons, even with no Rubies on it (owner 2026-07-24).
    id: 'k_gemheart',
    name: 'Gem Carver', // was 'Gemheart Carver' (owner 2026-10-09); id unchanged
    tribe: 'kobold',
    tier: 4, // T4 6/5 → T3 5/3 (owner 2026-09-19); T3 → T4 (owner balance 2026-10-24: "gem carver -> T4", tier only)
    attack: 5,
    health: 3,
    keywords: [],
    // Owner Ruby batch 2026-09-24: TWO Golems, EACH carrying this minion's Rubies (`golems: 2` on the shared body).
    // Gilded: each is a 2/2 with double the Rubies (Carver's convention, per Golem).
    // Owner balance 2026-11-06: ONE Golem; gilded summons TWO, each a plain Golem with this minion's Rubies.
    effects: [{ on: 'onDeath', do: 'deathrattleSummonRubyStats', params: { tokenId: 'gemheart-shard', goldenGolems: 2 } }],
    text: "**Echo:** Summon a **Gemheart Golem** with this minion's Rubies.",
    goldenText: "**Echo:** Summon **2 Gemheart Golems** with this minion's Rubies.",
  },
  {
    // Rubies APPLIED DURING COMBAT are worth double (triple Gilded) — owner spec 2026-07-25. Nothing happens
    // at Start of Combat and Rubies already on the board are untouched: it purely doubles what each in-combat
    // Ruby grants. Implemented as a passive marker that `playRubyOn` reads, so there is no trigger to mis-time.
    id: 'k_deepdelve',
    name: 'Delvey', // was 'Deepdelve Paragon' (owner 2026-10-09); id unchanged
    tribe: 'kobold',
    tier: 6,
    attack: 4,
    health: 7,
    keywords: [],
    effects: [{ on: 'passive', do: 'rubyStatMultiplier' }],
    text: 'Rubies applied **in combat** give **2× stats**.',
    goldenText: 'Rubies applied **in combat** give **3× stats**.',
  },
  {
    // Taunt + Echo (combat Deathrattle): on death, play a Ruby on each adjacent minion (permanent carry-back).
    id: 'k_geode',
    name: 'Geode Guardian',
    tribe: 'kobold',
    tier: 2,
    attack: 2, // owner balance 2026-09-23: 3/3 → 4/3; 2026-11-06: 4/3 → 2/2
    health: 2,
    keywords: ['T'],
    // Owner Ruby batch 2026-09-24 (was two 1/1 Taunt Golems with a Ruby each): ONE Golem built like Carver's —
    // a 1/1 plus THIS minion's Rubies — with Taunt. "Gilded doubles the rubies of the golem like other cards do":
    // Carver's golden form, a 2/2 with double the Rubies. Geode keeps its own Taunt and stats.
    // Owner balance 2026-11-06: TWO 1/1 Taunt Golems, each taking 2 Rubies at their current value. This minion's own
    // Rubies no longer carry over. Gilded keeps two Golems and doubles the Rubies (the primitive's standing convention).
    effects: [{ on: 'onDeath', do: 'deathrattleSummonGolemsWithRuby', params: { count: 2, rubies: 2 } }],
    text: '**Taunt.** **Echo:** Summon **2 Gemheart Golems** with **Taunt** and cast **2 Rubies** on each.',
    goldenText: '**Taunt.** **Echo:** Summon **2 Gemheart Golems** with **Taunt** and cast **4 Rubies** on each.',
  },
  {
    // Owner add 2026-08-11. A Ruby payoff that pays the whole Kobold line on death — the more Kobolds you
    // field, the more Rubies land. Gilded doubles the count (6 each). The Ruby strength (1/1 + rubyBonus)
    // is threaded in by playRubyOn, so a late-run Kobebes pays full-strength Rubies.
    id: 'k_kobabyboldies',
    name: 'Kobebes',
    tribe: 'kobold',
    tier: 5,
    attack: 3,
    health: 3,
    keywords: [],
    effects: [{ on: 'onDeath', do: 'deathrattlePlayRubiesTribe', params: { count: 3, tribe: 'kobold' } }],
    text: '**Echo:** cast **3 Rubies** on each of your **Kobolds**.',
    goldenText: '**Echo:** cast **6 Rubies** on each of your **Kobolds**.',
  },
  {
    // Two triggers that buff your Rubies: Shout (onPlay) and Rally (its own attack); the Echo leg was removed 2026-10-20. The
    // Rally's Ruby-strength gain carries back from combat.
    id: 'k_alchemist',
    name: 'Alchemist Brisbane',
    tribe: 'kobold',
    tier: 7,
    attack: 9,
    health: 6,
    // OWNER REWORK 2026-10-13: "Shout, Echo, and Rally: Your Rubies gain +2/+2. Spend 30 Gold to improve this." The End
    // of Turn Ruby cast is REMOVED (owner confirmed). All three triggers pay the same grant: base +2/+2 plus +2/+2 per
    // improvement this copy has earned (`improveAttack` / `improveHealth` x its `summonBonus`; owner: "+2/+2 per
    // step"). `goldSpentImproveSelf` earns one improvement per 30 Gold spent while on the board; the meter carries
    // across turns and draws the N/30 step counter. Golden doubles the applied grant. Rally needs the RL keyword.
    // Owner balance 2026-10-20: "change brisbane to just shout and rally, change spend to 40." The Echo leg is gone
    // and an improvement now costs 40 Gold. Same day: "change brisbane to 1/1 gem buffs, and improving it means improve
    // by 1/1" -> +1/+1 base, +1/+1 per improvement (Gilded doubles: +2/+2).
    keywords: ['RL'],
    effects: [
      { on: 'onPlay', do: 'rubyStatGain', params: { attack: 1, health: 1, improveAttack: 1, improveHealth: 1 } },
      { on: 'onAttack', do: 'rallyRubyStatGain', params: { attack: 1, health: 1, improveAttack: 1, improveHealth: 1 } },
      { on: 'goldSpent', do: 'goldSpentImproveSelf', params: { every: 40 } },
    ],
    text: '**Shout and Rally:** Your Rubies gain **+1/+1**. Spend **40 Gold** to improve this.',
    goldenText: '**Shout and Rally:** Your Rubies gain **+2/+2**. Spend **40 Gold** to improve this.',
  },
  {
    // A cheap Ruby-build enabler: hands you the tribe's shop-wide Ruby spell instead of a body. Same
    // `battlecryGrantSpell` crossover mechanism Pouchpincher used for the Gold Pouch.
    id: 'k_stormchaser',
    name: 'Storm Chaser',
    tribe: 'kobold',
    tier: 3, // T2 -> T3 (owner 2026-08-02)
    attack: 4,
    health: 1,
    keywords: [],
    // Owner balance 2026-10-10: "Shout: Cast Veinstorm" (was: get one). The real Shop-spell cast pipeline
    // (`battlecryCastNamedSpell`, Shardluck's branch); gilded casts twice.
    // Owner 2026-10-13 ("storm chaser needs to change from: Cast a Veinstorm to Get a Veinstorm ... add a veinstorm to
    // hand instead of casting it directly"): back to the pre-10-10 `battlecryGrantSpell`. The Veinstorm goes to HAND
    // (Gilded: 2), and a combat re-fire of the Shout grants it through the combat hand channel, so it is waiting in
    // hand after the fight. Shardluck's branch is the only card left on `battlecryCastNamedSpell`.
    effects: [{ on: 'onPlay', do: 'battlecryGrantSpell', params: { spellId: 'veinstorm', count: 1 } }],
    text: '**Shout:** Get a **Veinstorm**.',
    goldenText: '**Shout:** Get **2 Veinstorms**.',
  },
  {
    // Owner rework 2026-11-06: the Avenge pair is gone. Every friendly Kobold attack, its own included, takes a
    // PERMANENT Ruby. Gilded casts two.
    id: 'k_portsmith',
    name: 'Portsmith', // was 'Gem Portsmith' (owner 2026-10-09); id unchanged
    tribe: 'kobold',
    tier: 5,
    attack: 6,
    health: 7,
    keywords: ['DS'],
    effects: [{ on: 'onAttack', do: 'onFriendlyAttackPlayRubies', params: { tribe: 'kobold', count: 1 } }],
    text: '**Ward.** When a **Kobold** attacks, cast a permanent **Ruby** on it.',
    goldenText: '**Ward.** When a **Kobold** attacks, cast **2** permanent **Rubies** on it.',
  },
  {
    // Owner rework 2026-09-18: "When this takes damage" (was Start of Combat) — every landed hit plays PERMANENT
    // Rubies on this and its living same-tribe neighbours (the same arena body Kobe always used, dispatched
    // off `onDamaged` — so the Rubies carry back to the run board through `playRubyOn`'s permanent channel).
    // Taunt makes it take those hits. Golden doubles the count.
    id: 'k_kobe',
    name: 'Kobe',
    tribe: 'kobold',
    tier: 4,
    attack: 5,
    health: 6,
    keywords: ['T', 'DS'], // owner balance 2026-10-10: + Ward
    // Owner Ruby batch 2026-09-24: keeps Taunt and 5/6; the ability is now a PUMMEL (the damage-dealt meter Han
    // Gover / Goldvein use): every 15 damage this deals gets a random Ruby (any of the six types), at most TWICE
    // per combat. Gilded: 2 random Rubies per payout, still twice. The Rubies ride the combat carry-back to hand.
    effects: [{ on: 'passive', do: 'dealtDamageGetRandomRuby', params: { every: 15, count: 1, maxPerCombat: 2 } }],
    text: '**Taunt.** **Ward.** **Pummel (15):** Get a **Special Ruby**. (Twice per combat)',
    goldenText: '**Taunt.** **Ward.** **Pummel (15):** Get **2 Special Rubies**. (Twice per combat)',
  },
  {
    // Rally: each attack plays PERMANENT Rubies on itself. Golden doubles the count.
    // Owner rework 2026-09-18: FLURRY added — it swings twice, so the Rally pays twice per turn.
    id: 'k_boulderdash',
    name: 'Boulderdash',
    tribe: 'kobold',
    tier: 5,
    attack: 6,
    health: 7,
    keywords: ['W', 'RL'],
    effects: [{ on: 'onAttack', do: 'rallyPlayRubiesSelf', params: { count: 3, permanent: true } }],
    text: '**Flurry.** **Rally:** Cast **3 permanent Rubies** on this.',
    goldenText: '**Flurry.** **Rally:** Cast **6 permanent Rubies** on this.',
  },
  {
    // A cheap Ruby payout on sale — get Rubies when this leaves the board for Gold. Golden doubles.
    id: 'k_beggy',
    name: 'Beggy',
    tribe: 'kobold',
    tier: 1,
    attack: 2, // owner balance 2026-09-23: 1/2 → 2/3
    health: 3,
    keywords: [],
    // Owner balance 2026-10-10: "Sell: Get a random Ruby" (was 2 plain; the drop to one is confirmed).
    effects: [{ on: 'onSell', do: 'onSellGetRubies', params: { count: 1, random: true } }],
    text: '**Sell:** Get a **Special Ruby**.',
    goldenText: '**Sell:** Get **2 Special Rubies**.',
  },
  {
    // Flurry + Rally: every attack (twice, with Flurry) plays a PERMANENT Ruby on your whole board.
    id: 'k_blazer',
    name: 'Blazer',
    tribe: 'kobold',
    tier: 3, // owner 2026-09-18: T4 3/8 → T3 2/7; owner balance 2026-10-20: 2/7 → 2/5; 2026-11-06: 2/5 → 3/4
    attack: 3,
    health: 4,
    keywords: ['W', 'RL'],
    effects: [{ on: 'onAttack', do: 'rallyPlayRubiesAll', params: { count: 1 } }],
    text: '**Flurry.** **Rally:** cast a **Ruby** on your minions.',
    goldenText: '**Flurry.** **Rally:** cast **2 Rubies** on your minions.',
  },
  {
    // -- RUNE-ONLY (Source: Rune), owner batch 2026-08-20 --------------------------------------------------
    // GEM SAGE - the Ruby engine's spell magnet. Owner balance 2026-09-23: it no longer duplicates every
    // Ruby you get (the old `onGetRubyDuplicate` shape); it pays 3 Rubies whenever a Shop spell is cast ON
    // it — the same `spellCastOnThis` trigger Mirrorwing / Runefire ride (a targeted spell resolving on this
    // body; a Ruby is NOT one, it lands through `playRubyOn` and never enters `castSpell`, so there is no
    // Ruby-for-Rubies loop), through the plain `getRubies` mint. Gilded doubles the mint.
    //
    // `token: true`, like `dw_baal`: forge-only, never in the tavern.
    id: 'k_gemsage',
    name: 'Gem Sage',
    tribe: 'kobold',
    tier: 4,
    attack: 3,
    health: 7,
    keywords: [],
    token: true, // forge-only: Source = Rune
    // Owner Ruby batch 2026-09-24: "When you get a Ruby, also get a random Ruby" — every Ruby that reaches your
    // hand, from any source in any phase (a combat-won Ruby pays LIVE, mid-fight, from the living Sage: R-RUBY-03), pays one
    // random Ruby (all six types). A Ruby a Gem Sage granted never re-triggers a Gem Sage (the factory's own
    // re-entrancy latch). Gilded: 2 random Rubies (judgement call, flagged in the PR).
    effects: [{ on: 'onGetRuby', do: 'onGetRubyRandomRuby', params: { count: 1 } }],
    text: 'When you get a **Ruby**, also get a **Special Ruby**.',
    goldenText: 'When you get a **Ruby**, also get **2 Special Rubies**.',
  },
  {
    // FURLBOGGEN (owner design 2026-11-23, R-WIZENED-1123-03): the Furlboggen rune's token (Set 2 and Set 3). Every Ruby
    // CAST on it, any source and any phase, casts a Ruby on one OTHER friendly minion of each type (Fatecarver's
    // board-order selection, itself skipped). A Ruby that lands while any Furlboggen is casting never triggers one
    // (owner ruling 2026-11-23), so two of them cannot loop. Combat Rubies are combat-only (R-BUFF-PERM). Gilded: 2 each.
    id: 'k_furlboggen',
    name: 'Furlboggen',
    tribe: 'kobold',
    tier: 6,
    attack: 8,
    health: 6,
    keywords: [],
    token: true, // forge-only: Source = Rune
    effects: [{ on: 'onRubyPlayed', do: 'onRubyPlayedRubyEachType', params: { count: 1 } }],
    text: 'When a **Ruby** is cast on this, cast a **Ruby** on another minion of **each type**.',
    goldenText: 'When a **Ruby** is cast on this, cast **2 Rubies** on another minion of **each type**.',
  },
];

/** Set 2 Kobolds added after the roster was laid out. A list of its own, APPENDED in `sets.ts`, so no existing set-2
 *  position moves (the `SET2_BEASTS_LATE` shape). */
export const SET2_KOBOLDS_LATE: CardDef[] = [
  {
    // REFLEKTION (owner design 2026-11-25, R-REFLEKTION-01): every Ruby CAST on it, any source and any phase, bounces once to a
    // random other friendly minion. The hop is the Ruby's stats and its Ward rider, never a cast (R-RUBY-02): nothing hears it,
    // so it never chains, and it inherits the landing's permanence. Gilded: bounces twice, each to a random other minion.
    id: 'k_reflektion',
    name: 'Reflektion',
    tribe: 'kobold',
    tier: 3,
    attack: 3,
    health: 5,
    keywords: [],
    effects: [{ on: 'onRubyPlayed', do: 'rubyPlayedBounce', params: { hops: 1, goldenHops: 2 } }],
    text: 'When a **Ruby** is cast on this, it bounces **once**.',
    goldenText: 'When a **Ruby** is cast on this, it bounces **twice**.',
  },
  {
    // CANDLE CONDUIT (back in Set 2, owner 2026-11-25; archived 2026-08-18): every Ruby you get, any kind from any source,
    // casts a plain Ruby on a random OTHER friendly Kobold (owner, same day: "random friendly kobold instead of random friendly minion"), in the Shop and live in a fight (R-CONDUIT-01). Gilded: on two.
    id: 'k_candleconduit',
    name: 'Candle Conduit',
    tribe: 'kobold',
    tier: 6,
    attack: 7,
    health: 7,
    keywords: [],
    effects: [{ on: 'onGetRuby', do: 'rubyGainedCast', params: { tribe: 'kobold' } }],
    text: 'When you get a **Ruby**, cast a **Ruby** on another friendly **Kobold**.',
    goldenText: 'When you get a **Ruby**, cast a **Ruby** on **2** other friendly **Kobolds**.',
  },
];

/**
 * THE OUTSKIRTS, 2026-11-29 (owner roster): six Set 2 Kobolds. A list of its own, APPENDED at the very end of set 2's
 * `own`, so no position moves. Shop halves that are not a plain factory live in `sim/outskirtsDwarvesKobolds1129.ts`.
 */
export const SET2_KOBOLDS_1129: CardDef[] = [
  {
    // ROOKIE MINER: 10 Rubies landing in your hand while it stands on your board (Rubies won in a fight count when they
    // arrive), then Discover a Tier 3 Kobold (exactly Tier 3). Gilded: two Discovers.
    id: 'k_rookieminer',
    name: 'Rookie Miner',
    tribe: 'kobold',
    tier: 1,
    attack: 1,
    health: 3,
    keywords: [],
    effects: [],
    quest: { goal: { kind: 'rubies', count: 10 }, reward: { kind: 'discover', tier: 3, tribe: 'kobold' } },
    text: '**Quest:** get **10 Rubies**. **Reward:** **Discover** a **Tier 3 Kobold**.',
    goldenText: '**Quest:** get **10 Rubies**. **Reward:** **Discover 2 Tier 3 Kobolds**.',
  },
  {
    // GEM GAMBLER: the Gamble spell's die (one seeded d6 on the run cursor and the same `gambleRoll` stamp, so the same
    // tumbling die and the same held-back prize). Gilded: one die, twice the Rubies. A Shout re-fired in a fight rolls
    // on the combat rng and the Rubies ride the combat hand channel.
    id: 'k_gemgambler',
    name: 'Gem Gambler',
    tribe: 'kobold',
    tier: 2,
    attack: 2,
    health: 3,
    keywords: [],
    effects: [{ on: 'onPlay', do: 'battlecryRollRubies', params: { sides: 6 } }],
    text: '**Shout:** roll a die. Get that many **Rubies**.',
    goldenText: '**Shout:** roll a die. Get **twice** that many **Rubies**.',
  },
  {
    // JEWELER: a different card from the Choose One Kobold "Jewel" (`k3_jeweler`), so this id is `k_jewelsmith`.
    // Equip Chisel (2 Gold): 4 plain Rubies. Gilded: 8.
    id: 'k_jewelsmith',
    name: 'Jeweler',
    tribe: 'kobold',
    tier: 3,
    attack: 3,
    health: 4,
    keywords: [],
    effects: [{ on: 'equip', do: 'grantEquipment', params: { equipmentId: 'chisel' } }],
    text: '**Equip Chisel (2):** get **4 Rubies**.',
    goldenText: '**Equip Chisel (2):** get **8 Rubies**.',
  },
  {
    // LAPIDARY: Equip Loupe (2 Gold): every PLAIN Ruby in your hand becomes a Special Ruby (each drawn separately, its
    // strength kept). Gilded: the same, then one more Special Ruby (doubling a "become" makes no sense).
    id: 'k_lapidary',
    name: 'Lapidary',
    tribe: 'kobold',
    tier: 4,
    attack: 4,
    health: 5,
    keywords: [],
    effects: [{ on: 'equip', do: 'grantEquipment', params: { equipmentId: 'loupe' } }],
    text: '**Equip Loupe (2):** the **Rubies** in your hand become **Special Rubies**.',
    goldenText: '**Equip Loupe (2):** the **Rubies** in your hand become **Special Rubies**. Get a **Special Ruby**.',
  },
  {
    // GEM BASTION: a Ruby CAST on it while it has no Ward gives the Ward back, in the Shop and mid-fight (one arena
    // body). It is printed with Ward, so "has no Ward" is "lost it". A keyword does not double: Gilded is the same.
    id: 'k_gembastion',
    name: 'Gem Bastion',
    tribe: 'kobold',
    tier: 5,
    attack: 4,
    health: 9,
    keywords: ['T', 'DS'],
    effects: [{ on: 'onRubyPlayed', do: 'rubyPlayedRegainWard' }],
    text: '**Taunt. Ward.** When this loses **Ward**, it gains **Ward** again the next time a **Ruby** is cast on it.',
    goldenText: '**Taunt. Ward.** When this loses **Ward**, it gains **Ward** again the next time a **Ruby** is cast on it.',
  },
  {
    // HOT HANDS: counts the Ruby CARDS you cast from hand while it stands on your board (its own meter, `rubyCastTick`,
    // drawn as the N/4 counter). Every 4th also lands on each of your board Kobolds: a real Ruby landing each. A passive
    // MARKER: the hand-Ruby chokepoint reads it (`handRubyCast1129`). Gilded: twice on each.
    id: 'k_hothands',
    name: 'Hot Hands',
    tribe: 'kobold',
    tier: 5,
    attack: 5,
    health: 6,
    keywords: [],
    effects: [{ on: 'passive', do: 'handRubyCastAllTribe', params: { every: 4, tribe: 'kobold' } }],
    text: 'Every **4th Ruby** you cast from your hand is cast on all your **Kobolds**.',
    goldenText: 'Every **4th Ruby** you cast from your hand is cast **twice** on all your **Kobolds**.',
  },
];
