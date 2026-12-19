import type { CardDef } from '@game/core';

/**
 * Beasts (handoff A.7) — token swarm + buff-on-summon + Cleave. The M0 tribe:
 * it exercises in-combat summons (Deathrattle), summon-triggered buffs, Cleave,
 * on-kill re-attack, and a board-wide Deathrattle buff — a full workout for the
 * combat-time effect system. Stats and text ship per spec.
 *
 * Alleycur's Battlecry is a recruit-phase effect (wired in `@game/sim`, M1), so
 * it is inert during combat for now.
 */
export const BEASTS: CardDef[] = [
  {
    id: 'alley',
    name: 'Pennycat',
    tribe: 'beast',
    tier: 1,
    attack: 1,
    health: 1,
    keywords: [],
    effects: [{ on: 'onPlay', do: 'battlecrySummon', params: { tokenId: 'stray', count: 1 } }],
    text: '**Battlecry:** summon a 1/1 Stray next to it.',
    goldenText: '**Battlecry:** summon two 1/1 Strays next to it.',
  },
  {
    id: 'pack',
    name: 'Mama Pup',
    tribe: 'beast',
    tier: 2,
    attack: 3,
    health: 2,
    keywords: [],
    effects: [{ on: 'onDeath', do: 'deathrattleSummon', params: { tokenId: 'pup', count: 2 } }],
    text: '**Deathrattle:** summon two 1/1 Pups.',
    goldenText: '**Deathrattle:** summon four 1/1 Pups.',
  },
  {
    id: 'kennel',
    name: 'Kennelmaster',
    tribe: 'beast',
    tier: 2,
    // Owner rework 2026-11-14: 1/3, no longer Start of Combat. "When you summon a Beast, give it +1 Attack.
    // Avenge (4): Improve this by +1 Attack." (was 2/4 SC "give all Friendly and summoned Beasts +2 Attack").
    // Owner 2026-11-25: 1/5 and Avenge (3).
    attack: 1,
    health: 5,
    keywords: [],
    effects: [
      // ONE body for both phases (ARENA_EFFECTS.buffOnSummon): `(attack + summonBonus x stepAttack) x golden`. Shop: a
      // Beast played / summoned gets it permanently; combat: a Beast summoned mid-fight gets it for the fight. Never
      // itself. Gilded doubles base and step (+2 improving +2); `kennel` is in GOLD_SCALED_ACCRUAL_CARDS (R-GILD-SUM-01).
      { on: 'onSummon', do: 'buffOnSummon', params: { tribe: 'beast', attack: 1, health: 0, stepAttack: 1, stepHealth: 0 } },
      // Avenge (3): +1 summonBonus (x Rune of Mastery), permanent per instance (rides summonBonus, carried back).
      { on: 'avenge', do: 'avengeImproveSummon', params: { count: 3 } },
    ],
    // The live value surfaces via cardText's summonBuffText helper on every surface (slot 0 = the grant, slot 1 = the step).
    text: 'When you summon a **Beast**, give it **+1 Attack**. **Avenge (3):** Improve this by **+1 Attack**.',
    goldenText: 'When you summon a **Beast**, give it **+2 Attack**. **Avenge (3):** Improve this by **+2 Attack**.',
  },
  {
    id: 'gnash',
    name: 'Gnasher', // was 'Gnasher, the Overrun' (owner 2026-10-09: names fit on one line); id unchanged
    tribe: 'beast',
    tier: 6,
    attack: 7,
    health: 6,
    keywords: ['SL'],
    effects: [
      { on: 'onKill', do: 'onKillBuffSpellPower', params: { attack: 1, health: 1 } },
    ],
    text: '**Slaughter:** your Shop spells permanently gain **+1/+1**.',
  },
  {
    // Quest reward (Forager's Trail): a sticky value bank — its sell price climbs +1 Gold per Beast you play.
    // `token: true` keeps it out of the shop pool + the "random Beast" grants (it's reward-exclusive). No combat
    // effect; the live sell value surfaces via cardText's trailForagerText on every surface.
    id: 'trailforager',
    name: 'Trail Forager',
    tribe: 'beast',
    tier: 2,
    attack: 1,
    health: 4,
    keywords: [],
    token: true,
    effects: [],
    text: '**Sells** for **3g**, plus **1g** for every Beast you play.',
    // Golden doubles BOTH numbers (the sell math + accrual already do — reducer/sellValueOf); without this
    // explicit golden text a fresh golden printed the base 3g/1g (owner report 2026-07-16).
    goldenText: '**Sells** for **6g**, plus **2g** for every Beast you play.',
  },
  {
    // Quest reward (Trophy Den): a Rally snowball — each of its attacks gives all your Beasts a GROWING +N/+N
    // (R-AURA-03: combat-only in a fight, a permanent Shop buff from a Shop Rally), improving +5/+5 every time it attacks (the grown value rides in summonBonus, so it
    // keeps climbing across combats). `token: true` = reward-exclusive. Live grant via cardText's summonBuffText.
    id: 'trophystalker',
    name: 'Trophy Stalker',
    tribe: 'beast',
    tier: 3,
    attack: 3,
    health: 4,
    keywords: ['RL'],
    token: true,
    effects: [{ on: 'onAttack', do: 'rallyTribeAuraGrowing', params: { tribe: 'beast', attack: 5, health: 5, step: 5 } }],
    text: '**Rally:** Give all Friendly and summoned Beasts **+5/+5**. Improve this by **+5/+5** whenever Trophy Stalker attacks.',
  },
  {
    // A glass-cannon finisher: a 7/1 that pays off when it dies. OWNER RULINGS 2026-09-28 (R-AURA-03): "Echo: Give
    // all your Beasts +8/+8." — a flat grant (golden +16/+16), replacing the 2026-09-24 per-game Echo tally and
    // superseding PR #1809's flat "Beast Aura" version. `deathrattleBuffTribe` → `buffAllOfTribe`: in combat it buffs
    // the living Beasts and registers a rest-of-combat aura (later summons that fight inherit it), nothing carried
    // back (Engrave excepted); a Shop-fired Echo buffs every warband Beast permanently. Also in the Set-2 pool (SET1_BEASTS_IN_SET2).
    id: 'grim',
    name: 'Grim',
    tribe: 'beast',
    tier: 4, // owner balance 2026-12-15 (was Tier 5, +8/+8)
    attack: 7,
    health: 1,
    keywords: [],
    // Owner card notes 2026-11-29 (every set): "Improves with Spell Power." `spellPower: true` adds the run's Shop-spell power
    // to the base grant, per stat, when the Echo fires (Gilded doubles the total). The printed +8/+8 is the live value on
    // both text chains (`spellPowerEchoText`).
    effects: [{ on: 'onDeath', do: 'deathrattleBuffTribe', params: { tribe: 'beast', attack: 6, health: 5, spellPower: true } }],
    text: '**Echo:** Give all Friendly and summoned Beasts **+6/+5**. Improves with **Spell Power**.',
    goldenText: '**Echo:** Give all Friendly and summoned Beasts **+12/+10**. Improves with **Spell Power**.',
  },
  {
    id: 'shaper',
    name: 'Wildwood Shaper',
    tribe: 'beast',
    tier: 2,
    attack: 2,
    health: 2,
    keywords: [],
    effects: [],
    chooseOne: [
      { text: 'Give your Beasts **+1/+3**.', goldenText: 'Give your Beasts **+2/+6**.', effects: [{ on: 'onPlay', do: 'battlecryBuffTribe', params: { tribe: 'beast', attack: 1, health: 3 } }] },
      { text: 'Summon a 1/1 **Stray**.', goldenText: 'Summon **two** 1/1 **Strays**.', effects: [{ on: 'onPlay', do: 'battlecrySummon', params: { tokenId: 'stray', count: 1 } }] },
    ],
    text: '**Choose One:** Give your Beasts **+1/+3**, or summon a 1/1 **Stray**.',
    goldenText: '**Choose One:** Give your Beasts **+2/+6**, or summon two 1/1 **Strays**.',
  },
  {
    id: 'spiritpup',
    name: 'Spirit Pup',
    tribe: 'beast',
    tribe2: 'dragon',
    tier: 5,
    attack: 6,
    health: 6,
    keywords: [],
    effects: [{ on: 'spellCast', do: 'spellCastTransform', params: { at: 10, into: 'spiritworgen' } }],
    text: 'Cast **10 Shop spells** to ascend.',
  },
  {
    // The transform target — obtained only via Spirit Pup, so `token: true` keeps it out of the shop
    // pool while still living in CARD_INDEX (for the transform + its art). It keeps the Pup's stats at
    // transform; its base 4/6 is only the schema floor.
    id: 'spiritworgen',
    name: 'Spirit Worgen',
    tribe: 'beast',
    tribe2: 'dragon',
    tier: 5,
    attack: 4,
    health: 6,
    keywords: [],
    token: true,
    effects: [
      { on: 'onSummon', do: 'summonBuffSelfTribe', params: { tribes: ['beast', 'dragon'], attack: 3, health: 3 } },
    ],
    text: 'When you play a **Beast** or **Dragon**, gain **+3/+3**. Improves by **+3/+3** for every Shop spell you cast this turn.',
    goldenText: 'When you play a **Beast** or **Dragon**, gain **+6/+6**. Improves by **+6/+6** for every Shop spell you cast this turn.',
  },

  // --- New beasts (2026-06-24 content batch). Manasaber is a token-summoner (data only); Raptor and Sea
  //     Urchin use new effect factories on existing triggers (broadcast onAttack / a tribe-filtered Discover). ---
  {
    // Deathrattle cub-summoner — a fragile 4/1 that leaves two 0/2 Taunt bodies behind. Golden keeps the
    // count and GILDS the cubs instead (0/4 each — `fixed` + `goldenTokens`).
    id: 'manasaber',
    name: 'Void Panther',
    tribe: 'beast',
    tier: 1,
    attack: 4,
    health: 1,
    keywords: [],
    effects: [{ on: 'onDeath', do: 'deathrattleSummon', params: { tokenId: 'sabercub', count: 2, fixed: true, goldenTokens: true } }],
    text: '**Deathrattle:** summon two 0/2 Void Cubs with **Taunt**.',
    goldenText: '**Deathrattle:** summon two 0/4 Void Cubs with **Taunt**.',
  },
  {
    // Combat support: when ANOTHER friendly Beast attacks, pump it +3/+1 before the hit lands (onAttack
    // is emitted pre-damage). A tanky 2/8 enabler for a go-wide Beast board — does NOT buff itself (a
    // support body, not a self-ramp). Golden → +6/+2.
    id: 'raptor',
    name: 'Raptor',
    tribe: 'beast',
    tier: 3,
    attack: 2,
    health: 6,
    keywords: [],
    effects: [{ on: 'onAttack', do: 'onFriendlyAttackBuffTribe', params: { tribe: 'beast', attack: 3, health: 1 } }],
    text: 'When a friendly **Beast** attacks, give it **+3/+1**.',
    goldenText: 'When a friendly **Beast** attacks, give it **+6/+2**.',
  },
  {
    // Battlecry tribe-Discover: peek 3 Beasts (up to your tavern tier), pick one. Golden → Discover twice.
    id: 'seaurchin',
    name: 'Sea Urchin',
    tribe: 'beast',
    tier: 4,
    attack: 3,
    health: 3,
    keywords: [],
    effects: [{ on: 'onPlay', do: 'battlecryDiscoverMinion', params: { tribe: 'beast' } }],
    text: '**Battlecry:** Discover a Beast.',
    goldenText: '**Battlecry:** Discover **2** Beasts.',
  },

  // --- Final beasts (2026-06-24) — combat→run carry-backs (Sporebat, Gryphon) + a dual-surface summon
  //     engine (Mama Bear). ---
  {
    // Economy Taunt: each time it takes damage, bank a free shop reroll — up to 4 hits a combat (the cap
    // keeps a Taunt that soaks a whole board from rolling unlimited refreshes). Golden banks 2 per hit.
    id: 'gryphon',
    name: 'Gryphon',
    tribe: 'beast',
    tier: 3,
    attack: 2,
    health: 5,
    keywords: ['T'],
    effects: [{ on: 'onDamaged', do: 'onDamagedGrantRefresh', params: { count: 1, max: 4 } }],
    text: '**Taunt.** Each time this takes damage, gain a **free refresh**, up to **4 hits** a combat.',
    goldenText: '**Taunt.** Each time this takes damage, gain **2 free refreshes**, up to **4 hits** a combat.',
  },
  {
    // Play-payoff that snowballs: each Beast you PLAY in the shop gets buffed, and the buff grows +1/+1 every
    // time. RECRUIT-ONLY (owner ruling 2026-07-08) — it does NOT fire on combat summons (no combat factory).
    // Pairs with a go-wide Beast shop turn. Golden doubles (+2/+2, improve +2/+2).
    id: 'mamabear',
    name: 'Den Mother',
    tribe: 'beast',
    tier: 5,
    attack: 5,
    health: 5,
    keywords: [],
    effects: [{ on: 'onSummon', do: 'summonBuffTribeImprove', params: { tribe: 'beast', attack: 2, health: 2 } }],
    text: 'When you play a **Beast**, give it **+2/+2**. Improve this by **+2/+2**.',
    goldenText: 'When you play a **Beast**, give it **+4/+4**. Improve this by **+4/+4**.',
  },
  {
    // Rally payoff for a Den Mother board: each of its own attacks permanently improves every friendly Den
    // A vanilla Cleave beast (owner call 2026-07-08) — its attack splashes the target's neighbours.
    id: 'babycub',
    name: 'Baby Cub',
    tribe: 'beast',
    tier: 4,
    attack: 4,
    health: 5,
    keywords: ['C'],
    effects: [],
    text: 'Cleave',
  },

  // --- 2026-07-06 content batch ---
  {
    // Choose One battlecry: pick a branch, THEN pick a friendly Beast to receive it — the Choose One defers to
    // targeting (reducer sets `pendingTarget` after the option). `target: 'friendly'` + `targetTribe: 'beast'` drive
    // the pick; each branch's factories land on the chosen minion. A tempo enabler for a go-wide Beast board.
    // Owner card notes 2026-11-29 (every set): Rise and +2/+1 (was +1/+1), and the Flurry and +3 Attack branch became
    // "Echo: summon a T-Rex Baby with Taunt" (`battlecryGrantSummonEcho`: a grafted Echo, permanent from the Shop).
    // Gilded: +4/+2, or the Echo summons a Gilded T-Rex Baby (T-Rex's own Gilded line).
    // Owner 2026-12-11 (every set): the second branch is BACK to "Flurry and +3 Attack" (Gilded +6), as it was before
    // 2026-11-29. The Rise branch keeps +2/+1. `battlecryGrantSummonEcho` stays in the engine, with no card using it.
    id: 'beetle',
    name: 'Runic Beetle',
    tribe: 'beast',
    tier: 3,
    attack: 3,
    health: 1,
    keywords: [],
    target: 'friendly',
    targetTribe: 'beast',
    effects: [],
    chooseOne: [
      { text: 'Give a friendly Beast **Rise** and **+2/+1**.', goldenText: 'Give a friendly Beast **Rise** and **+4/+2**.',
        effects: [
          { on: 'onPlay', do: 'battlecryGrantKeyword', params: { keywords: ['R'] } },
          { on: 'onPlay', do: 'battlecryBuffTarget', params: { attack: 2, health: 1 } },
        ] },
      { text: 'Give a friendly Beast **Flurry** and **+3 Attack**.', goldenText: 'Give a friendly Beast **Flurry** and **+6 Attack**.',
        effects: [
          { on: 'onPlay', do: 'battlecryGrantKeyword', params: { keywords: ['W'] } },
          { on: 'onPlay', do: 'battlecryBuffTarget', params: { attack: 3, health: 0 } },
        ] },
    ],
    text: '**Choose One:** give a friendly Beast **Rise** and **+2/+1**, or **Flurry** and **+3 Attack**.',
    goldenText: '**Choose One:** give a friendly Beast **Rise** and **+4/+2**, or **Flurry** and **+6 Attack**.',
  },
  {
    // Dual-type Beast/Mech finisher. Avenge shields it and sends it in for a bonus swing. The Rally Beast
    // aura was cut in the 2026-07-21 balance pass — it's now a pure Avenge payoff. Golden strikes twice, each
    // strike preceded by a fresh Ward.
    id: 'solaris',
    name: 'Solaris Fang',
    tribe: 'beast',
    tribe2: 'mech',
    tier: 5,
    attack: 5,
    health: 5,
    keywords: [],
    effects: [{ on: 'avenge', do: 'avengeShieldAttack', params: { count: 5 } }],
    text: '**Avenge (5):** gain **Ward** and attack immediately.',
    goldenText: '**Avenge (5):** gain **Ward** and attack **twice** immediately.',
  },
  {
    // Start of Combat: mirror itself — summon a copy of its current body (stats + granted keywords). Golden
    // summons two. Combat summons don't re-fire Start of Combat, so it never chains. A T6 board-doubler.
    id: 'mirrorrhino',
    name: 'Mirrorhide Rhino',
    tribe: 'beast',
    tier: 6,
    attack: 6,
    health: 6,
    keywords: [],
    effects: [{ on: 'startOfCombat', do: 'scSummonCopy' }],
    text: '**Start of Combat:** Summon a copy of this minion.',
    goldenText: '**Start of Combat:** Summon **two** copies of this minion.',
  },
  {
    // Every Beast summoned WHILE Pack Leader is on the board accrues +3/+3 (+6/+6 golden) into a permanent,
    // per-instance tally (`countTribeSummon` → summonBonus); Start of Combat spends the whole tally as a
    // Beast-wide buff (`scTribeBuffImproving` with step 0 so the SoC half only reads, never self-improves,
    // ×golden). The tally starts at 0 when acquired and only counts summons it witnesses — never retroactive
    // — and rides the per-uid summonBonus carry-back across turns (and into enemy snapshots). Live grant via
    // packLeaderText.
    id: 'packleader',
    name: 'Pack Leader',
    tribe: 'beast',
    tier: 6,
    attack: 2,
    health: 4,
    keywords: [],
    effects: [
      { on: 'onSummon', do: 'countTribeSummon', params: { tribe: 'beast', step: 3 } },
      { on: 'startOfCombat', do: 'scTribeBuffImproving', params: { tribe: 'beast', attack: 0, step: 0 } },
    ],
    text: '**Start of Combat:** Give your **Beasts** **+3/+3** for each **Beast** played **in the Recruit phase** while Pack Leader is on the board.',
    goldenText: '**Start of Combat:** Give your **Beasts** **+6/+6** for each **Beast** played **in the Recruit phase** while Pack Leader is on the board.',
  },
  {
    // Battlecry: give a RANDOM friendly minion +3/+3, once per Beast you own — a spread go-wide payoff that
    // snowballs, since each Squirl Scout played permanently raises the +3/+3 grant (`squirlScoutBuff`). Golden
    // doubles the grant + the per-play improvement. Live grant via cardText's squirlScoutText.
    id: 'squirlscout',
    name: 'Squirl Scout',
    tribe: 'beast',
    tier: 3,
    attack: 3,
    health: 3,
    keywords: [],
    effects: [{ on: 'onPlay', do: 'battlecryScoutSpread', params: { step: 1 } }],
    text: '**Battlecry:** Give a friendly minion **+1/+1**. Repeat for every Beast you own. Every Squirl Scout played improves this by **+1/+1**.',
    goldenText: '**Battlecry:** Give a friendly minion **+2/+2**. Repeat for every Beast you own. Every Squirl Scout played improves this by **+2/+2**.',
  },
  {
    // Rally splash: on its OWN attack, Philippe also deals its Attack to a RANDOM enemy (golden: +2 more) — a
    // random-target "cleave." Pure splash: that enemy never hits back, so Philippe only takes retaliation from
    // the minion it actually attacked (like a cleave neighbour). Beast/Undead dual-type, T5.
    id: 'philippe',
    name: 'Philippe',
    tribe: 'beast',
    tribe2: 'undead',
    tier: 5,
    attack: 4,
    health: 7,
    keywords: ['RL'],
    effects: [{ on: 'onAttack', do: 'rallyDamageRandomEnemy', params: { goldenBonus: 2 } }],
    text: '**Rally:** also deal its **Attack** to a random enemy (takes no damage back).',
    goldenText: '**Rally:** also deal its **Attack + 2** to a random enemy (takes no damage back).',
  },
  {
    // RUNESNOUT ARCHIVIST (owner batch 4, 2026-08-07) — Sporebat's stored-spell Echo widened to a JOURNAL: one
    // entry per turn (the turn's first Shop spell), all of them cast on death. The journal is run-level and
    // only records while an Archivist is on the board. Reached through Rune of Wild Memory.
    id: 'runesnout_archivist',
    name: 'Runesnout Archivist',
    tribe: 'beast',
    tier: 6,
    attack: 6,
    health: 9,
    keywords: [],
    token: true,
    effects: [{ on: 'onDeath', do: 'echoCastRememberedSpells' }],
    text: 'Remember the first **Shop spell** you cast each turn. **Echo:** cast every remembered spell on random friendly **Beasts**.',
    goldenText: 'Remember the first **Shop spell** you cast each turn. **Echo:** cast every remembered spell on random friendly **Beasts** **twice**.',
  },
  {
    // MOSSMEMORY COLOSSUS (owner batch 4, 2026-08-07) — a late-fight rebuild. The three Beasts that died
    // EARLIEST come back, as their printed bodies (the Rise precedent), so it rewards a wide Beast board that
    // has already been ground down rather than a single fat survivor. Reached through Rune of the Ancient Den.
    id: 'mossmemory_colossus',
    name: 'Moss Colossus', // was 'Mossmemory Colossus' (owner 2026-10-09: names fit on one line); id unchanged
    tribe: 'beast',
    tier: 6,
    attack: 5,
    health: 10,
    keywords: [],
    token: true,
    effects: [{ on: 'onDeath', do: 'echoResummonDeadBeasts', params: { count: 3 } }],
    text: '**Echo:** resummon the first **3** other **Beasts** that died this combat.',
    goldenText: '**Echo:** resummon the first **6** other **Beasts** that died this combat.',
  },
];
