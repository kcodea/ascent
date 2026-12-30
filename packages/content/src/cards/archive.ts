import type { CardDef } from '@game/core';

/**
 * THE MINION ARCHIVE (owner 2026-08-04) — cards REMOVED from play but not from code. An archived card
 * belongs to NO set: it can never be drawn, offered, Discovered, granted or conjured (every generation path
 * resolves through a set pool, and this list is in none). It stays in `CARD_INDEX` so anything that already
 * holds one keeps working — saved runs, pinned opponent boards, replays, and old leaderboard entries all
 * resolve ids through the global index.
 *
 * To archive a card: MOVE its def here from its set file (verbatim — keep its comments), and check nothing
 * still *generates* it by id (a quest/rune reward naming an archived id would be a dead reward). To restore
 * one, move it back. Set counts in tests change by exactly the cards moved.
 */
export const ARCHIVED_CARDS: CardDef[] = [
  // -- 2026-12-10 owner balance: the Amplified Equipment state is shelved, so the two minions that Amplify are archived. --
  {
    // ARCHIVED 2026-12-10 (owner: "drop the amplified effect for now"). Moved verbatim from set3/neutral.ts.
    // Owner handoff 2026-09-18. Equip minion: the Calibration Wrench (1 Gold) arms the run so the NEXT Equipment
    // activation — any Equipment but the Wrench itself — resolves Amplified (triggers twice), riding the same
    // `amplified` machinery Rune of Amplification / the Grand Workshop feed (`packages/sim/src/equipment.ts`,
    // `calibrationPending`). Gilded: the next TWO activations.
    id: 'n3_calibration',
    name: 'Calibration Master',
    tribe: 'neutral',
    tier: 4, // T5 9/6 until 2026-10-13 (owner Set 3 batch)
    attack: 6,
    health: 4,
    keywords: [],
    effects: [{ on: 'equip', do: 'grantEquipment', params: { equipmentId: 'calibration_wrench' } }],
    text: '**Equip Calibration Wrench (1):** your next **Equipment** activation is **Amplified**.',
    goldenText: '**Equip Calibration Wrench (1):** your next **2 Equipment** activations are **Amplified**.',
  },
  {
    // ARCHIVED 2026-12-10 (owner: "drop the amplified effect for now"). Moved verbatim from set3/neutral.ts.
    // Owner Set 3 batch 2026-10-13. A PASSIVE marker (never dispatched): while this is on your board, EVERY Equipment
    // activation resolves Amplified (triggers twice), read at activation by `equipmentAmplifiedByAura`. Nothing is
    // spent: a banked Amplified stack or a pending Calibration stays for later. Only while on the board (owner).
    // Amplified is ×2 at most, so a gilded copy cannot do more: the gilded card is the same rule on a doubled body.
    id: 'n3_agnus',
    name: 'Amplification Agnus',
    tribe: 'neutral',
    tier: 7,
    attack: 10,
    health: 10,
    keywords: [],
    effects: [{ on: 'passive', do: 'equipmentAmplifyAll' }],
    text: 'All **Equipment** is **Amplified**.',
    goldenText: 'All **Equipment** is **Amplified**.',
  },
  // -- 2026-12-01 owner planner balance plan: Summoning Bulwark archived from Spells (Pre-emptive Assault returned to The Outskirts 2026-12-02). --
  {
    // Owner add 2026-08-19. A pre-combat setup spell: it buys nothing NOW, it arms the next fight. Banked on
    // the run rather than on a body, because the minions it pays out to have not been summoned yet.
    // ARCHIVED 2026-12-01 (owner planner balance plan: "ARCHIVE from Spells"). Moved verbatim from set1/spells.ts; it
    // left every set that sold it (Scrapyard, The Outskirts, Cascades). Its id still resolves for old saves and replays.
    id: 'summoningbulwark',
    name: 'Summoning Bulwark',
    tribe: 'neutral',
    tier: 3,
    attack: 0,
    health: 1,
    keywords: [],
    spell: true,
    cost: 3,
    effects: [{ on: 'cast', do: 'spellTauntNextSummons', params: { count: 2 } }],
    text: 'The first **2 minions** you summon in combat gain **Taunt**.',
  },
  // -- 2026-10-27 owner ask: Falx archived (Set 3 only, so it leaves every set). --
  {
    // ARCHIVED 2026-10-27 (owner Set 3 list: "archive falx"). Moved verbatim from set3/dragons.ts; belongs to no set
    // now (it was Set 3 only). Its Whisper Ripple (`w3_ripple`) still resolves by id,
    // but a random Whisper roll no longer offers it in Set 3 (`rollableWhisperIds` only rolls a Whisper whose Dragon is in the pool).
    // T5 6/5 (owner 2026-10-14). "Whisper: Ripple - Trigger a minion's Shout." Grants the Whisper Ripple exactly as Galas
    // and Tolan grant theirs (on play from hand + every Start of Turn while on the board). Gilded: a gilded Ripple, which
    // triggers the Shout twice (each its own replay).
    id: 'd3_falx',
    name: 'Falx',
    tribe: 'dragon',
    tier: 5,
    attack: 6,
    health: 5,
    keywords: [],
    effects: [{ on: 'startOfTurn', do: 'grantWhisper', params: { cardId: 'w3_ripple' } }],
    text: "**Whisper:** Trigger a friendly minion's **Shout**.",
    goldenText: "**Whisper:** Trigger a friendly minion's **Shout** twice.",
  },
  // -- 2026-10-23 owner ask: Whisp and Gatherer archived (both Set 3 only, so they leave every set). --
  {
    // ARCHIVED 2026-10-23 (owner: "archive these dragons from set 3: * gatherer * whisp"). Moved verbatim from
    // set3/dragons.ts; belongs to no set now (it was Set 3 only).
    // T6 7/6. A Whisper cast on a Dragon is ALSO cast on this (a full cast). Gilded: twice.
    id: 'd4_whisp',
    name: 'Whisp',
    tribe: 'dragon',
    tier: 6,
    attack: 7,
    health: 6,
    keywords: [],
    effects: [{ on: 'passive', do: 'whisperEchoOnDragon', params: { count: 1 } }],
    text: 'When you cast a **Whisper** on a Dragon, also cast it on this.',
    goldenText: 'When you cast a **Whisper** on a Dragon, also cast it on this twice.',
  },
  {
    // ARCHIVED 2026-10-23 (owner: "archive these dragons from set 3: * gatherer * whisp"). Moved verbatim from
    // set3/dragons.ts; belongs to no set now (it was Set 3 only).
    // T4 5/4: "Rally: Get a random Dragon." A random Dragon from the RUN's set pool (tier-capped, every Dragon-counting
    // body: dual tribes and All-types), to hand. Cross-phase (`rallyGrantRandomTribeMinion`, one arena body): a combat
    // swing hands it over mid-fight through `grantRandomMinion`; a Shop-phase Rally (a forced Rally) mints it at once.
    // Gilded: 2 Dragons.
    id: 'd3_gatherer',
    name: 'Gatherer',
    tribe: 'dragon',
    tier: 4,
    attack: 5,
    health: 4,
    keywords: ['RL'],
    effects: [{ on: 'onAttack', do: 'rallyGrantRandomTribeMinion', params: { tribe: 'dragon', count: 1 } }],
    text: '**Rally:** Get a random **Dragon**.',
    goldenText: '**Rally:** Get **2** random **Dragons**.',
  },
  // -- 2026-10-22 owner ask: Shredder and Jumpstart Jules archived (both Set 3 only, so they leave every set). --
  {
    // ARCHIVED 2026-10-22 (owner: "archive shredder and jumpstart jules"). Moved verbatim from set3/neutral.ts; belongs
    // to no set now (it was Set 3 only).
    // Start of Turn (fires as the shop reopens, right after the Equipment charges are rebuilt): one bonus
    // Equipment charge this turn, into the SHARED pool any held Equipment may spend (and spends first). The
    // pool lives in `equipment.bonusActivations`, which the turn rebuild zeroes — a per-turn grant, never
    // banked. Golden: two. Renamed from "Equipment Inspector" on the
    // owner's sheet (2026-09-09: "rename Equipment Inspector -> Equipment Charger").
    id: 'n3_charger',
    name: 'Jumpstart Jules', // 'Equipment Charger' until 2026-09-14 (owner rename handoff; id + art unchanged)
    tribe: 'neutral',
    tier: 4,
    attack: 6,
    health: 7,
    keywords: [],
    effects: [{ on: 'startOfTurn', do: 'startOfTurnEquipmentCharge', params: { count: 1 } }],
    text: '**Start of Turn:** gain an **Equipment charge**.',
    goldenText: '**Start of Turn:** gain **2 Equipment charges**.',
  },
  {
    // ARCHIVED 2026-10-22 (owner: "archive shredder and jumpstart jules"). Moved verbatim from set3/neutral.ts; belongs
    // to no set now (it was Set 3 only).
    // Owner handoff 2026-09-18, reworked 2026-10-13 (owner Set 3 batch; was "your left-most and right-most minions
    // +4/+4"). End of Turn: EVERY friendly minion gains +2/+3 for EVERY Equipment the player holds whose charge was
    // NOT spent this turn (`unusedEquipmentCount` — the per-turn `usedThisTurn` mark Rune of Amplification also
    // reads, taken BEFORE `expireEquipmentTurn` clears it). `scope: 'all'` widens the shared factory from the two
    // ends to the whole board. Permanent shop buff; golden +4/+6 per Equipment. The live text prints the current
    // total (`shredderText`) on every surface.
    id: 'n3_shredder',
    name: 'Shredder',
    tribe: 'neutral',
    tier: 4,
    attack: 8,
    health: 4,
    keywords: [],
    effects: [{ on: 'endOfTurn', do: 'endOfTurnBuffEndsPerUnusedEquipment', params: { attack: 2, health: 3, scope: 'all' } }],
    text: '**End of Turn:** give your minions **+2/+3** for every **Equipment** unused this turn.',
    goldenText: '**End of Turn:** give your minions **+4/+6** for every **Equipment** unused this turn.',
  },
  // -- 2026-10-15 owner Set 3 Dragon batch 2: Gravestar Seer archived (a Set 4 Celestial). --
  {
    // ARCHIVED 2026-10-15 (owner Set 3 Dragon batch 2: "archive Gravestar Seer"). Moved verbatim from set4/celestials.ts;
    // belongs to no set now.
    // T3 Celestial-Undead: "a spell" is ANY spell (owner 2026-09-10, Stellar Chorus: "count rubies and tower
    // shields aka any spell") — `includeRubies` opts the watcher into Ruby casts; Gifts already route through
    // `castSpell`. A permanent +4 Attack on the run card (`spellCastBuffSelf`, the dormant primitive, now used).
    id: 'ce3_seer',
    name: 'Gravestar Seer',
    tribe: 'celestial',
    tribe2: 'undead',
    tier: 3,
    attack: 0,
    health: 8,
    keywords: [],
    effects: [{ on: 'spellCast', do: 'spellCastBuffSelf', params: { attack: 4, health: 0, includeRubies: true } }],
    text: 'Whenever you cast a spell, this gains **+4 Attack** permanently.',
    goldenText: 'Whenever you cast a spell, this gains **+8 Attack** permanently.',
  },
  // -- 2026-10-13 owner Set 3 batch: Dreaming Deep, Cosmo Express, Constellation Prime and Yeti archived (Delver and Shardluck were too, until the 2026-10-22 owner Kobold pool call restored them to Set 3)
  //    (set-3-own cards). The set-2 / set-1 carry-overs on the same list left SET 3 only (`sets.ts`); set 2 keeps them. --
  {
    // ARCHIVED 2026-10-13 (owner Set 3 batch: "archive"). Moved verbatim from set3/spirits.ts; belongs to no set now.
    // Echo: summon a COPY of the highest-Health minion in your hand and give it Ward.
    id: 'sp3_dreamingdeep',
    name: 'Dreaming Deep',
    tribe: 'spirit',
    tier: 7,
    attack: 8,
    health: 14,
    keywords: [],
    effects: [{ on: 'onDeath', do: 'deathrattleSummonHighestHealthFromHand', params: { ward: true } }],
    text: '**Echo:** summon the highest-Health minion from your hand and give it **Ward**.',
    goldenText: '**Echo:** summon the **2** highest-Health minions from your hand and give them **Ward**.',
  },
  {
    // ARCHIVED 2026-10-13 (owner Set 3 batch: "archive"). Moved verbatim from set3/celestials.ts; belongs to no set now.
    // T1: an Echo that pays a spell. Dies in the shop (Consume, a sell with a Sacrifice) or in combat — the Echo
    // grants through the same channel either way (`deathrattleGrantRandomSpell`, Sporebat's factory).
    id: 'ce3_courier',
    name: 'Cosmo Express', // 'Horizon Courier' until 2026-09-14 (owner rename handoff; id + art unchanged)
    tribe: 'celestial',
    tier: 1,
    attack: 2,
    health: 1,
    keywords: [],
    effects: [{ on: 'onDeath', do: 'deathrattleGrantRandomSpell', params: { count: 1 } }],
    text: '**Echo:** get a random Shop spell.',
    goldenText: '**Echo:** get **2** random Shop spells.',
  },
  {
    // ARCHIVED 2026-10-13 (owner Set 3 batch: "archive"). Moved verbatim from set3/celestials.ts; belongs to no set now.
    // T7: the passive is read by Star Crash's own factory (`primeExtraPrimaryLands`, the Yazzus id-read shape):
    // every Star Crash's PRIMARY +5/+7 lands one extra time on the chosen Celestial; the secondary random-friendly
    // half still fires once per cast (owner 2026-09-12). Stacks with Comet / Nimbus per cast: every multiplied
    // cast re-lands the primary too. Gilded: the primary lands 2 extra times, and the Shout mints 4.
    id: 'ce3_constellationprime',
    name: 'Constellation Prime',
    tribe: 'celestial',
    tier: 7,
    attack: 9,
    health: 9,
    keywords: [],
    effects: [{ on: 'onPlay', do: 'battlecryGrantSpell', params: { spellId: 'starcrash', count: 2 } }],
    text: '**Star Crashes** you cast from hand cast an additional time. **Shout:** get **2 Star Crashes**.',
    goldenText: '**Star Crashes** you cast from hand cast **2** additional times. **Shout:** get **4 Star Crashes**.',
  },
  {
    // ARCHIVED 2026-10-13 (owner Set 3 batch: "archive"). Moved verbatim from set3/neutral.ts; belongs to no set now.
    // Owner handoff 2026-09-19. A 0/12 wall: the FIRST time it takes damage each combat, the same amount is dealt
    // to 2 distinct random enemies (one enemy → just that one) through the normal damage path (Ward pops, Immune
    // shrugs, kills resolve with the standing Echo-before-Rise order). The once-per-combat latch lives on the
    // combat instance (`reflectFired`), so a Risen / Reborn Yeti does not re-arm. Nothing scales, nothing gilds:
    // the owner's text carries no gilded rider, so the gilded card is the same rule on the doubled body.
    id: 'n3_yeti',
    name: 'Yeti',
    tribe: 'neutral',
    tier: 6,
    attack: 0,
    health: 12,
    keywords: [],
    effects: [{ on: 'onDamaged', do: 'onDamagedReflectRandomEnemies', params: { count: 2 } }],
    text: 'When this minion takes damage, deal it to **2 random enemies**. (Once per combat)',
    goldenText: 'When this minion takes damage, deal it to **2 random enemies**. (Once per combat)',
  },
  // -- 2026-10-13 owner balance call: Mineral Master archived from EVERY set ("archive mineral master"). --
  {
    // ARCHIVED 2026-10-13 (owner: "archive mineral master"). Moved verbatim from set2/kobolds.ts; belongs to no set now.
    // Owner add 2026-07-28. The Kobold Rally payoff: it doesn't need a Rally of its own — ANY friendly Rally
    // showers the tribe in Rubies, so it turns a single Rally body into a board-wide permanent buff that scales
    // with the run's Ruby strength.
    id: 'k_mineralmaster',
    name: 'Mineral Master',
    tribe: 'kobold',
    tier: 6,
    attack: 7,
    health: 9,
    keywords: [],
    // Owner balance 2026-08-18: now ALL your minions (empty tribe = no filter).
    effects: [{ on: 'onAttack', do: 'onRallyPlayRubiesTribe', params: { rubies: 2 } }],
    text: 'When you trigger a **Rally**, cast **2 Rubies** on your **minions**.',
    goldenText: 'When you trigger a **Rally**, cast **4 Rubies** on your **minions**.',
  },
  // -- 2026-10-11 owner Kobold balance batch ("kobolds are overtuned"): Frenzied Excavator archived; Assembler
  //    (`k_assembler`, set2/kobolds.ts) took its slot. --
  {
    // ARCHIVED 2026-10-11 (owner: "archive frenzied excavator"). Moved verbatim from set2/kobolds.ts; belongs to no set now.
    // Un-archived 2026-08-19 (owner) — back in the pool at its archived spec.
    // A Shout since the owner's rework; the golden text (and the SC keyword badge) had been left behind from
    // the old Start-of-Combat scaler shape, promising a trigger the card no longer has (owner report 2026-07-31).
    id: 'k_frenzied',
    name: 'Frenzied Excavator',
    tribe: 'kobold',
    tier: 4,
    attack: 4,
    health: 3,
    keywords: [],
    effects: [{ on: 'onPlay', do: 'battlecryPlayRubiesAll', params: { rubies: 1 } }],
    text: '**Shout:** cast a Ruby on all of your minions.',
    goldenText: '**Shout:** cast **2 Rubies** on all of your minions.',
  },
  // -- 2026-10-10 owner SPELL batch: Turnabout and Ruby Excavation archived from EVERY set. --
  {
    // ARCHIVED 2026-10-10 (owner spell batch: archived everywhere, all sets). Moved verbatim from set1/spells.ts; belongs to no set now.
    // Swap the target's Attack and Health (spellSwapStats). No spell-power scaling — it moves existing stats,
    // it doesn't grant them. `any` → warband minion or tavern offer.
    id: 'turnabout',
    name: 'Turnabout',
    tribe: 'neutral',
    tier: 3,
    attack: 0,
    health: 1,
    keywords: [],
    spell: true,
    cost: 2,
    target: 'any',
    effects: [{ on: 'cast', do: 'spellSwapStats' }],
    text: "Swap a minion's **Attack and Health**.",
  },
  {
    // ARCHIVED 2026-10-10 (owner spell batch: archived everywhere, all sets). Moved verbatim from set2/spells.ts; belongs to no set now.
    // SET 2 ONLY (owner correction 2026-07-31): Rubies are a set-2 currency.
    id: 'rubyexcavation',
    name: 'Ruby Excavation',
    tribe: 'neutral',
    tier: 6,
    attack: 0,
    health: 1,
    keywords: [],
    spell: true,
    cost: 3,
    effects: [{ on: 'cast', do: 'spellPlayRubiesAll', params: { rubies: 2 } }],
    text: 'Cast **2 Rubies** on all of your minions.',
  },
  // -- 2026-10-10 owner balance batch: three minions (Hellrider, Chicken Brawl, Arnold) and five Shop spells (Rival's
  //    Reflection, Common Ground, Might of Aeon, Ironclad Requisition, Dissipate) archived from EVERY set. Might of Aeon is
  //    still CAST by Rune of Might by owner ruling; it resolves by id through CARD_INDEX. --
  {
    // ARCHIVED 2026-10-10 (owner balance batch: archived everywhere, all sets). Moved verbatim from set2/demons.ts; belongs to no set now.
    id: 'dm_maw',
    name: 'Hellrider',
    tribe: 'demon',
    tier: 6,
    attack: 6,
    health: 6,
    keywords: ['DS'],
    // Owner rework 2026-08-14: Hellrider no longer EATS — it COPIES the right-most offer's stats and leaves it
    // buyable (Bob Blart's old shape, now on a refresh meter). The two Demons traded jobs deliberately: the
    // cheap one eats the row, the Tier-6 one farms it without shrinking your options.
    // Owner balance 2026-09-23: every 4 refreshes → every 3 (same payoff).
    effects: [{ on: 'shopRefreshed', do: 'onShopRefreshGainRightmostShopStats', params: { every: 3, times: 1 } }],
    text: "**Ward.** Every **3 refreshes**, gain the **right-most** Shop minion's stats.",
    goldenText: "**Ward.** Every **3 refreshes**, gain the **right-most** Shop minion's stats **twice**.",
  },
  {
    // ARCHIVED 2026-10-10 (owner balance batch: archived everywhere, all sets). Moved verbatim from set2/dwarves.ts; belongs to no set now.
    // Owner add 2026-08-04. An aggressive Echo body for the tribe's early game: it dies forward — the
    // soldier's immediate swing is the payoff (the Whelp/`attackOnSummon` mechanism).
    id: 'dw_chickenbrawl',
    name: 'Chicken Brawl',
    tribe: 'dwarf',
    tier: 2,
    attack: 4, // owner balance 2026-09-23: 3/1 → 4/2
    health: 2,
    keywords: [],
    effects: [{ on: 'onDeath', do: 'deathrattleSummon', params: { tokenId: 'dw_soldier', count: 1, fixed: true, goldenTokens: true } }],
    text: '**Echo:** summon a **Charging Soldier** that attacks immediately.',
    goldenText: '**Echo:** summon a **Golden Charging Soldier** that attacks immediately.',
  },
  {
    // ARCHIVED 2026-10-10 (owner balance batch: archived everywhere, all sets). Moved verbatim from set2/dwarves.ts; belongs to no set now.
    // Owner add 2026-08-19. A Dwarf capstone that grows ITSELF rather than the board: Beefy hits the target and
    // both neighbours, so a centre Arnold pays three ways off one cast. Distinct from `endOfTurnCastSpellEscalating`
    // (which climbs and picks the biggest OTHER friend) — this one is a flat once-per-turn cast, aimed at self.
    id: 'dw_arnold',
    name: 'Arnold',
    tribe: 'dwarf',
    tier: 6,
    attack: 9,
    health: 10,
    keywords: [],
    effects: [{ on: 'endOfTurn', do: 'endOfTurnCastSpellOnSelf', params: { spellId: 'sp_beefy' } }],
    text: '**End of Turn:** cast **Beefy** on this.',
    goldenText: '**End of Turn:** cast **Beefy** on this **twice**.',
  },
  {
    // ARCHIVED 2026-10-10 (owner balance batch: archived everywhere, all sets). Moved verbatim from set1/spells.ts; belongs to no set now.
    // Discover a plain copy of a minion from your LAST opponent's warband.
    id: 'rivalsreflection',
    name: "Rival's Reflection",
    tribe: 'neutral',
    tier: 5,
    attack: 0,
    health: 1,
    keywords: [],
    spell: true,
    cost: 1,
    effects: [{ on: 'cast', do: 'spellDiscoverFromLastOpponent' }],
    text: "**Discover** a plain copy of a minion from your **last opponent's** warband.",
  },
  {
    // ARCHIVED 2026-10-10 (owner balance batch: archived everywhere, all sets). Moved verbatim from set1/spells.ts; belongs to no set now.
    // Choose two friendly minions (drag picks the first, the aim picker the second); set both to the rounded
    // average of their combined Attack and Health. No spell-power scaling.
    id: 'commonground',
    name: 'Common Ground',
    tribe: 'neutral',
    tier: 3,
    attack: 0,
    health: 1,
    keywords: [],
    spell: true,
    cost: 2,
    target: 'friendly',
    effects: [{ on: 'cast', do: 'spellAverageStats' }],
    text: 'Choose two friendly minions. **Average** their Attack and Health between them.',
  },
  {
    // ARCHIVED 2026-10-10 (owner balance batch: archived everywhere, all sets). Moved verbatim from set1/spells.ts; belongs to no set now.
    // Owner add 2026-08-19. A plain spread buff — the Ale shape (`spellBuffRandomFriendlies`) at a higher
    // magnitude and its own tier. An ordinary Shop spell: drawn, bought and cast like any other, and ALSO what
    // Rune of Might casts off every spell you play.
    id: 'mightofaeon',
    name: 'Might of Aeon',
    tribe: 'neutral',
    tier: 3,
    attack: 0,
    health: 1,
    keywords: [],
    spell: true,
    cost: 2,
    effects: [{ on: 'cast', do: 'spellBuffRandomFriendlies', params: { count: 3, attack: 2, health: 3 } }],
    text: 'Give **3 random** friendly minions **+2/+3**.',
  },
  {
    // ARCHIVED 2026-10-10 (owner balance batch: archived everywhere, all sets). Moved verbatim from set2/spells.ts; belongs to no set now.
    id: 'ironcladreq',
    name: 'Ironclad Requisition',
    tribe: 'neutral',
    tier: 6,
    attack: 0,
    health: 1,
    keywords: [],
    spell: true,
    cost: 7,
    effects: [{ on: 'cast', do: 'spellStealShop', params: { perTribe: 'dwarf' } }],
    text: 'Steal a random card from the Shop for each **Dwarf** you control.',
  },
  {
    // ARCHIVED 2026-10-10 (owner balance batch: archived everywhere, all sets). Moved verbatim from set2/spells.ts; belongs to no set now.
    // Owner add 2026-09-18. Sell a friendly minion — the FULL sale (Gold, every on-sell trigger, the sell runes) — and
    // its current stats (buffs included) land on the RIGHT-MOST minion in the Shop. Set-agnostic: also opted into set 3
    // by id (`SET3_SHARED_SPELL_IDS`). No minion in the Shop → the cast is refused (`spellFizzle.ts`). `singleCast`: a
    // Yazzus second cast would find the target already sold, so it never multiplies (the Fodder Treatment ruling).
    id: 'sp_dissipate',
    name: 'Dissipate',
    tribe: 'neutral',
    tier: 5,
    attack: 0,
    health: 1,
    keywords: [],
    spell: true,
    singleCast: true,
    cost: 4,
    target: 'friendly',
    effects: [{ on: 'cast', do: 'spellSellToShopRightmost' }],
    text: '**Sell** a minion and give its stats to the right-most minion in the Shop.',
  },
  // ── 2026-10-07 owner balance batch: thirteen Shop spells archived from EVERY set. A held copy still casts, and the
  //    banked next-combat machinery (#1969) stays for replays and remaining sources. Two are still GRANTED by live
  //    minions by owner ruling — Beefy (Arnold) and Deep Delve Writ (Dwarven Sharpshooter) — they resolve by id. ──
  {
    // ARCHIVED 2026-10-07 (owner balance batch: "archive everywhere", all sets). Moved verbatim from set1/spells.ts; belongs to no set now.
    // Discover a minion from your CURRENT tavern tier, locked in hand until next turn (Hourglass Reserve).
    id: 'hourglassreserve',
    name: 'Hourglass Reserve',
    tribe: 'neutral',
    tier: 2,
    attack: 0,
    health: 1,
    keywords: [],
    spell: true,
    cost: 2,
    effects: [],
    discoverOnPlay: { exactCurrentTier: true, lockUntilNextTurn: true },
    text: '**Discover** a minion from your tier. You **cannot play it until next turn**.',
  },
  {
    // ARCHIVED 2026-10-07 (owner balance batch: "archive everywhere", all sets). Moved verbatim from set1/spells.ts; belongs to no set now.
    // Bank a one-shot Start-of-Combat buff: your minions enter the NEXT combat at +2/+1 (+ spell power on
    // both stats), spent after that fight (win or lose). Applied to the combat board in `faceOmen`.
    id: 'fleetingvigor',
    name: 'Fleeting Vigor',
    tribe: 'neutral',
    tier: 3,
    attack: 0,
    health: 1,
    keywords: [],
    spell: true,
    cost: 1,
    effects: [{ on: 'cast', do: 'spellPendingSCBuff', params: { attack: 2, health: 1 } }],
    text: '**Start of combat:** give your minions **+2/+1** (next combat only).',
  },
  {
    // ARCHIVED 2026-10-07 (owner balance batch: "archive everywhere", all sets). Moved verbatim from set2/spells.ts; belongs to no set now. OWNER RULING 2026-10-07: Dwarven Sharpshooter still grants it (resolved through CARD_INDEX); it just never appears in the Shop or a Discover.
    // "Steal" = take the offer into hand for free, exactly as a buy would shape it (offer buffs fold in).
    id: 'deepdelvewrit',
    name: 'Deep Delve Writ',
    tribe: 'neutral',
    tier: 3,
    attack: 0,
    health: 1,
    keywords: [],
    spell: true,
    cost: 2,
    effects: [{ on: 'cast', do: 'spellStealShop', params: { tribe: 'dwarf', count: 1 } }],
    text: 'Steal a random **Dwarf** from the Shop.',
  },
  {
    // ARCHIVED 2026-10-07 (owner balance batch: "archive everywhere", all sets). Moved verbatim from set1/spells.ts; belongs to no set now.
    // Cast on a SHOP offer: it survives rerolls (kept) and costs 1 less. `target: 'any'` for the drag, but it
    // fizzles on a board minion (the reducer guards it) since only an offer can be kept.
    id: 'layaway',
    name: 'Layaway',
    tribe: 'neutral',
    tier: 3,
    attack: 0,
    health: 1,
    keywords: [],
    spell: true,
    cost: 2,
    target: 'any',
    effects: [{ on: 'cast', do: 'spellLayaway', params: { reduce: 1 } }],
    text: 'Choose a minion in the Shop. **Keep it** through refreshes and reduce its cost by **1**.',
  },
  {
    // ARCHIVED 2026-10-07 (owner balance batch: "archive everywhere", all sets). Moved verbatim from set2/spells.ts; belongs to no set now.
    // Owner add 2026-08-15. Front-loads a summon build: the first three bodies arrive already big.
    id: 'sp_solidground',
    name: 'Solid Ground',
    tribe: 'neutral', tier: 3, attack: 0, health: 1, keywords: [], spell: true, cost: 4,
    effects: [{ on: 'cast', do: 'spellSolidGround', params: { count: 3, attack: 4, health: 4 } }],
    text: 'The first **3** minions you summon next combat gain **+4/+4**.',
  },
  {
    // ARCHIVED 2026-10-07 (owner balance batch: "archive everywhere", all sets). Moved verbatim from set2/spells.ts; belongs to no set now.
    // Open the Gates — cast: bank 3 Imps to enter the next combat on your board (as many as fit the 7-slot cap).
    // Reuses the Set-1 `impscrap` Imp token (owner ruling). Untargeted.
    id: 'openthegates',
    name: 'Open the Gates',
    tribe: 'neutral',
    tier: 4,
    attack: 0,
    health: 1,
    keywords: [],
    spell: true,
    cost: 3,
    effects: [{ on: 'cast', do: 'spellSummonImpsNextCombat', params: { count: 3 } }],
    text: '**Start of combat:** summon an **Imp**, three times (as room allows).',
  },
  {
    // ARCHIVED 2026-10-07 (owner balance batch: "archive everywhere", all sets). Moved verbatim from set2/spells.ts; belongs to no set now.
    // Owner add 2026-08-15. Marks a friendly Shout minion: its Shout fires again as it dies next combat.
    id: 'sp_partingcry',
    name: 'Parting Cry',
    tribe: 'neutral', tier: 4, attack: 0, health: 1, keywords: [], spell: true, cost: 3,
    target: 'friendly',
    effects: [{ on: 'cast', do: 'spellMarkPartingCry', params: {} }],
    text: 'Choose a friendly **Shout** minion. When it dies next combat, trigger its **Shout**.',
  },
  {
    // ARCHIVED 2026-10-07 (owner balance batch: "archive everywhere", all sets). Moved verbatim from set2/spells.ts; belongs to no set now.
    // Owner add 2026-08-15 (reworked same day): it simply DESTROYS the chosen minion at Start of Combat. The
    // Echo is the obvious payoff, but because it is a real death everything else that keys off one fires too
    // (Avenge, friend-death watchers, the Deathrattle tally).
    id: 'sp_closedcasket',
    name: 'Closed Casket',
    tribe: 'neutral', tier: 5, attack: 0, health: 1, keywords: [], spell: true, cost: 2,
    target: 'friendly',
    effects: [{ on: 'cast', do: 'spellMarkClosedCasket', params: {} }],
    text: 'Choose a minion. **Start of Combat:** destroy it.',
  },
  {
    // ARCHIVED 2026-10-07 (owner balance batch: "archive everywhere", all sets). Moved verbatim from set2/spells.ts; belongs to no set now.
    // Owner add 2026-08-15. Answers a summon build — but it is spent on whatever lands FIRST, token included.
    id: 'sp_containmentrune',
    name: 'Containment Rune',
    tribe: 'neutral', tier: 5, attack: 0, health: 1, keywords: [], spell: true, cost: 3,
    effects: [{ on: 'cast', do: 'spellContainFirstEnemySummon', params: {} }],
    text: 'Set the first enemy minion summoned next combat to **1/1**.',
  },
  {
    // ARCHIVED 2026-10-07 (owner balance batch: "archive everywhere", all sets). Moved verbatim from set1/spells.ts; belongs to no set now.
    // Reveal 3 random minions from your next opponent's warband, shown on the opponent frame until the fight.
    id: 'farseersreport',
    name: "Farseer's Report",
    tribe: 'neutral',
    tier: 5,
    attack: 0,
    health: 1,
    keywords: [],
    spell: true,
    cost: 3,
    effects: [{ on: 'cast', do: 'spellScoutNextOpponent', params: { count: 3 } }],
    text: "**Scout** 3 random minions from your next opponent's warband.",
  },
  {
    // ARCHIVED 2026-10-07 (owner balance batch: "archive everywhere", all sets). Moved verbatim from set1/spells.ts; belongs to no set now.
    // At the start of next combat, the enemy's right-most minion gains Taunt (funnels your attacks into it).
    id: 'markedtarget',
    name: 'Marked Target',
    tribe: 'neutral',
    tier: 5,
    attack: 0,
    health: 1,
    keywords: [],
    spell: true,
    cost: 3,
    effects: [{ on: 'cast', do: 'spellMarkEnemyTaunt' }],
    text: "At the start of next combat, give the enemy's **right-most** minion **Taunt**.",
  },
  {
    // ARCHIVED 2026-10-07 (owner balance batch: "archive everywhere", all sets). Moved verbatim from set2/spells.ts; belongs to no set now. OWNER RULING 2026-10-07: Arnold still casts it at End of Turn (resolved through CARD_INDEX); it just never appears in the Shop or a Discover.
    // Owner add 2026-08-15. Rewards a tight board: the chosen minion AND both neighbours, so a centre pick
    // pays three times and an edge pick only twice.
    id: 'sp_beefy',
    name: 'Beefy',
    tribe: 'neutral',
    tier: 6,
    attack: 0,
    health: 1,
    keywords: [],
    spell: true,
    cost: 4,
    target: 'friendly',
    effects: [{ on: 'cast', do: 'spellBuffTargetAndNeighbours', params: { attack: 8, health: 8 } }],
    text: 'Give a minion and its neighbours **+8/+8**.',
  },
  {
    // ARCHIVED 2026-10-07 (owner balance batch: "archive everywhere", all sets). Moved verbatim from set2/spells.ts; belongs to no set now.
    // Owner add 2026-08-15. Buys a swing out of turn order — queued through the same lane an attack-on-summon
    // uses, so the running order itself is never rewritten.
    id: 'sp_stoleninitiative',
    name: 'Stolen Initiative',
    tribe: 'neutral', tier: 5, attack: 0, health: 1, keywords: [], spell: true, cost: 3,
    effects: [{ on: 'cast', do: 'spellStolenInitiative', params: {} }],
    text: "Your **right-most** minion attacks immediately after the enemy's first attack.",
  },
  {
    // ARCHIVED 2026-09-24 (owner beast/dragon batch). Moved verbatim from set2/beasts.ts; belongs to no set now.
    // Turns spell purchases into bodies: a bought Shop spell is taught to a Mage-Pup, and at End of Turn that
    // Pup joins your hand — a 2/2 Beast whose Shout casts the spell it learned (owner ruling 2026-07-24). So
    // the spell is effectively duplicated onto a body you can also buff. Golden teaches twice each turn.
    id: 'b2_moonhowl',
    name: 'Moonhowl Mentor',
    tribe: 'beast',
    tier: 6, // T6 -> T5 (2026-08-07 batch) -> back to T6 (owner, same day)
    attack: 4,
    health: 9,
    keywords: [],
    // Fires the moment the spell is BOUGHT (owner 2026-07-24) — the Pup lands in hand right away, so you can
    // play it the same turn. It used to queue and mint at End of Turn, which put the payoff a turn away.
    effects: [{ on: 'spellBought', do: 'grantMagePupTaught' }],
    text: 'Once per turn, when you buy a Shop spell, get a **Mage-Pup** that has learned it.',
    goldenText: 'Twice per turn, when you buy a Shop spell, get a **Mage-Pup** that has learned it.',
  },
  {
    // ARCHIVED 2026-09-24 (owner beast/dragon batch). Moved verbatim from set2/beasts.ts; belongs to no set now.
    // Owner add 2026-07-28; owner rework 2026-09-23: "End of Turn: trigger your Shout minions." A Shout ENGINE
    // that pays in the shop rather than in combat: every friendly Shout minion on the board re-fires at End of
    // Turn, wherever it stands (was: the two neighbours only). Each re-fire rides `replayBattlecry`, so it is a
    // real Shout for quests, Spell Drummer and every `battlecryTriggered` watcher (Embermouth Whelp counts each).
    // Gilded fires the whole thing twice (not "twice as big"), so a golden Moira really does double the bodies.
    id: 'b2_moira',
    name: 'Moira',
    tribe: 'beast',
    tier: 6,
    attack: 6,
    health: 8,
    keywords: [],
    effects: [{ on: 'endOfTurn', do: 'endOfTurnTriggerShouts', params: {} }],
    text: '**End of Turn:** trigger your **Shout** minions.',
    goldenText: '**End of Turn:** trigger your **Shout** minions **twice**.',
  },
  {
    // ARCHIVED 2026-09-24 (owner beast/dragon batch). Moved verbatim from set2/beasts.ts; belongs to no set now.
    // Owner add 2026-08-12. Avenge (4): summon an Armadiyo (`avengeSummon`; a gilded Dunkey summons a gilded
    // Armadiyo). No keyword pill, matching the other Avenge cards.
    id: 'b2_dunkey',
    name: 'Dunkey',
    tribe: 'beast',
    tier: 4,
    attack: 5, // owner balance 2026-09-23: 4/6 → 5/6
    health: 6,
    keywords: [],
    effects: [{ on: 'avenge', do: 'avengeSummon', params: { count: 4, cardId: 'b2_armadiyo' } }],
    text: '**Avenge (4):** summon an **Armadiyo**.',
    goldenText: '**Avenge (4):** summon a **Gilded Armadiyo**.',
  },
  // ── 2026-10-10 owner balance batch (Dragons): Traveling Skald and Fel Conjurer archived from EVERY set. ──
  {
    // ARCHIVED 2026-10-10 (owner balance batch). Moved verbatim from set2/dragons.ts; belongs to no set now. NB: the
    // set-2 lesser quest First Blood still GRANTS it (resolved through CARD_INDEX), flagged to the owner in the PR.
    // Seeds BOTH halves of the tribe at once — a body to buff and a spell to recur (owner re-spec 2026-07-24:
    // was a Tier-2 Slaughter, now a Tier-4 Shout that grants a minion AND a spell).
    // Owner balance 2026-09-23: "Stats to 1/3. When another friendly Dragon attacks, give it +3/+2." — the
    // same on-ally-attack primitive, a smaller body and a bigger grant. Gilded doubles the grant.
    id: 'd2_skald',
    name: 'Traveling Skald',
    tribe: 'dragon',
    tier: 2,
    attack: 1,
    health: 3,
    keywords: [],
    effects: [{ on: 'onAttack', do: 'onTribeAttackBuffAttacker', params: { tribe: 'dragon', attack: 3, health: 2 } }],
    text: 'When **another** friendly **Dragon** attacks, give it **+3/+2**.',
    goldenText: 'When **another** friendly **Dragon** attacks, give it **+6/+4**.',
  },
  {
    // ARCHIVED 2026-10-10 (owner balance batch). Moved verbatim from set2/dragons.ts; belongs to no set now.
    // Owner add 2026-08-19. Dual-type Dragon/Demon: a spell-power engine — every shop turn opens with a Quick
    // Study in hand. Reuses the trigger-agnostic `battlecryGrantSpell` on the `startOfTurn` hook; golden two.
    id: 'd2_felconjurer',
    name: 'Fel Conjurer',
    tribe: 'dragon',
    tribe2: 'demon',
    tier: 5,
    attack: 6,
    health: 6,
    keywords: [],
    effects: [{ on: 'startOfTurn', do: 'battlecryGrantSpell', params: { spellId: 'quickstudy', count: 1 } }],
    text: '**Start of Turn:** get a **Quick Study**.',
    goldenText: '**Start of Turn:** get **2 Quick Studies**.',
  },
  {
    // ARCHIVED 2026-09-24 (owner beast/dragon batch). Moved verbatim from set2/dragons.ts; belongs to no set now.
    // The Shout-tribe capstone on a Rally: every swing re-fires your OTHER Dragons' Shouts through the shared
    // combat re-trigger (so every "after you trigger a Shout" watcher — Karwind, Bane, Embermouth — procs).
    // Golden re-triggers each Shout twice.
    id: 'd2_embercrest',
    name: 'Embercrest',
    tribe: 'dragon',
    tier: 6,
    attack: 8,
    health: 9,
    keywords: ['RL'],
    effects: [{ on: 'onAttack', do: 'rallyTriggerTribeShouts', params: { tribe: 'dragon' } }],
    text: '**Rally:** trigger your **Dragon** Shouts.',
    goldenText: '**Rally:** trigger your **Dragon** Shouts **twice**.',
  },
  {
    // ARCHIVED 2026-09-24 (owner kobold/dwarf batch). Moved verbatim from set3/kobolds.ts — belongs to no set now.
    // `set` (not add) — "the FIRST Choose One card you play each turn", so the charge refreshes to exactly one
    // per turn and is never banked. The turn boundary clears charges first, then this re-grants.
    id: 'k3_forkedcrown',
    name: 'Double Dealer', // 'Dealer' until 2026-09-14 (owner rename handoff; id + art unchanged)
    tribe: 'kobold',
    tier: 4,
    attack: 6,
    health: 6,
    keywords: [],
    // BOTH hooks, and that pairing is the card (owner ruling 2026-08-31). `onPlay` arms her the moment she
    // arrives — a Dealer bought mid-turn used to sit inert until the next turn — and `startOfTurn` re-arms
    // whoever is still on board. The latch is PER INSTANCE, so a second Dealer bought after this turn's
    // first Choose One brings her own fresh one.
    effects: [
      { on: 'onPlay', do: 'armChooseBoth', params: { count: 1 } },
      { on: 'startOfTurn', do: 'armChooseBoth', params: { count: 1 } },
    ],
    text: 'The **first Choose One** card you play each turn gains **both** effects.',
    goldenText: 'The **first 2 Choose One** cards you play each turn gain **both** effects.',
  },
  {
    // ARCHIVED 2026-09-24 (owner kobold/dwarf batch). Moved verbatim from set3/kobolds.ts — belongs to no set now.
    // Both branches raise Ruby STRENGTH (`rubyBonus`) — the run-wide stat every future Ruby carries — split
    // into the Attack half and the Health half. Deepvein Tender (set 2) is the same primitive with the
    // health half only, so this is that card's choice made explicit.
    id: 'k3_forkvein',
    name: 'Gemsmith',
    tribe: 'kobold',
    tier: 2,
    attack: 3,
    health: 4,
    keywords: [],
    effects: [],
    chooseOne: [
      { text: 'Your Rubies gain **+1 Attack**.', goldenText: 'Your Rubies gain **+2 Attack**.',
        effects: [{ on: 'onPlay', do: 'rubyStatGain', params: { attack: 1, health: 0 } }] },
      { text: 'Your Rubies gain **+1 Health**.', goldenText: 'Your Rubies gain **+2 Health**.',
        effects: [{ on: 'onPlay', do: 'rubyStatGain', params: { attack: 0, health: 1 } }] },
    ],
    text: '**Choose One:** give your Rubies **+1 Attack**, or **+1 Health**.',
    goldenText: '**Choose One:** give your Rubies **+2 Attack**, or **+2 Health**.',
  },
  {
    // ARCHIVED 2026-09-16 (owner: "archive Second Calling gift from all sets" — the second-hero-power mechanic is
    // off for now, with Void). Moved verbatim from gifts.ts; `gift: true` kept so a held copy still resolves and casts.
    // Owner clarification 2026-08-26: REPLACES an existing second power rather than being skipped.
    id: 'gift_second_calling',
    name: 'Second Calling',
    tribe: 'neutral',
    tier: 1,
    attack: 0,
    health: 1,
    keywords: [],
    spell: true,
    gift: true,
    singleCast: true,
    cost: 0,
    effects: [{ on: 'cast', do: 'giftSecondCalling', params: {} }],
    text: 'Get a random **second hero power**.',
  },
  {
    // ARCHIVED 2026-08-19 (owner). Moved verbatim from set2/dwarves.ts.
    // Owner add 2026-08-14. The Ale package's cheap payoff: one +2/+2 on a dry turn, one MORE per Ale you brewed,
    // each rep re-rolling its target (owner ruling). Owner balance 2026-08-15: +2/+2 → +3/+3 per Ale.
    id: 'dw_oaf',
    name: 'Drunken Oaf',
    tribe: 'dwarf',
    tier: 4,
    attack: 5,
    health: 5,
    keywords: ['SC'],
    effects: [{ on: 'startOfCombat', do: 'scBuffRandomTribePerAle', params: { tribe: 'dwarf', attack: 3, health: 3 } }],
    text: '**Start of Combat:** give a **Dwarf +3/+3**. Repeat for every **Dwarven Ale** cast this turn.',
    goldenText: '**Start of Combat:** give a **Dwarf +6/+6**. Repeat for every **Dwarven Ale** cast this turn.',
  },
  // ── 2026-08-12 owner archive batch ─────────────────────────────────────────────────────────────────────
  {
    // ARCHIVED 2026-08-12 (owner). Moved verbatim from set2/demons.ts — belongs to no set now.
    id: 'dm_tallymonger',
    name: 'Void Curator',
    tribe: 'demon',
    tier: 5,
    attack: 6,
    health: 6,
    keywords: [],
    effects: [{ on: 'endOfTurn', do: 'endOfTurnBuffSpellsAndImps', params: { attack: 1, health: 1, impAttack: 3, impHealth: 1 } }],
    text: '**End of Turn:** give your **Shop Spells +1/+1** and your **Imps +3/+1**.',
    goldenText: '**End of Turn:** give your **Shop Spells +2/+2** and your **Imps +6/+2**.',
  },
  {
    // ARCHIVED 2026-08-12 (owner). Moved verbatim from set1/beasts.ts — belongs to no set now.
    // Defensive value engine: a Taunt body that, on death, hands you a random tavern-tier spell. Golden → 2.
    id: 'sporebat',
    name: 'Sporebat',
    tribe: 'beast',
    tier: 4,
    attack: 4,
    health: 3,
    keywords: ['T'],
    // Owner rework 2026-08-07: it stores the run's LAST-cast Shop spell and re-casts it on death. The stored
    // spell is run-level (`lastSpellCastId`, snapshot-captured for served boards); a targeted spell picks a
    // random friendly Beast, an untargeted one simply casts (owner ruling). Golden casts twice.
    effects: [{ on: 'onDeath', do: 'deathrattleCastLastSpell' }],
    text: '**Taunt.** Store the last spell you cast. **Echo:** cast that spell on a random friendly Beast.',
    goldenText: '**Taunt.** Store the last spell you cast. **Echo:** cast that spell on a random friendly Beast **twice**.',
  },
  {
    // ARCHIVED 2026-08-12 (owner) alongside Rune of the Groveweaver. Moved verbatim from set2/beasts.ts.
    // The tribe's two halves in one card: it pays your summons, and your SPELLS make that payment bigger.
    id: 'b2_groveweaver',
    name: 'Groveweaver',
    tribe: 'beast',
    tier: 5,
    attack: 4,
    health: 8,
    keywords: [],
    effects: [
      // Owner balance 2026-08-04: the base grant is +3/+3 (was +2/+2); each spell still improves it +2/+2.
      { on: 'onSummon', do: 'summonBuffTribeAsym', params: { tribe: 'beast', attack: 3, health: 3, step: 2 } },
      { on: 'spellCast', do: 'onSpellCastImproveSummon', params: { step: 2 } },
    ],
    text: 'When you summon a Beast, give it **+3/+3**. Improve this by **+2/+2** when you cast a Shop spell.',
    goldenText: 'When you summon a Beast, give it **+6/+6**. Improve this by **+4/+4** when you cast a Shop spell.',
  },
  {
    // ARCHIVED 2026-08-12 (owner) alongside Rune of the Matriarch. Moved verbatim from set2/beasts.ts.
    // The top-end spell payoff. Owner rework 2026-08-07: instead of paying out PER cast, it multiplies the
    // casts themselves — every Shop Spell your board casts mid-fight resolves an extra time. It reads the
    // combat cast path (`castInCombat`), so it reaches every caster at once rather than a hand-kept list.
    // Start of Combat, so the grant is locked in and does not retract if the Matriarch dies.
    id: 'b2_runebloom',
    // 'Runebloom Matriarch' -> 'Matriarch' (owner 2026-10-09: names fit on one line) -> back to 'Runebloom Matriarch'
    // 2026-10-15: the new Set 3 Dragon Matriarch (d3_matriarch, owner batch) took the short name, and no two cards
    // share a display name. Archived, so display-only; id unchanged.
    name: 'Runebloom Matriarch',
    tribe: 'beast',
    tier: 6,
    attack: 5,
    health: 9,
    keywords: ['SC'],
    effects: [{ on: 'startOfCombat', do: 'scGrantSpellCastExtra', params: { extra: 1 } }],
    text: 'Your **Shop Spells** cast an extra time in combat.',
    goldenText: 'Your **Shop Spells** cast **2** extra times in combat.',
  },
  {
    // ARCHIVED 2026-08-12 (owner) alongside Rune of the Badger. Moved verbatim from set1/beasts.ts.
    // A tempo Beast that mills spells: throws one to hand whenever it scores a kill (Slaughter). The random
    // spell obeys the current shop tier (via ctx.grantRandomSpell at settle). The Rally half was cut in the
    // 2026-07-21 balance pass — killing is now the only way to mill.
    id: 'badgington',
    name: 'Badgington',
    tribe: 'beast',
    tier: 4,
    attack: 5,
    health: 5,
    keywords: ['RL'],
    // Owner rework 2026-08-11: back to the simple "Rally: get a random Shop Spell." `rallyGrantSpell` is the
    // shared Rally spell-grant (Perfect Core's), which draws a random non-token spell from the run pool, routes
    // it through the combat→hand carry-back, and doubles on golden.
    effects: [
      { on: 'onAttack', do: 'rallyGrantSpell' },
    ],
    text: '**Rally:** get a random **Shop Spell**.',
    goldenText: '**Rally:** get **2** random **Shop Spells**.',
  },
  {
    // ARCHIVED 2026-08-08 (owner). Moved verbatim from set2/beasts.ts — belongs to no set now, so it can't be
    // drawn, offered, Discovered or granted. Rune of the Second Life ("your Scavvers have Taunt and Rise")
    // named this card and is archived alongside it; nothing else generates the id.
    // Owner rework 2026-08-02 (from the Avenge tribe-buff): a token engine — every 4 friendly deaths summons
    // a Ninja Pal that strikes out of turn order. Reuses Steadfast Champion's `avengeSummonAttack` verbatim;
    // GOLDEN summons a GILDED Pal (the factory's golden rule), not two.
    id: 'b2_scavenger',
    name: 'Scavvers', // renamed 2026-08-07 (owner); id unchanged so saved runs and pool boards still resolve
    tribe: 'beast',
    tier: 4,
    attack: 4,
    health: 5,
    keywords: [],
    // Owner rework 2026-08-07: the Ninja Pal Avenge is out; its Echo now fires a NEIGHBOUR's Rally through
    // the shared free-rally primitive (tallies and quest halves ride along). Golden triggers twice — both
    // neighbours when both have a Rally.
    effects: [
      { on: 'onDeath', do: 'deathrattleTriggerAdjacentRally' },
    ],
    text: '**Echo:** trigger an adjacent **Rally**.',
    goldenText: '**Echo:** trigger **2** adjacent **Rallies**.',
  },
  {
    // Dragon/DEMON. Owner rework 2026-07-31 (second pass): from the capped friendly-Demon consume payoff to a
    // RALLY that casts a Staff of Guel — permanent (the tavern-buy enchant carries out of combat), scaled by
    // the run's spell power, and a real spell cast that feeds Guel / Groveweaver / Runebloom.
    id: 'd2_broodlord',
    name: 'Ashen Broodlord',
    tribe: 'dragon',
    tribe2: 'demon',
    tier: 5,
    attack: 6,
    health: 8,
    keywords: ['RL'], // Rally — the badge has to match the trigger
    effects: [{ on: 'onAttack', do: 'rallyCastShopBuffSpell', params: { attack: 2, health: 2 } }],
    text: '**Rally:** cast a **Staff of Guel**.',
    goldenText: '**Rally:** cast **2 Staves of Guel**.',
  },
  {
    // The wide version of Mirrorwing: instead of doubling on itself, it copies the spell onto its Dragon
    // neighbours — so seating matters, and it scales with a built board rather than with one big spell.
    id: 'd2_runefire',
    name: 'Runefire',
    tribe: 'dragon',
    tier: 6,
    attack: 6,
    health: 9,
    keywords: [],
    // Owner rework 2026-07-27 — reuses the same End-of-Turn recast Runic Archivist had (which now reads
    // `lastSpellCastId`), so the two cards share one primitive rather than two near-identical ones.
    effects: [{ on: 'endOfTurn', do: 'endOfTurnRecastFirstSpell', params: { count: 1 } }],
    text: '**End of Turn:** cast the last **Shop spell** you cast this turn again.',
    goldenText: '**End of Turn:** cast the last **Shop spell** you cast this turn **2 additional** times.',
  },
  {
    id: 'dm_chancellor',
    name: 'Rouge Rogue',
    tribe: 'demon',
    tier: 6,
    attack: 4,
    health: 12,
    keywords: [],
    // AUDIT FIND 2026-07-31: the printed rule and the wired effect had come apart — the text has said "Imp
    // attacks / improves" since the rename, but the card still carried `spellCastBuffImps` (a recruit-phase
    // per-spell buff, +1/+1). The matching combat factory `onImpAttackBuffImps` existed, schema-registered,
    // with NO card referencing it. Its escalation is per-combat (rides `summonBonus`, which `simulate` now
    // excludes from the carry-back for this card so "this combat" stays true).
    effects: [{ on: 'onAttack', do: 'onImpAttackBuffImps', params: { attack: 3, health: 3, improve: 1, improveEvery: 3 } }],
    text: 'Whenever an **Imp** attacks, give your Imps **+3/+3** this combat. Improves by **+1/+1** every **3** Imp attacks.',
    goldenText: 'Whenever an **Imp** attacks, give your Imps **+6/+6** this combat. Improves by **+2/+2** every **3** Imp attacks.',
  },
  {
    // End of Turn (recruit) → mint a Warding Ruby (a Ruby that also grants Ward) into hand.
    id: 'k_wardstone',
    name: 'Wardstone Jeweler',
    tribe: 'kobold',
    tier: 5,
    attack: 4,
    health: 7,
    keywords: [],
    effects: [{ on: 'endOfTurn', do: 'endOfTurnGetRubies', params: { count: 1, rubyId: 'warding-ruby' } }],
    text: '**End of Turn:** Get a **Warding Ruby**.',
    goldenText: '**End of Turn:** Get **2 Warding Rubies**.',
  },
  {
    // "When a Ruby is played on THIS minion" → Gold, capped per turn (per-instance `rubyRecvTick`).
    id: 'k_rubybroker',
    name: 'Ruby Broker',
    tribe: 'kobold',
    tier: 5,
    attack: 2,
    health: 6,
    keywords: [],
    effects: [{ on: 'onRubyPlayed', do: 'rubyPlayedGold', params: { gold: 2, cap: 3 } }],
    text: 'Rubies played on this minion give you **2 Gold** (three times per turn).',
    goldenText: 'Rubies played on this minion give you **3 Gold** (three times per turn).',
  },

  // ── The 2026-08-05 CELESTIAL TRIBE — ARCHIVED 2026-08-28 (owner) ────────────────────────────────
  // "celestials have been extremely and completely re-worked — remove the current minions that are in set 3
  // from the game, leaving set 3 empty of minions now." The redesign supersedes all sixteen.
  //
  // Archived rather than deleted, for the same reason the seven test units below were (and the reason the
  // archive exists at all): a saved run, a replay, a captured board or a Scene Builder scenario from this
  // fortnight still has to resolve them by id. They belong to NO set pool, so they are gone from play
  // — unreachable in a shop, a Discover or any random grant — which is what "removed from the game" means here.
  //
  // Their Alignment and Orbit MECHANICS are untouched: the effects, the `align` gating and the orbit triggers
  // all still exist, so the reworked tribe can reuse whichever of them survive the redesign.

  {
    // T1 opener: a Shout that pays either way, so the tribe has a turn-1 body whose value doesn't depend on
    // having built anything yet. Which half you get is the first alignment decision a player ever makes.
    id: 'c3_courier',
    name: 'Horizon Courier', // was 'Horizon Courier (Orbit)' (owner 2026-10-09: names fit on one line); id unchanged
    tribe: 'celestial',
    tier: 1,
    attack: 1,
    health: 1,
    keywords: [],
    celestial: true,
    effects: [
      { on: 'onPlay', do: 'battlecryGainRandomMinion', params: { tier: 1, count: 1 }, align: 'dawn' },
      { on: 'onPlay', do: 'battlecryGrantRandomSpell', params: { count: 1 }, align: 'dusk' },
    ],
    text: '**Shout. Dawn:** get a random Tier 1 minion. **Dusk:** get a random Shop spell.',
    goldenText: '**Shout. Dawn:** get **2** random Tier 1 minions. **Dusk:** get **2** random Shop spells.',
  },
  {
    // The tribe's Orbit primer: a 3/1 that turns every later play into board value. It buffs a RANDOM friend
    // rather than the arriver, so it rewards a wide board instead of the one card you just dropped.
    id: 'c3_familiar',
    name: 'Orbiting Familiar',
    tribe: 'celestial',
    tier: 1,
    attack: 3,
    health: 1,
    keywords: [],
    celestial: true,
    effects: [
      { on: 'orbit', do: 'orbitBuffRandomFriend', params: { attack: 2 }, align: 'dawn' },
      { on: 'orbit', do: 'orbitBuffRandomFriend', params: { health: 2 }, align: 'dusk' },
    ],
    text: '**Orbit. Dawn:** give a random friendly minion **+2 Attack**. **Dusk:** give one **+2 Health**.',
    goldenText: '**Orbit. Dawn:** give a random friendly minion **+4 Attack**. **Dusk:** give one **+4 Health**.',
  },
  {
    // Economy Orbit. The Dawn half compounds on the Vendor itself (capped, so it can't run away); the Dusk
    // half pays forward into the Shop — the two halves are "save" and "spend".
    id: 'c3_vendor',
    name: 'Starpath Vendor', // was 'Starpath Vendor (Orbit)' (owner 2026-10-09: names fit on one line); id unchanged
    tribe: 'celestial',
    tier: 2,
    attack: 2,
    health: 4,
    keywords: [],
    celestial: true,
    effects: [
      { on: 'orbit', do: 'orbitSellValue', params: { amount: 1, cap: 3 }, align: 'dawn' },
      { on: 'orbit', do: 'buffShopPermanent', params: { attack: 1, health: 1 }, align: 'dusk' },
    ],
    text: '**Orbit. Dawn:** gain **+1 sell value**, up to **+3**. **Dusk:** give minions in the current Shop **+1/+1**.',
    goldenText: '**Orbit. Dawn:** gain **+2 sell value**, up to **+3**. **Dusk:** give minions in the current Shop **+2/+2**.',
  },
  {
    // A combat-facing Celestial: the same body is an aggressive Flurry in Dawn or a durable Ward in Dusk, so
    // where you seat it is a read on the fight you expect.
    id: 'c3_twilight',
    name: 'Twilight Sentinel',
    tribe: 'celestial',
    tier: 2,
    attack: 3,
    health: 3,
    keywords: [],
    celestial: true,
    effects: [
      { on: 'startOfCombat', do: 'scGainKeyword', params: { keyword: 'W' }, align: 'dawn' },
      { on: 'startOfCombat', do: 'scGainKeyword', params: { keyword: 'DS' }, align: 'dusk' },
    ],
    text: '**Start of Combat. Dawn:** gain **Flurry**. **Dusk:** gain **Ward**.',
  },
  {
    // Orbit (4): a slow, permanent spell-power engine. The cadence is what keeps a run-wide buff honest.
    id: 'c3_cartographer',
    name: 'Star Cartographer',
    tribe: 'celestial',
    tier: 3,
    attack: 4,
    health: 4,
    keywords: [],
    celestial: true,
    effects: [
      { on: 'orbit', do: 'orbitGrantSpellPower', params: { every: 4, attack: 1 }, align: 'dawn' },
      { on: 'orbit', do: 'orbitGrantSpellPower', params: { every: 4, health: 1 }, align: 'dusk' },
    ],
    text: '**Orbit (4). Dawn:** improve your **Shop spells** by **+1 Attack**. **Dusk:** improve them by **+1 Health**.',
    goldenText: '**Orbit (4). Dawn:** improve your **Shop spells** by **+2 Attack**. **Dusk:** improve them by **+2 Health**.',
  },
  {
    // The payoff for committing to one half of the sky — and the card that makes Eclipse feel best, since an
    // Eclipsed Tender pays BOTH sides at once.
    id: 'c3_tender',
    name: 'Constellation Tender',
    tribe: 'celestial',
    tier: 3,
    attack: 3,
    health: 5,
    keywords: [],
    celestial: true,
    effects: [
      { on: 'orbit', do: 'orbitBuffAlignedCelestials', params: { side: 'dawn', attack: 2 }, align: 'dawn' },
      { on: 'orbit', do: 'orbitBuffAlignedCelestials', params: { side: 'dusk', health: 2 }, align: 'dusk' },
    ],
    text: '**Orbit. Dawn:** give your **Dawn Celestials +2 Attack**. **Dusk:** give your **Dusk Celestials +2 Health**.',
    goldenText: '**Orbit. Dawn:** give your **Dawn Celestials +4 Attack**. **Dusk:** give your **Dusk Celestials +4 Health**.',
  },
  {
    // A board-wide Orbit WATCHER, not an Orbit itself: it counts everyone's Orbits, so it rewards a tribe
    // board rather than its own adjacency.
    id: 'c3_shopkeeper',
    name: 'Astral Shopkeeper',
    tribe: 'celestial',
    tier: 3,
    attack: 2,
    health: 6,
    keywords: [],
    celestial: true,
    effects: [{ on: 'orbitFired', do: 'onOrbitBuffShopRightmost', params: { every: 3, attack: 3, health: 3 } }],
    text: 'After **3** of your **Orbits** trigger, give the **right-most** minion in the current Shop **+3/+3**.',
    goldenText: 'After **3** of your **Orbits** trigger, give the **right-most** minion in the current Shop **+6/+6**.',
  },
  {
    // Orbit (3) casting a REAL spell — it counts for every per-spell watcher the run has, and Sprout opens
    // its Discover exactly as a hand-cast would.
    id: 'c3_gardener',
    name: 'Worldseed Gardener',
    tribe: 'celestial',
    tier: 4,
    attack: 4,
    health: 6,
    keywords: [],
    celestial: true,
    effects: [
      { on: 'orbit', do: 'orbitCastSpell', params: { every: 3, spellId: 'sprout' }, align: 'dawn' },
      { on: 'orbit', do: 'orbitCastSpell', params: { every: 3, spellId: 'growth' }, align: 'dusk' },
    ],
    text: '**Orbit (3). Dawn:** cast **Sprout**. **Dusk:** cast **Growth**.',
    goldenText: '**Orbit (3). Dawn:** cast **Sprout** twice. **Dusk:** cast **Growth** twice.',
  },
  {
    // Catch-up statting: it always feeds whatever is furthest behind, which keeps a wide board viable rather
    // than forcing everything into one carry.
    id: 'c3_channeler',
    name: 'Equinox Channeler',
    tribe: 'celestial',
    tier: 4,
    attack: 3,
    health: 8,
    keywords: [],
    celestial: true,
    effects: [
      { on: 'orbit', do: 'orbitBuffLowest', params: { stat: 'attack', amount: 4 }, align: 'dawn' },
      { on: 'orbit', do: 'orbitBuffLowest', params: { stat: 'health', amount: 4 }, align: 'dusk' },
    ],
    text: '**Orbit. Dawn:** give your **lowest-Attack** minion **+4 Attack**. **Dusk:** give your **lowest-Health** minion **+4 Health**.',
    goldenText: '**Orbit. Dawn:** give your **lowest-Attack** minion **+8 Attack**. **Dusk:** give your **lowest-Health** minion **+8 Health**.',
  },
  {
    // A pure positional multiplier — no Orbit of its own, it just makes its NEIGHBOURS' Orbits pay twice.
    // Seating it between two Orbits is the whole card.
    id: 'c3_binary',
    name: 'Binary Star',
    tribe: 'celestial',
    tier: 5,
    attack: 5,
    health: 8,
    keywords: [],
    celestial: true,
    orbitExtraAdjacent: true,
    effects: [],
    text: '**Adjacent Orbit** effects trigger an **additional time**.',
  },
  {
    // The board-wide payoff: at this tier every arrival should move the whole line, not one body.
    id: 'c3_weaver',
    name: 'Worldline Weaver',
    tribe: 'celestial',
    tier: 6,
    attack: 6,
    health: 10,
    keywords: [],
    celestial: true,
    effects: [
      { on: 'orbitFired', do: 'onOrbitBuffAll', params: { attack: 2 }, align: 'dawn' },
      { on: 'orbitFired', do: 'onOrbitBuffAll', params: { health: 2 }, align: 'dusk' },
    ],
    text: 'Whenever an **Orbit** triggers, **Dawn:** give all friendly minions **+2 Attack**. **Dusk:** give them **+2 Health**.',
    goldenText: 'Whenever an **Orbit** triggers, **Dawn:** give all friendly minions **+4 Attack**. **Dusk:** give them **+4 Health**.',
  },
  {
    // The tribe's stat sink: it copies what a bought minion already carries, so it rewards buying INTO your
    // investment — a heavily bought-up minion pays the Collector the most. It COPIES; it never steals.
    id: 'c3_collector',
    name: 'Horizon Collector',
    tribe: 'celestial',
    tier: 6,
    attack: 5,
    health: 12,
    keywords: [],
    celestial: true,
    effects: [
      { on: 'orbit', do: 'orbitGainArriverBonus', params: { side: 'dawn' }, align: 'dawn' },
      { on: 'orbit', do: 'orbitGainArriverBonus', params: { side: 'dusk' }, align: 'dusk' },
    ],
    text: "**Orbit:** gain the played minion's **bonus stats**. **Dawn:** also give its **Attack** to your left-most other Celestial. **Dusk:** also give its **Health** to your right-most other Celestial.",
  },
  {
    // The tribe's own Orbit BUTTON: everything else waits for you to play a card next to it, the Relay makes
    // the arrival optional. Its two halves are two different clocks — Dawn pays the moment it lands, Dusk pays
    // every turn it survives — so where you seat it decides whether it is burst or engine.
    id: 'c3_relay',
    name: 'Astral Relay',
    tribe: 'celestial',
    tier: 4,
    attack: 5,
    health: 6,
    keywords: [],
    celestial: true,
    effects: [
      { on: 'onPlay', do: 'triggerAdjacentOrbits', align: 'dawn' },
      { on: 'endOfTurn', do: 'triggerAdjacentOrbits', align: 'dusk' },
    ],
    text: '**Shout. Dawn:** trigger adjacent **Orbits**. **End of Turn. Dusk:** trigger adjacent **Orbits**.',
    goldenText: '**Shout. Dawn:** trigger adjacent **Orbits** twice. **End of Turn. Dusk:** trigger adjacent **Orbits** twice.',
  },
  {
    // Pays for INVESTMENT rather than for tempo: an unbuffed body is worth nothing to the Crucible, a minion
    // you have poured three Rubies into is worth three. That makes it the tribe's reason to hold a card back
    // and fatten it in the shop before dropping it next door.
    id: 'c3_crucible',
    name: 'Celestial Crucible',
    tribe: 'celestial',
    tier: 4,
    attack: 4,
    health: 7,
    keywords: [],
    celestial: true,
    effects: [{ on: 'orbit', do: 'orbitBuffCelestialsPerBuffStack', params: { attack: 1, health: 1 } }],
    text: 'Orbit: give your **Celestials +1/+1** for each stack of **Shop buffs** on the played minion.',
    goldenText: 'Orbit: give your **Celestials +2/+2** for each stack of **Shop buffs** on the played minion.',
  },
  {
    // The tribe's sacrifice outlet: it eats what you drop next to it and hands the investment on. Because the
    // devoured body's Echo FIRES (owner ruling 2026-08-06), the Broker is a deliberate Deathrattle enabler —
    // feed it something whose death you WANTED, and you collect twice.
    id: 'c3_broker',
    name: 'Constellation Broker',
    tribe: 'celestial',
    tier: 5,
    attack: 5,
    health: 8,
    keywords: [],
    celestial: true,
    effects: [{ on: 'orbit', do: 'orbitDevourArriver' }],
    text: 'Orbit: **destroy** the played minion and give its **bonus stats** to another friendly **Celestial**.',
    goldenText: 'Orbit: **destroy** the played minion and give **double** its **bonus stats** to another friendly **Celestial**.',
  },
  {
    // The tribe's capstone devourer. Its passive half pays the whole SHOP for everyone else's Orbits, and its
    // own Orbit (3) is the Broker writ large — the parcel is split across every Celestial you own rather than
    // handed to one, so it rewards the wide board the rest of the tribe has been building toward.
    id: 'c3_orrery',
    name: 'World Eater', // was 'Orrery, World Devourer' (owner 2026-10-09: names fit on one line); id unchanged
    tribe: 'celestial',
    tier: 7,
    attack: 8,
    health: 8,
    keywords: [],
    celestial: true,
    effects: [
      { on: 'orbitFired', do: 'onOrbitBuffShop', params: { others: true, attack: 1, health: 1 } },
      { on: 'orbit', do: 'orbitDevourArriver', params: { every: 3, mode: 'split' } },
    ],
    text: 'Whenever **another Orbit** triggers, give minions in the current Shop **+1/+1**. **Orbit (3):** **destroy** the played minion and split its **bonus stats** among your **Celestials**.',
    goldenText: 'Whenever **another Orbit** triggers, give minions in the current Shop **+2/+2**. **Orbit (3):** **destroy** the played minion and split **double** its **bonus stats** among your **Celestials**.',
  },

  // ── The 2026-08-03 CELESTIAL TEST UNITS ─────────────────────────────────────────────────────────────
  // Seven cards whose only job was to prove Alignment + Orbit end to end. Superseded by the real Celestial
  // tribe (owner roster 2026-08-05); archived rather than deleted so a saved run, a replay, or a captured
  // board from that fortnight still resolves them. Note they predate the tribe: they are `tribe: 'neutral'`
  // with the `celestial` FLAG, which is exactly why the flag is still honoured alongside the tribe.

  {
    // ORBIT, both halves — the headline test. Sitting in Dawn it PAYS the arriver; sitting in Dusk it FEEDS
    // ITSELF; Eclipsed it does both, which is the clearest single demonstration of the eclipse rule.
    id: 'c3_orbiter',
    name: 'Twinlight Orbiter',
    tribe: 'neutral',
    tier: 2,
    attack: 2,
    health: 3,
    keywords: [],
    celestial: true,
    effects: [
      { on: 'orbit', do: 'orbitBuffArriver', params: { attack: 2, health: 2 }, align: 'dawn' },
      { on: 'orbit', do: 'orbitBuffSelf', params: { attack: 2, health: 2 }, align: 'dusk' },
    ],
    text: '**Dawn Orbit:** give the minion **+2/+2**. **Dusk Orbit:** this minion gains **+2/+2**.',
    goldenText: '**Dawn Orbit:** give the minion **+4/+4**. **Dusk Orbit:** this minion gains **+4/+4**.',
  },
  {
    // ALIGNMENT on a SHOUT — proves the gate works on an ordinary trigger, not just the new one. The Shout
    // reads the alignment the card lands in (playing it re-centres the board, and the read happens after).
    id: 'c3_herald',
    name: 'Herald of the Divide',
    tribe: 'neutral',
    tier: 2,
    attack: 3,
    health: 2,
    keywords: [],
    celestial: true,
    effects: [
      { on: 'onPlay', do: 'battlecryGainGoldNextTurn', params: { gold: 2 }, align: 'dawn' },
      { on: 'onPlay', do: 'onBattlecryBuffSelf', params: { attack: 2, health: 2 }, align: 'dusk' },
    ],
    text: '**Dawn Shout:** gain **2 Gold** next turn. **Dusk Shout:** this minion gains **+2/+2**.',
    goldenText: '**Dawn Shout:** gain **4 Gold** next turn. **Dusk Shout:** this minion gains **+4/+4**.',
  },
  {
    // ALIGNMENT in COMBAT — proves the LOCK. Its Start-of-Combat half is chosen by the alignment frozen at
    // combat setup, so re-centring caused by deaths mid-fight can never flip which half it runs.
    id: 'c3_sentinel',
    name: 'Horizon Sentinel',
    tribe: 'neutral',
    tier: 3,
    attack: 3,
    health: 4,
    keywords: [],
    celestial: true,
    effects: [
      { on: 'startOfCombat', do: 'scDamage', params: { amount: 3, target: 'leftmost', text: 'Dawnfire' }, align: 'dawn' },
      { on: 'startOfCombat', do: 'scDamage', params: { amount: 3, target: 'all', text: 'Duskfall' }, align: 'dusk' },
    ],
    text: '**Start of Combat. Dawn:** deal **3** to the left-most enemy. **Dusk:** deal **3** to ALL enemies.',
    goldenText: '**Start of Combat. Dawn:** deal **6** to the left-most enemy. **Dusk:** deal **6** to ALL enemies.',
  },

  {
    // Start of Combat with BOTH halves align-gated: the simplest "my text depends on where I stand" body.
    id: 'c3_acolyte',
    name: 'Daybreak Acolyte',
    tribe: 'neutral',
    tier: 1,
    attack: 1,
    health: 2,
    keywords: [],
    celestial: true,
    effects: [
      { on: 'startOfCombat', do: 'scBuffSelf', params: { attack: 2 }, align: 'dawn' },
      { on: 'startOfCombat', do: 'scBuffSelf', params: { health: 2 }, align: 'dusk' },
    ],
    text: 'Start of Combat. **Dawn:** gain **+2 Attack**. **Dusk:** gain **+2 Health**.',
    goldenText: 'Start of Combat. **Dawn:** gain **+4 Attack**. **Dusk:** gain **+4 Health**.',
  },
  {
    // An UNGATED Orbit — fires whatever the Familiar's alignment. The contrast case to the Twinlight
    // Orbiter, whose halves are both gated.
    id: 'c3_starweft',
    name: 'Starweft Familiar',
    tribe: 'neutral',
    tier: 1,
    attack: 2,
    health: 2,
    keywords: [],
    celestial: true,
    effects: [
      { on: 'orbit', do: 'orbitBuffArriver', params: { attack: 1, health: 1 } },
    ],
    text: '**Orbit:** give the played card **+1/+1**.',
    goldenText: '**Orbit:** give the played card **+2/+2**.',
  },
  {
    // Alignment across TWO different combat triggers on one card: a Dawn Rally and a Dusk Echo. Eclipsed it
    // carries both, which is the intended payoff for centring it.
    id: 'c3_equinox',
    name: 'Equinox Duelist',
    tribe: 'neutral',
    tier: 2,
    attack: 3,
    health: 3,
    keywords: ['RL'],
    celestial: true,
    effects: [
      { on: 'onAttack', do: 'rallyBuffCelestials', params: { attack: 2 }, align: 'dawn' },
      { on: 'onDeath', do: 'deathrattleBuffCelestials', params: { health: 2 }, align: 'dusk' },
    ],
    text: '**Dawn. Rally:** give your Celestials **+2 Attack**. **Dusk. Echo:** give them **+2 Health**.',
    goldenText: '**Dawn. Rally:** give your Celestials **+4 Attack**. **Dusk. Echo:** give them **+4 Health**.',
  },
  {
    // Alignment on END OF TURN — the recruit-phase economy shape (and the reason applyEndOfTurn + its
    // projection twin both gained the align gate in this PR).
    id: 'c3_nym',
    name: 'Starbroker Nym',
    tribe: 'neutral',
    tier: 3,
    attack: 3,
    health: 5,
    keywords: [],
    celestial: true,
    effects: [
      { on: 'endOfTurn', do: 'endOfTurnBonusGold', params: { amount: 2 }, align: 'dawn' },
      { on: 'endOfTurn', do: 'endOfTurnGetRandomSpells', params: { count: 1 }, align: 'dusk' },
    ],
    text: 'End of Turn. **Dawn:** gain **2 Gold** next turn. **Dusk:** get a **random spell**.',
    goldenText: 'End of Turn. **Dawn:** gain **4 Gold** next turn. **Dusk:** get **2 random spells**.',
  },

  // ── 2026-08-18 owner archive batch (Set 2 Kobold / Dwarf / Demon cull) ───────────────────────────────────
  {
    // ARCHIVED 2026-08-18. Moved verbatim from set2/kobolds.ts.
    // "When a Ruby is played on THIS minion" trigger — the buff bounces on to random friends. Owner rework
    // 2026-07-27: Ward, and random targets instead of the two neighbours (so position no longer gates it).
    id: 'k_resonance',
    name: 'Resonance Idol',
    tribe: 'kobold',
    tier: 4,
    attack: 4,
    health: 6,
    keywords: ['DS'], // Ward
    effects: [{ on: 'onRubyPlayed', do: 'rubyPlayedBounce', params: { goldenReps: 2, random: 2 } }],
    text: '**Ward.** Rubies cast on this minion bounce to **2 random** friendly minions.',
    goldenText: '**Ward.** Rubies cast on this minion bounce to **2 random** friendly minions **twice**.',
  },
  {
    // ARCHIVED 2026-08-18. Moved verbatim from set2/kobolds.ts.
    // Passive: a Ruby played from hand casts an extra time while this is on board (see the reducer play-Ruby
    // branch reading `rubyExtraCast`). No `effects` — it's a board aura like Money Bot's mana.
    id: 'k_prismcaster',
    name: 'Prismcaster',
    tribe: 'kobold',
    tier: 5,
    attack: 5,
    health: 7,
    keywords: [],
    effects: [],
    rubyExtraCast: 1,
    text: 'Rubies played from hand cast an extra time.',
    goldenText: 'Rubies played from hand cast 2 extra times.',
  },
  {
    // ARCHIVED 2026-08-18. Moved verbatim from set2/kobolds.ts.
    // Taunt + onDamaged (combat) → get a Ruby, capped 2×/fight (per-instance rubyRecvTick on the combat minion).
    id: 'k_candleback',
    name: 'Candleback Bulwark',
    tribe: 'kobold',
    tier: 1,
    attack: 1,
    health: 3,
    keywords: ['T'],
    effects: [{ on: 'onDamaged', do: 'damagedGetRubies', params: { count: 1, cap: 2 } }],
    text: 'Taunt. Get a Ruby when this takes damage. (2 times per turn)',
    goldenText: 'Taunt. Get 2 Rubies when this takes damage. (2 times per turn)',
  },
  {
    // ARCHIVED 2026-08-18. Moved verbatim from set2/dwarves.ts (SET2_DWARVES). Name: Ayves.
    // The buy tally lives on the CARD (`buyTick`), like every other cards-bought effect, which is what makes
    // "carries over through combat" true without extra wiring.
    id: 'dw_chirurgeon',
    name: 'Ayves', // renamed from Chirurgeon (owner 2026-07-31); the id stays — saved runs store ids
    tribe: 'dwarf',
    tier: 5,
    attack: 5,
    health: 5,
    keywords: [],
    effects: [{ on: 'cardsBought', do: 'cardsBoughtGrantRandomSpell', params: { every: 3, count: 1 } }],
    text: 'Every **3 cards** you buy, get a random **Shop spell**.',
    goldenText: 'Every **3 cards** you buy, get **2** random **Shop spells**.',
  },
  {
    // ARCHIVED 2026-08-18. Moved verbatim from set2/dwarves.ts (SET2_DWARVES).
    // Rides the existing "on spell cast, buff N random of a tribe" channel — the Dwarves' reward for the
    // Dragon/spell half of set 2.
    id: 'dw_runekeg',
    name: 'Runekeg',
    tribe: 'dwarf',
    tier: 3,
    attack: 2,
    health: 4,
    keywords: [],
    // `excludeSelf` (owner 2026-07-31): "Other Dwarves" — the keg fuels the crew, never itself.
    effects: [{ on: 'spellCast', do: 'onSpellCastBuffRandomTribe', params: { tribe: 'dwarf', count: 2, attack: 2, health: 1, excludeSelf: true } }], // owner balance 2026-08-04: +2/+2 → +2/+1
    text: 'When you cast a **Shop spell**, give **2 random other** friendly **Dwarves +2/+1**.',
    goldenText: 'When you cast a **Shop spell**, give **2 random** friendly **Dwarves +4/+2**.',
  },
  {
    // ARCHIVED 2026-08-18. Moved verbatim from set2/demons.ts (SET2_DEMONS). Name: Cinder Clerk.
    // The tribe's Tier-1 statement of intent: a 1/1 that turns a tavern minion into stats.
    id: 'dm_clerk',
    name: 'Cinder Clerk',
    tribe: 'demon',
    tier: 1,
    attack: 1,
    health: 1,
    keywords: [],
    effects: [{ on: 'onPlay', do: 'battlecryConsumeShopRandom', params: { times: 1 } }],
    text: '**Shout:** Consume a minion in the Shop.',
    goldenText: '**Shout:** Consume a minion in the Shop and gain **double** its stats.',
  },
  {
    // ARCHIVED 2026-08-18. Moved verbatim from set2/demons.ts (SET2_DEMONS). Name: Imp Wrangler.
    id: 'dm_wrangler',
    name: 'Imp Wrangler',
    tribe: 'demon',
    tier: 1,
    attack: 2,
    health: 1,
    keywords: [],
    effects: [{ on: 'startOfCombat', do: 'summonImps', params: { count: 1 } }],
    text: '**Start of Combat:** summon an **Imp**.',
    goldenText: '**Start of Combat:** summon **2 Imps**.',
  },
  {
    // ARCHIVED 2026-08-18. Moved verbatim from set2/demons.ts (SET2_DEMONS). Name: Broodwright.
    id: 'dm_broodwright',
    name: 'Broodwright',
    tribe: 'demon',
    tier: 3,
    attack: 1,
    health: 6,
    keywords: [],
    effects: [
      { on: 'onSummon', do: 'onSummonImpBuff', params: { attack: 2, health: 2 } },
      { on: 'avenge', do: 'avengeImproveSummonBuff', params: { count: 3, step: 1 } },
    ],
    text: 'Whenever you summon an **Imp**, give it **+2/+2**. **Avenge (3):** improve this by **+1/+1**.',
    goldenText: 'Whenever you summon an **Imp**, give it **+4/+4**. **Avenge (3):** improve this by **+2/+2**.',
  },
  {
    // ARCHIVED 2026-08-18. Moved verbatim from set2/demons.ts (SET2_DEMONS). Name: Avarice Incarnate.
    id: 'dm_avarice',
    name: 'Avarice Incarnate',
    tribe: 'demon',
    tier: 5,
    attack: 4,
    health: 5,
    keywords: [],
    // Flat Gold rather than the eaten minion's tier (owner change 2026-07-25): the tier version paid 1 Gold off
    // a Tier-1 offer, which is negligible on a Tier-6 card and swingy depending on what the shop showed.
    effects: [{ on: 'onConsume', do: 'onOtherDemonConsumeEcho', params: { gold: 3 } }],
    text: 'The **first time** another friendly **Demon** Consumes a Shop minion each turn, this gains **the same stats** and grants **3 Gold**.',
    goldenText: 'The **first 2 times** another friendly **Demon** Consumes a Shop minion each turn, this gains **the same stats** and grants **3 Gold**.',
  },
  {
    // ARCHIVED 2026-08-18. Moved verbatim from set2/demons.ts (SET2_DEMONS). Name: Feastmaster Vhal.
    // Owner rework 2026-08-12: a Gold-sink payoff. Every 10 Gold spent, permanently buff the right-most Shop
    // minion — the `every` threshold is metered per-instance by `applyGoldSpent`; the buff reuses Market
    // Tormentor's `rightmostSlotBuff` accumulator. Golden gives +16/+16.
    id: 'dm_vhal',
    name: 'Feastmaster Vhal',
    tribe: 'demon',
    tier: 6,
    attack: 6,
    health: 8,
    keywords: [],
    effects: [{ on: 'goldSpent', do: 'goldSpentBuffRightmostSlot', params: { every: 10, attack: 8, health: 8 } }],
    text: 'Every **10 Gold** spent, give the **right-most Shop minion +8/+8** permanently.',
    goldenText: 'Every **10 Gold** spent, give the **right-most Shop minion +16/+16** permanently.',
  },
  {
    // ARCHIVED 2026-08-18. Moved verbatim from set2/demons.ts (SET2_DEMONS). Name: Endless Overseer.
    // Owner rework 2026-08-12: an Avenge summoner — every 4 friendly deaths, summon an Imp with Taunt and Ward
    // (`avengeSummonImps`). No keyword pill, matching the other Avenge cards; golden summons 2.
    id: 'dm_overseer',
    name: 'Endless Overseer',
    tribe: 'demon',
    tier: 6,
    attack: 5,
    health: 9,
    keywords: [],
    effects: [{ on: 'avenge', do: 'avengeSummonImps', params: { count: 4, summon: 1 } }],
    text: '**Avenge (4):** summon an **Imp** with **Taunt** and **Ward**.',
    goldenText: '**Avenge (4):** summon **2 Imps** with **Taunt** and **Ward**.',
  },
  {
    // ARCHIVED 2026-08-18 (owner). Moved verbatim from set2/dragons.ts (SET2_DRAGONS).
    // The tribe's Tier-1 spell payoff: a body that grows every turn you cast, so casting early has a floor
    // even when you have no other Dragon out. Permanent growth (owner ruling 2026-07-24).
    id: 'd2_ashscribe',
    name: 'Ashscribe',
    tribe: 'dragon',
    tier: 1,
    attack: 1,
    health: 3,
    keywords: [],
    effects: [{ on: 'spellCast', do: 'onSpellCastFirstBuffSelf', params: { attack: 2, health: 2 } }],
    text: 'The first time you cast a **Shop spell** each turn, gain **+2/+2**.',
    goldenText: 'The first time you cast a **Shop spell** each turn, gain **+4/+4**.',
  },
  {
    // ARCHIVED 2026-08-18 (owner). Moved verbatim from set2/dragons.ts (SET2_DRAGONS).
    // The tribe's combat headline: one Start of Combat that fires the whole board's Shouts. Pairs with
    // Karwind (also a Dragon) — every trigger procs it, so the two together are the tribe's payoff turn.
    id: 'd2_sovereign',
    name: 'Thunderous', // was 'Thunderous Sovereign' (owner 2026-10-09: names fit on one line); id unchanged
    tribe: 'dragon',
    tier: 6,
    attack: 8,
    health: 8,
    keywords: ['SC'],
    // The improvement is PER-INSTANCE and non-retroactive: it counts only spells cast while THIS body has
    // been on the board (`onSpellCastImproveSummon` ticks `summonBonus`), so a Sovereign bought late doesn't
    // inherit the turn's history. `scBeastAura` spends that accrual as the Start-of-Combat grant — the same
    // pairing Kennelmaster uses, tribe-swapped to Dragons.
    effects: [
      // Owner balance 2026-08-07: the per-cast improvement is +2/+2 (golden +4/+4 — `scBeastAura` applies the
      // golden multiplier to the WHOLE grant, base and accrual alike, so the step doubles for free).
      { on: 'startOfCombat', do: 'scBeastAura', params: { tribe: 'dragon', attack: 1, health: 1, stepAttack: 2, stepHealth: 2 } },
      { on: 'spellCast', do: 'onSpellCastImproveSummon', params: { step: 1 } },
    ],
    // TWO "+N/+N" groups: the GRANT (slot 0, which `summonBuffText` rewrites live as the accrual builds) and
    // the per-cast STEP (slot 1, static — the helper only ever replaces the first). The step is printed rather
    // than left as a bare "Improves" so the card states the number it is actually paying, per the text rule.
    text: '**Start of Combat:** give your Dragons **+1/+1**. Improves by **+2/+2** with every Shop spell you cast.',
    goldenText: '**Start of Combat:** give your Dragons **+2/+2**. Improves by **+4/+4** with every Shop spell you cast.',
  },
  {
    // ARCHIVED 2026-08-18 (owner). Moved verbatim from set2/dragons.ts (SET2_DRAGONS).
    // The combat spell-supply piece: dying allies feed you copies of your best held spell. Reads the hand
    // snapshot taken at combat start (Vault Curator copies the left-most spell you took INTO the fight).
    id: 'd2_curator',
    name: 'Water Dragon',
    tribe: 'dragon',
    tier: 4,
    attack: 4,
    health: 6,
    keywords: [],
    // Owner balance 2026-08-04: back to the Vault-Curator copy shape (the factory survived), at Avenge (3) —
    // it copies the LEFT-MOST spell in the hand snapshot taken at combat start; no spell held = clean no-op.
    effects: [{ on: 'avenge', do: 'avengeCopyLeftmostHandSpell', params: { count: 3 } }],
    text: '**Avenge (3):** get a copy of the **left-most Spell** in your hand.',
    goldenText: '**Avenge (3):** get **2** copies of the **left-most Spell** in your hand.',
  },
  {
    // ARCHIVED 2026-08-18 (owner). Moved verbatim from set2/dragons.ts (SET2_DRAGONS).
    id: 'd2_archivist',
    name: 'Runic Archivist',
    tribe: 'dragon',
    tier: 5,
    attack: 6,
    health: 7,
    keywords: [],
    // Owner rework 2026-07-27 — the recast moved to Water Dragon; the Archivist now pays for SELLING. The
    // tally rides on the card (`soldProgress`) and carries round to round.
    effects: [{ on: 'minionSold', do: 'minionSoldGrantSpell', params: { count: 5 } }],
    text: 'After you **Sell** **5 minions**, get a **Shop spell**.',
    goldenText: 'After you **Sell** **5 minions**, get **2 Shop spells**.',
  },
  {
    // ARCHIVED 2026-08-18 (owner). Moved verbatim from set2/dragons.ts (SET2_DRAGONS).
    // The End-of-Turn half of the same idea — it pays out AFTER the turn's casting is done, so it rewards
    // opening with your best spell rather than saving it.
    id: 'd2_spellvault',
    name: 'Spellvault Drake',
    tribe: 'dragon',
    tier: 5,
    attack: 6,
    health: 7,
    keywords: [],
    effects: [{ on: 'endOfTurn', do: 'endOfTurnCopyCastSpell', params: { which: 'first', count: 1 } }],
    text: '**End of Turn:** get a copy of the first **Shop spell** you cast this turn.',
    goldenText: '**End of Turn:** get **2** copies of the first **Shop spell** you cast this turn.',
  },
  {
    // ARCHIVED 2026-08-18 (owner). Moved verbatim from set2/dragons.ts (SET2_DRAGONS).
    // Set 1's Karwind pays on Battlecries; the Matriarch is the Attack-only Dragon version, so the tribe has a
    // Shout payoff that isn't a full Karwind. Same `battlecryTriggered` channel.
    id: 'd2_matriarch',
    name: 'Bathing Matriarch', // renamed 2026-07-29 (owner); id unchanged so saved runs and pool boards still resolve
    tribe: 'dragon',
    tier: 4,
    attack: 4,
    health: 5,
    keywords: [],
    // Owner rework 2026-08-07: the alternating Attack/Health mode is GONE — it now pays a flat +1/+1 on every
    // Shout trigger, the same shape as Karwind one tier up. `onBattlecryBuffTribe` is Karwind's own factory.
    effects: [
      { on: 'battlecryTriggered', do: 'onBattlecryBuffTribe', params: { tribe: 'dragon', attack: 1, health: 1 } },
    ],
    text: 'Whenever a **Shout** triggers, give your Dragons **+1/+1**.',
    goldenText: 'Whenever a **Shout** triggers, give your Dragons **+1/+1** twice.',
  },
  {
    // ARCHIVED 2026-08-18 (owner). Moved verbatim from set2/demons.ts (SET2_DEMONS). Name: Errand Fiend.
    // Owner rework 2026-08-04: Echo → RALLY. (Owner 2026-08-11: Flurry removed — the Rally now fires once per
    // attack rather than twice.)
    id: 'dm_errand',
    name: 'Errand Fiend',
    tribe: 'demon',
    tier: 2,
    attack: 1,
    health: 3,
    keywords: ['RL'],
    effects: [{ on: 'onAttack', do: 'rallySummonImpBuffImps', params: { amount: 1 } }],
    text: '**Rally:** summon an **Imp** and give your **Imps +1/+1**.',
    goldenText: '**Rally:** summon **2 Imps** and give your **Imps +2/+2**.',
  },
  {
    // ARCHIVED 2026-09-09 (owner). Moved verbatim from set3/kobolds.ts (SET3_KOBOLDS). Name: Gem Bus.
    // The T3 fork: a body now against Ruby fuel. `battlecryGainRandomMinion` with no tribe draws from the
    // run's pool at or below the tavern tier, so in a set-3 run it pulls Kobolds and neutrals.
    id: 'k3_forkroad',
    name: 'Gem Bus',
    tribe: 'kobold',
    tier: 3,
    attack: 3,
    health: 4,
    keywords: [],
    effects: [],
    chooseOne: [
      { text: 'Get a random minion.', goldenText: 'Get **2** random minions.',
        effects: [{ on: 'onPlay', do: 'battlecryGainRandomMinion', params: { count: 1 } }] },
      { text: 'Get **3 Rubies**.', goldenText: 'Get **6 Rubies**.',
        effects: [{ on: 'onPlay', do: 'battlecryGetRubies', params: { count: 3 } }] },
    ],
    text: '**Choose One:** get a random minion, or get **3 Rubies**.',
    goldenText: '**Choose One:** get **2** random minions, or get **6 Rubies**.',
  },
  // -- 2026-12-19 owner Quest / Evolve split: Again! leaves every pool. --
  {
    // ARCHIVED 2026-12-19 (owner Quest / Evolve split: a Quest now resets by itself at the start of the next turn, so
    // Again! has no job). Moved verbatim from set5/spells.ts; it still resolves (`spellResetQuest`) for old saves and replays.
    // AGAIN! (owner 2026-12-15): "create a new t3 spell: Again! - 1 cost, reset a Quest minion that has granted a
    // reward". The Quest counts from 0 again and can pay again; stats do not change; a Gilded Quest minion is a legal
    // target. It can be cast on ANY friendly minion so it can always be spent: on a minion with no Quest the cast is
    // used (spell watchers fire) and nothing Quest-related happens. `targetNotOpenQuest` refuses only a Quest minion
    // whose Quest is still in progress (the spell stays in hand). Appended last: pool order
    // seeds the Shop.
    id: 'sp_again',
    name: 'Again!',
    tribe: 'neutral',
    tier: 3,
    attack: 0,
    health: 1,
    keywords: [],
    spell: true,
    cost: 1,
    target: 'friendly',
    targetNotOpenQuest: true,
    effects: [{ on: 'cast', do: 'spellResetQuest' }],
    text: 'Reset a **Quest** minion that has granted its **Reward**. It can complete its **Quest** again.',
  },
  // -- 2026-12-30 owner planner: Rallying Wraith and Haunted took these two Season 1 Undead's places. --
  {
    // ARCHIVED 2026-12-30. Moved verbatim from set6/undead.ts.
    // CORPORAL KRANE: Chimerus's Rally body on any minion (`tribe: ''`): its (maximum) Health to 2 DIFFERENT friendly
    // minions, never another Krane (R-TARGET-02, `excludeId`). Both phases. Gilded: the hand-out runs twice.
    id: 's6_u_krane',
    name: 'Corporal Krane',
    tribe: 'undead',
    tier: 6,
    attack: 5,
    health: 9,
    keywords: ['RL'],
    effects: [{ on: 'onAttack', do: 'rallyGiveHealthToDragons', params: { tribe: '', excludeId: 's6_u_krane' } }],
    text: "**Rally:** give this minion's **Health** to **2** different friendly minions.",
    goldenText: "**Rally:** give this minion's **Health** to **2** different friendly minions, **twice**.",
  },
  {
    // ARCHIVED 2026-12-30. Season 1's Deathsayer, the def its fork in set6/undead.ts made: Tier 3, 3/4, and the Rally re-fires
    // your left-most Shout only (`shoutOnly`). The base Deathsayer (`deathsayer`) keeps shipping in its own sets.
    id: 's6_deathsayer',
    name: 'Deathsayer',
    tribe: 'undead',
    tier: 3,
    attack: 3,
    health: 4,
    keywords: ['RL'],
    effects: [{ on: 'onAttack', do: 'rallyProcDeathrattle', params: { shoutOnly: true } }],
    text: '**Rally:** trigger your left-most **Shout**.',
    goldenText: '**Rally:** trigger your left-most **Shout** twice.',
  },
];
