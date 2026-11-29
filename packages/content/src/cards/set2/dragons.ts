import type { CardDef } from '@game/core';

/**
 * Dragons (set 2) — the SPELL-RECURSION tribe. Where set 1's Dragons scaled off Battlecries, these scale off
 * SPELLS: copying the ones you already cast, re-casting them, and paying you for casting early in a turn.
 *
 * The engine already tracks what this tribe needs — `firstSpellThisTurnId` and `lastSpellCastId` are recorded
 * by `castSpell` for the Runes, `spellsThisTurn` counts them, and `nextSpellExtraCasts` banks extra casts — so
 * most of the line reads existing state rather than adding bookkeeping.
 *
 * The full 21-card roster is in (20 here + Karwind, carried from set 1). Every mechanic the tribe needed
 * is now a real primitive — spell copy/recast, combat Shout re-triggering, the umbrella cast meter, a spend-
 * and-reset amplifier, cross-turn pending copies, and the two persistent Choose-One modes.
 *
 * (Karwind is a set-1 Dragon carried into this set — see `SET1_DRAGONS_IN_SET2` in `sets.ts`. It was re-spec'd
 * to Tier 6 4/12 for this tribe on the owner's call, which changes it in set 1 too.)
 */
export const SET2_DRAGONS: CardDef[] = [
  {
    // Tier-1 tempo: a Shout that pushes another Dragon, so the tribe has an early curve piece that isn't
    // spell-dependent. Buffs ONE other friendly Dragon (never itself), left-most for determinism.
    id: 'd2_embermouth',
    name: 'Ember Whelp', // was 'Embermouth Whelp' (owner 2026-10-09); id unchanged
    tribe: 'dragon',
    tier: 1,
    attack: 2,
    health: 2,
    keywords: [],
    // Owner balance 2026-09-23: +1/+1 → +1/+2 (gilded +2/+4).
    // Owner balance 2026-11-06: +1/+2 → +2/+2 (gilded +4/+4).
    effects: [{ on: 'battlecryTriggered', do: 'onBattlecryBuffSelf', params: { attack: 2, health: 2 } }],
    text: 'After you trigger a **Shout**, gain **+2/+2**.',
    goldenText: 'After you trigger a **Shout**, gain **+4/+4**.',
  },
  {
    // Rewards casting TWICE in a turn rather than once — the recursion line's "keep going" piece.
    id: 'd2_spellkeeper',
    name: 'Spell Warden',
    tribe: 'dragon',
    tier: 5, // owner balance 2026-08-11: T4 → T5
    attack: 7,
    health: 3,
    keywords: [],
    effects: [{ on: 'spellCast', do: 'onSpellCastSecondCopyFirst', params: { count: 1 } }],
    text: 'After you cast your **second Shop spell** each turn, get a copy of the first.',
    goldenText: 'After you cast your **second Shop spell** each turn, get **2** copies of the first.',
  },
  {
    // Rally: every time it attacks, it re-fires a Dragon's Shout. Left-most Dragon (owner text change
    // 2026-07-25 dropped "other"); left-most is board order, so no RNG is consumed.
    id: 'd2_chorus',
    name: 'Chorus Drake',
    tribe: 'dragon',
    tier: 3,
    attack: 3,
    health: 4,
    keywords: ['RL'],
    effects: [{ on: 'onAttack', do: 'rallyGrantSpellPower', params: { attack: 0, health: 1 } }],
    text: '**Rally:** your **Shop Spells** gain **+1 Health**.',
    goldenText: '**Rally:** your **Shop Spells** gain **+2 Health**.',
  },
  {
    // A rechargeable spell amplifier: it doubles your opening spell, then goes quiet until you trigger 3
    // Shouts — so it pulls the tribe's two halves (spells and Shouts) into one card.
    id: 'd2_grimoire',
    name: 'Grimoire', // was 'Living Grimoire' (owner 2026-10-09); id unchanged
    tribe: 'dragon',
    tier: 6,
    attack: 5,
    health: 10,
    keywords: [],
    effects: [
      { on: 'onPlay', do: 'battlecryArmGrimoire' },
      { on: 'battlecryTriggered', do: 'onBattlecryRearmGrimoire', params: { every: 3 } },
    ],
    // Deliberately says "spell", NOT "Shop spell": a RUBY also spends the Grimoire charge
    // (`consumeGrimoireCharge` on the ruby path), so this really is the inclusive umbrella. Pinned by
    // set2RubyExclusion.test.ts so a wording sweep can't narrow it — which is exactly what happened on
    // 2026-07-28 before the test caught it.
    text: 'The first spell you cast from hand each turn **casts twice**. Once used, trigger **3 Shouts** to reset this.',
    goldenText: 'The first spell you cast from hand each turn **casts 3 times**. Once used, trigger **3 Shouts** to reset this.',
  },
  {
    // Dragon/BEAST: a delayed spell-copier. Its Echo (dying in combat is the usual path) queues a copy of
    // NEXT turn's opening spell — so it pays off after the fight rather than before, unlike the recall line.
    id: 'd2_scalefeather',
    name: 'Mushy',
    tribe: 'dragon',
    tier: 4, // owner balance 2026-08-18: T4 → T5; owner batch 2026-09-24: back to T4
    attack: 4,
    health: 6,
    keywords: [],
    // Shout AND Echo, so it pays on both ends. The two halves use different factories on purpose: the Shout is
    // a recruit grant (`spellId`), the Echo a combat one (`cardId`) — the keys differ per factory and mixing
    // them up silently grants nothing (the Big Huggies bug, 2026-07-25).
    // Owner balance batch 2026-10-10: Growth → Dragonflame (Rune of Living Growth, which only fed Mushy's Growth,
    // is archived in the same batch).
    effects: [
      { on: 'onPlay', do: 'battlecryGrantSpell', params: { spellId: 'sp_dragonflame', count: 1 } },
      { on: 'onDeath', do: 'deathrattleGrantSpell', params: { cardId: 'sp_dragonflame' } },
    ],
    text: '**Shout and Echo:** get a **Dragonflame**.',
    goldenText: '**Shout and Echo:** get **2 Dragonflames**.',
  },
  {
    // Turns selling into value: the first Dragon you cash out each turn comes back as a fresh copy, so the
    // tribe can cycle bodies without losing them. PLAIN copy — buffs and golden are deliberately not carried.
    id: 'd2_voicekeeper',
    name: 'Voicekeeper',
    tribe: 'dragon',
    tier: 4,
    attack: 4,
    health: 6,
    keywords: [],
    effects: [{ on: 'minionSold', do: 'onMinionSoldCopyFirstOfTribe', params: { tribe: 'dragon', count: 1 } }],
    text: 'Get a **plain copy** of the first Dragon you **Sell** each turn.',
    goldenText: 'Get **2 plain copies** of the first Dragon you **Sell** each turn.',
  },
  {
    // The tribe's spell-supply piece: a Shout that just hands you a spell to fuel the recursion line.
    id: 'd2_chronicler',
    name: 'Scalefeather',
    tribe: 'dragon',
    tier: 3,
    attack: 3,
    health: 5,
    keywords: [],
    effects: [{ on: 'onPlay', do: 'battlecryGrantRandomSpell', params: { count: 1, tier: 1 } }],
    text: '**Shout:** get a random **Tier 1** Spell.',
    goldenText: '**Shout:** get **2** random **Tier 1** Spells.',
  },
  {
    // A spell magnet: aim your best spell at it and it resolves twice. Only the FIRST spell each turn, so it
    // rewards picking the right one rather than chaining cheap ones.
    id: 'd2_mirrorwing',
    name: 'Mirrorwing',
    tribe: 'dragon',
    tier: 2,
    attack: 3, // owner balance 2026-09-23: 2/4 → 3/4
    health: 4,
    keywords: [],
    effects: [{ on: 'spellCastOnThis', do: 'onSpellCastOnThisRecast', params: { count: 1 } }],
    text: 'The first **Shop spell** you cast on this each turn **casts again**.',
    goldenText: 'The first **Shop spell** you cast on this each turn casts **2 additional** times.',
  },
  {
    // Two effects, one card: the Shout that pays out, and the cadence that grows it. Rides
    // `battlecryTriggered`, so every Shout FIRE counts (Drakko repeats included) — "Shouts you trigger".
    id: 'd2_scalechanter',
    name: 'Earthbreaker',
    tribe: 'dragon',
    tier: 3, // owner balance 2026-08-18: T3 → T4; owner batch 2026-09-24: back to T3
    attack: 4,
    health: 3,
    keywords: [],
    // Owner rework 2026-08-18: the buff is now Dragon-scoped and grants Health too (+2/+3), via the `tribe`
    // filter on `spellCastBuffAll`. Owner batch 2026-09-24: +2/+3 → +2/+1. Owner 2026-11-15: +2/+1 → +2/+2.
    effects: [
      { on: 'spellCast', do: 'spellCastBuffAll', params: { tribe: 'dragon', attack: 2, health: 2 } },
    ],
    text: 'Whenever you cast a **Shop spell**, give your **Dragons +2/+2**.',
    goldenText: 'Whenever you cast a **Shop spell**, give your **Dragons +4/+4**.',
  },
  {
    // Recursion, on tempo: replay whatever you just cast. Reads `lastSpellCastId` (already tracked for the
    // Steward of Spells rune), so casting BEFORE playing this is the whole skill.
    id: 'd2_recaller',
    name: 'Recaller',
    tribe: 'dragon',
    tier: 4,
    attack: 3,
    health: 4,
    keywords: [],
    effects: [{ on: 'onPlay', do: 'battlecryCopyCastSpell', params: { which: 'last', count: 1 } }],
    text: '**Shout:** get a copy of the last **Shop spell** you cast this turn.',
    goldenText: '**Shout:** get **2** copies of the last **Shop spell** you cast this turn.',
  },
  {
    // A Shout that FETCHES another Shout — the tribe's engine piece for a Shout-heavy build. "Shout Dragon"
    // means a Dragon with an `onPlay`, which deliberately excludes payoff cards like Karwind that only WATCH
    // Shouts without having one (owner ruling 2026-07-25). Tier-capped by the shop like every other random get.
    id: 'd2_blazingkeeper',
    name: 'Warpath', // renamed 2026-07-29, then from 'Commander Warpath' 2026-10-09 (owner); id unchanged so saved runs and pool boards still resolve
    tribe: 'dragon',
    tier: 5,
    attack: 5,
    health: 3,
    keywords: [],
    effects: [{ on: 'onPlay', do: 'battlecryGrantMinion', params: { cardId: 'd2_broodwhelp', count: 1 } }],
    text: '**Shout:** get a **Brood Whelp**.',
    goldenText: '**Shout:** get **2 Brood Whelps**.',
  },
  {
    // The tribe capstone: a Shout-multiplying aura for the Shout half of the tribe.
    id: 'd2_orivax',
    name: 'Orivax',
    tribe: 'dragon',
    tier: 7,
    attack: 10,
    health: 14,
    keywords: [],
    effects: [],
    // Owner batch 2026-10-07: renamed (was "Orivax, the Spellchoir"; the id stays) and reworked into a BOARD AURA.
    // "While on board": it works only while Orivax is on your board (it used to be a Choose One granting the
    // permanent `shoutExtraAlways` run mode / the first-spell triple; both factories stay for old saves + replays).
    // `shoutExtraAura` folds into the SAME channel as Rune of the Choir in both phases, so the two ADD. Golden
    // doubles the extra (+4), every copy stacks (owner vocabulary rule 2026-08-28 for "additional times").
    shoutExtraAura: 2,
    text: 'Your **Shouts** trigger **2** additional times.',
    goldenText: 'Your **Shouts** trigger **4** additional times.',
  },
  {
    // Owner add 2026-08-11 (renamed Herzog → Vaultkeeper 2026-08-12; the id stays — saved runs store ids). A
    // Dragon-tempo payoff whose per-play grant SCALES RETROACTIVELY with your lifetime spell count: +2/+2 per Dragon
    // at base, climbing +2/+2 every 4 SPELLS cast this game (Shop Spells + Rubies, owner 2026-08-15). Live text folds
    // in the current grant and the countdown (`herzogText`).
    // OWNER REVERT 2026-11-14 (R-VAULT-02): back EXACTLY to this 2026-08-15..2026-10-10 form, after three reworks
    // (10-10 the Attack-gain pulse, 10-13 the self-improving gain, 10-20 the Dwarf/Dragon run-wide play tally). The
    // 10-20 factory (`tribePlayedGainSelfImproving`) and its `tribeUnionPlays` tally have no card now and stay dormant.
    id: 'd2_herzog',
    name: 'Vaultkeeper',
    tribe: 'dragon',
    tier: 6,
    attack: 6,
    health: 10,
    keywords: [],
    effects: [{ on: 'onSummon', do: 'onTribePlayedBuffSelfPerSpell', params: { tribe: 'dragon', base: 2, per: 4 } }],
    text: 'Gain **+2/+2** whenever you play a **Dragon**. Improves **+2/+2** for every **4 spells** cast this game.',
    goldenText: 'Gain **+4/+4** whenever you play a **Dragon**. Improves **+4/+4** for every **4 spells** cast this game.',
  },
  {
    // Owner add 2026-08-14, respec 2026-08-17. The Dragon line's PERMANENCE card: a warded T4 whose Start of
    // Combat buffs the whole flight, and whose Engrave is a LIVE ADJACENCY AURA rather than a one-shot grant.
    // The aura is evaluated in `ctx.buff` at the moment stats are gained (see `auraEngraved` in simulate.ts),
    // which is what makes "while alive and adjacent" literally true: a neighbour keeps the gains it made
    // beside a living Transcendant and nothing it gains after Transcendant dies. Its own +3/+3 is engraved for
    // its neighbours for free, since Transcendant is trivially alive when its own SoC resolves. Every other
    // Dragon still gets the +3/+3, it just doesn't keep it. Golden doubles the buff, not the Engrave.
    id: 'd2_transcendence',
    name: 'Transcendant',
    tribe: 'dragon',
    tier: 4,
    attack: 3,
    health: 4,
    // Owner rework 2026-08-18: the Start-of-Combat buff (and the `SC` pill) are GONE — it is now purely a warded
    // Engrave anchor. The aura is a LIVE ADJACENCY read in `ctx.buff` (`nb.cardId === 'd2_transcendence'` in
    // simulate.ts), independent of any effect or the `SC` keyword, so removing the effect leaves the Engrave intact.
    keywords: ['DS'], // Ward
    effects: [],
    text: '**Ward.** Adjacent **Dragons** are **Engraved**.',
    goldenText: '**Ward.** Adjacent **Dragons** are **Engraved** and gain **2× stats** in combat.',
  },

  // ── Owner add 2026-08-18: eight new Dragons (Shout-trigger + spell-cast lines) ────────────────────────────
  {
    // A cheap early Shout that pushes the flight — includes itself (owner default for "your Dragons").
    id: 'd2_broodfire',
    name: 'Broodfire',
    tribe: 'dragon',
    tier: 2,
    attack: 2,
    health: 4,
    keywords: [],
    // Owner balance batch 2026-10-10: +2/+2 → +3/+2.
    effects: [{ on: 'onPlay', do: 'battlecryBuffTribe', params: { tribe: 'dragon', attack: 3, health: 2 } }],
    text: '**Shout:** give your **Dragons +3/+2**.',
    goldenText: '**Shout:** give your **Dragons +6/+4**.',
  },
  {
    // Tier-1 Rally that feeds on Shop spells (owner 2026-11-15): each swing grows it by +1/+1 for every Shop spell
    // (R-SHOPSPELL-01) cast this turn, live in combat. None cast, no gain. Golden doubles the step.
    id: 'd2_cinderchef',
    name: 'Cinderchef',
    tribe: 'dragon',
    tier: 1,
    attack: 1,
    health: 3,
    keywords: ['RL'],
    effects: [{ on: 'onAttack', do: 'rallyBuffSelf', params: { attack: 1, health: 1, perShopSpell: true } }],
    text: '**Rally:** gain **+1/+1** for each **Shop spell** cast this turn.',
    goldenText: '**Rally:** gain **+2/+2** for each **Shop spell** cast this turn.',
  },
  {
    // A Shout-fetcher on a Rally: each swing hands you a random SHOUT minion (a minion with a real Shout),
    // tier-capped by the pool. Golden gets two.
    id: 'd2_roarcollector',
    name: 'Roarcollector',
    tribe: 'dragon',
    tier: 4,
    attack: 4,
    health: 6,
    keywords: ['RL'],
    effects: [{ on: 'onAttack', do: 'rallyGrantRandomShoutMinion', params: {} }],
    text: '**Rally:** get a random **Shout** minion.',
    goldenText: '**Rally:** get **2** random **Shout** minions.',
  },
  {
    // Casts a REAL Dragonflame on each swing (in-combat, fires spell watchers). Golden casts it twice. Names
    // the spell and lets its hover-preview show the live value (sanctioned exception, owner ruling 2026-07-15).
    id: 'd2_flamebeat',
    name: 'Flamebeat Drake',
    tribe: 'dragon',
    tier: 5,
    attack: 6,
    health: 5,
    keywords: ['RL'],
    effects: [{ on: 'onAttack', do: 'rallyCastNamedSpell', params: { spellId: 'sp_dragonflame' } }],
    text: '**Rally:** cast **Dragonflame**.',
    goldenText: '**Rally:** cast **Dragonflame** twice.',
  },
  {
    // Turns a sale into a spell for the recursion line. Uses the same random-spell grant as Scalefeather, on the
    // self-sell trigger. Golden gets two.
    id: 'd2_riverdrake',
    name: 'Riverback', // was 'River Drake' (owner 2026-10-09); id unchanged
    tribe: 'dragon',
    tier: 3,
    attack: 4,
    health: 3,
    keywords: [],
    // Owner balance batch 2026-10-10: a random Spell → a Dragonflame (the trigger-agnostic named-spell grant).
    effects: [{ on: 'onSell', do: 'battlecryGrantSpell', params: { spellId: 'sp_dragonflame', count: 1 } }],
    text: '**Sell:** get a **Dragonflame**.',
    goldenText: '**Sell:** get **2 Dragonflames**.',
  },
  {
    // A board-wide Dragonflame engine: every Dragon's swing (its own included) casts Dragonflame. Golden casts
    // twice per attack.
    id: 'd2_warflame',
    name: 'Captain Flamus', // was 'Warflame' (owner 2026-10-09); id unchanged
    tribe: 'dragon',
    tier: 6,
    attack: 5,
    health: 8,
    keywords: ['CR'],
    critChance: 0.5,
    effects: [{ on: 'onAttack', do: 'onTribeAttackCastNamedSpell', params: { tribe: 'dragon', spellId: 'sp_dragonflame' } }],
    text: '**Critical Strike (50%).** When a friendly **Dragon** attacks, cast **Dragonflame**.',
    goldenText: '**Critical Strike (50%).** When a friendly **Dragon** attacks, cast **Dragonflame** twice.',
  },
  {
    // Seeds the Flutter combo — hand a Flutter to pump a Dragon into a Flurry threat. Golden gets two.
    id: 'd2_flutterdrake',
    name: 'Flutterbutter', // was 'Flutterdrake' (owner 2026-10-09); id unchanged
    tribe: 'dragon',
    tier: 4, // owner batch 2026-09-24: T5 → T4
    attack: 4,
    health: 3,
    keywords: [],
    effects: [{ on: 'onPlay', do: 'battlecryGrantSpell', params: { spellId: 'sp_flutter', count: 1 } }],
    text: '**Shout:** get a **Flutter**.',
    goldenText: '**Shout:** get **2 Flutters**.',
  },
  {
    // -- RUNE-ONLY (Source: Rune), owner batch 2026-08-20 --------------------------------------------------
    // SKYBOUND ASCENDANT - a tier-up machine pointed at ONE slot, so the decision is who you seat to its left.
    // Strange Revision's transform stepped a tier UP: the neighbour keeps whatever it had gained above its old
    // base, so a heavily-buffed body is upgraded rather than reset. The ceiling is the RUN's own
    // (`hasTier7Access`), so Tier 7 only appears on a Summit run; a neighbour already at the ceiling re-rolls
    // there instead of doing nothing.
    id: 'd2_ascendant',
    name: 'Skybound Ascendant',
    tribe: 'dragon',
    tier: 5,
    attack: 5,
    health: 7,
    keywords: [],
    token: true, // forge-only: Source = Rune
    effects: [{ on: 'endOfTurn', do: 'endOfTurnTransformLeftTierUp' }],
    text: '**End of Turn:** transform the minion to the **left** into a random minion **one Tier higher** (up to **Tier 7**).',
    goldenText: '**End of Turn:** transform the **2 minions** to the **left** into random minions **one Tier higher** (up to **Tier 7**).',
  },
  {
    // Owner batch 2026-09-24. A targeted Dragon Shout on the Twilight Emissary / Brood Whelp convention:
    // `target: 'friendly'` + `targetTribe: 'dragon'` drive the pick, `battlecryBuffTarget` applies it; a
    // re-fire with no target picks a RANDOM other Dragon (R-TARGET-07). Golden doubles the grant.
    id: 'd2_humphry',
    name: 'Humphry',
    tribe: 'dragon',
    tier: 3,
    attack: 3,
    health: 5,
    keywords: [],
    target: 'friendly',
    targetTribe: 'dragon',
    // Owner ruling 2026-09-24: "make humphry - Shout: Give a friendly Dragon +5/+5" (was +3/+4).
    // Owner balance batch 2026-10-10: "+2/+2 for every Dragon played this turn" — ONE lump buff (R-REPEAT-01's
    // LUMP pattern) whose size is the count of Dragons played this turn, Humphry's own play included, so the first
    // Dragon of the turn gives +2/+2 and the second +4/+4 (R-HUMPHRY-01). `perPlayedTribe` is the count. Live
    // "(+X/+Y)" via cardText's perPlayedTargetText. Gilded +4/+4 per Dragon.
    // Owner balance 2026-11-06: baseline and step both +3/+3 (gilded +6/+6).
    effects: [{ on: 'onPlay', do: 'battlecryBuffTarget', params: { attack: 3, health: 3, perPlayedTribe: 'dragon' } }],
    // Owner fix 2026-10-10: "humphry should buff +2/+2 baseline, not 0/0 baseline" — the +2/+2 is a baseline, and each
    // OTHER Dragon played this turn adds +2/+2 (R-HUMPHRY-01). Text names both halves so it says what the card does.
    text: '**Shout:** give a friendly **Dragon +3/+3**, plus **+3/+3** for every other **Dragon** played this turn.',
    goldenText: '**Shout:** give a friendly **Dragon +6/+6**, plus **+6/+6** for every other **Dragon** played this turn.',
  },
  // ── Owner add 2026-10-10: two Dragons APPENDED at the end of the Dragon list (owner: "append both at the END of Set 2's
  //    Dragon pool so seeds don't shift"). They are the two halves of an End of Turn / Shout loop, so both carry a
  //    re-entrancy guard (R-ROOMWORKS-01, see recruit.ts `SHOUT_EOT_CHAIN`). ──
  {
    // A TARGETED Shout (owner: "you PICK the target"): only a friendly minion with an End of Turn effect is a legal
    // pick (`targetHasEndOfTurn`, enforced by the reducer and mirrored by the aim UI). It replays that minion's End of
    // Turn through the shared `replayEndOfTurn` path (Chronos repeats, the End-of-Turn objective). A re-fire with no
    // chosen target (Drakko's extra fire, Dawnclaw in combat) picks a RANDOM legal minion (R-TARGET-07). In combat the
    // End of Turn resolves live (`replayCombatEndOfTurn`, R-ROOMWORKS-02).
    // Gilded triggers it twice.
    id: 'd2_roomworks',
    name: 'Roomworks',
    tribe: 'dragon',
    tier: 4, // owner balance 2026-11-06: T3 → T4
    attack: 4,
    health: 3,
    keywords: [],
    target: 'friendly',
    targetHasEndOfTurn: true,
    effects: [{ on: 'onPlay', do: 'battlecryReplayTargetEndOfTurn', params: {} }],
    text: "**Shout:** trigger a friendly minion's **End of Turn** effect.",
    goldenText: "**Shout:** trigger a friendly minion's **End of Turn** effect twice.",
  },
  {
    // End of Turn: trigger every OTHER friendly Shout minion's Shout, left to right, EXCEPT Roomworks (owner text).
    // Moira's `endOfTurnTriggerShouts` (archived card, live factory) with the new `exclude` list. Gilded twice.
    id: 'd2_shrieker',
    name: 'Shrieker',
    tribe: 'dragon',
    tier: 5,
    attack: 5,
    health: 4,
    keywords: [],
    effects: [{ on: 'endOfTurn', do: 'endOfTurnTriggerShouts', params: { exclude: ['d2_roomworks'] } }],
    text: "**End of Turn:** trigger your minions' **Shouts**. (Except **Roomworks**)",
    goldenText: "**End of Turn:** trigger your minions' **Shouts** twice. (Except **Roomworks**)",
  },
];

