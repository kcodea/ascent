import type { CardDef } from '@game/core';

/**
 * Beasts (set 2) — the tribe brought forward from set 1 with a spell/summon-synergy tilt (owner roster
 * 2026-07-24). Several set-1 Beasts carry over unchanged (see `SET1_BEASTS_IN_SET2` in `sets.ts`); the cards
 * authored HERE are the set-2 additions.
 *
 * The full 21-card roster is in: 15 authored here plus 6 carried from set 1 (Badgington, Sea Urchin, Sporebat,
 * Void Panther, and the re-spec'd Kennelmaster + Runic Beetle — see `SET1_BEASTS_IN_SET2` in `sets.ts`).
 */
export const SET2_BEASTS: CardDef[] = [
  {
    // The tribe capstone: an aura that multiplies the Beast trigger suite (Rallies + Echoes) while it stands.
    id: 'b2_elderhorn',
    name: 'Elderhorn',
    tribe: 'beast',
    tier: 7,
    attack: 8,
    health: 10,
    keywords: [],
    effects: [],
    // Owner batch 2026-10-07: a BOARD AURA, not a run mode. "While on board" — it works only while Elderhorn is on
    // your board, like normal card text (it used to be a Choose One that granted the permanent `beastHuntExtra` /
    // `beastRitualExtra` run modes; those fields and factories stay so old saves and replays still resolve).
    // ADDITIVE + tribe-scoped through the shared `triggerMultiplier` fold, exactly like Sylus / Uron: every copy
    // stacks, golden is +2 (owner vocabulary rule 2026-08-28 for "an additional time").
    triggerMultiplier: { families: ['rally', 'deathrattle'], extra: 1, stacks: true, tribe: 'beast' },
    text: "Your Beasts' **Rallies** and **Echoes** trigger an additional time.",
    goldenText: "Your Beasts' **Rallies** and **Echoes** trigger **2** additional times.",
  },
  {
    // A viral Rally whose escalation is EMERGENT: every Beast it buffs learns the rally, and a carrier grants
    // whatever it has ACCUMULATED — so later carriers hand out more purely because they were handed more.
    // Sunmane never buffs itself, so it keeps granting its printed +3 while the Beasts it feeds grow. The
    // accumulation lives on the combat instance, so death loses the stacks. See `rallySpreadTribeBuff`.
    id: 'b2_sunmane',
    name: 'Sunmane', // 'Sunmane Herald' until 2026-10-09 (owner rename; id + art unchanged)
    tribe: 'beast',
    tier: 5,
    attack: 5, // owner balance 2026-09-23: 3/3 → 5/3
    health: 3,
    keywords: ['RL'],
    // COMBAT-ONLY (owner ruling 2026-08-20): a shop-fired Sunmane under Rune of Lasting Cadence loops the
    // game away — every grant mints new PERMANENT ralliers that rally again next End of Turn, compounding
    // without bound. `combatOnly` scopes the effect out of the shop dispatch at the data level (it is not a
    // rallier in the shop at all — no beat, no rally tally, no graft).
    effects: [{ on: 'onAttack', do: 'rallySpreadTribeBuff', params: { tribe: 'beast', attack: 3 }, combatOnly: true }],
    // The plain wording is the ACCURATE one: nothing doubles anything, the growth is just the buff compounding
    // as it spreads (owner 2026-07-25). The live value is folded in by `rallySpreadText` on the combat card.
    text: '**Rally:** give your Beasts **+3 Attack** and this **Rally**, **only in combat**.',
    goldenText: '**Rally:** give your Beasts **+6 Attack** and this **Rally**, **only in combat**.',
  },
  {
    // A summon payoff: everything you summon mid-fight lands bigger. Reworked 2026-07-25 (owner) from a flat
    // +5/+5 aura to "+1/+1 then DOUBLE", so it scales with whatever the token was already worth. `SC` dropped
    // from keywords — it's an onSummon watcher now, not a Start of Combat.
    id: 'b2_oona',
    name: 'King Oona',
    tribe: 'beast',
    tier: 5,
    attack: 6, // owner balance 2026-09-23: 4/6 → 6/6
    health: 6,
    keywords: [],
    effects: [
      // Owner rebalance 2026-08-02 (final): the flat buff and the Avenge improve are CUT — the card is purely
      // the multiply now. `attack: 0, health: 0` keeps the shared factory's grant half silent (it guards on
      // `a > 0 || h > 0`), so only the stat-doubling runs; golden still triples via `mul(self)`.
      // Owner 2026-08-21: back to BOTH stats (`attackOnly` dropped — the 2026-08-12 Attack-only trial is over).
      { on: 'onSummon', do: 'onSummonTribeBuffThenDouble', params: { tribe: 'beast', attack: 0, health: 0 } },
    ],
    text: 'When you summon a Beast in combat, **double its stats**.',
    goldenText: 'When you summon a Beast in combat, **triple its stats**.',
  },
  {
    // Echo summon on the Void Panther pattern: `fixed` keeps the count at 1 and `goldenTokens` upgrades the
    // Baby to gilded instead (matching "summon a Gilded T-Rex Baby"). Taunt is granted at summon time.
    id: 'b2_trex',
    name: 'T-Rex',
    tribe: 'beast',
    tier: 2,
    attack: 2,
    health: 3,
    keywords: [],
    effects: [{ on: 'onDeath', do: 'deathrattleSummon', params: { tokenId: 'b2_trexbaby', count: 1, keyword: 'T', fixed: true, goldenTokens: true } }],
    text: '**Echo:** summon a **T-Rex Baby** with **Taunt**.',
    goldenText: '**Echo:** summon a **Gilded T-Rex Baby** with **Taunt**.',
  },
  {
    // Rally: re-fire your left-most friendly Echo without killing it — the Deathsayer mechanic, board-order
    // (deterministic) rather than "first that has one".
    id: 'b2_echohorn',
    name: 'Echohorn', // renamed from Echohorn Stag (owner 2026-07-31); id unchanged
    tribe: 'beast',
    tier: 4,
    attack: 4,
    health: 3,
    keywords: ['RL'],
    effects: [{ on: 'onAttack', do: 'rallyProcLeftmostEcho' }],
    text: '**Rally:** trigger your left-most **Echo**.',
    goldenText: '**Rally:** trigger your left-most **Echo** twice.',
  },
  {
    // Owner rework 2026-08-12: a summon engine again — Echo: summon 3 random OTHER Beasts, drawn from the run's
    // set pool (`excludeSelf` keeps it from summoning more Mammoths). Golden doubles the count to 6 via
    // `deathrattleSummonRandomTribe`'s built-in `mul(self)`.
    id: 'b2_mammoth',
    name: 'Wooly', // was 'Menagerie Mammoth' (owner 2026-10-09); id unchanged
    tribe: 'beast',
    tier: 5,
    attack: 7,
    health: 4,
    keywords: [],
    // Owner 2026-09-10 (R-TARGET-02): the pool drops EVERY Mammoth card, not just this body — that is "DIFFERENT".
    effects: [{ on: 'onDeath', do: 'deathrattleSummonRandomTribe', params: { tribe: 'beast', count: 3, excludeSelf: true } }],
    text: '**Echo:** summon **3** random different **Beasts**.',
    goldenText: '**Echo:** summon **6** random different **Beasts**.',
  },
  {
    // Reuses Solaris Fang's `avengeShieldAttack` verbatim — Ward + an immediate out-of-turn strike every 4
    // friendly deaths (golden strikes twice, each shielded).
    id: 'b2_solaris',
    name: 'Solaris',
    tribe: 'beast',
    tier: 6,
    attack: 6,
    health: 6,
    keywords: [],
    effects: [{ on: 'avenge', do: 'avengeShieldAttack', params: { count: 4 } }],
    text: '**Avenge (4):** gain **Ward** and attack immediately.',
    goldenText: '**Avenge (4):** gain **Ward** and attack immediately **twice**.',
  },
  {
    // Owner addition 2026-08-07, the Rune of the Wildscript's reward. Turns a held spell into a per-combat
    // engine: the LEFT-MOST spell in hand is cast on its two neighbours at the start of every fight, and it is
    // NOT consumed (owner ruling) — so you steer it by ordering your hand and it keeps paying.
    //
    // `token: true` keeps it out of the shop pool and the "random Beast" grants: it is rune-exclusive.
    id: 'b2_quil',
    name: 'Quil',
    tribe: 'beast',
    tier: 6,
    attack: 7,
    health: 7,
    keywords: ['SC'],
    token: true,
    effects: [{ on: 'startOfCombat', do: 'scCastLeftmostHandSpell' }],
    text: '**Start of Combat:** cast the left-most spell in your hand on adjacent Beasts.',
    goldenText: '**Start of Combat:** cast the left-most spell in your hand on adjacent Beasts **twice**.',
  },
  {
    // Reuses Ryme's adjacent-Battlecry re-fire (`deathrattleReplayAdjacentBattlecry`): on death in combat, both
    // neighbours' Shouts fire again (golden fires each twice) — exactly the shared primitive.
    // Owner balance 2026-10-10: back to BOTH neighbours (the `one: true` single seeded pick is gone); gilded = twice.
    // Owner balance 2026-11-06: ONE adjacent Shout again (`one: true`, a seeded pick); gilded = both neighbours, once each.
    // Owner Outskirts roster 2026-11-29: BOTH neighbours again (no `one`, no seeded pick); gilded = each twice.
    id: 'b2_dawnclaw',
    name: 'Dawnclaw',
    tribe: 'beast',
    tier: 4,
    attack: 5,
    health: 3,
    // Taunt (owner 2026-07-25): it has to be attacked INTO for its Echo to pay, so guarding the line is what
    // makes the card do its own job.
    keywords: ['T'],
    effects: [{ on: 'onDeath', do: 'deathrattleReplayAdjacentBattlecry', params: {} }],
    text: "**Taunt. Echo:** trigger adjacent minions' **Shouts**.",
    goldenText: "**Taunt. Echo:** trigger adjacent minions' **Shouts** twice.",
  },
  {
    // A go-wide Rally payoff: the more Beasts you field, the harder it hits. Buffs ITSELF (not the board) so
    // it's a finisher you build around rather than an aura.
    id: 'b2_packstrider',
    name: 'Packstrider',
    tribe: 'beast',
    tier: 1,
    attack: 2,
    health: 2,
    keywords: ['RL'],
    effects: [{ on: 'onAttack', do: 'rallyBuffSelfPerTribe', params: { tribe: 'beast', attack: 1, health: 0 } }],
    text: '**Rally:** gain **+1 Attack** for every Beast you control.',
    goldenText: '**Rally:** gain **+2 Attack** for every Beast you control.',
  },
  {
    // Owner add 2026-08-12. Echo: summon a random Beast from the run pool and STAMP it 7/7 — a fixed body
    // whatever it rolls (`deathrattleSummonRandomTribeSetStats`). Golden doubles the STATLINE (one 14/14),
    // not the count.
    id: 'b2_bullseye',
    name: 'Bullseye',
    tribe: 'beast',
    tier: 3,
    attack: 3,
    health: 2,
    keywords: [],
    effects: [{ on: 'onDeath', do: 'deathrattleSummonRandomTribeSetStats', params: { tribe: 'beast', count: 1, stat: 7 } }],
    text: '**Echo:** summon a random **Beast** and set its stats to **7/7**.',
    goldenText: '**Echo:** summon a random **Beast** and set its stats to **14/14**.',
  },
  {
    // HISTORY — owner rework 2026-08-18: an ESCALATING summon buff — whenever you summon a Beast give it +3/+3, and the
    // grant improves +3/+3 every 3 Beasts summoned (per-instance tally in `summonBonus`, both phases). Golden
    // doubles both the grant and the step. The live grant is folded into the printed text.
    id: 'b2_beardsley',
    name: 'Beardsley',
    tribe: 'beast',
    tier: 4,
    attack: 5,
    health: 5,
    // Owner 2026-10-07: "When you summon a Beast, give it +1/+1 and improve this." +1/+1 per Beast summoned (every 1).
    // The owner text names no Ward, so Ward is DROPPED (was keywords ['DS']).
    keywords: [],
    // Owner balance 2026-11-06: base grant +1/+1 -> +2/+1. Owner balance 2026-11-18 ("should improve by +2/+1 not
    // +1/+1"): the improve step is +2/+1 per Beast too (`improve` = the Attack step, `improveHealth` = the Health
    // step), so the grant runs +2/+1, +4/+2, +6/+3... Gilded doubles the grant and the step, as before.
    effects: [{ on: 'onSummon', do: 'onSummonTribeBuffFlat', params: { tribe: 'beast', attack: 2, health: 1, improve: 2, improveHealth: 1, every: 1 } }],
    text: 'When you summon a **Beast**, give it **+2/+1** and improve this.',
    goldenText: 'When you summon a **Beast**, give it **+4/+2** and improve this.',
  },
  {
    // Owner add 2026-08-12 (was: the next Beast summoned gets +2/+4). Owner batch 2026-09-24: "Taunt. Echo: Give a
    // Beast +2/+4 and Rise." A RANDOM other friendly Beast takes both (`deathrattleBuffRandomTribe`'s keyword
    // rider, one arena body for the Shop and combat). Golden (owner ruling 2026-09-24, "give 1 beast +4/+8"):
    // ONE Beast takes +4/+8 and Rise — `goldenTargets: 1` opts out of the house 2-body keyword-grant gild.
    id: 'b2_wolvie',
    name: 'Wolvie',
    tribe: 'beast',
    tier: 2,
    attack: 3,
    health: 2,
    keywords: ['T'],
    // Owner 2026-10-07: "Taunt. Echo: Give a friendly Beast Rise." No stats any more (0/0 skips the buff, so the
    // log carries no empty +0/+0). Gilded follows the house keyword-grant gild: 2 different Beasts (no `goldenTargets`).
    effects: [{ on: 'onDeath', do: 'deathrattleBuffRandomTribe', params: { tribe: 'beast', attack: 0, health: 0, keyword: 'R' } }],
    text: '**Taunt. Echo:** give a friendly **Beast** **Rise**.',
    goldenText: '**Taunt. Echo:** give **2** friendly **Beasts** **Rise**.',
  },
  {
    // Owner add 2026-08-12. Echo: give all Friendly and summoned Beasts +2/+4 (R-AURA-03, same rule as Grim): combat-only in a fight
    // (later summons inherit it, nothing carried back), a permanent warband buff from a Shop Echo. Golden +4/+8.
    id: 'b2_armadiyo',
    name: 'Armadiyo',
    tribe: 'beast',
    tier: 3,
    attack: 5,
    health: 3,
    keywords: ['T'],
    effects: [{ on: 'onDeath', do: 'deathrattleBuffTribe', params: { tribe: 'beast', attack: 2, health: 4 } }],
    text: '**Taunt. Echo:** Give all Friendly and summoned Beasts **+2/+4**.',
    goldenText: '**Taunt. Echo:** Give all Friendly and summoned Beasts **+4/+8**.',
  },
  {
    // Owner add 2026-08-12. Rune-only (Rune of the Voidmother grants it) — `token: true` keeps it out of the
    // shop pool + the "random Beast" grants. Echo: summon a Void Panther (`manasaber`). Golden summons 2.
    id: 'b2_voidmother',
    name: 'Voidmother',
    tribe: 'beast',
    tier: 6,
    attack: 6,
    health: 1,
    keywords: [],
    token: true,
    effects: [{ on: 'onDeath', do: 'deathrattleSummon', params: { tokenId: 'manasaber', count: 1 } }],
    text: '**Echo:** summon a **Void Panther**.',
    goldenText: '**Echo:** summon **2 Void Panthers**.',
  },

  // ── Owner add 2026-08-18: the Echo-trigger pair ──────────────────────────────────────────────────────────
  {
    // Reacts to EVERY Rally you trigger (any friendly minion with the Rally keyword swinging) by re-firing your
    // left-most Echo — a Rally board becomes an Echo engine. Golden triggers the Echo twice per Rally.
    id: 'b2_hawkus',
    name: 'Hawkus',
    tribe: 'beast',
    tier: 5,
    attack: 6,
    health: 9,
    keywords: [],
    effects: [{ on: 'onAttack', do: 'onRallyProcLeftmostEcho', params: {} }],
    text: 'When a **Rally** is triggered, trigger your **left-most Echo**.',
    goldenText: 'When a **Rally** is triggered, trigger your **left-most Echo** **twice**.',
  },
  {
    // A one-shot burst of the same idea: fire your two left-most Echoes as the fight opens. Golden triggers each
    // twice.
    id: 'b2_spots',
    name: 'Spots',
    tribe: 'beast',
    tier: 6,
    attack: 6,
    health: 10,
    keywords: ['SC'],
    effects: [{ on: 'startOfCombat', do: 'scTriggerLeftmostEchoes', params: { count: 2 } }],
    text: '**Start of Combat:** trigger your **2 left-most Echoes**.',
    goldenText: '**Start of Combat:** trigger your **2 left-most Echoes** **twice** each.',
  },
  {
    // -- RUNE-ONLY (Source: Rune), owner batch 2026-08-20 --------------------------------------------------
    // STONEHORN ARCHIVIST - Bellringer Voss aimed at the HAND instead of the board, which makes it a very
    // different card: what it copies is whatever you choose to LEAVE in hand, so holding a bomb is now a
    // decision with an upside. A Ruby in the left slot is skipped (its whole value is the stats baked in at
    // mint, which a plain copy wouldn't carry) and the scan falls through to the first ordinary card.
    id: 'b2_stonehorn',
    name: 'Stonehorn Archivist',
    tribe: 'beast',
    tier: 5,
    attack: 6,
    health: 6,
    keywords: [],
    token: true, // forge-only: Source = Rune
    effects: [{ on: 'endOfTurn', do: 'endOfTurnCopyLeftmostHandCard', params: { every: 2 } }],
    text: '**Every 2 turns:** get a plain copy of the **left-most** card in your hand.',
    goldenText: '**Every 2 turns:** get a plain copy of the **2 left-most** cards in your hand.',
  },

  // ── Owner batch 2026-09-24: the Execute Beasts + two Beast payoffs ─────────────────────────────────────────
  // "Another Beast" = a RANDOM other friendly Beast that does not already have Execute (never wasted, never
  // itself), from the shared `rallyGrantKeywordRandomTribe` arena body. Golden grants it to 2 Beasts.
  {
    id: 'b2_raven',
    name: 'Raven',
    tribe: 'beast',
    tier: 4,
    attack: 3, // owner 2026-11-25 (R-BALANCE-1125-01): was 4/6
    health: 4,
    keywords: ['RL'],
    effects: [{ on: 'onAttack', do: 'rallyGrantKeywordRandomTribe', params: { tribe: 'beast', keyword: 'V' } }],
    text: '**Rally:** give another **Beast** **Execute**.',
    goldenText: '**Rally:** give **2** other **Beasts** **Execute**.',
  },
  {
    // Avenge is a combat trigger, so Tort only acts in combat (like every other Avenge card).
    id: 'b2_tort',
    name: 'Tort',
    tribe: 'beast',
    tier: 5,
    attack: 2,
    health: 9,
    // Owner Outskirts roster 2026-11-29: gains Ward, and the Avenge is 5 (was 4).
    keywords: ['DS'],
    effects: [{ on: 'avenge', do: 'avengeGrantKeywordRandomTribe', params: { count: 5, tribe: 'beast', keyword: 'V' } }],
    text: '**Ward.** **Avenge (5):** give another **Beast** **Execute**.',
    goldenText: '**Ward.** **Avenge (5):** give **2** other **Beasts** **Execute**.',
  },
  {
    // HISTORY until 2026-10-07: a summon payoff that pumped the whole pack, this one and the new arrival included. Its own arrival does
    // not trigger it. Shop plays and combat summons both count (`onSummonBuffTribeAll`, one arena body).
    id: 'b2_florida',
    name: 'Vicious', // was 'Flo Rida' (owner 2026-10-09); id unchanged
    tribe: 'beast',
    tier: 6,
    attack: 7,
    health: 5,
    keywords: [],
    // Owner 2026-10-07: "When you summon a Beast, give it +5/+5 and improve this." Each improve adds +5/+5, so the
    // grant runs 5/5, 10/10, 15/15… (the Beardsley escalator, `onSummonTribeBuffFlat` with `improve` every 1 Beast).
    // Gilded doubles the grant and the step. The live grant is folded into the printed text (`summonEscalatingText`).
    // Owner 2026-10-08: "flo rida should add the word permanently to its text so it does not reset per round". The
    // improve rides the per-instance `summonBonus`, which already persists: Shop summons write the board card, and
    // combat summons carry back at settle (`playerSummonBonus`). The word makes that contract explicit (R-FLORIDA-01).
    // Owner Outskirts roster 2026-11-29: the buff is +3/+4 (was +5/+5). Each improve still adds the base grant again, so
    // it runs 3/4, 6/8, 9/12… (`improve` is the Attack step, `improveHealth` the Health step). Gilded doubles both.
    effects: [{ on: 'onSummon', do: 'onSummonTribeBuffFlat', params: { tribe: 'beast', attack: 3, health: 4, improve: 3, improveHealth: 4, every: 1 } }],
    text: 'When you summon a **Beast**, give it **+3/+4** and permanently improve this.',
    goldenText: 'When you summon a **Beast**, give it **+6/+8** and permanently improve this.',
  },
  {
    // Any friendly Beast attacking (Beev itself included) buffs the attacker AND Beev. When Beev is the attacker
    // it is one body, so it gains the grant once.
    id: 'b2_beev',
    name: 'Beev',
    tribe: 'beast',
    tier: 3,
    attack: 4,
    health: 4,
    keywords: [],
    // Owner balance 2026-10-24: "when a beast attacks give it and this +2/+1" (+2/+2 -> +2/+1; Gilded +4/+2).
    effects: [{ on: 'onAttack', do: 'onTribeAttackBuffAttackerAndSelf', params: { tribe: 'beast', attack: 2, health: 1 } }],
    text: 'When a **Beast** attacks, give it and this **+2/+1**.',
    goldenText: 'When a **Beast** attacks, give it and this **+4/+2**.',
  },
  {
    // PETAH (owner design 2026-11-23, R-WIZENED-1123-02): the Petah rune's token (Set 2). "A spell" is every kind, the
    // Matriarch definition (R-SPELL-MATRIARCH-01): Shop spells, Gifts and Clues, Whispers and Rubies (`includeRubies`),
    // each repetition of a cast. 2 distinct random OTHER friendly Beasts (R-TARGET-03: never itself), seeded. Shop and
    // End of Turn: permanent; combat: a combat buff (R-BUFF-PERM). Gilded doubles the grant.
    id: 'b2_petah',
    name: 'Petah',
    tribe: 'beast',
    tier: 4,
    attack: 4,
    health: 3,
    keywords: [],
    token: true, // forge-only: Source = Rune
    effects: [{ on: 'spellCast', do: 'onSpellCastBuffRandomTribe', params: { tribe: 'beast', count: 2, attack: 3, health: 3, includeRubies: true } }],
    text: 'When you cast a spell, give **2** other random **Beasts +3/+3**.',
    goldenText: 'When you cast a spell, give **2** other random **Beasts +6/+6**.',
  },
];

