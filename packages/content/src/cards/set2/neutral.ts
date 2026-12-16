import type { CardDef } from '@game/core';

/**
 * Set 2's OWN neutral minions (owner roster 2026-07-25) — the seven that don't already exist in set 1. The other
 * 21 names on that roster are set-1 neutrals carried over unchanged via `SET1_NEUTRALS_IN_SET2` in `sets.ts`.
 *
 * Set-2-only by construction: they live in this file, so they reach the pool through `SETS.set2.own` and are
 * never visible to a set-1 run.
 */
export const SET2_NEUTRAL: CardDef[] = [
  {
    // The spell-power enabler for a spell build, as a Choose One so you commit to the axis you need. Both
    // options are the same factory with mirrored params.
    id: 'n2_spellsword',
    name: 'Spellsword', // was 'Coppercoat Spellsword' (owner 2026-10-09: too long for the gilded name); id unchanged
    tribe: 'neutral',
    tier: 2,
    attack: 3,
    health: 4,
    keywords: [],
    effects: [],
    chooseOne: [
      { text: 'Give your Shop spells **+1 Attack**.',
        goldenText: 'Give your Shop spells **+2 Attack**.',
        effects: [{ on: 'onPlay', do: 'battlecryGrantSpellPowerRun', params: { attack: 1, health: 0 } }] },
      { text: 'Give your Shop spells **+1 Health**.',
        goldenText: 'Give your Shop spells **+2 Health**.',
        effects: [{ on: 'onPlay', do: 'battlecryGrantSpellPowerRun', params: { attack: 0, health: 1 } }] },
    ],
    // Phrased like the set's other Choose Ones: no "— Shout" qualifier. It's a legitimate KEYWORD rather than a
    // flavour name, but the dash form reads the same as the flavour labels the owner had stripped, and a Choose
    // One already implies it resolves on play.
    text: '**Choose One:** give your Shop spells **+1 Attack** or **+1 Health**.',
    goldenText: '**Choose One:** give your Shop spells **+2 Attack** or **+2 Health**.',
  },
  {
    // A cadence engine that rewards board ARRANGEMENT: what it copies is whatever you seat to its left.
    id: 'n2_bellringer',
    name: 'Bellringer Voss',
    tribe: 'neutral',
    tier: 4, // owner balance 2026-08-18: T5 → T4
    attack: 4,
    health: 4,
    keywords: [],
    effects: [{ on: 'endOfTurn', do: 'endOfTurnCopyNeighbour', params: { every: 2 } }],
    // THE ARMED MODEL (owner ruling 2026-12-03, R-VOSS-ARMED-01): he arms at one End of Turn and copies at the next.
    text: '**End of Turn:** if **armed**, get a plain copy of the minion to the **left**, then disarm. If not, arm. (Every **2** turns.)',
    goldenText: '**End of Turn:** if **armed**, get a plain copy of **adjacent** minions, then disarm. If not, arm. (Every **2** turns.)',
  },
  {
    // CONDUCTOR — a positional Shout whose improvement is RUN-WIDE (owner 2026-10-24: "every played conductor
    // should buff every other conductor's buff. so if one conductor is played, the next conductor found gets the
    // increases buff from it" + "it improves by +3/+3 each trigger of the shout"). Each trigger of ANY Conductor's
    // Shout (a play, a Moira / Ryme / Dawnclaw / hero-power re-fire, a combat re-fire) grants its adjacent minions
    // +(3 + N)/+(3 + N) and THEN raises the run-wide N (`conductorBuff`) by `step` (× Rune of Mastery), so every
    // Conductor (Shop, hand, board, one found later) grants more. In combat the adjacent grant is combat-only but
    // the step carries back (owner 2026-10-24). Gilded doubles the applied grant, not the step. Replaces the
    // 2026-09-23 per-copy accrual. Live grant: cardText's conductorText.
    id: 'n2_conductor',
    name: 'Conductor',
    tribe: 'neutral',
    tier: 3, // owner balance batch 2026-10-10: T4 → T3
    attack: 2,
    health: 4,
    keywords: [],
    // Owner balance 2026-12-02 ("reduce conductor's buff to 2/2 from 3/3"): the adjacent grant +3/+3 -> +2/+2 (Gilded
    // +4/+4). Owner follow-up the same day ("Gilded conductor isn't improving the improve text ... should be 4/4 under
    // the new values"): the improve step is +2/+2 too, and Gilded doubles it (+4/+4).
    // Owner balance 2026-12-05 (R-CONDUCTOR-PER-PLAYED-01): "Improves for every Conductor played this game" — the grant
    // grows by `step` (+2/+2) for every Conductor PLAYED, not on each Shout trigger. Gilded doubles the whole grant.
    effects: [{ on: 'onPlay', do: 'battlecryConductorAdjacent', params: { attack: 2, health: 2, step: 2 } }],
    text: '**Shout:** give adjacent minions **+2/+2**. Improves for every Conductor played this game.',
    goldenText: '**Shout:** give adjacent minions **+4/+4**. Improves for every Conductor played this game.',
  },
  {
    // Echo: its death hands Ward to two survivors — a body that trades early and leaves the line tougher than
    // it found it (owner change 2026-07-25, replacing a positional Start of Combat).
    id: 'n2_lastlight',
    name: 'Lastlight',
    tribe: 'neutral',
    tier: 3, // owner balance 2026-08-18: T4 → T3
    attack: 3,
    health: 2,
    keywords: [],
    effects: [{ on: 'onDeath', do: 'deathrattleGrantWardRandom', params: { count: 2 } }],
    text: '**Echo:** give **2** friendly minions **Ward**.',
    goldenText: '**Echo:** give **4** friendly minions **Ward**.',
  },
  {
    // Owner rework 2026-07-29: was Pouchpincher (T2 4/2, "Shout: get a Gold Pouch"). The roster's Cheap Date is a
    // different card entirely — a T1 body whose value is in SELLING it, so it rewards churning the early shop
    // rather than holding a board slot. `onSell` fires when THIS minion is sold; `battlecryGainRandomMinion` is
    // trigger-agnostic, so no new factory is needed.
    id: 'k_pouchpincher',
    name: 'Cheap Date',
    tribe: 'neutral',
    tier: 1,
    attack: 1,
    health: 1,
    keywords: [],
    effects: [{ on: 'onSell', do: 'battlecryGainRandomMinion', params: { tier: 1, count: 1 } }],
    text: '**Sell:** get a random **Tier 1** minion.',
    goldenText: '**Sell:** get **2** random **Tier 1** minions.',
  },
  {
    // Owner add 2026-07-28 — the set's ALL-TYPE minion (Taurus was pulled from set 2 earlier in this batch, so
    // the slot was empty). `universalTribe` makes it count as every tribe: it takes buffs from every tribal
    // source, and it is itself "a minion of every type", which is why it always collects its own Rally payout.
    //
    // Tier 6 / 4-5 stats are MY call, not the owner's — the spec gave the effect only. It sits where the other
    // build-around all-type bodies do, with a body small enough that the permanent Rally scaling is the reason
    // to play it. Flag for tuning.
    id: 'n2_paragon',
    name: 'Paragon',
    tribe: 'neutral',
    tier: 5,
    attack: 6,
    health: 6,
    keywords: [],
    universalTribe: true,
    // Owner rework 2026-09-18: +5/+5 (was +4/+4). One minion per tribe you field, the LEFT-MOST (owner 2026-12-16; was random); permanent.
    // Owner rework 2026-12-14 (every set): +3/+3, and every Rally improves this copy by +3/+3 for the rest of the game
    // (3/3, 6/6, 9/9...). Owner: the improve step is the base grant, and a fight's improvement carries home.
    effects: [{ on: 'onAttack', do: 'onRallyBuffOnePerTribe', params: { attack: 3, health: 3, improve: 3 } }],
    // Owner wording 2026-12-15 (text only).
    text: 'Whenever you trigger a **Rally**, give a friendly minion of each type **+3/+3** permanently and improve this.',
    goldenText: 'Whenever you trigger a **Rally**, give a friendly minion of each type **+6/+6** permanently and improve this.',
  },
  {
    // Owner add 2026-08-18: a cheaper, lower-tier Paragon — an all-type Rally payoff that spreads a buff over
    // one minion of every type. Same `onRallyBuffOnePerTribe` factory (gild doubles).
    // Owner rebalance 2026-09-01: +2/+3 → +3/+3, and the buff is no longer PERMANENT (`permanent: false`) —
    // a bigger swing that lasts the fight, which is what separates it from Paragon at T3 rather than it being
    // simply a smaller Paragon.
    // Owner fix 2026-09-03: `selfOnly: true` — Standard Bearer prints "**Rally:**" (its OWN rally), so it must
    // NOT fire as a watcher on every ally's Rally the way Paragon does. Without the flag the shared
    // `onRallyBuffOnePerTribe` watcher dispatch buffed on every friendly Rally attack (owner bug report).
    id: 'n2_standardbearer',
    name: 'Standard Bearer',
    tribe: 'neutral',
    tier: 3,
    attack: 3,
    health: 5,
    keywords: ['RL'],
    universalTribe: true,
    effects: [{ on: 'onAttack', do: 'onRallyBuffOnePerTribe', params: { attack: 3, health: 3, permanent: false, selfOnly: true } }],
    text: '**Rally:** give a minion of **each type** **+3/+3**.',
    goldenText: '**Rally:** give a minion of **each type** **+6/+6**.',
  },
  {
    // Owner roster addition 2026-07-29 (un-archived + T6 → T5, owner 2026-08-18). OWNER BALANCE BATCH 2026-10-10:
    // Tier 6, and the Choose One is GONE — it is now only the old branch A at +6/+6. The effect carries no `option`
    // gate, so it fires for every copy, including an old save whose body recorded `chosenOption: 1` (the retired
    // Growth branch): that body now does the new thing instead of nothing. The alt art became a Fatecarver SKIN
    // (`skin_fatecarver_1`, progression cosmetics).
    id: 'n2_fatecarver',
    name: 'Fatecarver',
    tribe: 'neutral',
    tier: 6, // owner balance 2026-08-18: T6 → T5; owner batch 2026-10-10: T5 → T6
    attack: 8,
    health: 9,
    keywords: [],
    effects: [
      { on: 'spellCast', do: 'onSpellCastBuffOnePerTribe', params: { attack: 7, health: 7 } },
    ],
    text: 'When you cast a **Shop Spell**, give a friendly minion of each type **+7/+7**.',
    goldenText: 'When you cast a **Shop Spell**, give a friendly minion of each type **+14/+14**.',
  },
  // ── RUNE-ONLY (Source: Rune), owner batch 2026-08-20 ──────────────────────────────────────────────────
  // Every card in this block is `token: true` for the same reason `dw_baal` is: the roster marks them
  // Source = Rune, so they ride the set pool for resolution (an id must resolve) but are never drawable.
  {
    // DEEPWATER CHEF — one card that hands you the whole curve at once: a T1 body to combine, a T3 to play
    // now, a T5 you probably can't afford yet. Three separate `battlecryGainRandomMinion` fires rather than
    // one factory taking a tier LIST: the primitive already pins an exact tier, and three data rows say
    // exactly what happens, in the order it happens.
    id: 'n2_deepchef',
    name: 'Deepwater Chef',
    tribe: 'neutral',
    tier: 5,
    attack: 4,
    health: 3,
    keywords: [],
    token: true, // forge-only: Source = Rune
    effects: [
      { on: 'onPlay', do: 'battlecryGainRandomMinion', params: { tier: 1, count: 1 } },
      { on: 'onPlay', do: 'battlecryGainRandomMinion', params: { tier: 3, count: 1 } },
      { on: 'onPlay', do: 'battlecryGainRandomMinion', params: { tier: 5, count: 1 } },
    ],
    text: '**Shout:** get a random **Tier 1**, **Tier 3** and **Tier 5** minion.',
    // Golden doubles the COUNT at each tier (`count × gold`), which is what the factory does — six cards, not
    // three bigger ones.
    goldenText: '**Shout:** get **2** random **Tier 1**, **Tier 3** and **Tier 5** minions.',
  },
  {
    // ANCIENT WANDERER — a 1/1 that is worth exactly what your run has cost you. The stat line IS the card, so
    // it prints its CURRENT bonus on every surface (`goldSpentScalerValue` in @game/sim, `ancientWandererText`
    // in the UI) rather than the rate alone — the hard live-text rule.
    //
    // It reads the run TOTAL, not the spend it witnessed: buying one on turn 12 is paid for the whole run
    // behind it. That is why `goldSpentScaleSelf` is a SYNCED enchant rather than a `goldSpent` threshold.
    id: 'n2_wanderer',
    name: 'Ancient Wanderer',
    tribe: 'mech',
    tier: 5,
    attack: 1,
    health: 1,
    keywords: [],
    token: true, // forge-only: Source = Rune
    // `passive` — declared but never dispatched through the bus (Deepdelve Paragon's contract):
    // `syncGoldSpentScalers` reads the effect off the card at the two moments its value can move.
    // Owner balance 2026-12-10: +1/+1 -> +2/+2 per 3 Gold (Gilded +4/+4).
    effects: [{ on: 'passive', do: 'goldSpentScaleSelf', params: { per: 3, attack: 2, health: 2 } }],
    text: 'Has **+2/+2** for every **3 Gold** you have spent this run.',
    goldenText: 'Has **+4/+4** for every **3 Gold** you have spent this run.',
  },
  {
    // CLOCKWORK ASSISTANT — a peek one rung above where you are. Reuses `battlecryDiscoverMinion` through the
    // new `tierOffset` param, so it inherits the exclude-self rule, the Drakko stacking and the Discover
    // queueing for free. The offset clamps to the random ceiling (`randomTierCeiling`, R-RANDOM-TIER7-01), so it
    // tops out at Tier 6 unless your Shop already stands at Tier 7.
    id: 'n2_clockwork',
    name: 'Clockwork Assistant',
    tribe: 'mech',
    tier: 4,
    attack: 3,
    health: 3,
    keywords: [],
    token: true, // forge-only: Source = Rune
    effects: [{ on: 'onPlay', do: 'battlecryDiscoverMinion', params: { tierOffset: 1 } }],
    text: '**Shout: Discover** a minion from **one Tier above** your Shop Tier.',
    goldenText: '**Shout: Discover 2** minions from **one Tier above** your Shop Tier.',
  },
  {
    // MUCKSLINGER — the Shout tutor. `filter: 'shout'` on the shared conjure primitive; a Shout minion is one
    // with a real `onPlay` (`hasBattlecry`), the same definition the rune rewards' `randomFilter` uses.
    id: 'n2_muckslinger',
    name: 'Muckslinger',
    tribe: 'beast',
    tier: 4,
    attack: 5,
    health: 5,
    keywords: [],
    token: true, // forge-only: Source = Rune
    // Owner balance 2026-12-10: "discover a shout minion" (was: get a random one). `filter: 'shout'` on the shared
    // Discover Shout; Gilded Discovers twice. Never itself.
    effects: [{ on: 'onPlay', do: 'battlecryDiscoverMinion', params: { filter: 'shout' } }],
    text: '**Shout:** **Discover** a **Shout** minion.',
    goldenText: '**Shout:** **Discover 2** **Shout** minions.',
  },
  {
    // TRAVELING SALESMAN — a sell payoff aimed at the triple you are one copy short of. The Discover pool is
    // built from the board at sell time, so it is a different offer every turn; a copy is a minion on the
    // board, so a lone Golden counts as exactly one (R-SALESMAN-01).
    id: 'n2_salesman',
    name: 'Traveling Salesman',
    tribe: 'neutral',
    tier: 4,
    attack: 4,
    health: 4,
    keywords: [],
    token: true, // forge-only: Source = Rune
    effects: [{ on: 'onSell', do: 'onSellDiscoverSingleton' }],
    text: '**Sell:** **Discover** a minion you control **exactly one** copy of.',
    goldenText: '**Sell:** **Discover 2** minions you control **exactly one** copy of.',
  },
  {
    // NINEFOLD BROKER — nine is the card. A big body whose real cost is that its engine RUNS OUT: the charge
    // counter is per-instance and per-run (it rides `buyTick`), so selling and re-buying does not refill it,
    // and a second Broker brings its own nine.
    id: 'n2_ninefold',
    name: 'Ninefold Broker',
    tribe: 'neutral',
    tier: 6,
    attack: 9,
    health: 9,
    keywords: [],
    token: true, // forge-only: Source = Rune
    effects: [{ on: 'onBuy', do: 'onBuyGrantSpellSameTier', params: { charges: 9, count: 1 } }],
    text: 'After you buy a minion, get a random **Shop spell** of the **same Tier**. **(9 times)**',
    // Golden doubles the CHARGES, not the payout — nine is the identity, so the gild buys more of it.
    goldenText: 'After you buy a minion, get a random **Shop spell** of the **same Tier**. **(18 times)**',
  },
  {
    // ECHO MIMIC — a combat body that gets better the worse the fight goes. Each friendly death grafts that
    // minion's Echo onto the Mimic for the rest of the combat, so by the time it dies it can be carrying a
    // whole graveyard. Nothing carries back: "this combat" is the balance lever.
    id: 'n2_echomimic',
    name: 'Echo Mimic',
    tribe: 'neutral',
    tier: 5,
    attack: 4,
    health: 7,
    keywords: [],
    token: true, // forge-only: Source = Rune
    effects: [{ on: 'onDeath', do: 'onFriendDeathGainEcho' }],
    text: 'Whenever another friendly minion dies, gain its **Echo** for the rest of combat.',
    goldenText: 'Whenever another friendly minion dies, gain its **Echo twice** for the rest of combat.',
  },
  {
    // MUSTER GENERAL — an Avenge that builds an army AND makes the army better. The improvement is permanent
    // (it rides `summonBonus`, carried back at settle), so the Troopers are 3/3 in the first fight and 6/6 by
    // the late course. Its printed "3/3 Trooper" is therefore a LIVE value — `musterTrooperText` folds the
    // current line into every surface (the hard live-text rule). Owner balance 2026-09-23: the Trooper is a
    // 3/3 (was 1/1) and the text is the short form; the +1/+1 improve step is unchanged and applies to the 3/3.
    id: 'n2_muster',
    name: 'Muster General',
    tribe: 'dwarf',
    tier: 5,
    attack: 6,
    health: 6,
    keywords: [],
    token: true, // forge-only: Source = Rune
    // Owner balance 2026-12-10: a 4/4 Trooper (was 3/3) that improves by +4/+4 (was +1/+1).
    effects: [{ on: 'avenge', do: 'avengeSummonAttackImproving', params: { count: 3, cardId: 'n2_trooper', step: 4 } }],
    text: '**Avenge (3):** summon a **4/4 Trooper** that attacks immediately, and improve your Troopers by **+4/+4**.',
    // Gilded: the Trooper is summoned GOLDEN (the summon path's `golden` flag) and the improvement steps twice.
    goldenText: '**Avenge (3):** summon a **Gilded 4/4 Trooper** that attacks immediately, and improve your Troopers by **+8/+8**.',
  },
  {
    // EVOLVING ABOMINATION — the batch's ALL-TYPE body. `universalTribe` IS the tribal line: the ALL pill on
    // the plate already says "counts as every type", so the text does NOT repeat it (owner ruling 2026-08-20,
    // the same sweep that stripped that clause from every other universal card). Its text is the Rally, full
    // stop.
    //
    // Doubling COMPOUNDS — 6/6 → 12/12 → 24/24 — and it doubles whatever it has been buffed to, so it is a
    // multiplier on your whole investment rather than a flat grant. The per-combat cap is what keeps that
    // honest.
    id: 'n2_abomination',
    name: 'Evolving Abomination',
    tribe: 'neutral',
    tier: 6,
    attack: 6,
    health: 6,
    keywords: ['RL'],
    universalTribe: true,
    token: true, // forge-only: Source = Rune
    effects: [{ on: 'onAttack', do: 'rallyDoubleSelf', params: { max: 2 } }],
    text: "**Rally:** double this minion's stats. **(Twice per combat)**",
    // Golden raises the CAP rather than the multiplier — doubling harder isn't a thing.
    goldenText: "**Rally:** double this minion's stats. **(4 times per combat)**",
  },
  {
    // YIRIN'S REFLECTOR — a hero-granted TOKEN, never drawable. `token: true` keeps it out of every shop pool
    // and Discover (the same treatment Chaos's Symbiotic Attachment gets); the only way to get one is to start
    // a run as Yirin. Its effect is Runefire's shape with a seeded random friendly instead of the neighbours.
    id: 'n2_reflector',
    name: 'Reflector',
    tribe: 'neutral',
    tier: 1,
    attack: 1,
    health: 1,
    keywords: [],
    token: true,
    effects: [
      { on: 'spellCastOnThis', do: 'onSpellCastOnThisSpreadRandom', params: { count: 1 } },
      { on: 'onRubyPlayed', do: 'onRubyPlayedSpreadRandom', params: { count: 1 } },
    ],
    // The text names RUBIES as well as spells, because the card reacts to both and they SHARE one
    // once-per-turn allowance (see the two effects above, and the `spells + rubies !== 1` guard both
    // factories use). Player report 224af0ee hit exactly that gap: two Rubies had landed on this Reflector
    // that turn, so a spell cast on it afterwards did nothing — behaving correctly, and unexplainable from a
    // card that only mentioned spells. A Ruby is not a Shop Spell, so "Spells" never covered it.
    text: 'Spells and **Rubies** cast on this **also cast** on a random friendly minion. **(Once per turn)**',
    goldenText: 'Spells and **Rubies** cast on this **also cast twice** on a random friendly minion. **(Once per turn)**',
  },  {
    // SPELLMAIDEN (owner design 2026-11-23): the Spellmaiden rune's token, never in the Shop. Selling it MULTIPLIES the
    // run's Shop spell power (`spellBonus`, the banked +A/+H every "your Shop spells have +1 Attack" card writes):
    // x2 plain, x3 Gilded (`factor` + 1 per extra gild step). The hero's amplify and board auras are not banked, so
    // they are not multiplied (`onSellMultiplySpellPower`, packages/sim/src/recruit.ts).
    id: 'n2_spellmaiden',
    name: 'Spellmaiden',
    tribe: 'neutral',
    tier: 4,
    attack: 3,
    health: 3,
    keywords: [],
    token: true, // forge-only: Source = Rune
    effects: [{ on: 'onSell', do: 'onSellMultiplySpellPower', params: { factor: 2 } }],
    text: 'When sold, **double** your **Shop spell power**.',
    goldenText: 'When sold, **triple** your **Shop spell power**.',
  },
  {
    // HUNTSMAN (owner design 2026-11-23, R-WIZENED-1123-04): the Huntsman rune's token (Set 2 and Set 3). ANY minion
    // dying, either side, a Rise or Rebirth death included, gives a LIVING Huntsman +6/+6 for good (`buffPermanent`: a
    // combat gain carries home). In the Shop (End of Turn included) each death pays double (`shopTimes`). A sale is not a
    // death. Never its own. A friend-death WATCHER, not an Echo (`DEATH_WATCHER_FACTORIES`). Gilded doubles both.
    id: 'n2_huntsman',
    name: 'Huntsman',
    tribe: 'neutral',
    tier: 6,
    attack: 12,
    health: 12,
    keywords: [],
    token: true, // forge-only: Source = Rune
    effects: [{ on: 'onDeath', do: 'onAnyDeathGainSelf', params: { attack: 6, health: 6, shopTimes: 2 } }],
    text: 'When any minion dies, gain **+6/+6** permanently. Gains **double** in the Shop.',
    goldenText: 'When any minion dies, gain **+12/+12** permanently. Gains **double** in the Shop.',
  },
];