/**
 * Rune-granted Dragons (owner batch 2026-10-07) — forge-only, so `token: true` (the `SET2_DWARF_RUNE_MINIONS`
 * convention: "Source: Rune" is never drawn from the tavern). Reached through the Runeforge and nowhere else.
 */
export const SET2_DRAGON_RUNE_MINIONS: CardDef[] = [
  {
    // Rune of the Flaming Dragon's body. Every Shout you trigger (played, re-fired, or a real-time combat Shout:
    // "a triggered Shout is a Shout", #1933) CASTS Dragonflame through the phase's real cast pipeline, so it is a
    // genuine spell cast for the cast counters and spell watchers. Gilded casts twice (the cast-a-named-spell
    // convention: Flamebeat Drake, Warflame). Dragonflame names its spell, so its hover shows the live value
    // (the owner's 2026-07-15 named-spell exception) instead of the minion restating it.
    id: 'd2_firebird',
    name: 'Firebird',
    tribe: 'dragon',
    tier: 6,
    attack: 6,
    health: 9,
    keywords: [],
    token: true, // forge-only: Source = Rune of the Flaming Dragon
    effects: [{ on: 'battlecryTriggered', do: 'onBattlecryCastNamedSpell', params: { spellId: 'sp_dragonflame' } }],
    text: 'When you trigger a **Shout**, cast **Dragonflame**.',
    goldenText: 'When you trigger a **Shout**, cast **Dragonflame** twice.',
  },
];