/** Set 2 Beasts added after the roster was laid out. A list of its own, APPENDED in `sets.ts`, so no existing set-2
 *  position moves (the `SET2_DEMONS_LATE` shape). */
export const SET2_BEASTS_LATE: CardDef[] = [
  {
    // DERENOR (owner design 2026-11-23, R-DERENOR-01): the buy meter (`buyTick`, kept on the body, carried across turns)
    // counting MINIONS only: a Shop spell does not count. Its own purchase never counts (it is not on the board yet). The payout is
    // King Brill's: a random buyable Beast at or below your Shop Tier, to hand. Gilded gets 2.
    id: 'b2_derenor',
    name: 'Derenor',
    tribe: 'beast',
    tier: 6,
    attack: 9,
    health: 9,
    keywords: [],
    // Owner Outskirts roster 2026-11-29: every 5 minions bought (was 4).
    effects: [{ on: 'cardsBought', do: 'goldSpentGrantTribeMinion', params: { every: 5, minionsOnly: true, tribe: 'beast', count: 1 } }],
    text: 'When you buy **5 minions**, get a random **Beast**.',
    goldenText: 'When you buy **5 minions**, get **2** random **Beasts**.',
  },
];

/**
 * ── THE OUTSKIRTS 32, BEASTS (owner design 2026-11-29) ────────────────────────────────────────────────────────────
 * Ten new Set 2 Beasts plus the two cards they hand out (Griff, Kong). A list of its own, APPENDED last in
 * `sets.ts`, so no earlier Set 2 position moves. None has art yet. Stats and numbers are the owner's placeholders.
 * The four Equipment are in `content/equipment.ts` (Treat Bag, Leash, Culling Knife, Call of the Wild); the
 * cross-phase effect bodies are in `core/src/effects/outskirtsBeasts1129.ts`.
 */