/**
 * THE OUTSKIRTS 32, DRAGONS (owner batch 2026-11-29). Seven drawable Dragons and two evolved forms, in their own list
 * so the set manifest appends them at the very end of set 2's `own` (declaration order drives seeded pool picks).
 *
 * Owner rule for this batch: no Dragon spell or Dragon effect here damages enemies. Every cast below is Lantern Light
 * (a buff), cast for real through each phase's cast pipeline, so a combat cast counts for "spells cast in combat"
 * (Flashover's own Quest, Queen Morro). Lantern Light is named and its hover shows the live value (the owner's
 * 2026-07-15 named-spell exception).
 */
export const SET2_DRAGONS_1129: CardDef[] = [
  {
    // The self-sell trigger on the random-spell grant Scalefeather's Shout uses, pinned to Tier 1. Gilded: two.
    id: 'd2_scrollrunt',
    name: 'Scroll Runt',
    tribe: 'dragon',
    tier: 1,
    attack: 2,
    health: 2,
    keywords: [],
    effects: [{ on: 'onSell', do: 'battlecryGrantRandomSpell', params: { count: 1, tier: 1 } }],
    text: '**Sell:** get a random **Tier 1** spell.',
    goldenText: '**Sell:** get **2** random **Tier 1** spells.',
  },
  {
    // Echo: a real Lantern Light cast on a random OTHER friendly Dragon (one seeded pick). No Dragon, no cast. Gilded
    // casts it twice on that Dragon.
    id: 'd2_spark',
    name: 'Spark',
    tribe: 'dragon',
    tier: 1,
    attack: 2,
    health: 1,
    keywords: [],
    effects: [{ on: 'onDeath', do: 'deathrattleCastNamedSpellOnRandomTribe', params: { spellId: 'lanternlight', tribe: 'dragon' } }],
    text: '**Echo:** cast **Lantern Light** on a random friendly Dragon.',
    goldenText: '**Echo:** cast **Lantern Light** twice on a random friendly Dragon.',
  },
  {
    // Rally: a real Lantern Light cast on itself, every swing. Gilded casts it twice.
    id: 'd2_sparkscale',
    name: 'Sparkscale',
    tribe: 'dragon',
    tier: 2,
    attack: 2,
    health: 3,
    keywords: ['RL'],
    effects: [{ on: 'onAttack', do: 'rallyCastNamedSpellOnSelf', params: { spellId: 'lanternlight' } }],
    text: '**Rally:** cast **Lantern Light** on this.',
    goldenText: '**Rally:** cast **Lantern Light** on this twice.',
  },
  {
    // QUEST (shout): every Shout fire on your side counts, in the Shop, at End of Turn and in combat. Its own play is
    // never counted (the Quest rule).
    id: 'd2_towncrier',
    name: 'Town Crier',
    tribe: 'dragon',
    tier: 2,
    attack: 2,
    health: 4,
    keywords: [],
    effects: [],
    quest: { goal: { kind: 'shout', count: 3 }, reward: { kind: 'evolve', into: 'd2_herald' } },
    text: '**Quest:** trigger **3 Shouts**. **Reward:** evolve into **Herald**: **End of Turn:** get a **Brood Whelp**.',
    goldenText: '**Quest:** trigger **3 Shouts**. **Reward:** evolve into **Herald**: **End of Turn:** get **2 Brood Whelps**.',
  },
  {
    // TOWN CRIER'S EVOLVED FORM. The named-minion grant Warpath's Shout uses, on the End of Turn trigger.
    id: 'd2_herald',
    name: 'Herald',
    tribe: 'dragon',
    tier: 2,
    attack: 2,
    health: 4,
    keywords: [],
    token: true, // reached only through Town Crier's Quest
    effects: [{ on: 'endOfTurn', do: 'battlecryGrantMinion', params: { cardId: 'd2_broodwhelp', count: 1 } }],
    text: '**End of Turn:** get a **Brood Whelp**.',
    goldenText: '**End of Turn:** get **2 Brood Whelps**.',
  },
  {
    // EQUIP: a Discover of Shop spells at EXACTLY your Shop tier (the nearest lower tier that has spells when yours has
    // none). Gilded: two Discovers.
    id: 'd2_hoardkeeper',
    name: 'Hoardkeeper',
    tribe: 'dragon',
    tier: 5,
    attack: 5,
    health: 6,
    keywords: [],
    effects: [{ on: 'equip', do: 'grantEquipment', params: { equipmentId: 'hoard' } }],
    text: '**Equip Hoard (2): Discover** a Shop spell of your Shop Tier.',
    goldenText: '**Equip Hoard (2): Discover** a Shop spell of your Shop Tier, twice.',
  },
  {
    // QUEST (spells cast in combat by your side). The "becomes" reward is an evolve into a form with the same name.
    id: 'd2_flashover',
    name: 'Flashover',
    tribe: 'dragon',
    tier: 6,
    attack: 7,
    health: 7,
    keywords: [],
    effects: [],
    quest: { goal: { kind: 'spellCombat', count: 12 }, reward: { kind: 'evolve', into: 'd2_flashover_lit' } },
    text: '**Quest:** cast **12 spells** in combat. **Reward:** becomes: When a friendly Dragon gains Health, it gains that much Attack.',
    goldenText: '**Quest:** cast **12 spells** in combat. **Reward:** becomes: When a friendly Dragon gains Health, it gains **double** that much Attack.',
  },
  {
    // FLASHOVER'S BECOMES-FORM (same name). `tribeHealthGainAlsoAttack` is a passive marker read at the one place each
    // phase's stat gains land (`ctx.buff` in combat, `addBuff` in the Shop): a board Dragon that gains Health gains
    // that much Attack per Flashover you control (a Gilded one counts twice). The Attack it gives never triggers
    // another Flashover.
    id: 'd2_flashover_lit',
    name: 'Flashover',
    tribe: 'dragon',
    tier: 6,
    attack: 7,
    health: 7,
    keywords: [],
    token: true, // reached only through Flashover's Quest
    effects: [{ on: 'passive', do: 'tribeHealthGainAlsoAttack', params: { tribe: 'dragon' } }],
    text: 'When a friendly Dragon gains Health, it gains that much Attack.',
    goldenText: 'When a friendly Dragon gains Health, it gains **double** that much Attack.',
  },
  {
    // Two halves. The gain is Ember Whelp's Shout watcher (`battlecryTriggered`: every Shout fire, both phases) with
    // an improving size; the improve is a cards-played meter (`cardsPlayed`, every 4, per copy, carried across turns).
    // The size it gives right now is printed (`shoutGainImprovingText`).
    id: 'd2_sunscale',
    name: 'Sunscale',
    tribe: 'dragon',
    tier: 6,
    attack: 6,
    health: 8,
    keywords: [],
    effects: [
      { on: 'battlecryTriggered', do: 'onBattlecryBuffSelfImproving', params: { attack: 2, health: 2 } },
      { on: 'cardsPlayed', do: 'cardsPlayedImproveSelf', params: { every: 4, attack: 2, health: 2 } },
    ],
    text: 'After you trigger a **Shout**, this gains **+2/+2**. When you play **4 cards**, improve this by **+2/+2**.',
    goldenText: 'After you trigger a **Shout**, this gains **+4/+4**. When you play **4 cards**, improve this by **+4/+4**.',
  },
];