export const SET2_BEASTS_1129: CardDef[] = [
  {
    // "When you summon a Beast": a Beast played or summoned in the Shop, or summoned in a fight (a hand-summon, a
    // Rise or Rebirth return included). Never its own arrival. Permanent in both phases (the combat gain carries back).
    id: 'b2_cluck',
    name: 'Cluck',
    tribe: 'beast',
    tier: 1,
    attack: 1,
    health: 2,
    keywords: [],
    effects: [{ on: 'onSummon', do: 'onSummonTribeGainSelf', params: { tribe: 'beast', attack: 1, health: 1 } }],
    text: 'When you summon a **Beast**, gain **+1/+1** permanently.',
    goldenText: 'When you summon a **Beast**, gain **+2/+2** permanently.',
  },
  {
    // The count is the RUN's "Beasts played this game" tally (`tribeUnionPlays`, counted from the start of the game
    // whether or not a War Colt is owned; its own play counts). The live total is folded into the text (`warColtText`).
    id: 'b2_warcolt',
    name: 'War Colt',
    tribe: 'beast',
    tier: 3,
    attack: 3,
    health: 4,
    keywords: ['RL'],
    effects: [{ on: 'onAttack', do: 'rallyBuffRightPerTribePlayedGame', params: { tribes: ['beast'], attack: 1, health: 2 } }],
    text: '**Rally:** give the minion to the right **+1/+2** for every **Beast** you played this game.',
    goldenText: '**Rally:** give the minion to the right **+2/+4** for every **Beast** you played this game.',
  },
  {
    // Equip minion: Treat Bag (1 Gold), aimed at a friendly Beast. One +4/+3, then one more for every Beast played
    // this turn (the "give. Repeat for every" shape: separate instances). The live repeat count rides the text.
    id: 'b2_fetch',
    name: 'Fetch',
    tribe: 'beast',
    tier: 3,
    attack: 3,
    health: 3,
    keywords: [],
    effects: [{ on: 'equip', do: 'grantEquipment', params: { equipmentId: 'treat_bag' } }],
    text: '**Equip Treat Bag (1):** give a friendly **Beast** **+4/+3**. Repeat for every **Beast** you played this turn.',
    goldenText: '**Equip Treat Bag (1):** give a friendly **Beast** **+8/+6**. Repeat for every **Beast** you played this turn.',
  },
  {
    // QUEST (minion keyword): Beasts summoned on your side in combat. Reward: a Tier 6 Beast Discover (Gilded: two).
    id: 'b2_packmother',
    name: 'Pack Mother',
    tribe: 'beast',
    tier: 3,
    attack: 3,
    health: 4,
    keywords: [],
    effects: [],
    quest: { goal: { kind: 'summonCombat', tribe: 'beast', count: 15 }, reward: { kind: 'discover', tier: 6, tribe: 'beast' } },
    text: '**Quest:** summon **15** Beasts in combat. **Reward:** **Discover** a **Tier 6 Beast**.',
    goldenText: '**Quest:** summon **15** Beasts in combat. **Reward:** **Discover 2 Tier 6 Beasts**.',
  },
  {
    // QUEST: play 6 Beasts. The reward is a NEW CARD in hand, Griff (below), not a transformation. A Gilded Hibernator
    // gives ONE Gilded Griff (the Quest engine's card rule, owner 2026-11-29).
    id: 'b2_hibernator',
    name: 'Hibernator',
    tribe: 'beast',
    tier: 4,
    attack: 3,
    health: 3,
    keywords: [],
    effects: [],
    quest: { goal: { kind: 'play', tribe: 'beast', count: 6 }, reward: { kind: 'card', cardId: 'b2_griff' } },
    text: '**Quest:** play **6** Beasts. **Reward:** get **Griff**.',
    goldenText: '**Quest:** play **6** Beasts. **Reward:** get a **Gilded Griff**.',
  },
  {
    // Equip minion: Leash (2 Gold), aimed at a friendly Beast: it returns to your hand, whole, and gains +3/+3 there.
    id: 'b2_houndmaster',
    name: 'Houndmaster',
    tribe: 'beast',
    tier: 4,
    attack: 4,
    health: 4,
    keywords: [],
    effects: [{ on: 'equip', do: 'grantEquipment', params: { equipmentId: 'leash' } }],
    text: '**Equip Leash (2):** return a friendly **Beast** to your hand. It gains **+3/+3**.',
    goldenText: '**Equip Leash (2):** return a friendly **Beast** to your hand. It gains **+6/+6**.',
  },
  {
    // Equip minion: Culling Knife (3 Gold), TWO aims: the Beast to destroy, then the minion that takes its stats. The
    // destroy is a real Shop death (its Echo fires, death watchers hear it, a Rise or Rebirth body returns).
    id: 'b2_packelder',
    name: 'Pack Elder',
    tribe: 'beast',
    tier: 5,
    attack: 5,
    health: 6,
    keywords: [],
    effects: [{ on: 'equip', do: 'grantEquipment', params: { equipmentId: 'culling_knife' } }],
    text: '**Equip Culling Knife (3):** destroy a friendly **Beast**. Give its stats to a friendly minion.',
    goldenText: '**Equip Culling Knife (3):** destroy a friendly **Beast**. Give **double** its stats to a friendly minion.',
  },
  {
    // Equip minion: Call of the Wild (1 Gold): a Discover of exactly Tier 6 Beasts, whatever your Shop tier.
    id: 'b2_beastmaster',
    name: 'Beastmaster',
    tribe: 'beast',
    tier: 6,
    attack: 6,
    health: 7,
    keywords: [],
    effects: [{ on: 'equip', do: 'grantEquipment', params: { equipmentId: 'call_of_the_wild' } }],
    text: '**Equip Call of the Wild (1):** **Discover** a **Tier 6 Beast**.',
    goldenText: '**Equip Call of the Wild (1):** **Discover 2 Tier 6 Beasts**.',
  },
  {
    // QUEST: Rally triggers on your side, every fire, Shop and combat. Reward: it becomes Kong (an evolve: the body,
    // its stats, buffs and Gilding stay; Kong's keywords and Rally are added), mid-fight too.
    id: 'b2_silverback',
    name: 'Silverback',
    tribe: 'beast',
    tier: 6,
    attack: 7,
    health: 9,
    keywords: [],
    effects: [],
    quest: { goal: { kind: 'rally', count: 10 }, reward: { kind: 'evolve', into: 'b2_kong' } },
    text: '**Quest:** trigger **10 Rallies**. **Reward:** evolve into **Kong**.',
    goldenText: '**Quest:** trigger **10 Rallies**. **Reward:** evolve into **Kong**.',
  },
  {
    // "After a friendly Beast attacks" (this one included): once the swing has resolved, every living friendly Beast
    // gains +4/+6. Combat-only in a fight; a Shop Rally pays it permanently, like every Shop buff.
    id: 'b2_bloodmoon',
    name: 'Bloodmoon Alpha',
    tribe: 'beast',
    tier: 7,
    attack: 10,
    health: 8,
    keywords: [],
    effects: [{ on: 'onAttack', do: 'afterTribeAttackBuffTribe', params: { tribe: 'beast', attack: 4, health: 6 } }],
    text: 'After a friendly **Beast** attacks, give your **Beasts** **+4/+6**.',
    goldenText: 'After a friendly **Beast** attacks, give your **Beasts** **+8/+12**.',
  },

  // ── The cards those hand out. `token: true`: they resolve by id but are never sold, Discovered or rolled. ──
  {
    // GRIFF: Hibernator's Quest reward and the Griff's Nest rune's grant. It works FROM THE HAND: while it is in your
    // hand, a friendly Beast dying in combat summons a copy of it (the Spirit hand-summon: the card stays in hand and
    // keeps its hand buffs; the copy is a real Beast summon). Once per combat; Griff's Nest makes it twice. Played to
    // the board it is a plain 3/3. `passive`: the marker is read at combat's death site, never dispatched.
    id: 'b2_griff',
    name: 'Griff',
    tribe: 'beast',
    tier: 4,
    attack: 3,
    health: 3,
    keywords: [],
    token: true,
    effects: [{ on: 'passive', do: 'handSummonOnTribeDeath', params: { tribe: 'beast', perCombat: 1 } }],
    text: 'When a friendly **Beast** dies, summon this from your hand. (Once per combat)',
    goldenText: 'When a friendly **Beast** dies, summon this from your hand. (Once per combat)',
  },
  {
    // KONG: Silverback's evolved form. Flurry (`W`) and Cleave (`C`) are added to the body by the evolve. The Rally
    // lands on the right-most living friendly Beast, Kong itself when it is the one.
    id: 'b2_kong',
    name: 'Kong',
    tribe: 'beast',
    tier: 6,
    attack: 7,
    health: 9,
    keywords: ['W', 'C', 'RL'],
    token: true,
    effects: [{ on: 'onAttack', do: 'rallyBuffRightmostTribe', params: { tribe: 'beast', attack: 8, health: 8 } }],
    text: '**Flurry. Cleave. Rally:** give your right-most **Beast** **+8/+8**.',
    goldenText: '**Flurry. Cleave. Rally:** give your right-most **Beast** **+16/+16**.',
  },
];
