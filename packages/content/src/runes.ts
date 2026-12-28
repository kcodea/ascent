import type { RuneDef } from '@game/core';
import { RuneDefSchema } from './schema';
import { season1RuneForks } from './runes.set6';
import { SEASON1_FORK_PREFIX } from './cards/set6/fork';

/**
 * Runes — the Basic Runeforge stock (opened by the Runesmith hero on turn 5; the Epic Runeforge — via the
 * Runeguard hero on turn 8, or the Epic Commission quest — draws from EPIC_RUNES below). The forge offers a
 * random few of these; the player buys ONE
 * for its Gold `cost` and its `reward` applies for the rest of the run (no objective — it just takes effect).
 * Each rune reuses the quest `QuestReward` application engine (see `applyQuestReward`), so a rune's effect is a
 * reward: some reuse existing kinds (combatFlag / recurringEndOfTurn / grant), some use rune-only kinds.
 *
 * These are ONLY available in the Runeforge (never in the shop / Discover / quest pool).
 */
export const RUNES: RuneDef[] = [
  {
    // GIFTS (owner design 2026-08-26). Pays out IMMEDIATELY on purchase, then every 2 turns — the same
    // "don't make them wait a turn" convention Rune of the Gilded Spark and the Long Shift both use.
    // Owner balance 2026-10-10: every 3 turns (was 2). `every` is armed onto the run at purchase.
    id: 'rune_happy_birthday',
    name: 'Happy Birthday',
    cost: 2,
    text: 'Get a random **Gift**. Repeat every **3 turns**.',
    reward: { kind: 'runeHappyBirthday', every: 3 },
  },
  {
    id: 'rune_spellslinging',
    name: 'Spellslinging',
    cost: 4, // owner 2026-10-23 -1 (was 5)
    text: 'Every **5 Gold** spent, get a random Shop spell.',
    reward: { kind: 'runeSpellDrip', per: 5 },
  },
  {
    id: 'rune_warding',
    name: 'Warding',
    cost: 2, // owner 2026-10-23 -1 (was 3)
    text: '**Start of Combat:** give your **right-most** minion **Ward** and **triple its Health**.',
    reward: { kind: 'combatFlag', flag: 'runeWarding' },
    sets: ['set1', 'set2'], // CUT FROM SET 3 (owner 2026-09-25: not on the owner's Set 3 rune list)
  },
  {
    id: 'rune_structure',
    tribes: ['mech'], // TRIBE GATE (owner tag pass 2026-09-18): the text names the tribe / its Rubies, Ales, Attachments, Imps, or it grants that tribe's minion
    name: 'Structure',
    cost: 2, // owner 2026-10-23 -1 (was 3)
    text: 'After you play an **Attachment** from hand, get a random Shop spell.',
    reward: { kind: 'runeStructure' },
    sets: ['set1'], // Fodder/Attachment/Mech/Undead mechanics — absent from set 2
  },
  {
    // Owner change 2026-07-31 (second pass): a KILL-COUNTER payoff, replacing the max-Gold-per-Slaughter
    // shape. Kills accumulate across combats; every 5th (owner balance 2026-09-23, was 6) pays a minion of the
    // board's dominant type. The threshold is `SLAYING_KILLS` in @game/sim state — the settle and the badge read it.
    id: 'rune_slaying',
    name: 'Slaying',
    cost: 2, // owner 2026-10-23 -1 (was 3)
    text: 'When you kill **5 enemies**, get a minion of your **most common type**.',
    reward: { kind: 'combatFlag', flag: 'runeSlaying' },
    sets: ['set1', 'set2'], // CUT FROM SET 3 (owner 2026-09-25: not on the owner's Set 3 rune list)
  },
  {
    id: 'rune_spending',
    name: 'Spending',
    cost: 2, // owner 2026-10-23 -1 (was 3)
    text: '**End of Turn:** give your left-most minion **+2/+3** for each Gold spent this turn.', // balance 9/23 (was +1/+2)
    reward: { kind: 'recurringEndOfTurn', effect: 'runeSpending' },
  },
  {
    id: 'rune_consumption',
    tribes: ['demon'], // TRIBE GATE (2026-09-10): Fodder is Demon content (owner 2026-09-10)
    name: 'Consumption',
    cost: 3, // owner 2026-10-23 -1 (was 4)
    text: 'Whenever you **Consume** Fodder, improve future Fodder by **+1 Attack** or **+1 Health** (random).',
    reward: { kind: 'runeConsume', attack: 1, health: 1 },
    sets: ['set1'], // Fodder/Attachment/Mech/Undead mechanics — absent from set 2
  },
  {
    // Owner 2026-08-20: ENABLED in every set (the `sets: ['set1']` gate is why it never appeared — set 1 is
    // `enabled: false`), and repriced 6 -> 4. Its Pillager is an out-of-set UNDEAD body; the owner accepted
    // that ("those minions won't be in the shop, but it's fine if they are given as rewards") — CARD_INDEX is
    // global, so the grant resolves. NOTE: the Gold-Pouch half is INERT outside set 1 (no `emberpouch` there).
    id: 'rune_pillaging',
    tribes: ['undead'], // TRIBE GATE (owner tag pass 2026-09-18): the text names the tribe / its Rubies, Ales, Attachments, Imps, or it grants that tribe's minion
    name: 'Pillaging',
    cost: 2, // balance 9/23 (was 4)
    text: 'Get a **Pillager**. Your **Gold Pouches** are worth **2 Gold** for the rest of the run.',
    previewCards: ['emberpouch'], // text names it — the forge hover shows the card
    reward: { kind: 'multi', rewards: [{ kind: 'grant', cards: ['pillager'] }, { kind: 'goldPouchValue', value: 2 }] },
    sets: ['set1', 'set2', 'set3'], // + set3 2026-11-23 (owner Set 3 rune review board: approved carryover) | was: CUT FROM SET 3 (owner 2026-09-24: named in the Set 3 rune cut list)
  },
  {
    id: 'rune_fury',
    name: 'Fury',
    cost: 2, // owner balance 2026-08-04
    text: 'Your **Avenge** effects trigger twice.',
    reward: { kind: 'combatFlag', flag: 'runeFury' },
  },
  {
    id: 'rune_summoning',
    tribes: ['demon'], // TRIBE GATE (2026-09-10): Imps are Demons (owner 2026-09-10)
    name: 'Summoning',
    cost: 1, // owner balance 2026-10-07 (was 2; balance 9/23 had it 4 → 2)
    text: 'Whenever you cast a Shop spell, improve your **Imp Aura** by **+3/+3**.', // owner 2026-10-07 (was +2/+2)
    previewCards: ['impscrap'], // text names it — the forge hover shows the card
    reward: { kind: 'runeSummoning' },
    sets: ['set1', 'set2'], // CUT FROM SET 3 (owner 2026-09-24: its tribe is not in Set 3)
  },
  {
    id: 'rune_forthcoming',
    name: 'Forthcoming',
    cost: 2,
    text: '**Start of Combat:** your left-most minion attacks immediately and gains **Ward**.',
    reward: { kind: 'combatFlag', flag: 'runeForthcoming' },
  },
  // ── Moved into the Basic forge (2026-07-10 re-batch) ──
  {
    id: 'rune_rallying',
    name: 'Rallying',
    cost: 3, // owner 2026-10-23 -1 (was 4); balance 9/23 (was 5)
    text: '**Start of Combat:** trigger your **left-most Rally** effect.',
    reward: { kind: 'combatFlag', flag: 'runeRallying' },
  },
  {
    // RENAMED from "Rune of Scale" (owner 2026-07-29): it sat one character from the epic "Rune of Scales", which
    // is a Dragon card — scales belong to Dragons, so the Gold-scaling rune is the one that moves. The ID is
    // deliberately unchanged: `ownedRunes` on saved runs stores ids, and renaming it would orphan them.
    id: 'rune_scale',
    name: 'Bulk Order',   // the owner re-confirmed Bulk Order over the sheet's "Scale" (2026-07-31)
    cost: 4, // owner 2026-10-23 -1 (was 5)
    // Owner rework 2026-09-25: "When you spend 10 gold, give 4 friendly minions +4/+4." Was every 5 Gold, 3
    // random allies +3/+3. Still a running counter that banks the remainder across turns (the `per` contract),
    // 4 random friendly minions per payout, or every one of them when fewer are on the board.
    text: 'Every **10 Gold** spent, give **4 random friendly minions +4/+4**.',
    reward: { kind: 'runeScale', count: 4, attack: 4, health: 4, per: 10 },
  },
  {
    // Shares Runic Refrain's EoT primitive — a COPY to hand, not a recast (that is Rune of Recurrence).
    id: 'rune_recollection',
    name: 'Recollection',
    cost: 2, // balance 9/23 (was 3)
    text: '**End of Turn:** get a **copy** of the first **Shop spell** you cast this turn.', // owner 2026-12-09: "it should say first shop spell" (a Gift never counts)
    reward: { kind: 'recurringEndOfTurn', effect: 'copyFirstSpell' },
    sets: ['set2', 'set3'], // + set3 2026-09-14 (rune roster handoff: mechanically compatible carryover)
  },
  {
    // Shares Open Tab's primitive (2 random Ales at End of Turn).
    id: 'rune_first_round',
    tribes: ['dwarf'], // TRIBE GATE (owner tag pass 2026-09-18): the text names the tribe / its Rubies, Ales, Attachments, Imps, or it grants that tribe's minion
    name: 'First Round',
    cost: 3, // owner balance 2026-11-06 (was 4); owner 2026-10-23 -1 (was 5); owner 2026-09-27, Set 3 rune design pass (was 4; 5 before balance 9/23)
    text: '**End of Turn:** get **2 random Dwarven Ales**.',
    reward: { kind: 'recurringEndOfTurn', effect: 'grantAles' },
    sets: ['set2', 'set3'], // Ales // + set3 2026-09-14 (rune roster handoff: mechanically compatible carryover)
  },
  {
    // Balance 9/23 (rune reworks A): 4 → 3 Shouts. The meter is CROSS-PHASE (owner: "make sure this and all
    // trackers like this work in combat too and carries count through both"): combat Shout fires advance the
    // same tick (`QuestCombatMods.shoutMeters`) and a trip mid-fight pays into the hand.
    id: 'rune_chorus',
    name: 'Chorus',
    cost: 2, // owner 2026-10-23 -1 (was 3)
    text: 'When you trigger **3 Shouts**, get a random **spell**.',
    reward: { kind: 'runeThreshold', meter: 'shout', per: 3, grantSpell: 1 },
  },
  {
    id: 'rune_overtime',
    tribes: ['dwarf'], // TRIBE GATE (owner tag pass 2026-09-18): the text names the tribe / its Rubies, Ales, Attachments, Imps, or it grants that tribe's minion
    name: 'Overtime',
    cost: 1,
    text: 'Every **12 Gold** spent, get a **Dwarven Ale**.', // balance 9/23: 15 → 12 (the badge counts x/12g)
    reward: { kind: 'runeThreshold', meter: 'gold', per: 12, grantAle: 1 },
    sets: ['set2', 'set3'], // Ales // + set3 2026-09-14 (rune roster handoff: mechanically compatible carryover)
  },
  {
    id: 'rune_infernal_ink',
    name: 'Infernal Ink',
    cost: 2, // owner 2026-10-23 -1 (was 3); owner balance 2026-08-07
    // Owner rework 2026-08-19: EVERY cast (`per: 1`) rather than every third, at +1/+1. The `shop` buff target
    // writes `tavernBuyBonus`, which is the run-wide "minions in the Shop everywhere" the owner asked for —
    // every future roll inherits it, not just the row on screen.
    text: 'Whenever you cast a **Shop Spell**, give minions in the **Shop +1/+1**.',
    reward: { kind: 'runeThreshold', meter: 'spellCast', per: 1, buff: { target: 'shop', attack: 1, health: 1 } },
    sets: ['set1', 'set2'], // CUT FROM SET 3 (owner 2026-09-25: not on the owner's Set 3 rune list)
  },
  {
    id: 'rune_showcase',
    name: 'Showcase',
    cost: 2, // owner 2026-10-23 -1 (was 3)
    // Owner 2026-08-11: the buff is now PERMANENT (accumulates on the right-most slot across refreshes, like
    // Market Tormentor) rather than decorating only the current row. See the shopRightmost branch in payRuneThreshold.
    text: 'Every **10 Gold** spent, give the **right-most minion** in the Shop **+4/+4 permanently**.',
    reward: { kind: 'runeThreshold', meter: 'gold', per: 10, buff: { target: 'shopRightmost', attack: 4, health: 4 } },
  },
  {
    // `oncePerTurn` is the whole difference from the Chorus — a Shout-heavy turn pays once, not four times.
    id: 'rune_merchants_chorus',
    name: "Merchant's Chorus",
    cost: 2, // owner 2026-10-23 -1 (was 3)
    // Owner rework 2026-08-19: EVERY Shout (`per: 1`) grants +3/+3, and the grant is scoped to THIS TURN —
    // the `shopTurn` target banks it in `tavernBuyBonusTurn`, which accumulates across every roll you make this
    // turn (so a Shout-heavy turn really does spike the row) and is wiped at the rollover. Deliberately NOT the
    // `shop` target: that one is permanent, which is what the rune used to be.
    text: 'When you trigger a **Shout**, give minions in the **Shop +3/+3** for this turn.',
    reward: { kind: 'runeThreshold', meter: 'shout', per: 1, buff: { target: 'shopTurn', attack: 3, health: 3 } },
  },
  {
    // Pure data — `rallyRepeat`/`firstEachCombat` already exists (Spark Permit, Overclocked Core).
    id: 'rune_stampede',
    name: 'Stampede',
    cost: 3, // owner 2026-10-23 -1 (was 4); balance 9/23 (was 5)
    text: 'Your **first** friendly **Rally** each combat triggers **twice**.',
    reward: { kind: 'rallyRepeat', scope: 'firstEachCombat' },
  },
  {
    id: 'rune_hatchery',
    name: 'Hatchery',
    cost: 3, // owner 2026-10-23 -1 (was 4)
    text: 'Minions summoned in **combat** have **+5/+5** and **Taunt**.', // owner rework 2026-08-03 (was Echo-only); +5/+5 owner balance 2026-09-23 (was +3/+3)
    reward: { kind: 'combatFlag', flag: 'runeHatchery' },
    sets: ['set1', 'set2', 'set3'], // + set3 2026-11-23 (owner Set 3 rune review board: approved carryover) | was: CUT FROM SET 3 (owner 2026-09-25: not on the owner's Set 3 rune list)
  },
  {
    // Reworked 2026-08-06 (owner): first TWO Rubies each turn double, 2 Rubies per turn, and buying it pays
    // the first 2 Rubies immediately (the recurringEndOfTurn Ruby effects fire once on purchase).
    // Owner Ruby batch 2026-09-24: "Your Rubies cast twice from hand. Start of Turn: get a random Ruby." — no more
    // first-2-per-turn window (EVERY Ruby played from hand casts twice, `scope: 'always'`), and the drip is ONE
    // random Ruby (all six types) at each Start of Turn (`runeRubyDrip`), the first one paid on purchase like before.
    id: 'rune_resonance',
    tribes: ['kobold'], // TRIBE GATE (owner 2026-09-18): a Ruby rune is Kobold-related — Rubies come from Kobolds
    name: 'Resonance',
    cost: 2, // owner balance 2026-11-06 (was 1); balance 9/23 (was 3)
    text: '**Start of Turn:** get a **Special Ruby**. Your **Rubies** cast twice from hand.', // owner 2026-09-25: reordered (text only)
    previewCards: ['ruby'], // text names it — the forge hover shows the card
    reward: { kind: 'multi', rewards: [{ kind: 'rubyExtraCasts', amount: 1, scope: 'always' }, { kind: 'runeRubyDrip' }] },
    sets: ['set2', 'set3'], // Rubies // + set3 2026-09-14 (rune roster handoff: mechanically compatible carryover)
  },
  {
    id: 'rune_hunger',
    tribes: ['demon'], // TRIBE GATE (2026-09-10): the text names demons on the board
    name: 'Hunger',
    cost: 4, // owner 2026-10-23 -1 (was 5); owner balance 2026-08-04
    text: '**End of Turn:** your **left-most Demon** Consumes the **right-most Shop** minion.',
    reward: { kind: 'recurringEndOfTurn', effect: 'demonEatsRightmostShop' },
    sets: ['set2'], // Consuming Shop minions is a set-2 Demon mechanic
  },
  {
    id: 'rune_blood_and_coin',
    name: 'Blood and Coin',
    cost: 2, // owner 2026-10-23 -1 (was 3)
    text: '**Avenge (4):** gain **3 Gold** next turn.', // balance 9/23: Avenge (4) (was 5; owner 2026-08-11 had moved it 4 -> 5)
    reward: { kind: 'combatFlag', flag: 'runeBloodAndCoin', amount: 3 },
    sets: ['set1', 'set2', 'set3'], // + set3 2026-11-23 (owner Set 3 rune review board: approved carryover) | was: CUT FROM SET 3 (owner 2026-09-25: not on the owner's Set 3 rune list)
  },
  {
    // A COMBAT-SUMMON trigger whose payoff lands in the Shop: the badge pulses on every friendly summon, and the
    // buff itself pays ONCE at settle (× summons) on `tavernBuyBonus` — the PERMANENT run-wide shop channel — so
    // the Shop sees one combined buff instead of a drip. Owner balance 2026-09-23: +3/+4 per summon (was +1/+1);
    // the per-summon amount is `REINVESTMENT_PER_SUMMON` in @game/sim state, `amount` is the copy count.
    id: 'rune_reinvestment',
    name: 'Reinvestment',
    cost: 4, // owner 2026-10-23 -1 (was 5)
    text: 'When you summon a minion in combat, give minions in the **Shop +3/+4** permanently.',
    reward: { kind: 'combatFlag', flag: 'runeReinvestment', amount: 1 },
    sets: ['set1', 'set2'], // CUT FROM SET 3 (owner 2026-09-25: not on the owner's Set 3 rune list)
  },
  {
    id: 'rune_hunting_bell',
    name: 'Hunting Bell',
    cost: 3, // owner 2026-10-23 -1 (was 4)
    text: '**Avenge (3):** trigger your **left-most Rally**.',
    reward: { kind: 'combatFlag', flag: 'runeHuntingBell' },
    sets: ['set1', 'set2'], // CUT FROM SET 3 (owner 2026-09-27, Set 3 rune design pass: tranche 0 cut list; keeps its other sets, never archived)
  },
  {
    // Bounded per combat: unbounded, a slot refills the instant it empties and the board can never shrink.
    id: 'rune_brood',
    tribes: ['demon'], // TRIBE GATE (2026-09-10): Imps are Demons (owner 2026-09-10)
    name: 'Brood',
    cost: 2, // owner 2026-10-23 -1 (was 3)
    text: 'When you have **space** in combat, summon an **Imp** with **Ward** and **Taunt**. **2 times** per combat.',
    previewCards: ['impscrap'], // text names it — the forge hover shows the card
    reward: { kind: 'combatFlag', flag: 'runeBrood', amount: 2 }, // owner balance 2026-08-11 (3 → 2)
    sets: ['set1', 'set2'], // CUT FROM SET 3 (owner 2026-09-24: its tribe is not in Set 3)
  },
  {
    id: 'rune_war_chorus',
    name: 'War Chorus',
    cost: 2, // owner 2026-10-23 -1 (was 3)
    text: 'Your **first Rally** each combat triggers your **left-most Shout**.',
    reward: { kind: 'combatFlag', flag: 'runeWarChorus' },
    sets: ['set1', 'set2'], // CUT FROM SET 3 (owner 2026-09-25: not on the owner's Set 3 rune list)
  },
  {
    // Owner add 2026-08-02. A cheap tempo rune for spell builds: the shop-buff cast pays twice.
    id: 'rune_distillation',
    name: 'Distillation',
    cost: 2,
    // Balance 9/23: BOTH ends — the left-most AND the right-most (one body when the board has one).
    text: 'Targeted spells cast on **Shop minions** also cast on your **left and right-most** minion.',
    sets: ['set2', 'set3'], // casting on shop offers is a set-2 pattern (Rubies / offer-targeted spells) // + set3 2026-09-14 (rune roster handoff: mechanically compatible carryover)
    reward: { kind: 'runeDistillation' },
  },
  {
    id: 'rune_facetwright',
    tribes: ['kobold'], // TRIBE GATE (owner tag pass 2026-09-18): the text names the tribe / its Rubies, Ales, Attachments, Imps, or it grants that tribe's minion
    name: 'Facetwright',
    cost: 3, // owner 2026-10-23 -1 (was 4)
    // Owner fix 2026-08-02: the FIRST copy lands the moment the rune is bought (the plain `grant` up front) —
    // it used to arrive only at the first recurring payout. And the recurring grant fires at END of turn
    // (`recurringEndOfTurn`), which the old text mis-stated as "start of every turn".
    text: 'Get a **Facetwright**. Repeats at **end of turn**. They give **both** effects.',
    previewCards: ['facetwright'], // text names it — the forge hover shows the card
    reward: { kind: 'multi', rewards: [{ kind: 'grant', cards: ['facetwright'] }, { kind: 'runeFacetwright' }, { kind: 'recurringEndOfTurn', effect: 'grantFacetwright' }] },
    sets: ['set2', 'set3'], // + set3 2026-11-23 (owner Set 3 rune review board: approved carryover) | was: CUT FROM SET 3 (owner 2026-09-24: named in the Set 3 rune cut list)
  },
  {
    // Owner ruling 2026-07-30: only offered when the rune system is on, and an Epic forge is then guaranteed —
    // so this is never a dead pick.
    id: 'rune_duplication',
    name: 'Duplication',
    cost: 3, // owner 2026-10-23 -1 (was 4)
    // Owner text 2026-10-06 (R-RUNESLOT-02): "copy the first epic rune you select" — the old "this transforms into
    // a copy" read as the Duplication badge turning INTO the copy, but the badge stays and the copy is a new rune.
    text: 'Copy the **first Epic Rune** you select.',
    reward: { kind: 'runeDuplication' },
  },
  {
    id: 'rune_action',
    name: 'Action',
    cost: 4, // owner 2026-10-23 -1 (was 5); owner balance 2026-08-11
    // Owner rework 2026-09-25: "End of Turn: Give 3 random minions +2/+2. Repeat for every card played this turn."
    // The REPEAT form (R-REPEAT-01): the base tick once, then one more per card played, each its own tick and
    // beat, the 3 friendly targets re-rolled per tick. Was the LUMP-ish "three left-most +1/+1 per card played".
    text: '**End of Turn:** give **3 random friendly minions +2/+2**. Repeat for every card played this turn.',
    reward: { kind: 'recurringEndOfTurn', effect: 'runeAction' },
  },
  {
    id: 'rune_epic_forge',
    name: 'Epic Forge',
    cost: 2, // owner 2026-10-23 -1 (was 3); balance 9/23 (was 4)
    // An EARLY epic forge: turn 8, one turn ahead of the systemic turn-9 visit (owner 2026-07-31). A
    // schedule to wave 9 itself would do nothing — the baseline already sets the same boolean there.
    text: 'Visit an **additional Epic Forge** on turn 8.',
    reward: { kind: 'scheduleRuneforge', forge: 'epic', onWave: 8 },
  },
  {
    id: 'rune_kindling',
    name: 'Kindling',
    cost: 3, // owner 2026-10-23 -1 (was 4); owner balance 2026-08-07
    text: 'Whenever you cast a Shop spell, give your **left and right-most minions +3/+4**.', // owner balance 2026-08-19; 2026-11-06: +4/+6 -> +3/+4
    reward: { kind: 'runeKindling' },
  },
  {
    id: 'rune_pair',
    name: 'Tempo', // renamed from Pair (owner 2026-11-23, Set 3 rune review); id kept
    cost: 2, // owner 2026-10-23 -1 (was 3); balance 9/23 (was 5)
    text: 'Get a random **Tier 5** minion and a random **Tier 4** minion.', // owner balance 2026-11-06 (was 2 Tier 4s)
    reward: { kind: 'multi', rewards: [{ kind: 'grant', randomTier: 5, randomCount: 1 }, { kind: 'grant', randomTier: 4, randomCount: 1 }] },
    sets: ['set1', 'set2', 'set3'], // + set3 2026-11-23 (owner Set 3 rune review board: approved carryover) | was: CUT FROM SET 3 (owner 2026-09-27, Set 3 rune design pass: tranche 0 cut list; keeps its other sets, never archived)
  },
  {
    id: 'rune_menagerie',
    tribes: ['beast', 'demon', 'dragon', 'mech', 'undead'], // TRIBE GATE (2026-09-10): five tribe grants — worth a slot if any is in the run
    name: 'Menagerie',
    cost: 4, // owner 2026-10-23 -1 (was 5)
    // PER-SET line-up (owner ruling 2026-07-29). One rune per set, each `sets`-scoped, because the tribes a
    // Menagerie can grant only exist in one set: asking a set-2 run for Mech/Undead granted NOTHING, and the
    // reverse would be just as dead. Same id prefix, different ids, so `ownedRunes` stays unambiguous.
    text: 'Get a random **Beast, Demon, Dragon, Mech, and Undead**.',
    sets: ['set1'],
    reward: { kind: 'multi', rewards: [
      { kind: 'grant', randomTribe: 'beast', randomCount: 1 },
      { kind: 'grant', randomTribe: 'demon', randomCount: 1 },
      { kind: 'grant', randomTribe: 'dragon', randomCount: 1 },
      { kind: 'grant', randomTribe: 'mech', randomCount: 1 },
      { kind: 'grant', randomTribe: 'undead', randomCount: 1 },
    ] },
  },
  {
    // The set-2 twin of the Menagerie — same shape, this set's tribes.
    id: 'rune_menagerie_set2',
    tribes: ['beast', 'demon', 'dragon', 'kobold', 'dwarf'], // TRIBE GATE (2026-09-10): five tribe grants — worth a slot if any is in the run
    name: 'Menagerie',
    cost: 4, // owner 2026-10-23 -1 (was 5)
    text: 'Get a random **Beast, Demon, Dragon, Kobold, and Dwarf**.',
    sets: ['set2'],
    reward: { kind: 'multi', rewards: [
      { kind: 'grant', randomTribe: 'beast', randomCount: 1 },
      { kind: 'grant', randomTribe: 'demon', randomCount: 1 },
      { kind: 'grant', randomTribe: 'dragon', randomCount: 1 },
      { kind: 'grant', randomTribe: 'kobold', randomCount: 1 },
      { kind: 'grant', randomTribe: 'dwarf', randomCount: 1 },
    ] },
  },
  {
    // The set-3 twin of the Menagerie (Set 3 rune design pass, owner 2026-09-27, tranche 5): same shape and cost, this
    // set's five tribes. Its own id, so `ownedRunes` stays unambiguous.
    id: 'rune_menagerie_set3',
    // 2026-10-14 swap (owner: Celestials to Set 4, Set 4's Dragons to Set 3): "this set's five tribes" now ends in Dragon.
    tribes: ['kobold', 'dwarf', 'undead', 'spirit', 'dragon'], // five tribe grants: worth a slot if any is in the run
    name: 'Menagerie',
    cost: 4, // owner 2026-10-23 -1 (was 5)
    text: 'Get a random **Kobold, Dwarf, Undead, Spirit, and Dragon**.',
    sets: ['set3'],
    reward: { kind: 'multi', rewards: [
      { kind: 'grant', randomTribe: 'kobold', randomCount: 1 },
      { kind: 'grant', randomTribe: 'dwarf', randomCount: 1 },
      { kind: 'grant', randomTribe: 'undead', randomCount: 1 },
      { kind: 'grant', randomTribe: 'spirit', randomCount: 1 },
      { kind: 'grant', randomTribe: 'dragon', randomCount: 1 },
    ] },
  },
  // ── Set 2 rune batch (owner roster 2026-07-29) — the GRANT-shaped ones, which need no new reward kind. ──
  // ── Batch 1 additions (grants / discovers / economy — no new combat mechanics) ──
  {
    id: 'rune_small_fortune',
    name: 'Small Fortune',
    cost: 2, // owner 2026-10-23 -1 (was 3)
    text: 'Get **7 Gold** immediately.',
    reward: { kind: 'gainGold', amount: 7, immediate: true },
    sets: ['set1', 'set2', 'set3'], // + set3 2026-11-23 (owner Set 3 rune review board: approved carryover) | was: CUT FROM SET 3 (owner 2026-09-25: not on the owner's Set 3 rune list)
  },
  {
    // Balance 9/23 (rune reworks A): a Quick Study SPELL + a Gold Font NOW, and the same pair again next turn
    // (`repeatInTurns` — the Gilded Spark's "get another in N turns" channel, resolved at the rollover). Was an
    // End-of-Turn recurrence (Gold Font + 2 random spells for 2 turns). Cost 2 is tranche 3's move.
    id: 'rune_quick_study',
    name: 'Quick Study',
    cost: 2, // balance 9/23 (was 6)
    text: 'Get a **Quick Study** and **Gold Font**. Repeat **next turn**.',
    previewCards: ['quickstudy', 'manafont'], // text names them — the forge hover shows the cards
    reward: { kind: 'grant', cards: ['quickstudy', 'manafont'], repeatInTurns: 1 },
  },
  {
    // The BASIC route to Tier 7 (Summit is parked, so no rift grants it). Every 2nd shop, Discover a Tier 7
    // minion — the reward's tier is AUTHORED, so the reducer honours it rather than clamping to the run's
    // ceiling. Repeats for the rest of the run.
    id: 'rune_summit',
    name: 'Summit',
    cost: 4, // owner 2026-10-23 -1 (was 5); owner balance 2026-10-07 (was 3)
    text: '**On turns 9 and 11:** **Discover** a **Tier 7** minion.', // owner 2026-11-23 (Set 3 rune review; was "In 2 turns ... Repeats every 2 turns", balance 9/23 was 3 turns)
    reward: { kind: 'runeSummit' },
    sets: ['set1', 'set2', 'set3'], // + set3 2026-11-23 (owner Set 3 rune review board: approved carryover) | was: CUT FROM SET 3 (owner 2026-09-25: not on the owner's Set 3 rune list)
  },
  {
    id: 'rune_scout',
    name: 'Scout',
    cost: 2, // owner 2026-10-23 -1 (was 3)
    text: '**Discover** a **Tier 5** minion.',
    reward: { kind: 'discover', tier: 5 },
  },
  {
    id: 'rune_spare_parts',
    tribes: ['mech'], // TRIBE GATE (owner tag pass 2026-09-18): the text names the tribe / its Rubies, Ales, Attachments, Imps, or it grants that tribe's minion
    name: 'Spare Parts',
    cost: 2,
    text: 'Get **5 random Attachments**.',
    reward: { kind: 'grant', randomFilter: 'attachment', randomFilterCount: 5 },
    sets: ['set1'], // Fodder/Attachment/Mech/Undead mechanics — absent from set 2
  },
  {
    id: 'rune_bartering',
    name: 'Bartering',
    cost: 3, // owner 2026-10-23 -1 (was 4); owner 2026-09-27, Set 3 rune design pass (was 6)
    text: '**Shout** minions **Sell** for **2 Gold**.',
    reward: { kind: 'runeBartering' },
  },
  {
    // Owner rework 2026-09-23: an ESCALATING combat-summon grant (was a flat +6/+6). Each body summoned in
    // combat gets the current level (starts +2/+1, `PACKCRAFT_STEP`), then the level grows by the step —
    // permanently: the grown level rides back into the run (`RunState.packcraftLevel`) and the badge prints it.
    id: 'rune_packcraft',
    name: 'Packcraft',
    cost: 2,
    text: 'When you summon a minion in combat, give it **+2/+1** and improve this permanently.',
    reward: { kind: 'combatFlag', flag: 'runePackcraft' },
    sets: ['set1', 'set2'], // CUT FROM SET 3 (owner 2026-09-25: not on the owner's Set 3 rune list)
  },
  {
    id: 'rune_salvage',
    tribes: ['mech'], // TRIBE GATE (2026-09-10): the text names mechs on the board
    name: 'Salvage',
    cost: 1,
    text: 'Whenever a friendly **Mech loses Ward**, get a random **Attachment** next shop.',
    reward: { kind: 'combatFlag', flag: 'runeSalvage' },
    sets: ['set1'], // Fodder/Attachment/Mech/Undead mechanics — absent from set 2
  },
  {
    id: 'rune_warden',
    tribes: ['undead'], // TRIBE GATE (owner tag pass 2026-09-18): the text names the tribe / its Rubies, Ales, Attachments, Imps, or it grants that tribe's minion
    sets: ['set1', 'set3'], // + set3 2026-09-14 (rune roster handoff: mechanically compatible carryover)
    name: 'Warden',
    cost: 4, // owner 2026-10-23 -1 (was 5)
    text: 'Get a **Spear Warden**. When you have room in combat, summon a **Spear Warden**.',
    reward: { kind: 'multi', rewards: [{ kind: 'grant', cards: ['knit'] }, { kind: 'combatFlag', flag: 'runeWarden' }] },
  },
  // ── Batch 7a additions (owner designs 2026-07-17) ──
  {
    // Owner 2026-09-16: grants the NEW **Rebirth** keyword (the body returns once with its FULL current body —
    // stats, buffs, keywords, effects; Rise returns the printed body). Was the exact-copy Echo (2026-07-31), and
    // before that "2 random gain Rise". Id kept through every rework.
    id: 'rune_rebirth',
    name: 'Rebirth',
    cost: 1, // balance 9/23 (was 3)
    text: '**Start of Combat:** give a random friendly minion **Rebirth**.',
    reward: { kind: 'combatFlag', flag: 'runeRebirth' },
    sets: ['set1', 'set2', 'set3'], // + set3 2026-11-23 (owner Set 3 rune review board: approved carryover) | was: CUT FROM SET 3 (owner 2026-09-25: not on the owner's Set 3 rune list)
  },
  {
    id: 'rune_tempering',
    tribes: ['mech'], // TRIBE GATE (owner tag pass 2026-09-18): the text names the tribe / its Rubies, Ales, Attachments, Imps, or it grants that tribe's minion
    name: 'Tempering',
    cost: 3, // owner 2026-10-23 -1 (was 4)
    text: 'The first **Attachment** you play each turn also gives that minion **Ward**.',
    reward: { kind: 'runeTempering' },
    sets: ['set1'], // Fodder/Attachment/Mech/Undead mechanics — absent from set 2
  },
  {
    id: 'rune_aftershocks',
    name: 'Aftershocks',
    cost: 3, // owner 2026-10-23 -1 (was 4)
    text: 'Triggering an **Echo** gives your minions **+4/+4** this combat.',
    reward: { kind: 'combatFlag', flag: 'runeAftershocks' },
    sets: ['set1', 'set2', 'set3'], // + set3 2026-11-23 (owner Set 3 rune review board: approved carryover) | was: CUT FROM SET 3 (owner 2026-09-24: named in the Set 3 rune cut list)
  },
  {
    id: 'rune_refrain',
    name: 'Refrain',
    cost: 2, // owner 2026-10-23 -1 (was 3); owner balance 2026-08-07
    text: 'Your **Shout** minions have a **25%** chance to return to your hand after you play them.',
    reward: { kind: 'runeRefrain' },
    sets: ['set1', 'set2'], // CUT FROM SET 3 (owner 2026-09-27, Set 3 rune design pass: tranche 0 cut list; keeps its other sets, never archived)
  },
  {
    id: 'rune_trophy',
    name: 'Trophy',
    cost: 2, // owner 2026-10-23 -1 (was 3); owner balance 2026-08-07
    text: 'Get a copy of the first minion you **kill** in combat.',
    reward: { kind: 'combatFlag', flag: 'runeTrophy' },
    sets: ['set1', 'set2', 'set3'], // + set3 2026-11-23 (owner Set 3 rune review board: approved carryover) | was: CUT FROM SET 3 (owner 2026-09-25: not on the owner's Set 3 rune list)
  },
  // ── the 2026-08-07 owner batch (16 Basic runes) ──
  {
    id: 'rune_coffers',
    name: 'Coffers',
    cost: 2, // planner balance 2026-12-01 (was 3); owner 2026-10-23 -1 (was 4); balance 9/23 (was 5)
    text: '**End of Turn:** increase your **maximum Gold** by **1**.',
    reward: { kind: 'runeCoffers' },
  },
  {
    id: 'rune_vault',
    name: 'Vault',
    cost: 2,
    text: 'When you reach **Shop Tier 5**, gain **10 Gold**.',
    reward: { kind: 'runeVault' },
    sets: ['set1', 'set2', 'set3'], // + set3 2026-11-23 (owner Set 3 rune review board: approved carryover) | was: CUT FROM SET 3 (owner 2026-09-25: not on the owner's Set 3 rune list)
  },
  {
    // Immediate, destructive on purpose: the whole board cashes out at a premium. The sell goes through the
    // real sell path so on-sell effects (Voicekeeper, sell-value cards) behave exactly as a manual sell.
    id: 'rune_altar',
    name: 'Altar',
    cost: 2, // owner 2026-10-23 -1 (was 3); balance 9/23 (was 1)
    text: '**Sell** your **entire board**. Gain **3 Gold** for each minion sold.',
    reward: { kind: 'runeAltar', goldPer: 3 },
    sets: ['set1', 'set2', 'set3'], // + set3 2026-11-23 (owner Set 3 rune review board: approved carryover) | was: CUT FROM SET 3 (owner 2026-09-25: not on the owner's Set 3 rune list)
  },
  {
    id: 'rune_lorekeeping',
    name: 'Lorekeeping',
    cost: 2, // owner 2026-10-23 -1 (was 3); owner balance 2026-08-11
    // Balance 9/23: EVERY targeted cast on a friendly minion (owner: "works with all spells, rubies, clues etc"),
    // +3/+3 (was Shop spells only, +4/+4). One site — `applyLorekeeping` — for Shop spells, Gifts and Rubies.
    text: 'When you cast a **spell on a minion**, give it an additional **+3/+3**.',
    reward: { kind: 'runeLorekeeping' },
  },
  {
    id: 'rune_thrift',
    name: 'Thrift',
    cost: 2, // owner 2026-10-23 -1 (was 3)
    text: 'Shop spells that **give stats** cost **2 less**.',
    reward: { kind: 'runeThrift' },
    sets: ['set1', 'set2'], // CUT FROM SET 3 (owner 2026-09-25: not on the owner's Set 3 rune list)
  },
  {
    id: 'rune_engraving',
    tribes: ['kobold'], // TRIBE GATE (owner 2026-09-18): a Ruby rune is Kobold-related — Rubies come from Kobolds
    name: 'Engraving',
    cost: 2, // owner 2026-10-23 -1 (was 3)
    text: '**Avenge (3):** your **Rubies** permanently give **+1 more Health**.',
    previewCards: ['ruby'],
    reward: { kind: 'combatFlag', flag: 'runeEngraving' },
    sets: ['set2', 'set3'], // Rubies // + set3 2026-09-14 (rune roster handoff: mechanically compatible carryover)
  },
  {
    // A STANDING shop aura that improves every 4th refresh. It first shipped on `shopBuffOnRefresh` — whose
    // comment above claimed "base +A/+H on every offer" but whose engine (Endless Inventory's) grants a NEW
    // permanent +2/+2 on EVERY refresh — so the rune compounded ~5× its printed text (owner report 2026-08-21).
    id: 'rune_wheel',
    name: 'Wheel',
    cost: 3, // owner 2026-10-23 -1 (was 4)
    text: 'Minions in the **Shop** have **+2/+2**. Improves every **4 refreshes**.',
    reward: { kind: 'shopAuraGrowing', attack: 2, health: 2, step: 2, per: 4 },
    sets: ['set1', 'set2'], // CUT FROM SET 3 (owner 2026-09-25: not on the owner's Set 3 rune list)
  },
  {
    id: 'rune_flagship',
    tribes: ['dwarf'], // TRIBE GATE (2026-09-10): the text names dwarfs on the board
    name: 'Flagship',
    cost: 3, // owner 2026-10-23 -1 (was 4); balance 9/23 (was 3)
    text: 'Whenever you cast a **Shop spell**, give your **Dwarves +2/+2**.',
    reward: { kind: 'runeFlagship' },
    sets: ['set2', 'set3'], // Dwarves // + set3 2026-09-14 (rune roster handoff: mechanically compatible carryover)
  },
  {
    id: 'rune_brew',
    tribes: ['dwarf'], // TRIBE GATE (2026-09-10): the text names dwarfs on the board
    name: 'Brew',
    cost: 3, // owner 2026-10-23 -1 (was 4)
    text: 'Whenever you **spend Gold**, give a friendly **Dwarf +2/+3**.', // balance 9/23 (was +4/+3)
    reward: { kind: 'runeBrew' },
    sets: ['set2', 'set3'], // Dwarves // + set3 2026-09-14 (rune roster handoff: mechanically compatible carryover)
  },
  {
    id: 'rune_underdog',
    name: 'Underdog',
    cost: 3, // owner 2026-10-23 -1 (was 4)
    text: '**Start of Combat:** double the stats of your **two lowest-Attack** minions.',
    reward: { kind: 'combatFlag', flag: 'runeUnderdog' },
    sets: ['set1', 'set2', 'set3'], // + set3 2026-11-23 (owner Set 3 rune review board: approved carryover) | was: CUT FROM SET 3 (owner 2026-09-25: not on the owner's Set 3 rune list)
  },
  {
    id: 'rune_top_hat',
    name: 'Top Hat',
    cost: 6, // owner 2026-10-23: kept at 6 ("put top hat back to 6 cost"); balance 9/23 (was 3)
    text: 'Get **two random minions** each from **Tiers 1, 2, and 3**.',
    reward: { kind: 'multi', rewards: [
      { kind: 'grant', randomTier: 1, randomCount: 2 },
      { kind: 'grant', randomTier: 2, randomCount: 2 },
      { kind: 'grant', randomTier: 3, randomCount: 2 },
    ] },
    sets: ['set1', 'set2', 'set3'], // + set3 2026-11-23 (owner Set 3 rune review board: approved carryover) | was: CUT FROM SET 3 (owner 2026-09-25: not on the owner's Set 3 rune list)
  },
  {
    id: 'rune_evolution',
    name: 'Evolution',
    cost: 2, // owner 2026-10-23 -1 (was 3)
    text: 'Transform your minions into random **Tier 4** minions.',
    reward: { kind: 'runeEvolution', tier: 4 },
    sets: ['set1', 'set2', 'set3'], // + set3 2026-11-23 (owner Set 3 rune review board: approved carryover) | was: CUT FROM SET 3 (owner 2026-09-25: not on the owner's Set 3 rune list)
  },
  {
    id: 'rune_transcription',
    name: 'Transcription',
    cost: 3, // owner 2026-10-23 -1 (was 4)
    text: 'The next **2 minions** you buy each come with a **free extra copy**.',
    reward: { kind: 'runeTranscription', count: 2 },
  },
  {
    id: 'rune_treasure_map',
    name: 'Treasure Map',
    cost: 2, // owner 2026-10-23 -1 (was 3); balance 9/23 (was 2)
    text: 'In **2 turns**, gain **10 Gold**.',
    reward: { kind: 'runeTreasureMap', turns: 2, gold: 10 },
    sets: ['set1', 'set2', 'set3'], // + set3 2026-11-23 (owner Set 3 rune review board: approved carryover) | was: CUT FROM SET 3 (owner 2026-09-25: not on the owner's Set 3 rune list)
  },
  {
    id: 'rune_golden_splinter',
    name: 'Golden Splinter',
    cost: 2, // owner 2026-10-23 -1 (was 3)
    text: 'When you have **15 Gold**, get a random **Golden Tier 5** minion. Once per game.', // balance 9/23: "game", not "run"
    reward: { kind: 'runeGoldenSplinter', at: 15, tier: 5 },
  },
  // ── the 2026-08-07 owner batch 4 (tranche 1: the pattern-reuse nine) ──
  {
    // Reuses the threshold engine with a new `consume` meter.
    id: 'rune_empty_plate',
    name: 'Empty Plate',
    cost: 2, // owner balance 2026-08-11
    text: 'When you **Consume 2 minions**, get a random **Shop spell**.', // balance 9/23: 3 → 2
    reward: { kind: 'runeThreshold', meter: 'consume', per: 2, grantSpell: 1 },
    sets: ['set1', 'set2'], // CUT FROM SET 3 (owner 2026-09-25: not on the owner's Set 3 rune list)
  },
  {
    id: 'rune_carrion_coin',
    name: 'Carrion Coin',
    cost: 2, // owner 2026-10-23 -1 (was 3)
    text: '**Avenge (3):** get a random **Shop spell**.', // balance 9/23 (was Avenge (4))
    reward: { kind: 'combatFlag', flag: 'runeCarrionCoin', amount: 3 },
  },
  {
    // Owner rework 2026-09-23: an END OF TURN shop grant (was Start of Combat +6/+6 via the `runeFiveBanners`
    // combat flag). Runs as a virtual recurring-EoT entry like the Lapidary (`recurringEotEffects`); the one-
    // banner-per-body selection is the shared `bannerRecipientsOf`. The old combat flag stays readable in the
    // engine so pinned replays and recorded seats that still carry it resolve unchanged.
    id: 'rune_five_banners',
    name: 'Five Banners',
    cost: 3, // owner 2026-10-23 -1 (was 4)
    text: '**End of Turn:** give a minion of **each type +5/+4**.',
    reward: { kind: 'runeFiveBanners' },
    sets: ['set1', 'set2', 'set3'], // RESTORED to Set 3 (owner 2026-09-27, Set 3 rune design pass)
  },
  {
    id: 'rune_shared_pour',
    tribes: ['dwarf'], // TRIBE GATE (owner tag pass 2026-09-18): the text names the tribe / its Rubies, Ales, Attachments, Imps, or it grants that tribe's minion
    name: 'Shared Pour',
    cost: 2, // balance 9/23 (was 3)
    text: 'The first **Dwarven Ale** you cast from hand each turn casts an **additional time**.',
    reward: { kind: 'runeSharedPour' },
    sets: ['set2', 'set3'], // + set3 2026-11-23 (owner Set 3 rune review board: approved carryover) | was: CUT FROM SET 3 (owner 2026-09-24: named in the Set 3 rune cut list)
  },
  {
    id: 'rune_aftermarket',
    name: 'Aftermarket',
    cost: 2, // owner 2026-10-23 -1 (was 3); balance 9/23 (was 4)
    text: 'The first minion you **Sell** each turn gives **half its stats** to the **right-most** minion in the current **Shop**.', // owner 2026-08-11
    reward: { kind: 'runeAftermarket' },
    sets: ['set1', 'set2'], // CUT FROM SET 3 (owner 2026-09-25: not on the owner's Set 3 rune list)
  },
  {
    // Balance 9/23: a `shout` THRESHOLD (was the first Dragon Shout each turn → a Shop spell). CROSS-PHASE like
    // the Chorus: combat Shout fires advance the same tick and a mid-fight trip pays into the hand.
    // TRIBE GATE dropped (Balance 9/23): the old text read a Dragon Shout; the new one counts ANY Shout and pays two
    // untagged spells (Rune of Hoardflame / Rune of Dragon Breath grant the same cards and carry no tribe gate either),
    // so nothing on the text names a tribe any more.
    id: 'rune_hoardcalling',
    // TRIBE GATE (owner 2026-09-24: "hoardcalling should have a dragon tag"): Hoardflame + Dragonflame are Dragon
    // spells, so the rune is offered only in a run that rolled Dragons. Recorded in tribeGate.test.ts OWNER_TRIBE_RULINGS.
    tribes: ['dragon'],
    name: 'Hoardcalling',
    cost: 3, // owner 2026-10-23 -1 (was 4); owner balance 2026-08-11
    text: 'When you trigger **3 Shouts**, get a **Hoardflame** or **Dragonflame**.',
    previewCards: ['hoardflame', 'sp_dragonflame'], // text names them — the forge hover shows the cards
    reward: { kind: 'runeThreshold', meter: 'shout', per: 3, grantOneOf: ['hoardflame', 'sp_dragonflame'] },
    sets: ['set1', 'set2'], // CUT FROM SET 3 (owner 2026-09-24: its tribe is not in Set 3)
  },

  // ── the 2026-08-07 owner batch 4 (tranche 3: the contained-machinery eight) ──
  {
    id: 'rune_ashen_payroll',
    tribes: ['demon'], // TRIBE GATE (2026-09-10): Imps are Demons (owner 2026-09-10)
    name: 'Ashen Payroll',
    cost: 2, // balance 9/23 (was 4)
    // Owner 2026-08-11: per-Imp payout, no threshold and no once-per-combat cap. `amount` stays only to arm the
    // flag truthily — the settle handler now pays 1 Gold for EACH Imp summoned (see reducer runeAshenPayroll).
    text: 'Gain **1 Gold** next turn for each **Imp** you summon in combat.',
    previewCards: ['impscrap'],
    reward: { kind: 'combatFlag', flag: 'runeAshenPayroll', amount: 1 },
    sets: ['set1', 'set2'], // CUT FROM SET 3 (owner 2026-09-24: its tribe is not in Set 3)
  },
  {
    id: 'rune_backbeat',
    name: 'Backbeat',
    cost: 3, // owner 2026-10-23 -1 (was 4)
    text: 'The first **Echo** you trigger each combat triggers your left-most **Rally**.',
    reward: { kind: 'combatFlag', flag: 'runeBackbeat' },
  },
  {
    // Balance 9/23 ("Spell Market"): a `spellCast` threshold that CASTS a Staff of Guel every 4 Shop spells (was
    // the turn's first stat spell feeding the right-most Shop offer). The cast rides the same rune-cast path the
    // Gilded Ledger uses (`castCards` → `castSpell`), so the cast beat + counters see a real spell.
    id: 'rune_spellmarket',
    name: 'Spellmarket',
    cost: 3, // owner 2026-10-23 -1 (was 4)
    text: 'When you cast **4 Shop Spells**, cast **Staff of Guel**.',
    previewCards: ['staffofguel'], // text names it — the forge hover shows the card
    reward: { kind: 'runeThreshold', meter: 'spellCast', per: 4, castCards: ['staffofguel'] },
  },
  {
    id: 'rune_runic_hoard',
    tribes: ['dragon'], // TRIBE GATE (2026-09-10): the text names dragons on the board
    name: 'Runic Hoard',
    cost: 3, // owner 2026-10-23 -1 (was 4)
    // Balance 9/23: per spell CAST (every spell — Shop spells, Gifts, Rubies), 3 random Dragons +2/+3 (was: per
    // Shop-spell copy added to hand, all Dragons +1/+1). See `fireRunicHoard`. Owner 2026-10-07: +3/+4 (was
    // +2/+3) — the numbers are params now, read by `fireRunicHoard`.
    // Planner balance 2026-12-01: SHOP spells only (R-SHOPSPELL-01; a Ruby pays only when Rune of the Spellstone makes it
    // count as a Shop spell), +3/+3 (was every spell, +3/+4).
    text: 'When you cast a **Shop Spell**, give **3 random Dragons +3/+3**.',
    reward: { kind: 'runeRunicHoard', attack: 3, health: 3 },
    sets: ['set1', 'set2', 'set3'], // + set3 2026-11-23 (owner Set 3 rune review board: approved carryover) | was: CUT FROM SET 3 (owner 2026-09-24: its tribe is not in Set 3)
  },

  // ── the 2026-08-07 owner card-keyed batch (all Set 2 — each names a Set-2 card) ──
  {
    id: 'rune_full_measure',
    tribes: ['dwarf'], // TRIBE GATE (owner tag pass 2026-09-18): the text names the tribe / its Rubies, Ales, Attachments, Imps, or it grants that tribe's minion
    name: 'Full Measure',
    cost: 3, // owner 2026-10-23 -1 (was 4)
    // Owner 2026-08-11: now also HANDS OVER a Baby Gastrid, on top of the Attack-symmetry effect.
    // Owner 2026-09-23: the Gastrid REPEATS at Start of Turn — `recurringGrant` pays one now (rune rule) and one
    // at every turn setup after.
    text: 'Get a **Baby Gastrid**. Repeat at **Start of Turn**. Your **Baby Gastrids** also grant **Attack** this game.',
    previewCards: ['dw_dorrin'],
    reward: { kind: 'multi', rewards: [{ kind: 'recurringGrant', cards: ['dw_dorrin'] }, { kind: 'runeFullMeasure' }] },
    sets: ['set2', 'set3'], // + set3 2026-09-14 (rune roster handoff: mechanically compatible carryover)
  },
  {
    id: 'rune_mountain_trade',
    tribes: ['kobold'], // TRIBE GATE (owner 2026-09-18): a Ruby rune is Kobold-related — Rubies come from Kobolds
    name: 'Mountain Trade',
    cost: 4, // owner 2026-10-23 -1 (was 5)
    // Owner 2026-08-11: full rework — a "cards played" threshold that showers the board with a Ruby every 5
    // (balance 9/23; was 6). Uses the runeThreshold engine's `cardsPlayed` meter (see advanceRuneThresholds / applyCardsPlayed).
    text: 'After you play **5 cards**, cast a **Ruby** on your minions.',
    previewCards: ['ruby'],
    reward: { kind: 'runeThreshold', meter: 'cardsPlayed', per: 5, rubyAll: true },
    sets: ['set2', 'set3'], // + set3 2026-11-23 (owner Set 3 rune review board: approved carryover) | was: CUT FROM SET 3 (owner 2026-09-25: not on the owner's Set 3 rune list)
  },
  {
    id: 'rune_open_appetite',
    tribes: ['demon'], // TRIBE GATE (owner tag pass 2026-09-18): the text names the tribe / its Rubies, Ales, Attachments, Imps, or it grants that tribe's minion
    name: 'Open Appetite',
    cost: 4, // owner 2026-10-23 -1 (was 5)
    // Owner 2026-08-11: now also HANDS OVER an Appetite Agent, on top of the any-type targeting.
    // Owner 2026-09-23: the Agent REPEATS at Start of Turn (`recurringGrant`: one now, one per turn setup).
    text: 'Get an **Appetite Agent**. Repeat at **Start of Turn**. They can target a minion of **any type**.',
    previewCards: ['dm_agent'],
    reward: { kind: 'multi', rewards: [{ kind: 'recurringGrant', cards: ['dm_agent'] }, { kind: 'runeOpenAppetite' }] },
    sets: ['set2'],
  },

  {
    id: 'rune_unbroken_vein',
    tribes: ['kobold'], // TRIBE GATE (owner tag pass 2026-09-18): the text names the tribe / its Rubies, Ales, Attachments, Imps, or it grants that tribe's minion
    name: 'Unbroken Vein',
    cost: 4, // owner 2026-10-23 -1 (was 5)
    // Owner 2026-08-11: now also HANDS OVER a Veinbreaker, on top of the both-effects grant.
    // Owner 2026-09-23: the Veinbreaker REPEATS at Start of Turn (`recurringGrant`: one now, one per turn setup).
    // Owner balance 2026-11-06: repeats every 2 turns (the first lands on purchase, the cadence pays after).
    text: 'Get a **Cave Cutter**. Repeat every **2 turns**. They grant **both** effects.',
    previewCards: ['k_veinbreaker'],
    reward: { kind: 'multi', rewards: [{ kind: 'grant', cards: ['k_veinbreaker'] }, { kind: 'recurringGrant', cards: ['k_veinbreaker'], everyTurns: 2 }, { kind: 'runeUnbrokenVein' }] },
    sets: ['set2'], // CUT FROM SET 3 (owner 2026-09-24: named in the Set 3 rune cut list)
  },
  // ── Aug-11 minion-grant runes (Basic) ──
  {
    id: 'rune_display_case',
    tribes: ['demon'], // TRIBE GATE (owner tag pass 2026-09-18): the text names the tribe / its Rubies, Ales, Attachments, Imps, or it grants that tribe's minion
    name: 'Display Case',
    cost: 3, // owner 2026-10-23 -1 (was 4)
    // Owner 2026-09-23: the Tormentor REPEATS at Start of Turn (`recurringGrant`: one now, one per turn setup).
    text: 'Get a **Market Tormentor**. Repeat at **Start of Turn**. They buff the **left-most** Shop slot, too.',
    previewCards: ['dm_tormentor'],
    reward: { kind: 'multi', rewards: [{ kind: 'recurringGrant', cards: ['dm_tormentor'] }, { kind: 'runeDisplayCase' }] },
    sets: ['set2'],
  },
  {
    id: 'rune_living_geode',
    tribes: ['kobold'], // TRIBE GATE (owner tag pass 2026-09-18): the text names the tribe / its Rubies, Ales, Attachments, Imps, or it grants that tribe's minion
    name: 'Living Geode',
    cost: 1, // balance 9/23 (was 4)
    text: 'Get a **Geode Guardian**. **Gemheart Golems** summoned by your **Geode Guardians** have **Ward**.',
    previewCards: ['k_geode', 'gemheart-shard'],
    reward: { kind: 'multi', rewards: [{ kind: 'grant', cards: ['k_geode'] }, { kind: 'combatFlag', flag: 'runeLivingGeode' }] },
    sets: ['set2'], // CUT FROM SET 3 2026-10-13 (owner Set 3 batch: Geode Guardian left set 3); keeps Set 2, never archived
  },
  // ── Aug-11 economy runes (Basic) ──
  {
    id: 'rune_open_enrollment',
    name: 'Open Enrollment',
    cost: 2, // owner 2026-10-23 -1 (was 3); balance 9/23 (was 5)
    text: 'After you **Refresh**, the Shop offers an additional minion of your **most common type**.',
    reward: { kind: 'runeOpenEnrollment' },
  },
  {
    id: 'rune_strange_caravan',
    name: 'Strange Caravan',
    cost: 2, // balance 9/23 (was 3)
    text: '**Start of Turn:** get a random minion from a type you **do not control**.',
    reward: { kind: 'runeStrangeCaravan' },
    sets: ['set1', 'set2', 'set3'], // RESTORED to Set 3 (owner 2026-09-27, Set 3 rune design pass)
  },
  {
    // Owner rework 2026-09-23: hands over a Rope Wrangler (the End-of-Turn Lasso caster) and pays your board
    // +2/+2 whenever LASSO is cast in the shop, by anyone (`runeLassoing`, read in `castSpell`). The old
    // `lassoing` recurring End-of-Turn effect stays in the engine for saves that still list it.
    id: 'rune_lassoing',
    name: 'Lassoing',
    cost: 2,
    text: 'Get a **Rope Wrangler**. When **Lasso** is cast, give your minions **+2/+2**.',
    previewCards: ['ropewrangler', 'lasso'],
    reward: { kind: 'multi', rewards: [{ kind: 'grant', cards: ['ropewrangler'] }, { kind: 'runeLassoing' }] },
  },
  {
    id: 'rune_restocking',
    name: 'Restocking',
    cost: 2, // balance 9/23 (was 3)
    text: 'The first minion you **buy** each turn refills its Shop slot with a minion of the same **Tier** that costs **2 Gold**.',
    reward: { kind: 'runeRestocking' },
    sets: ['set1', 'set2'], // CUT FROM SET 3 (owner 2026-09-25: not on the owner's Set 3 rune list)
  },
  {
    id: 'rune_trade_in',
    name: 'Trade-In',
    cost: 1, // balance 9/23 (was 2)
    text: 'After you **Sell** your first minion each turn, your next minion of that **type** costs **1 less**.',
    reward: { kind: 'runeTradeIn' },
    sets: ['set1', 'set2'], // CUT FROM SET 3 (owner 2026-09-25: not on the owner's Set 3 rune list)
  },
  {
    id: 'rune_window_shopping',
    name: 'Window Shopping',
    cost: 2, // owner 2026-10-23 -1 (was 3)
    text: 'Your first **3 Refreshes** each turn are **free**.',
    reward: { kind: 'runeWindowShopping' },
    sets: ['set1', 'set2', 'set3'], // + set3 2026-11-23 (owner Set 3 rune review board: approved carryover) | was: CUT FROM SET 3 (owner 2026-09-25: not on the owner's Set 3 rune list)
  },
  {
    id: 'rune_fresh_pages',
    name: 'Fresh Pages',
    cost: 2, // owner 2026-10-23 -1 (was 3)
    text: 'Discover a **Shop Spell**. Repeat at **Start of Turn**.',
    reward: { kind: 'runeFreshPages' },
  },
  {
    id: 'rune_collector',
    name: 'Collector',
    cost: 4, // owner 2026-10-23 -1 (was 5); balance 9/23 (was 4)
    // Balance 9/23: every 3rd MINION bought in a turn → a random copy of one of those three (was: 3 different
    // types → Discover, once per turn). The badge counts `n/3` within the turn.
    text: 'When you buy **3 minions** in one turn, get a random **copy** of one.',
    reward: { kind: 'runeCollector' },
  },
  {
    id: 'rune_shopkeep',
    name: 'Shopkeep',
    cost: 4, // owner 2026-10-23 -1 (was 5)
    text: "Reduce your Shop's **upgrade cost** by **3**. **End of Turn:** repeat this.",
    reward: { kind: 'runeShopkeep' },
  },
  {
    // Owner rework 2026-08-19: no longer a resummon — triggering a Beast's Echo banks a FREE REFRESH. Read in
    // `simulate` at the `asEcho` chokepoint, so a forced Echo (Hawkus / Spots / the Reliquary) pays too.
    id: 'rune_burrow',
    tribes: ['beast'], // TRIBE GATE (2026-09-10): the text names beasts on the board
    name: 'Burrow',
    cost: 1, // owner rework 2026-08-19
    text: "Whenever you trigger a **Beast's Echo**, get a **free refresh**.",
    reward: { kind: 'combatFlag', flag: 'runeBurrow' },
    sets: ['set1', 'set2'], // CUT FROM SET 3 (owner 2026-09-24: its tribe is not in Set 3)
  },

  // ── 2026-08-19 owner rune batch: BASIC ────────────────────────────────────────────────────────────────
  {
    id: 'rune_refraction',
    name: 'Refraction',
    cost: 2, // owner 2026-10-23 -1 (was 3); balance 9/23 (was 4)
    text: 'Get a **Reflector**.',
    previewCards: ['n2_reflector'],
    reward: { kind: 'grant', cards: ['n2_reflector'] },
    sets: ['set2', 'set3'], // + set3 2026-09-14 (rune roster handoff: mechanically compatible carryover)
  },
  {
    // Moved Epic -> BASIC (owner 2026-09-25, Set 3 rune list: listed Kobold Basic). Basic because it lives in RUNES;
    // the `epic: true` kicker was dropped with the move. Cost unchanged at 2 (inside the Basic range).
    id: 'rune_engraving_gems',
    tribes: ['kobold'], // TRIBE GATE (owner 2026-09-18): a Ruby rune is Kobold-related — Rubies come from Kobolds
    name: 'Engraving Gems',
    cost: 2, // balance 9/23 (was 4)
    text: 'Your **Rubies** applied in combat are **permanent**.',
    previewCards: ['ruby'],
    reward: { kind: 'combatFlag', flag: 'runeEngravingGems' },
    sets: ['set2', 'set3'], // Rubies // + set3 2026-09-14 (rune roster handoff: mechanically compatible carryover)
  },
  {
    id: 'rune_basic_dwarf',
    tribes: ['dwarf'], // TRIBE GATE (2026-09-10): the text names dwarfs on the board
    name: 'Basic Dwarves',
    cost: 2, // owner 2026-10-23 -1 (was 3)
    text: 'Get a **Dwarf**. Repeat every **Start of Turn**.',
    reward: { kind: 'runeTribeDrip', tribe: 'dwarf', count: 1 },
    sets: ['set2', 'set3'], // + set3 2026-09-14 (rune roster handoff: mechanically compatible carryover)
  },
  {
    id: 'rune_basic_dragon',
    tribes: ['dragon'], // TRIBE GATE (2026-09-10): the text names dragons on the board
    name: 'Basic Dragons',
    cost: 2, // owner 2026-10-23 -1 (was 3)
    text: 'Get a **Dragon**. Repeat every **Start of Turn**.',
    reward: { kind: 'runeTribeDrip', tribe: 'dragon', count: 1 },
    sets: ['set2', 'set3'], // + set3 2026-11-23 (owner Set 3 rune review board: approved carryover)
  },
  {
    id: 'rune_basic_beast',
    tribes: ['beast'], // TRIBE GATE (2026-09-10): the text names beasts on the board
    name: 'Basic Beasts',
    cost: 2, // owner 2026-10-23 -1 (was 3)
    text: 'Get a **Beast**. Repeat every **Start of Turn**.',
    reward: { kind: 'runeTribeDrip', tribe: 'beast', count: 1 },
    sets: ['set2'],
  },
  {
    id: 'rune_basic_demon',
    tribes: ['demon'], // TRIBE GATE (2026-09-10): the text names demons on the board
    name: 'Basic Demons',
    cost: 2, // owner 2026-10-23 -1 (was 3)
    text: 'Get a **Demon**. Repeat every **Start of Turn**.',
    reward: { kind: 'runeTribeDrip', tribe: 'demon', count: 1 },
    sets: ['set2'],
  },
  {
    id: 'rune_basic_kobold',
    tribes: ['kobold'], // TRIBE GATE (2026-09-10): the text names kobolds on the board
    name: 'Basic Kobolds',
    cost: 2, // owner 2026-10-23 -1 (was 3)
    text: 'Get a **Kobold**. Repeat every **Start of Turn**.',
    reward: { kind: 'runeTribeDrip', tribe: 'kobold', count: 1 },
    sets: ['set2', 'set3'], // + set3 2026-09-14 (rune roster handoff: mechanically compatible carryover)
  },
  {
    // The multicast rides `runeSpellDouble`, which `spellCasts` reads — so the card's x N badge shows the
    // doubled count while the rune is armed, rather than the rune being invisible until you cast.
    id: 'rune_hoardflame',
    name: 'Hoardflame',
    cost: 2,
    text: 'Get a **Hoardflame**. Repeat every **Start of Turn**. They cast **twice** from hand.',
    previewCards: ['hoardflame'],
    reward: { kind: 'multi', rewards: [{ kind: 'recurringGrant', cards: ['hoardflame'] }, { kind: 'runeSpellDouble', spellId: 'hoardflame' }] },
    sets: ['set1', 'set2'], // CUT FROM SET 3 (owner 2026-09-25: not on the owner's Set 3 rune list)
  },
  {
    // Owner add 2026-09-17, ALL sets (no `sets` scope). The Hoardflame shape: a recurring spell grant plus a
    // rider on that spell — here `runeGambleBoth`, which `spellGambleTierPull` reads to pay a minion AND a
    // spell of the rolled tier (and the Gamble's live text prints "minion AND spell" while it is armed).
    id: 'rune_gambling',
    name: 'Gambling',
    cost: 2, // owner 2026-10-23 -1 (was 3)
    text: 'Get a **Gamble**. Repeat every **turn**. Your Gambles grant **both** a spell and minion.',
    previewCards: ['sp_gamble'],
    reward: { kind: 'multi', rewards: [{ kind: 'recurringGrant', cards: ['sp_gamble'] }, { kind: 'runeGambleBoth' }] },
  },
  {
    id: 'rune_glider',
    tribes: ['dragon'], // TRIBE GATE (2026-09-10): the text names dragons on the board
    name: 'Glider',
    cost: 3, // owner balance 2026-11-30: 1 -> 3
    text: 'Whenever you play a card, give a **Dragon +4/+4**.', // owner balance 2026-11-30: +6/+5 -> +4/+4 (balance 9/23: +4/+4 -> +6/+5)
    reward: { kind: 'runeGlider', attack: 4, health: 4 },
    sets: ['set1', 'set2'], // CUT FROM SET 3 (owner 2026-09-24: its tribe is not in Set 3)
  },
  {
    // `shoutEdgeBuff` already existed in the engine with no rune using it — this is its first consumer.
    // Balance 9/23: the left- and right-most DRAGON (`tribe`), +6/+6 (was every minion at the board's ends, +5/+5).
    id: 'rune_drake_skull',
    tribes: ['dragon'], // TRIBE GATE: the text names Dragons on the board (balance 9/23)
    name: 'Drake Skull',
    cost: 2, // owner 2026-10-23 -1 (was 3)
    text: 'Whenever you trigger a **Shout**, give your left and right-most **Dragon +6/+6**.',
    reward: { kind: 'shoutEdgeBuff', attack: 6, health: 6, tribe: 'dragon' },
    sets: ['set1', 'set2'], // CUT FROM SET 3 (owner 2026-09-24: its tribe is not in Set 3)
  },
  {
    id: 'rune_catacomb',
    name: 'Catacomb',
    cost: 2, // owner 2026-10-23 -1 (was 3)
    text: 'Discover an **Echo** minion. Your first **Echo** triggered in combat triggers **twice**.',
    reward: { kind: 'multi', rewards: [{ kind: 'discover', filter: 'deathrattle' }, { kind: 'echoRepeat', scope: 'firstEachCombat' }] },
  },
  {
    id: 'rune_pendant',
    name: 'Pendant',
    cost: 2, // owner 2026-10-23 -1 (was 3)
    text: '**Start of Turn:** make a random friendly minion **Tier 4 or below Gilded**.',
    reward: { kind: 'runePendant', maxTier: 4 },
    sets: ['set1', 'set2', 'set3'], // + set3 2026-11-23 (owner Set 3 rune review board: approved carryover) | was: CUT FROM SET 3 (owner 2026-09-25: not on the owner's Set 3 rune list)
  },
  {
    // `scheduleRuneforge` carries the Gold, so this is one reward rather than a `multi`. `onWave` is resolved
    // at acquire time as "next turn" — see the reducer branch — which is what MOVES the Epic forge earlier
    // rather than adding a second one.
    id: 'rune_ornate_clock',
    name: 'Ornate Clock',
    cost: 1, // balance 9/23 (was 2)
    text: 'Gain **2 Gold**. Visit the **Epic Runeforge** next turn instead of turn 9.',
    reward: { kind: 'scheduleRuneforge', forge: 'epic', gold: 2 },
  },

  // ── 2026-08-19 owner rune batch (second wave) ─────────────────────────────────────────────────────────
  {
    // Hooked into the sim's own `bumpRally`, so it counts exactly what the `rally` quest objective counts —
    // every fire, doubler re-fires included — rather than drifting from the game's definition of "a Rally".
    id: 'rune_herding_horn',
    name: 'Herding Horn',
    cost: 2,
    text: 'Whenever you trigger a **Rally**, gain a **free refresh**.',
    reward: { kind: 'combatFlag', flag: 'runeHerdingHorn' },
  },
  {
    // `once` parks the meter at its cap after paying, so the x/12 counter reads 12/12 rather than resetting
    // and implying another payout is coming. The `spells` target feeds the run's spell power.
    id: 'rune_bubble_crown',
    name: 'Bubble Crown',
    cost: 1,
    // Balance 9/23: 9 spells (was 12), and the meter is `anySpell` — EVERY spell cast counts (Shop spells, Gifts,
    // Rubies), not only Shop spells (owner 2026-09-23: "not shop spells, so rubies etc count").
    text: 'When you cast **9 spells**, your **spells gain +6/+6**. (Once)',
    reward: { kind: 'runeThreshold', meter: 'anySpell', per: 9, once: true, buff: { target: 'spells', attack: 6, health: 6 } },
  },
  {
    // Its own per-turn latch rather than Warm Embers' — so the two stack, and so the charge readout can say
    // 1 or 0 for this rune independently.
    id: 'rune_war_drum',
    name: 'War Drum',
    cost: 3, // planner balance 2026-12-01 (was 4); owner balance 2026-11-06 (was 2)
    text: 'The first **Shout** you trigger each turn triggers an additional time.', // planner balance 2026-12-01 (was 2 more times)
    reward: { kind: 'runeWarDrum', extra: 1 },
  },
  {
    // The tally lives on the RUNE, not on a card — a sell payoff whose counter died with the body it was
    // stored on would reset every time you cashed one in, which is the opposite of what it rewards.
    id: 'rune_baller',
    name: 'Baller',
    cost: 3, // owner 2026-10-23 -1 (was 4)
    text: 'When you **Sell** a minion, give your minions **+1 Attack**. Alternates between **Attack** and **Health**, improving every **3 sales**.',
    reward: { kind: 'runeBaller', step: 1 },
  },
  {
    // `requiresDoublePower` hides it for a hero whose power cannot express "twice" — the gate is
    // `DOUBLEABLE_POWERS` in the reducer, which carries the owner's roster and the reason it is the ACTIVE
    // half of it. Machinery reused from the retired Rune of Empowerment, which nothing had used since.
    id: 'rune_wishbone',
    name: 'Wishbone',
    cost: 2,
    text: 'Your **Hero Power** triggers **twice**.',
    requiresDoublePower: true,
    reward: { kind: 'runeWishbone' },
    sets: ['set1', 'set2', 'set3'], // RESTORED to Set 3 (owner 2026-09-27, Set 3 rune design pass)
  },

  // -- 2026-08-20 owner rune batch: BASIC --------------------------------------------------------------
  // Twenty runes; the rune-only minions they hand over shipped in eb88a82c. Where a rune is a plain
  // "get a <minion>" it is a bare `grant` -- no new machinery, and the forge hover comes free from the grant.
  {
    // The threshold engine, paying a CARD instead of a spell/Ale/Ruby (`grantCards`, new): the Chef is a
    // named body, so nothing in the existing payout palette could hand it over.
    id: 'rune_deep_feast',
    name: 'Deep Feast',
    cost: 3, // owner 2026-10-23 -1 (was 4); balance 9/23 (was 5)
    text: 'Every **25 Gold** spent, get a **Deepwater Chef**.',
    previewCards: ['n2_deepchef'], // the reward is a threshold, not a grant - the hover needs telling
    reward: { kind: 'runeThreshold', meter: 'gold', per: 25, grantCards: ['n2_deepchef'] },
  },
  {
    id: 'rune_gem_sage',
    tribes: ['kobold'], // TRIBE GATE (owner tag pass 2026-09-18): the text names the tribe / its Rubies, Ales, Attachments, Imps, or it grants that tribe's minion
    name: 'Gem Sage',
    cost: 4, // owner 2026-10-23 -1 (was 5)
    text: 'Get a **Gem Sage**.',
    reward: { kind: 'grant', cards: ['k_gemsage'] },
    sets: ['set2'], // CUT FROM SET 3 (owner 2026-09-25: not on the owner's Set 3 rune list)
  },
  {
    id: 'rune_ancient_expenditure',
    tribes: ['mech'], // TRIBE GATE (owner tag pass 2026-09-18): the text names the tribe / its Rubies, Ales, Attachments, Imps, or it grants that tribe's minion
    name: 'Ancient Expenditure',
    cost: 3, // owner 2026-10-23 -1 (was 4)
    text: 'Get an **Ancient Wanderer**.',
    reward: { kind: 'grant', cards: ['n2_wanderer'] },
    sets: ['set1', 'set2'], // CUT FROM SET 3 (owner 2026-09-24: its tribe is not in Set 3)
  },
  {
    // The CADENCE rune: `everyTurns` on the existing `recurringGrant`, not a bespoke flag. Three runes in this
    // batch share it (see the Muckbroker + Rare Goods below).
    id: 'rune_clockwork_promotion',
    tribes: ['mech'], // TRIBE GATE (owner tag pass 2026-09-18): the text names the tribe / its Rubies, Ales, Attachments, Imps, or it grants that tribe's minion
    name: 'Clockwork Promotion',
    cost: 3, // owner 2026-10-23 -1 (was 4)
    text: 'Every **2 turns**, get a **Clockwork Assistant**.',
    reward: { kind: 'recurringGrant', cards: ['n2_clockwork'], everyTurns: 2 },
    sets: ['set1', 'set2'], // CUT FROM SET 3 (owner 2026-09-24: its tribe is not in Set 3)
  },
  {
    id: 'rune_night_market',
    tribes: ['demon'], // TRIBE GATE (owner tag pass 2026-09-18): the text names the tribe / its Rubies, Ales, Attachments, Imps, or it grants that tribe's minion
    name: 'Night Market',
    cost: 3, // owner 2026-10-23 -1 (was 4); balance 9/23 (was 5)
    text: 'Get a **Night Market Horror**.',
    reward: { kind: 'grant', cards: ['dm_nightmarket'] },
    sets: ['set1', 'set2'], // CUT FROM SET 3 (owner 2026-09-24: its tribe is not in Set 3)
  },
  {
    id: 'rune_muckbroker',
    tribes: ['beast'], // TRIBE GATE (owner tag pass 2026-09-18): the text names the tribe / its Rubies, Ales, Attachments, Imps, or it grants that tribe's minion
    name: 'Muckbroker',
    cost: 3, // owner 2026-10-23 -1 (was 4)
    // Owner 2026-09-23: "Get a Muckslinger. Repeat every 2 turns" — the FIRST one lands on purchase (the plain
    // `grant`), the cadence keeps paying every 2 turn setups after (the shared `everyTurns` list).
    text: 'Get a **Muckslinger**. Repeat every **2 turns**.',
    previewCards: ['n2_muckslinger'],
    reward: { kind: 'multi', rewards: [{ kind: 'grant', cards: ['n2_muckslinger'] }, { kind: 'recurringGrant', cards: ['n2_muckslinger'], everyTurns: 2 }] },
    sets: ['set1', 'set2'], // CUT FROM SET 3 (owner 2026-09-24: its tribe is not in Set 3)
  },
  {
    // Living Magic and Perfect Recall (Epic) are the SAME mechanism at 1 vs 2 uses - one parameterised budget
    // rather than two near-copies, so holding both raises the per-turn ceiling instead of firing twice over.
    id: 'rune_living_magic',
    name: 'Living Magic',
    cost: 3, // owner 2026-10-23 -1 (was 4)
    text: '**Once per turn**, after you cast a spell, get a **copy** of it.',
    reward: { kind: 'runeSpellEcho', uses: 1 },
    sets: ['set1', 'set2', 'set3'], // + set3 2026-11-23 (owner Set 3 rune review board: approved carryover) | was: CUT FROM SET 3 (owner 2026-09-27, Set 3 rune design pass: tranche 0 cut list; keeps its other sets, never archived)
  },
  {
    id: 'rune_draconic_curiosity',
    tribes: ['dragon'], // TRIBE GATE (2026-09-10): the text names dragons on the board
    name: 'Draconic Curiosity',
    cost: 3, // owner 2026-10-23 -1 (was 4)
    text: 'When you buy a **Dragon**, get a random **spell**.', // balance 9/23: on BUY (was: on a Dragon Discover pick)
    reward: { kind: 'runeDraconicCuriosity' },
    sets: ['set1', 'set2', 'set3'], // + set3 2026-11-23 (owner Set 3 rune review board: approved carryover) | was: CUT FROM SET 3 (owner 2026-09-24: its tribe is not in Set 3)
  },
  {
    // A `cardsPlayed`-shaped threshold on a new `playDragon` meter, so the remainder BANKS across turns
    // exactly like every other threshold - which is what "progress carries" means.
    id: 'rune_dragons_pantry',
    tribes: ['dragon'], // TRIBE GATE (2026-09-10): the text names dragons on the board
    name: "Dragon's Pantry",
    cost: 3, // owner 2026-10-23 -1 (was 4)
    // Balance 9/23: a random DRAGON + one random Shop spell per trip (was 2 Shop spells). Still banks across turns.
    text: 'When you play **5 Dragons**, get a random **Dragon** and **Shop spell**.',
    reward: { kind: 'runeThreshold', meter: 'playDragon', per: 5, grantSpell: 1, grantRandomTribe: 'dragon' },
    sets: ['set1', 'set2'], // CUT FROM SET 3 (owner 2026-09-24: its tribe is not in Set 3)
  },
  {
    // A COMBAT meter that pays into the next shop: the Beast rides `playerHandGrants` (the carry-back every
    // in-combat card grant already uses), so it flies to hand during the replay rather than snapping in.
    id: 'rune_returning_pack',
    tribes: ['beast'], // TRIBE GATE (2026-09-10): the text names beasts on the board
    name: 'Returning Pack',
    cost: 3, // owner 2026-10-23 -1 (was 4)
    // Owner 2026-12-03 (was 6): "whenever you summon 5 Beasts in combat, get a random Beast", so it can pay several
    // times a fight. Its x/5 meter ticks live off the `runeMeter` event (resets each combat, so the Shop shows 0/5).
    text: 'Whenever you summon **5 Beasts** in combat, get a random **Beast**.',
    reward: { kind: 'combatFlag', flag: 'runeReturningPack', amount: 5 },
    sets: ['set1', 'set2'], // CUT FROM SET 3 (owner 2026-09-24: its tribe is not in Set 3)
  },
  {
    // The other combat meter, paying the OTHER carry-back: `ctx.grantFreeRolls` -> `playerFreeRolls`, the same
    // channel Rune of the Burrow and the Herding Horn bank into.
    id: 'rune_grave_refreshment',
    name: 'Grave Refreshment',
    cost: 2, // owner 2026-10-23 -1 (was 3)
    text: 'For every **2** friendly **Echoes** triggered in combat, gain a **free refresh** next turn.',
    reward: { kind: 'combatFlag', flag: 'runeGraveRefreshment', amount: 2 },
    sets: ['set1', 'set2'], // CUT FROM SET 3 (owner 2026-09-27, Set 3 rune design pass: tranche 0 cut list; keeps its other sets, never archived)
  },
  {
    id: 'rune_seasoned_ledger',
    name: 'Seasoned Ledger',
    cost: 3, // owner 2026-10-23 -1 (was 4); balance 9/23 (was 5)
    // Owner 2026-11-13: improves after EVERY minion played (was every 5).
    text: 'Whenever you play a minion, give it **+1/+1**. Improves by **+1/+1** after every minion played.',
    reward: { kind: 'runeSeasonedLedger', attack: 1, health: 1, per: 1 },
  },
  {
    id: 'rune_echoed_arrival',
    name: 'Echoed Arrival',
    cost: 3, // owner 2026-10-23 -1 (was 4)
    text: 'Every **4th** **Echo** minion you play triggers its Echo.', // balance 9/23 (was 5th)
    reward: { kind: 'runeEchoedArrival', per: 4 },
  },
  {
    id: 'rune_rare_goods',
    name: 'Rare Goods',
    cost: 3, // owner 2026-10-23 -1 (was 4)
    // Balance 9/23: the first Salesman lands NOW (the plain `grant`), then the cadence repeats every 2 turns.
    text: 'Get a **Traveling Salesman**. Repeat every **2 turns**.',
    previewCards: ['n2_salesman'],
    reward: { kind: 'multi', rewards: [{ kind: 'grant', cards: ['n2_salesman'] }, { kind: 'recurringGrant', cards: ['n2_salesman'], everyTurns: 2 }] },
  },
  {
    id: 'rune_kegheart',
    tribes: ['dwarf'], // TRIBE GATE (2026-09-10): grants a Dwarf body (owner 2026-09-10: body grants are gated too)
    name: 'Kegheart',
    cost: 3, // owner 2026-10-23 -1 (was 4)
    text: 'Get a **Kegheart Dwarf**.',
    reward: { kind: 'grant', cards: ['dw_kegheart'] },
    sets: ['set2', 'set3'], // the Kegheart eats ALES - a set without them makes it a vanilla body // + set3 2026-09-14 (rune roster handoff: mechanically compatible carryover)
  },
  {
    // Rides the SAME stateless `addBuff` hook Sable's Soulbind uses - the one chokepoint every recruit-phase
    // stat gain passes through - rather than being wired into the dozen sites that grant stats.
    id: 'rune_shared_spoils',
    tribes: ['dwarf'], // TRIBE GATE (2026-09-10): the text names dwarfs on the board
    name: 'Shared Spoils',
    cost: 3, // owner 2026-10-23 -1 (was 4)
    text: 'Whenever your **left-most Dwarf** gains stats, give your **right-most Dwarf** the same stats.',
    reward: { kind: 'runeSharedSpoils' },
    sets: ['set2'], // CUT FROM SET 3 (owner 2026-09-25: not on the owner's Set 3 rune list)
  },
  {
    id: 'rune_heavy_payroll',
    tribes: ['dwarf'], // TRIBE GATE (2026-09-10): the text names dwarfs on the board
    name: 'Heavy Payroll',
    cost: 3, // owner 2026-10-23 -1 (was 4)
    text: 'Whenever you get a **Dwarf**, give your **left-most minion +8/+8**.', // balance 9/23 (was +12/+12)
    reward: { kind: 'runeHeavyPayroll', attack: 8, health: 8 },
    sets: ['set2', 'set3'], // Dwarves // + set3 2026-09-14 (rune roster handoff: mechanically compatible carryover)
  },
  {
    // The threshold engine again, with the two new knobs: a TRIBE buff target and a `step` that escalates the
    // payout. "Improve this by +1/+1" is therefore data, not a bespoke rune.
    id: 'rune_compounding_wages',
    tribes: ['dwarf'], // TRIBE GATE (2026-09-10): the text names dwarfs on the board
    name: 'Compounding Wages',
    cost: 3, // owner 2026-10-23 -1 (was 4)
    text: 'Every **10 Gold** spent, give your **Dwarves +2/+2** and improve this by **+2/+2**.', // balance 9/23 (was +1/+1 / +1/+1)
    // Planner balance 2026-12-01: board Dwarves only, never the hand (`tribeBoard`, R-WAGES-BOARD-01).
    reward: { kind: 'runeThreshold', meter: 'gold', per: 10, buff: { target: 'tribeBoard', tribe: 'dwarf', attack: 2, health: 2, step: { attack: 2, health: 2 } } },
    sets: ['set2', 'set3'], // Dwarves // + set3 2026-09-14 (rune roster handoff: mechanically compatible carryover)
  },
  {
    // `castStatSpell` CASTS the spell rather than handing it over - so spell power, the cast counters and every
    // on-cast watcher all see it, which "cast a random spell" has to mean.
    id: 'rune_gilded_ledger',
    name: 'Gilded Ledger',
    cost: 3, // owner 2026-10-23 -1 (was 4)
    text: 'Every **7 Gold** spent, cast a random **stat-granting Shop spell**.',
    reward: { kind: 'runeThreshold', meter: 'gold', per: 7, castStatSpell: 1 },
  },
  // ── Set 3 batch 2 (2026-09-16) — tranche C ──
  {
    // The token counts as Undead (`starformStandIn` carries `addedTribes: ['undead']`): Undead consume watchers and
    // tribe predicates see an Undead, Undead-aimed friendly spells may aim it, and the Undead Aura + "your Undead"
    // Shop buffs land on it (designer note: "they now inherit all Undead buffs, and aura buffs").
    id: 'rune_soul_script',
    tribes: ['undead', 'celestial'], // TRIBE GATE: the text names both tribes
    name: 'Soul Script',
    cost: 4, // owner 2026-10-23 -1 (was 5)
    text: '**Starforms** count as **Undead** and can be **Consumed** by Undead.',
    previewCards: ['ce3_starform'],
    reward: { kind: 'runeSoulScript' },
    sets: [], // PARKED 2026-10-14: was ['set3']. Its Celestial half moved to Set 4 (owner swap) and its other tribe stayed in Set 3, so it works in neither set; offered nowhere (never archived) pending an owner call
  },

  // ── Set 3 batch 2 (2026-09-16) — tranche A ──────────────────────────────────────────────────────────────
  // Spirit / Celestial / Undead runes from the owner's sheet. Every one is SET 3 ONLY. Tribe drips reuse
  // `runeTribeDrip` (tier-capped at the shop tier by `payTribeDrip`, so the text never says "up to your Shop
  // Tier" — the Dwarf/Kobold verbiage). Tallies for the metered ones live in `runeTally.ts`.
  {
    id: 'rune_basic_spirit',
    tribes: ['spirit'], // TRIBE GATE: the text names Spirits
    name: 'Basic Spirits',
    cost: 2, // owner 2026-10-23 -1 (was 3)
    text: 'Get a **Spirit**. Repeat every **Start of Turn**.',
    reward: { kind: 'runeTribeDrip', tribe: 'spirit', count: 1 },
    sets: ['set3'],
  },
  {
    id: 'rune_basic_celestial',
    tribes: ['celestial'], // TRIBE GATE: the text names Celestials
    name: 'Basic Celestials',
    cost: 2, // owner 2026-10-23 -1 (was 3)
    text: 'Get a **Celestial**. Repeat every **Start of Turn**.',
    reward: { kind: 'runeTribeDrip', tribe: 'celestial', count: 1 },
    sets: ['set4'], // MOVED from Set 3 with the Celestials (owner 2026-10-14: "move celestials to set 4 along with their runes etc.")
  },
  {
    id: 'rune_basic_undead',
    tribes: ['undead'], // TRIBE GATE: the text names Undead
    name: 'Basic Undead',
    cost: 2, // owner 2026-10-23 -1 (was 3)
    text: 'Get an **Undead**. Repeat every **Start of Turn**.',
    reward: { kind: 'runeTribeDrip', tribe: 'undead', count: 1 },
    sets: ['set3'],
  },
  {
    id: 'rune_chosen_vessel',
    tribes: ['spirit'],
    name: 'Chosen Vessel',
    cost: 2, // owner 2026-10-23 -1 (was 3)
    text: 'Whenever you play a Spirit, give your **left-most** minion in hand **+2/+2**.',
    reward: { kind: 'runeChosenVessel', attack: 2, health: 2 },
    sets: ['set3'],
  },
  {
    id: 'rune_deep_currents',
    tribes: ['spirit'],
    name: 'Deep Currents',
    cost: 3, // owner 2026-10-23 -1 (was 4)
    text: 'Whenever you play a Spirit, give **2** random friendly Spirits **+2/+2**.',
    reward: { kind: 'runeDeepCurrents', count: 2, attack: 2, health: 2 },
    sets: ['set3'],
  },
  {
    // A random Reveler now + every Start of Turn (the tribe-drip shape, Reveler-scoped), and the shared Reveler
    // payout grows: Flame pays +2 more Attack, Tide +2 more Health, Grove +2/+2 more (`revelerExtra`).
    id: 'rune_traveling_festival',
    tribes: ['spirit'],
    name: 'Traveling Festival',
    cost: 3, // owner 2026-10-23 -1 (was 4)
    text: 'Get a random **Reveler**. Repeat every **Start of Turn**. Your Revelers grant an additional **+2/+2**.',
    previewCards: ['sp3_flamereveler', 'sp3_tidereveler', 'sp3_grovereveler'],
    reward: { kind: 'multi', rewards: [{ kind: 'runeRevelerDrip', count: 1 }, { kind: 'runeRevelerExtra', attack: 2, health: 2 }] },
    sets: ['set3'],
  },
  {
    // Tracks which Reveler TYPES have been played since the last reset; the third distinct one pays out and resets.
    // "Improve your Reveler values by +2/+2" = the shared Reveler value (one number, both stats) rises by 2.
    id: 'rune_growing_chorus',
    tribes: ['spirit'],
    name: 'Growing Chorus',
    cost: 3, // owner 2026-10-23 -1 (was 4)
    text: 'After you play a **Flame**, **Tide** and **Grove Reveler**, give your board and hand **+5/+5**, improve your Reveler value by **+2/+2**, then reset this.',
    previewCards: ['sp3_flamereveler', 'sp3_tidereveler', 'sp3_grovereveler'],
    reward: { kind: 'runeGrowingChorus', attack: 5, health: 5, improve: 2 },
    sets: ['set3'],
  },
  {
    // No `tribes` gate: the text names no tribe (a generic spell rune; Celestial-FLAVOURED on the sheet, not tribe-locked).
    // Owner rework 2026-09-18: EVERY spell counts (Shop spells, Rubies, Clues, Gifts — `spellIdsThisTurn`), and the
    // 3rd cast each turn hands over a seeded-random copy of one of those three (a Gift is never copy food — the
    // standing rule — so the pick draws from the copyable ones). Once per turn.
    id: 'rune_charted_skies',
    name: 'Charted Skies',
    cost: 2,
    text: 'After you cast **3** spells, get a copy of one of them. (Once per turn)',
    reward: { kind: 'runeChartedSkies', at: 3 },
    sets: [], // CUT FROM SET 3 (owner 2026-09-25: not on the owner's Set 3 rune list)
  },
  {
    // The Hoardflame shape: a named spell now + every Start of Turn (`recurringGrant` pays the first copy at once),
    // plus a per-spell power bump the Star Crash factory and its live text both read (`starCrashBonus`).
    id: 'rune_falling_embers',
    tribes: ['celestial'],
    name: 'Falling Embers',
    cost: 3, // owner 2026-10-23 -1 (was 4)
    text: 'Get a **Star Crash**. Repeat every **Start of Turn**. Your Star Crashes give an additional **+2/+2**.',
    reward: { kind: 'multi', rewards: [{ kind: 'recurringGrant', cards: ['starcrash'] }, { kind: 'runeStarCrashBonus', attack: 2, health: 2 }] },
    sets: ['set4'], // MOVED from Set 3 with the Celestials (owner 2026-10-14: "move celestials to set 4 along with their runes etc.")
  },
  {
    // "Your next card costs 0": the next minion OR spell bought from the Shop (either row) is free. Owner rework
    // 2026-09-18: every 3 Revelers SOLD (the shared per-turn `revelersSoldThisTurn` meter, the Festival Circuit's
    // scope) arms one free card per copy held; the meter resets at the turn flip.
    id: 'rune_festival_wages',
    tribes: ['spirit'],
    name: 'Festival Wages',
    cost: 2, // owner 2026-10-23 -1 (was 3)
    text: 'After you **Sell** **3 Revelers**, your next card costs **0**.',
    previewCards: ['sp3_flamereveler', 'sp3_tidereveler', 'sp3_grovereveler'],
    reward: { kind: 'runeFestivalWages' },
    sets: ['set3'],
  },

  // ── Set 3 batch 2 (2026-09-16) — tranche B ──────────────────────────────────────────────────────────────
  // Starform / Equipment / Undead runes from the owner's sheet. Every one is `sets: ['set3']`; a rune whose text
  // names a tribe on the board carries the `tribes` gate (owner rulings 2026-09-16).
  {
    // Creates the token on purchase; every Starform created from here on (any creator — Star Seed, the Peddler,
    // Zenith's rebirth, this rune's own Start of Turn) arrives +8/+8 (`createStarform`); Start of Turn re-seeds one
    // when none is out. +8/+8 per copy held (engine family, owner 2026-08-27).
    id: 'rune_first_light',
    name: 'First Light',
    cost: 3, // owner 2026-10-23 -1 (was 4)
    tribes: ['celestial'],
    text: 'Create a **Starform**. Starforms you create this game start with **+8/+8**. **Start of Turn:** if you do not have one, create one.',
    previewCards: ['ce3_starform'],
    reward: { kind: 'runeFirstLight' },
    sets: ['set4'], // MOVED from Set 3 with the Celestials (owner 2026-10-14: "move celestials to set 4 along with their runes etc.")
  },
  {
    // The Starform's own Shop consumes (Black Hole, the Attractor, Roundabout, the full-row creation meal) land
    // ×2 — `starformConsumeTimes` folds the multiplier at the one Starform-consume chokepoint. ×(1+copies).
    id: 'rune_accretion',
    name: 'Accretion',
    cost: 4, // owner 2026-10-23 -1 (was 5)
    tribes: ['celestial'],
    text: 'Minions **Consumed** by your **Starform** grant it **twice** their stats.',
    previewCards: ['ce3_starform'], // the text names the token — the forge hover shows it
    reward: { kind: 'runeAccretion' },
    sets: ['set4'], // MOVED from Set 3 with the Celestials (owner 2026-10-14: "move celestials to set 4 along with their runes etc.")
  },
  {
    // Hooked on `fireStarformRemoved` — the one exit every consume (the buy, a Demon, a card) and collapse rides —
    // latched once per turn. Owner rework 2026-09-18: the 2 random spells are gone; only the +1/+1 spell-power bump
    // (per copy held) remains.
    id: 'rune_eventide',
    name: 'Eventide',
    cost: 2, // owner 2026-10-23 -1 (was 3); owner 2026-09-27, Set 3 rune design pass (was 4)
    tribes: ['celestial'],
    text: 'After you **Consume** or **Collapse** a **Starform**, give your **Shop spells +1/+1**. (Once per turn)',
    previewCards: ['ce3_starform'], // the text names the token — the forge hover shows it
    reward: { kind: 'runeEventide' },
    sets: ['set4'], // MOVED from Set 3 with the Celestials (owner 2026-10-14: "move celestials to set 4 along with their runes etc.")
  },
  {
    // Read by `equipmentCostOf` (the same helper the rail prints), so the discounted price is what the slot shows.
    // −2 per copy held on that first activation.
    id: 'rune_efficient_tooling',
    name: 'Efficient Tooling',
    cost: 2, // owner 2026-10-23 -1 (was 3)
    text: 'Your first **Equipment** activation each turn costs **2** less.',
    reward: { kind: 'runeEfficientTooling', less: 2 },
    sets: ['set3'], // Cascades offers it too, through `SETS.set5.runes.include`
  },
  {
    // Armed by the sell path, spent by the next activation of an OTHER Equipment (owner 2026-09-18: the sold minion's
    // own Equipment is never the one discounted — activating it neither uses nor spends the arm), expires with the
    // turn. Idempotent → sweetener duplicate.
    id: 'rune_quick_release',
    name: 'Quick Release',
    cost: 3, // owner 2026-10-23 -1 (was 4)
    text: "After you **Sell** an **Equip** minion, your next Equipment activation costs **0** this turn. (Doesn't discount its own Equipment)",
    reward: { kind: 'runeQuickRelease' },
    sets: [], // CUT FROM SET 3 (owner 2026-09-27, Set 3 rune design pass): was Set-3-only, so it is now offered in no set (never archived)
  },
  {
    // A run-wide meter over Equipment TRIGGERS (a repeat, a Dismantling or Counterrotation re-fire each count);
    // the badge prints x/3. +8/+5 per copy held at each trip (meter family: one meter, doubled payout).
    id: 'rune_resonant_arms',
    name: 'Resonant Arms',
    cost: 4, // owner 2026-10-23 -1 (was 5)
    text: 'After every third **Equipment** effect you trigger, give your minions **+8/+5**.',
    reward: { kind: 'runeResonantArms', per: 3, attack: 8, health: 5 },
    sets: ['set3'],
  },
  {
    // Hooked at `destroyMinionInShop` — the one shop-destroy chokepoint (Cage Breaker, Graverobber, the
    // Deathfibrillator …). A PLAIN copy (base card, never gilded), one per copy held, latched once per turn.
    id: 'rune_last_rites',
    name: 'Last Rites',
    cost: 3, // owner 2026-10-23 -1 (was 4)
    tribes: ['undead'],
    text: 'The first **Undead** you destroy in the Shop phase each turn returns a plain copy to your hand.',
    reward: { kind: 'runeLastRites' },
    sets: ['set3'],
  },
  {
    // The Basic +1/+1 sibling of Rune of Overflow (Epic, +4/+4). Combat: the SAME `runeOverflow` flag (amounts
    // add, so both held = +5/+5 per overflow). Shop: `fireSummonOverflow` pays the +1/+1 TWICE per copy held.
    id: 'rune_crowded_crypt',
    tribes: ['undead'], // RE-TAG Neutral -> Undead (owner 2026-09-27, Set 3 rune design pass): in Set 3 only Undead print Overflow
    name: 'Crowded Crypt',
    cost: 3, // owner 2026-10-23 -1 (was 4)
    text: '**Overflow:** give your minions **+1/+1 permanently**. Triggers **twice** in the Shop phase.',
    reward: { kind: 'multi', rewards: [
      { kind: 'combatFlag', flag: 'runeOverflow', amount: 1 },
      { kind: 'runeCrowdedCrypt', attack: 1, health: 1, times: 2 },
    ] },
    sets: ['set3'],
  },
  // ── Set 3 rune batch 3 (owner 2026-09-25): Basic ───────────────────────────────────────────────────────────
  // Kobold + Undead runes, every one `sets: ['set3']` with its tribe gate. Engine notes live at each hook.
  {
    // Fired at the ONE Choose One resolution hook (`applyChooseOnePlayed`), minion or spell, after the branch
    // resolved. A plain Ruby (the run's live Ruby line), one per copy held.
    id: 'rune_gemmed_decisions',
    tribes: ['kobold'],
    name: 'Gemmed Decisions',
    cost: 2, // owner 2026-10-23 -1 (was 3)
    text: 'After you play a **Choose One** card, get a **Ruby**.',
    previewCards: ['ruby'],
    reward: { kind: 'runeGemmedDecisions' },
    sets: ['set3'],
  },
  {
    // An AURA-STYLE graft: every friendly Kobold (board and hand now, every later arrival, and every Kobold summoned
    // in combat) carries "Echo: get a Ruby" (`deathrattleGetRubies`, fixed: a Gilded Kobold still gets ONE). A
    // real Echo, so Echo multipliers and tallies apply in combat and in the Shop. One Ruby per copy held.
    id: 'rune_echoing_kobolds',
    tribes: ['kobold'],
    name: 'Echoing Kobolds',
    cost: 2, // owner 2026-10-23 -1 (was 3)
    text: 'Give your **Kobolds** "**Echo:** get a **Ruby**."',
    previewCards: ['ruby'],
    reward: { kind: 'combatFlag', flag: 'runeEchoingKobolds' },
    sets: ['set3'],
  },
  {
    // "Shop Spell" = R-SHOPSPELL-01 (Goldilox): a Shop-pool spell, Ales included; never a Ruby, Clue, Gift or
    // token spell. Any caster, any phase: the Shop pays from `noteSpellCast`, combat from `spellResolved`.
    id: 'rune_rubywire',
    tribes: ['kobold'],
    name: 'Rubywire',
    cost: 3, // owner 2026-10-23 -1 (was 4)
    text: 'When you cast a **Shop Spell**, cast a **Ruby** on **2** friendly **Kobolds**.',
    previewCards: ['ruby'],
    reward: { kind: 'combatFlag', flag: 'runeRubywire' },
    sets: [], // CUT FROM SET 3 (owner 2026-09-27, Set 3 rune design pass): was Set-3-only, so it is now offered in no set (never archived)
  },
  {
    // Owner ruling 2026-09-25: FIRST EACH TURN, the Prismatic Pick mechanism: one Choose-Both charge armed at every
    // turn setup (after the per-turn clear) and one on purchase. One charge per copy held.
    id: 'rune_choices',
    tribes: ['kobold'],
    name: 'Choices',
    cost: 2, // owner 2026-10-23 -1 (was 3)
    text: 'Your first **Choose One** card each turn gains **both** effects.',
    reward: { kind: 'runeChoices' },
    sets: ['set3'],
  },
  {
    // A RUNNING meter over friendly attacks in combat (`runeCombatativeTick`, carried across fights): every 3rd
    // attack casts a PERMANENT Ruby on 2 random friendly Kobolds. Cost 3 (owner ruling 2026-09-25).
    id: 'rune_combatative_rubies',
    tribes: ['kobold'],
    name: 'Combatative Rubies',
    cost: 2, // owner 2026-10-23 -1 (was 3)
    text: 'When **3** allies attack, cast a **permanent Ruby** on **2** friendly **Kobolds**.',
    previewCards: ['ruby'],
    reward: { kind: 'combatFlag', flag: 'runeCombatativeRubies' },
    sets: ['set3'],
  },
  // ── Set 3 Dwarf runes (owner 2026-10-23): Basic ──────────────────────────────────────────────────────────────────
  {
    // A `sell` THRESHOLD (Ruby Sales' meter: one tick per minion you Sell, every sale path through `settleMinionSale`;
    // the meter carries across turns and repeats) whose trip ARMS the next Dwarven Ale cast from hand to cast an
    // additional time (`lastCallArmed`, spent by `spendLastCall`; one charge waiting at most, the Opened Vault shape; +1
    // extra cast per copy held). The id carries the `_set3` twin suffix: `rune_last_call` is the archived Set 2 Avenge
    // rune of the same name.
    id: 'rune_last_call_set3',
    tribes: ['dwarf'],
    name: 'Last Call',
    cost: 2, // owner 2026-10-23 -1 (was 3)
    text: 'After you **Sell 3 minions**, your next **Dwarven Ale** casts twice.',
    reward: { kind: 'runeThreshold', meter: 'sell', per: 3, armAleRepeat: true },
    sets: ['set3'],
  },
  // ── Set 3 Kobold runes (owner 2026-10-22): Basic ──────────────────────────────────────────────────────────────
  {
    // A `refresh` THRESHOLD: one tick per Refresh the player PRESSES (the reducer's `roll` action, a free one
    // included: the Rosey / Indy meter); the turn's fresh row and rune / hero / spell refreshes never tick it. Every
    // 4th pays a random Ruby (all six types, `mintRandomRubies`). The meter carries across turns and repeats.
    id: 'rune_refreshing_rubies',
    tribes: ['kobold'],
    name: 'Refreshing Rubies',
    cost: 2,
    text: 'When you **Refresh 4 times**, get a **Special Ruby**.',
    previewCards: ['ruby'],
    reward: { kind: 'runeThreshold', meter: 'refresh', per: 4, grantRandomRuby: 1 },
    sets: ['set3'],
  },
  {
    // A `sell` THRESHOLD: one tick per minion you Sell (board or hand, any sale path through `settleMinionSale`, so a
    // spell that Sells counts too). Every 3rd pays a random Ruby. The meter carries across turns and repeats.
    id: 'rune_ruby_sales',
    tribes: ['kobold'],
    name: 'Ruby Sales',
    cost: 1,
    text: 'When you **Sell 3 minions**, get a **Special Ruby**.',
    previewCards: ['ruby'],
    reward: { kind: 'runeThreshold', meter: 'sell', per: 3, grantRandomRuby: 1 },
    sets: ['set3'],
  },
  {
    // A combat Avenge (5) rune (`runeAvenge`, so Rune of Fury repeats it): summon a Gemheart Golem (the printed token,
    // a plain summon: a full board loses it, and its Rubies with it), then cast 6 plain Rubies on it through
    // `playRubyOn` (the Golem is the caster and the target). Combat-only, like every Golem and Ruby a fight makes.
    id: 'rune_goleming',
    tribes: ['kobold'],
    name: 'Goleming',
    cost: 2, // owner 2026-10-23 -1 (was 3)
    text: '**Avenge (5):** summon a **Gemheart Golem** and cast **6 Rubies** on it.',
    previewCards: ['gemheart-shard', 'ruby'],
    reward: { kind: 'combatFlag', flag: 'runeGoleming' },
    sets: ['set3'],
  },
  {
    // A RUNNING meter over friendly DEATHS (`runeBodyCountTick`), shared by combat and the Shop: every 6th (owner 2026-09-27; was 8th) pays a
    // random Undead from the run's pool at or below your tier. Sales are not deaths; Shop destroys and devours are.
    id: 'rune_body_counting',
    tribes: ['undead'],
    name: 'Body Counting',
    cost: 2, // owner 2026-10-23 -1 (was 3)
    text: 'When **6** friendly minions die, get a random **Undead** minion.',
    reward: { kind: 'combatFlag', flag: 'runeBodyCounting' },
    sets: ['set3'],
  },
  // ── SET 3 RUNE DESIGN PASS (owner 2026-09-27), tranche 1: Undead Basics. All Set-3-only, Undead-gated. ──
  {
    // The Undead Aura line's enabler: Lantern of Souls now, then every 2 turns (the Rare Goods shape).
    id: 'rune_lantern_keeper',
    tribes: ['undead'],
    name: 'Lantern Keeper',
    cost: 3, // owner 2026-10-23 -1 (was 4)
    text: 'Get a **Lantern of Souls**. Repeat every **2 turns**.',
    reward: { kind: 'multi', rewards: [{ kind: 'grant', cards: ['lanternofsouls'] }, { kind: 'recurringGrant', cards: ['lanternofsouls'], everyTurns: 2 }] },
    sets: ['set3'],
  },
  {
    // Every friendly Undead Echo TRIGGER (the Echo chokepoint of each phase, so forced Echoes count and each
    // multiplier proc is its own trigger) raises the Lantern channel +1 Attack per copy: permanent from any phase
    // (R-AURA-02), felt live mid-fight.
    id: 'rune_wake',
    tribes: ['undead'],
    name: 'Wake',
    cost: 3, // owner 2026-10-23 -1 (was 4)
    text: 'Whenever a friendly **Undead** triggers its **Echo**, give your **Undead Aura +1 Attack**.',
    reward: { kind: 'combatFlag', flag: 'runeWake' },
    sets: ['set3'],
  },
  {
    // Every Rise, both phases (the Rise watchers' own moment): the risen body gains +2/+2 for good.
    id: 'rune_second_wind',
    tribes: ['undead'], // owner-ruled (Rise is the Undead keyword), see tribeGate.test.ts
    name: 'Second Wind',
    cost: 2, // owner 2026-10-23 -1 (was 3)
    text: 'After a friendly minion **Rises**, give it **+2/+2** permanently.',
    reward: { kind: 'combatFlag', flag: 'runeSecondWind' },
    sets: ['set3'],
  },
  {
    // Owner 2026-09-27: built INSTEAD of the doc's Rune of the Unquiet. Avenge runs in combat (the Avenge runes'
    // shared `runeAvenge`, so Rune of Fury doubles it); the Aura gain is permanent (R-AURA-02).
    id: 'rune_soul_toll',
    tribes: ['undead'],
    name: 'Soul Toll',
    cost: 2, // owner 2026-10-23 -1 (was 3)
    text: '**Avenge (4):** give your **Undead Aura +1 Attack**.',
    reward: { kind: 'combatFlag', flag: 'runeSoulToll' },
    sets: ['set3'],
  },
  {
    // Every Shop destroy of a friendly minion (`afterShopDestroy`, both destroy paths): +2/+2 to your Undead.
    id: 'rune_gravedigger',
    tribes: ['undead'],
    name: 'Gravedigger',
    cost: 2, // owner 2026-10-23 -1 (was 3)
    text: 'After you destroy a friendly minion in the **Shop phase**, give your **Undead +2/+2**.',
    reward: { kind: 'combatFlag', flag: 'runeGravedigger' },
    sets: ['set3'],
  },
  // ── SET 3 NEW-CONCEPT RUNES, UNDEAD BASICS (owner review 2026-11-23). All Set-3-only, Undead-gated. The Shop halves
  //    live in packages/sim/src/set3UndeadRunes.ts, the combat halves in simulate.ts ("SET 3 UNDEAD RUNES"), the numbers
  //    in packages/core/src/set3UndeadRunes.ts. ──
  {
    // OWNER NOTE: only the FIRST Undead bought each turn (the buy chokepoint, `fireOnBuyWatchers`). A card that already
    // has Rise does not spend the turn's charge (the Open Grave rule). The latch resets at turn setup.
    id: 'rune_shallow_graves',
    tribes: ['undead'],
    name: 'Shallow Graves',
    cost: 3,
    text: 'The first **Undead** you buy each turn gains **Rise**.',
    reward: { kind: 'combatFlag', flag: 'runeShallowGraves' },
    sets: ['set3'],
  },
  {
    // OWNER NOTE ("When 3 minions rise gain 2g next turn"): the 3rd friendly Rise of a fight banks 2 Gold for the next
    // turn (`grantBonusGold`, so the replay shows it on that Rise), once per combat, per copy held. Combat only.
    id: 'rune_grave_tithe',
    tribes: ['undead'],
    name: 'Grave Tithe',
    cost: 2,
    text: 'After **3** friendly minions **Rise** in a combat, gain **2 Gold** next turn. (Once per combat.)',
    reward: { kind: 'combatFlag', flag: 'runeGraveTithe' },
    sets: ['set3'],
  },
  {
    // Every friendly Overflow, both phases (the shared `summonOverflow` moment): the Lantern channel +2 Attack per copy,
    // permanent from either phase (R-AURA-02). The Ending's shape, on Attack.
    id: 'rune_dead_weight',
    tribes: ['undead'],
    name: 'Dead Weight',
    cost: 3,
    text: '**Overflow:** give your **Undead Aura +2 Attack**.',
    reward: { kind: 'combatFlag', flag: 'runeDeadWeight' },
    sets: ['set3'],
  },
  {
    // A keyword graft: every friendly Footman and Spear Warden (board and hand, every later arrival, every combat
    // summon and Rise return) carries Taunt.
    id: 'rune_rank_and_file',
    tribes: ['undead'],
    name: 'Rank and File',
    cost: 2,
    text: '**Footmen** and **Spear Wardens** you summon have **Taunt**.',
    previewCards: ['footman', 'knit'],
    reward: { kind: 'combatFlag', flag: 'runeRankAndFile' },
    sets: ['set3'],
  },
  {
    // A Start of Combat rune (Twilight repeats it): floor(living friendly Undead / 2) Skeletons, counted once when it
    // fires, per copy held. Plain summons (a full board overflows them). Shop twin: the Start of Combat replays.
    id: 'rune_bone_pile',
    tribes: ['undead'],
    name: 'Bone Pile',
    cost: 3,
    text: '**Start of Combat:** summon a **Skeleton** for every **2 Undead** you control.',
    previewCards: ['u3_skeleton'],
    reward: { kind: 'combatFlag', flag: 'runeBonePile' },
    sets: ['set3'],
  },
  // ── SET 3 RUNE DESIGN PASS (owner 2026-09-27), tranche 2: Celestial Basics. All Set-3-only, Celestial-gated. ──
  {
    // Every friendly Celestial Shout FIRE (Shop: the Shout-triggered notify; combat: the `battlecryTriggered` bus) gives
    // the Starform +3/+3 per copy. A combat gain is banked and lands when the Shop opens (the Starform deferral).
    id: 'rune_heralding_star',
    tribes: ['celestial'],
    name: 'Heralding Star',
    cost: 2, // owner 2026-10-23 -1 (was 3)
    text: 'After a friendly **Celestial** triggers its **Shout**, give your **Starform +3/+3**.',
    previewCards: ['ce3_starform'],
    reward: { kind: 'combatFlag', flag: 'runeHeraldingStar' },
    sets: ['set4'], // MOVED from Set 3 with the Celestials (owner 2026-10-14: "move celestials to set 4 along with their runes etc.")
  },
  {
    // An aura-style GRAFT (the Echoing Kobolds shape): every friendly Celestial, now and later, combat summons
    // included, carries "Echo: give your Starform +2/+2" (per copy; a rune-granted Echo, so gilding does not double it).
    id: 'rune_stellar_echoes',
    tribes: ['celestial'],
    name: 'Stellar Echoes',
    cost: 2, // owner 2026-10-23 -1 (was 3)
    text: 'Give your **Celestials** "**Echo:** give your **Starform +2/+2**."',
    previewCards: ['ce3_starform'],
    reward: { kind: 'combatFlag', flag: 'runeStellarEchoes' },
    sets: ['set4'], // MOVED from Set 3 with the Celestials (owner 2026-10-14: "move celestials to set 4 along with their runes etc.")
  },
  {
    // Buying the Starform runs the Collapse (half its stats, rounded up, to 3 unique random Celestials + the extras)
    // instead of the left-most consume. The price is still paid; Zenith and the Collapse runes hear a Collapse.
    id: 'rune_scattered_light',
    tribes: ['celestial'],
    name: 'Scattered Light',
    cost: 2, // owner 2026-10-23 -1 (was 3)
    text: 'When you buy your **Starform**, it **Collapses** instead.',
    previewCards: ['ce3_starform'],
    reward: { kind: 'combatFlag', flag: 'runeScatteredLight' },
    sets: ['set4'], // MOVED from Set 3 with the Celestials (owner 2026-10-14: "move celestials to set 4 along with their runes etc.")
  },
  {
    // Every minion the STARFORM consumes (`consumeShopOffer` with the token as the eater: Accretion, a full-row
    // creation, Red Giant's extra bites) gives your board Celestials +2/+2 per copy. NOT the generic `consume` meter the
    // design doc named: that meter only counts FODDER consumes (`noteFodderConsumed`), never a Shop-minion consume.
    id: 'rune_gravity',
    tribes: ['celestial'],
    name: 'Gravity',
    cost: 3, // owner 2026-10-23 -1 (was 4)
    text: 'When your **Starform** Consumes a minion, give your **Celestials +2/+2**.',
    previewCards: ['ce3_starform'],
    reward: { kind: 'combatFlag', flag: 'runeGravity' },
    sets: ['set4'], // MOVED from Set 3 with the Celestials (owner 2026-10-14: "move celestials to set 4 along with their runes etc.")
  },
  {
    // The Starform leaving the Shop (a buy, a Collapse, a card's consume: `fireStarformRemoved`, the one exit) gets a
    // Star Crash per copy. The Star Destroyer's silent exit does not count (rule 9).
    id: 'rune_afterglow',
    tribes: ['celestial'],
    name: 'Afterglow',
    cost: 2, // owner 2026-10-23 -1 (was 3)
    text: 'When your **Starform** leaves the **Shop**, get a **Star Crash**.',
    previewCards: ['ce3_starform', 'starcrash'],
    reward: { kind: 'combatFlag', flag: 'runeAfterglow' },
    sets: ['set4'], // MOVED from Set 3 with the Celestials (owner 2026-10-14: "move celestials to set 4 along with their runes etc.")
  },
  // ── SET 3 RUNE DESIGN PASS (owner 2026-09-27), tranche 3: Spirit + Dwarf Basics. All Set-3-only, tribe-gated.
  //    No Beckoning (owner); its Spirit Basic slot is filled by the owner's pick, the Kindred Hand. ──
  {
    // A friendly Spirit's Shout fire or Rally (both phases: the Shout-fire notify / bus, `fireShopRally` / `bumpRally`)
    // gives the left-most MINION in your hand +2/+2 per copy (a hand buff is permanent, R-HAND-02).
    id: 'rune_call_and_answer',
    tribes: ['spirit'],
    name: 'Call and Answer',
    cost: 2, // owner 2026-10-23 -1 (was 3)
    text: 'After a friendly **Spirit** triggers a **Shout** or **Rally**, give the left-most minion in your hand **+2/+2**.',
    reward: { kind: 'combatFlag', flag: 'runeCallAndAnswer' },
    sets: ['set3'],
  },
  {
    // The turn's first Reveler SALE also pays its bonus (what it just gave the board, Traveling Festival included) to
    // the left-most minion in your hand, per copy. Selling is a Shop action.
    id: 'rune_encore',
    tribes: ['spirit'],
    name: 'Encore',
    cost: 2, // owner 2026-10-23 -1 (was 3)
    text: 'The first **Reveler** you **Sell** each turn also gives its bonus to the left-most minion in your hand.',
    previewCards: ['sp3_flamereveler', 'sp3_tidereveler', 'sp3_grovereveler'],
    reward: { kind: 'combatFlag', flag: 'runeEncore' },
    sets: ['set3'],
  },
  {
    // The Spirit signature spell on the Rare Goods cadence: a Crescendo now, then every 2 turns.
    id: 'rune_overture',
    tribes: ['spirit'],
    name: 'Overture',
    cost: 3, // owner 2026-10-23 -1 (was 4)
    text: 'Get a **Crescendo**. Repeat every **2 turns**.',
    reward: { kind: 'multi', rewards: [{ kind: 'grant', cards: ['crescendo'] }, { kind: 'recurringGrant', cards: ['crescendo'], everyTurns: 2 }] },
    sets: ['set3'],
  },
  {
    // Owner pick 2026-09-27 ("kindred hand is fine"), replacing the Beckoning. Every Spirit PLAYED (`playCard`'s Spirit
    // runes) gives the left-most minion in hand +1/+1 per Spirit on your board (the played one included), per copy.
    // The badge prints the current value.
    id: 'rune_kindred_hand',
    tribes: ['spirit'],
    name: 'Kindred Hand',
    cost: 2, // owner 2026-10-23 -1 (was 3)
    text: 'After you play a **Spirit**, give the left-most minion in your hand **+1/+1** for each **Spirit** you control.',
    reward: { kind: 'combatFlag', flag: 'runeKindredHand' },
    sets: ['set3'],
  },
  // ── SET 3 NEW-CONCEPT RUNES, Spirits (owner review board 2026-11-23): two Basics. Set-3-only, Spirit-gated. ──
  {
    // Every Reveler SOLD (`fireOnMinionSold`, after the body has left) gives the left-most Spirit on your BOARD
    // +3/+3 per copy held. A Shop buff, so permanent. No Spirit on the board: nothing.
    id: 'rune_last_dance',
    tribes: ['spirit'],
    name: 'Last Dance',
    cost: 2,
    text: 'After you **Sell** a **Reveler**, give your left-most Spirit **+3/+3** permanently.',
    previewCards: ['sp3_flamereveler', 'sp3_tidereveler', 'sp3_grovereveler'],
    reward: { kind: 'combatFlag', flag: 'runeLastDance' },
    sets: ['set3'],
  },
  {
    // The first Spirit BOUGHT each turn costs 1 Gold less per copy (`offerBuyPrice`, so the cost coin shows it). A
    // buy that was free anyway (Festival Wages, Freedom) does not spend it.
    id: 'rune_welcome_party',
    tribes: ['spirit'],
    name: 'Welcome Party',
    cost: 2,
    text: 'Your first Spirit each turn costs **1** less.',
    reward: { kind: 'combatFlag', flag: 'runeWelcomeParty' },
    sets: ['set3'],
  },
  {
    // Every Dwarf PLAYED gives your OTHER board Dwarves +1 Attack per copy: "gains Attack" events for Kneel,
    // Tankerchief and the Anvil.
    id: 'rune_whetstone',
    tribes: ['dwarf'],
    name: 'Whetstone',
    cost: 2, // owner 2026-10-23 -1 (was 3)
    text: 'Whenever you play a **Dwarf**, give your other **Dwarves +1 Attack**.',
    reward: { kind: 'combatFlag', flag: 'runeWhetstone' },
    sets: ['set3'],
  },
  // ── SET 3 RUNE DESIGN PASS (owner 2026-09-27), tranche 4: HYBRID Basics. Set-3-only, gated to BOTH tribes. No Tavern
  //    Tab (its Dwarf + Spirit slot is the owner's pick, Closing Time). ──
  {
    // Kobold + Dwarf. Owner 2026-09-27: "When you spend 8 Gold, get a random Ruby." The `gold` meter, per 8, paying a
    // random Ruby (all six types, `mintRandomRubies`, the Pummel / Gem Sage "random Ruby" path).
    id: 'rune_minted_gems',
    tribes: ['kobold', 'dwarf'],
    name: 'Minted Gems',
    cost: 2,
    text: 'Every **8 Gold** spent, get a **Special Ruby**.',
    previewCards: ['ruby'],
    reward: { kind: 'runeThreshold', meter: 'gold', per: 8, grantRandomRuby: 1 },
    sets: ['set3'],
  },
  {
    // Kobold + Undead: a Rise (both phases) brings the body back WITH the Ruby stats it had (the 'Ruby' ledger in the
    // Shop; the Shop Rubies + the fight's Ruby gains in combat). The Rise's printed body otherwise sheds them.
    id: 'rune_gem_crypt',
    tribes: ['kobold', 'undead'],
    name: 'Gem Crypt',
    cost: 2, // owner 2026-10-23 -1 (was 3)
    text: 'Friendly minions that **Rise** keep their **Rubies**.',
    reward: { kind: 'combatFlag', flag: 'runeGemCrypt' },
    previewCards: ['ruby'],
    sets: ['set3'],
  },
  {
    // Undead + Spirit: every friendly Undead death (Shop deaths and combat deaths) gives the left-most minion in your
    // hand +2/+2 per copy (a hand buff is permanent).
    id: 'rune_pallbearer',
    tribes: ['undead', 'spirit'],
    name: 'Pallbearer',
    cost: 3, // owner 2026-10-23 -1 (was 4)
    text: 'When a friendly **Undead** dies, give the left-most minion in your hand **+2/+2**.',
    reward: { kind: 'combatFlag', flag: 'runePallbearer' },
    sets: ['set3'],
  },
  {
    // Dwarf + Celestial: every Dwarven Ale CAST (Shop, End of Turn, combat) gives the Starform +3/+3 per copy (combat:
    // banked, lands when the Shop opens).
    id: 'rune_star_tap',
    tribes: ['dwarf', 'celestial'],
    name: 'Star Tap',
    cost: 2, // owner 2026-10-23 -1 (was 3)
    text: 'When you cast a **Dwarven Ale**, give your **Starform +3/+3**.',
    previewCards: ['ce3_starform'],
    reward: { kind: 'combatFlag', flag: 'runeStarTap' },
    sets: [], // PARKED 2026-10-14: was ['set3']. Its Celestial half moved to Set 4 (owner swap) and its other tribe stayed in Set 3, so it works in neither set; offered nowhere (never archived) pending an owner call
  },
  {
    // Dwarf + Spirit. Owner pick 2026-09-27 ("last call is good"), replacing the Tavern Tab. RENAMED from the owner's
    // "Rune of the Last Call": the Set 2 Dwarf rune `rune_last_call` is already "Rune of Last Call". Every Reveler
    // SOLD gets a random Dwarven Ale per copy.
    id: 'rune_closing_time',
    tribes: ['dwarf', 'spirit'],
    name: 'Closing Time',
    cost: 2, // owner 2026-10-23 -1 (was 3)
    text: 'When you **Sell** a **Reveler**, get a **Dwarven Ale**.',
    previewCards: ['sp3_flamereveler', 'sp3_tidereveler', 'sp3_grovereveler'],
    reward: { kind: 'combatFlag', flag: 'runeClosingTime' },
    sets: ['set3'],
  },
  // ── SET 3 NEW HYBRID RUNES (owner review board 2026-11-23): Basic. Set-3-only, gated to both tribes. Shop halves in
  //    packages/sim/src/recruit.ts ("SET 3 NEW HYBRID RUNES"), combat halves in simulate.ts under the same heading. ──
  {
    // Kobold + Dragon: every Whisper CAST that lands on a friendly minion (any caster, both phases: a hand cast, a Yazzus
    // repeat, Whisp's echo, Twin Tongues' copy, Whaloo in combat) also casts one plain Ruby on that minion per copy, through
    // the one Ruby chokepoint of each phase (live Ruby strength, Ruby watchers). The Ruby is not a Whisper: no loop.
    id: 'rune_gem_whispers',
    tribes: ['kobold', 'dragon'],
    name: 'Gem Whispers',
    cost: 2,
    text: '**Whispers** you cast on a minion also cast a **Ruby** on it.',
    previewCards: ['ruby'],
    reward: { kind: 'combatFlag', flag: 'runeGemWhispers' },
    sets: ['set3'],
  },
  {
    // Dwarf + Dragon: every Dwarven Ale CAST (Shop, End of Turn, combat; each cast of a multicast its own) gets one random
    // Whisper per copy from the gated pool (R-WHISPER-TIER-01: your tier and below, owners in the run's set).
    id: 'rune_brewed_whispers',
    tribes: ['dwarf', 'dragon'],
    name: 'Brewed Whispers',
    cost: 2,
    text: 'After you cast a **Dwarven Ale**, get a random **Whisper**.',
    reward: { kind: 'combatFlag', flag: 'runeBrewedWhispers' },
    sets: ['set3'],
  },
  // ── SET 3 RUNE DESIGN PASS (owner 2026-09-27), tranche 5: the Neutral Pummel rune. ──
  {
    // Pummel (Goldvein, Kobe, Han Gover, Maestro Lux) had no rune. Every landed hit a friendly minion deals advances its
    // Pummel meter by double the damage (one extra share per copy); the per-combat payout caps still bind.
    id: 'rune_heavy_hand',
    name: 'Heavy Hand',
    cost: 2,
    text: 'Damage your minions deal counts **double** toward **Pummel**.',
    reward: { kind: 'combatFlag', flag: 'runeHeavyHand' },
    sets: ['set3'],
  },
  // ── OWNER BATCH 2026-10-07: the Dragon runes (Basic half). ──
  {
    // A `shout` THRESHOLD at `per: 1` (the Merchant's Chorus shape) paying the `tribe` buff (Compounding Wages'
    // shape: your Dragons on the board AND in hand, permanent, in the Shop). CROSS-PHASE (R-SHOUT-TRIGGER-01): a
    // real-time combat Shout fire pays the side's living Dragons +3/+2 for that fight, the moment it fires
    // (`QuestCombatMods.shoutMeters` buff — the Drake Skull / Starsong combat precedent).
    id: 'rune_echoing_shouts',
    tribes: ['dragon'], // TRIBE GATE: the text names Dragons
    name: 'Echoing Shouts',
    cost: 2, // owner 2026-10-23 -1 (was 3)
    text: 'When you trigger a **Shout**, give your **Dragons +3/+2**.',
    reward: { kind: 'runeThreshold', meter: 'shout', per: 1, buff: { target: 'tribe', tribe: 'dragon', attack: 3, health: 2 } },
    sets: ['set2'], // Dragons are a Set 2 tribe (Set 1 is disabled; not in Set 3)
  },
  // ── OWNER BATCH 2026-10-07: the Beast runes (Basic half). ──
  {
    // The Dragon's Pantry shape on a new `playBeast` meter: every 5th Beast PLAYED from hand (Gilded plays included;
    // Shout-summoned and other non-play arrivals never tick) gets a random buyable Beast at or below your shop tier.
    // The remainder banks across turns; the badge shows the x/5 countdown.
    id: 'rune_actioned_beasts',
    tribes: ['beast'], // TRIBE GATE: the text names Beasts
    name: 'Actioned Beasts',
    cost: 2, // owner 2026-10-23 -1 (was 3)
    text: 'When you play **5 Beasts**, get a random **Beast**.',
    reward: { kind: 'runeThreshold', meter: 'playBeast', per: 5, grantRandomTribe: 'beast' },
    sets: ['set2'], // owner 2026-10-07: this batch is Set 2 only
  },
  {
    // "This should copy Sunmane's effect, except it comes from a rune instead of the rallying effect of Sunmane"
    // (owner 2026-10-07). COMBAT-ONLY (an attack is a combat event), through Sunmane Herald's own arena body
    // (`rallySpreadTribeBuff` with `fixed` + `includeSelf`): every friendly Beast attack gives all your Beasts
    // (the attacker too) +1 Attack per copy for this fight, banks it as spread-Rally value, and grafts Sunmane's
    // spreading Rally onto any Beast that lacks it. See simulate.ts `runeSunpony`.
    id: 'rune_sunpony',
    tribes: ['beast'], // TRIBE GATE: the text names Beasts
    name: 'Sunpony',
    cost: 2, // owner 2026-10-23 -1 (was 3)
    text: "When a **Beast** attacks, give all of your **Beasts +1 Attack** and this Rune's effect.",
    reward: { kind: 'combatFlag', flag: 'runeSunpony' },
    sets: ['set2'], // owner 2026-10-07: this batch is Set 2 only
  },
  // ── SET 3 DRAGON RUNES, BASIC (owner 2026-10-21). All Set-3-only and Dragon-gated (the owner's Dragon list; All-types
  //    counts as a Dragon everywhere through the shared tribe helpers). Rulings: docs/devlog/2026-10-21-set3-dragon-runes-basic.md.
  //    Shop hooks live in packages/sim/src/dragonRunesBasic.ts; the combat halves in simulate.ts ("SET 3 DRAGON RUNES, BASIC"). ──
  {
    // "Repeat each turn" = every Start of Turn (the tribe-drip shape): 2 Runebinds now, then 2 at every turn setup.
    // A RUNE source, so the Whisper tier gate applies (Runebind is Tier 2, Tolan's tier; R-WHISPER-TIER-01).
    id: 'rune_runic_primer',
    tribes: ['dragon'],
    name: 'Runic Primer',
    cost: 2,
    text: 'Get **2 Runebinds**. Repeat each turn.',
    previewCards: ['w4_runebind'],
    reward: { kind: 'combatFlag', flag: 'runeRunicPrimer' },
    sets: ['set3'],
  },
  {
    // The `playDragon` meter (Dragon's Pantry) at `per: 1`, paying a random Whisper from the gated pool (your tier and
    // below, owners in the run's set). "Play" is the Shop's from-hand play (the Actioned Beasts ruling).
    id: 'rune_loose_tongues',
    tribes: ['dragon'],
    name: 'Loose Tongues',
    cost: 2, // owner 2026-10-23 -1 (was 3)
    text: 'Whenever you play a **Dragon**, get a random **Whisper**.',
    reward: { kind: 'runeThreshold', meter: 'playDragon', per: 1, grantRandomWhisper: 1 },
    sets: ['set3'],
  },
  {
    // Distinct Whisper NAMES cast from hand this turn (a Yazzus repeat is the same Whisper); the third distinct one pays
    // 2 Gold per copy, once per turn. Shop-only by construction (only the Shop casts from hand).
    id: 'rune_clear_voices',
    tribes: ['dragon'],
    name: 'Clear Voices',
    cost: 2,
    text: 'After you cast **3** different **Whispers** from hand in a turn, gain **2 Gold**. Once per turn.',
    reward: { kind: 'combatFlag', flag: 'runeClearVoices' },
    sets: ['set3'],
  },
  {
    // R-SHOPSPELL-01's Shop Spell, from any caster, both phases: a random friendly Dragon (seeded) +6/+7 per copy.
    // Permanent in the Shop, combat-only in combat (R-BUFF-PERM).
    id: 'rune_spell_fed_scales',
    tribes: ['dragon'],
    name: 'Spell-Fed Scales',
    cost: 2, // owner 2026-10-23 -1 (was 3)
    text: 'Whenever you cast a **Shop Spell**, give a **Dragon +6/+7**.',
    reward: { kind: 'combatFlag', flag: 'runeSpellFedScales' },
    sets: ['set3'],
  },
  {
    // Every Whisper CAST that lands on a friendly Dragon (hand, Whisp's echo, Whaloo in combat): the Dragon gains the
    // current value (+1/+1 to start) per copy, then the value improves by +1/+1 (x Rune of Mastery). The improve is
    // permanent and real time in both phases; the buff is permanent in the Shop, combat-only in combat.
    id: 'rune_borrowed_flame',
    tribes: ['dragon'],
    name: 'Borrowed Flame',
    cost: 2,
    text: 'Whenever you cast a **Whisper** on a **Dragon**, give it **+1/+1** and improve this.',
    reward: { kind: 'combatFlag', flag: 'runeBorrowedFlame' },
    sets: ['set3'],
  },
  {
    // A running meter over every Whisper cast (any source, both phases): every 4th improves the run's spell power
    // +1/+1 per copy (x Rune of Mastery), the same channel every "improve your spells" uses.
    id: 'rune_spell_tempering',
    tribes: ['dragon'],
    name: 'Spell Tempering',
    cost: 2, // owner 2026-10-23 -1 (was 3)
    text: 'After you cast **4 Whispers**, permanently improve your **Shop Spells** by **+1/+1**.',
    reward: { kind: 'combatFlag', flag: 'runeSpellTempering' },
    sets: ['set3'],
  },
  {
    // The first spell BOUGHT each turn (the spell slot or a spell offer in the row) hands over a plain copy, one per
    // copy held. Buying is a Shop action.
    id: 'rune_open_treasury',
    tribes: ['dragon'],
    name: 'Open Treasury',
    cost: 2,
    text: 'Get a copy of the first **Shop Spell** you buy each turn.',
    reward: { kind: 'combatFlag', flag: 'runeOpenTreasury' },
    sets: ['set3'],
  },
  {
    // Combat: each of the side's first 2 Dragon swings each fight casts Growth (a real rune cast through the attacker).
    id: 'rune_deep_breaths',
    tribes: ['dragon'],
    name: 'Deep Breaths',
    cost: 2, // owner 2026-10-23 -1 (was 3)
    text: 'The first **2 Dragon** attacks each combat cast **Growth**.',
    previewCards: ['growth'],
    reward: { kind: 'combatFlag', flag: 'runeDeepBreaths' },
    sets: ['set3'],
  },
  {
    // A Start-of-Combat rune (Twilight repeats it; Combat Prowess replays it in the Shop): 2 random friendly Dragons.
    id: 'rune_defiant_wings',
    tribes: ['dragon'],
    name: 'Defiant Wings',
    cost: 2, // owner 2026-10-23 -1 (was 3)
    text: '**Start of Combat:** Give **2 Dragons +3/+6** and **Ward**.',
    reward: { kind: 'combatFlag', flag: 'runeDefiantWings' },
    sets: ['set3'],
  },
  {
    // Avenge runs in combat (the shared `runeAvenge`, so Rune of Fury doubles it). Both cards reach hand at settle.
    id: 'rune_final_utterance',
    tribes: ['dragon'],
    name: 'Final Utterance',
    cost: 2,
    text: '**Avenge (4):** Get a random **Whisper** and a **Shop Spell**.',
    reward: { kind: 'combatFlag', flag: 'runeFinalUtterance' },
    sets: ['set3'],
  },
  {
    // Combat: the side's first friendly Dragon WITH an Echo to die each fight gives its Attack at death to the left-most
    // living friendly Dragon (combat-only, R-BUFF-PERM). One gift per copy held.
    id: 'rune_ember_inheritance',
    tribes: ['dragon'],
    name: 'Ember Inheritance',
    cost: 2, // owner 2026-10-23 -1 (was 3)
    text: 'After your first **Dragon** with **Echo** dies each combat, give its **Attack** to your **left-most Dragon**.',
    reward: { kind: 'combatFlag', flag: 'runeEmberInheritance' },
    sets: ['set3'],
  },
  {
    // OWNER ADD 2026-10-10: a Basic grant rune for a forge-only Demon (the Rune of Bucky / Flaming Dragon shape, at
    // Basic). Ruinous Lord: "When a Demon deals damage, give your Demons +1/+1" (this combat only).
    id: 'rune_ruinous',
    tribes: ['demon'], // TRIBE GATE: it grants a Demon
    name: 'Ruinous',
    cost: 3, // owner 2026-10-23 -1 (was 4)
    text: 'Get a **Ruinous Lord**.',
    previewCards: ['dm_ruinouslord'], // text names it, so the forge hover shows the card
    synergy: ['demon'], // the text names only the body; its synergy is the Lord's
    reward: { kind: 'grant', cards: ['dm_ruinouslord'] },
    sets: ['set2'],
  },
  // ── DUOS-ONLY RUNES (owner design 2026-10-30, R-DUOS-RUNES-01): offered only by a Duos run's forge (`duos: true`;
  // Versus Duos + Ranked Duos). The engines live in `sim/duosRunes.ts`. Append only (forge order seeds offers). ──
  {
    id: 'rune_spell_theory',
    name: 'Spell Theory',
    cost: 2,
    duos: true,
    text: 'When you **Pass** a spell, get a copy of it. **(Once per turn)**',
    reward: { kind: 'duosRune', rune: 'spellTheory' },
  },
  {
    id: 'rune_gold_gifts',
    name: 'Gold Gifts',
    cost: 1,
    duos: true,
    text: '**Equip Gold Gifter (1):** give your teammate **3 Gold**.',
    reward: { kind: 'runeEquip', equipmentId: 'gold_gifter' },
  },
  {
    id: 'rune_teammate_synergy',
    name: 'Teammate Synergy',
    cost: 2,
    duos: true,
    // Owner 2026-11-01: "change it to be when you get a triple reward, your teammate does too. (3 per game)" (was: when
    // you Gild a minion). Any Triple Reward you get counts; one this rune sent you never sends one back.
    text: 'When you get a **Triple Reward**, your teammate gets one too. **(3 per game)**',
    previewCards: ['discoverspell'], // text names it: the forge hover shows the card
    reward: { kind: 'duosRune', rune: 'teammateSynergy', uses: 3 },
  },
  {
    id: 'rune_passable',
    name: 'Passable',
    cost: 1,
    duos: true,
    text: 'Get a **Handout**. Repeat at **Start of Turn**.',
    previewCards: ['duo_handout'],
    reward: { kind: 'recurringGrant', cards: ['duo_handout'] },
  },
  {
    id: 'rune_playing_catch',
    name: 'Playing Catch',
    cost: 2,
    duos: true,
    text: 'Your first **3** passes as a team each round are free.',
    reward: { kind: 'duosRune', rune: 'playingCatch', uses: 3 },
  },
  // ── DUOS BATCH 2 (owner picks 2026-11-01, R-DUOS-RUNES-04). Append only. ──
  {
    id: 'rune_hand_me_downs',
    name: 'Hand-Me-Downs',
    cost: 1,
    duos: true,
    text: 'When you **Sell** a minion, your teammate gets **1 Gold**. **(Twice per turn)**',
    reward: { kind: 'duosRune', rune: 'handMeDowns', uses: 2 },
  },
  {
    // Owner change 2026-11-01: "every minion you buy gives left most +3/2" (no limit).
    id: 'rune_buddy_system',
    name: 'Buddy System',
    cost: 2,
    duos: true,
    text: "When you buy a minion, give your teammate's **left-most** minion **+3/+2**.",
    reward: { kind: 'duosRune', rune: 'buddySystem' },
  },
  {
    // Owner change 2026-11-01: "both players get 2 gold pouches".
    id: 'rune_gild_pact',
    name: 'Gild Pact',
    cost: 2,
    duos: true,
    text: 'When your teammate **Gilds** a minion, you and your teammate each get **2 Gold Pouches**.',
    previewCards: ['emberpouch'],
    reward: { kind: 'duosRune', rune: 'gildPact' },
  },
  {
    // Owner change 2026-11-01: "+2/3 and no limit and these types of triggers need to work in combat so if you go
    // second, they have the buff", then "change pep talk to 'when you trigger a shout' instead of your teammate" (the
    // target is the teammate's left-most). Shop: permanent. Combat (tag-team, you fight first): combat-only.
    id: 'rune_pep_talk',
    name: 'Pep Talk',
    cost: 1,
    duos: true,
    text: "When you trigger a **Shout**, give your teammate's **left-most** minion **+2/+3**.",
    reward: { kind: 'duosRune', rune: 'pepTalk' },
  },
  // ── SET 2 RUNE BATCH, BASIC NEUTRAL (owner review 2026-11-12, docs/design/2026-11-12-set2-rune-batch.md). Set 2 only.
  //    Shop halves: packages/sim/src/set2RunesBasicNeutral.ts; combat halves: simulate.ts ("SET 2 BASIC NEUTRAL RUNES").
  //    Numbers: SET2_BASIC_NEUTRAL in @game/core. Rulings: docs/devlog/2026-11-13-set2-runes-basic-neutral.md. ──
  {
    // Carry-over (no cap, owner ruling): the Gold left when the turn ends is banked into next turn's opening. The End of
    // Turn half is the REPEAT form (R-REPEAT-01): the base tick plus one per unspent Gold, a fresh random friendly per tick.
    id: 'rune_piggy_bank',
    name: 'Piggy Bank',
    cost: 2,
    text: 'All unspent Gold carries over to next turn. **End of Turn:** give a minion **+1/+3**. Repeat for every unspent Gold.',
    reward: { kind: 'recurringEndOfTurn', effect: 'runePiggyBank' },
    sets: ['set2', 'set3'], // + set3 2026-11-23 (owner Set 3 rune review board: approved carryover)
  },
  {
    // Paid as the next Shop opens (a Start of Turn beat): 4 Gold and 2 banked free Refreshes, per copy held. Owner
    // 2026-11-15: also 5 Armor the moment it is taken (`armorOnPick`).
    id: 'rune_hazard_pay',
    name: 'Hazard Pay',
    cost: 0,
    armorOnPick: 5,
    text: 'Gain **5 Armor**. After you lose a combat, gain **4 Gold** and **2** free Refreshes.',
    reward: { kind: 'combatFlag', flag: 'runeHazardPay' },
    sets: ['set2', 'set3'], // + set3 2026-11-23 (owner Set 3 rune review board: approved carryover)
  },
  {
    // The Discover happens ONCE, when the rune is taken, from the Shop's Tier (owner ruling 2026-11-12), and already offers
    // the extra option. Every Discover after offers 1 more per copy held (`discoverOptionCount`).
    id: 'rune_second_opinion',
    name: 'Second Opinion',
    cost: 3,
    text: 'Your **Discovers** offer **1** more option. **Discover** a minion.',
    reward: { kind: 'discover' },
    sets: ['set2', 'set3'], // + set3 2026-11-23 (owner Set 3 rune review board: approved carryover)
  },
  {
    // A Start of Combat rune (Twilight repeats it; Combat Prowess replays it in the Shop, permanently there).
    id: 'rune_shield_wall',
    name: 'Shield Wall',
    cost: 2,
    text: '**Start of Combat:** give your **Taunt** minions **+4/+6**.',
    reward: { kind: 'combatFlag', flag: 'runeShieldWall' },
    sets: ['set2', 'set3'], // + set3 2026-11-23 (owner Set 3 rune review board: approved carryover)
  },
  {
    // Every Ward loss, no per-combat limit (owner ruling). Permanent: `permaGain`, carried back at settle.
    id: 'rune_shatterproof',
    name: 'Shatterproof',
    cost: 2,
    text: 'When a minion of yours loses **Ward**, give it **+5/+5** permanently.',
    reward: { kind: 'combatFlag', flag: 'runeShatterproof' },
    sets: ['set2'],
  },
  {
    // A SIDE-WIDE Pummel meter over every friendly minion's landed damage, a lifetime tally carried across fights (the
    // keyword's carry-over rule); the first two crossings each fight bank 2 Gold each for next turn (owner 2026-11-21: 180, twice; was 150, once). Heavy Hand doubles the tally.
    id: 'rune_warm_up',
    name: 'Warm-Up',
    cost: 2,
    text: '**Pummel (180):** gain **2 Gold** next turn. Counts all your minions. Twice per combat.',
    reward: { kind: 'combatFlag', flag: 'runeWarmUp' },
    sets: ['set2', 'set3'], // + set3 2026-11-23 (owner Set 3 rune review board: approved carryover)
  },
  {
    // Every Gild (a triple, a Gild effect; in combat Auric Runemaster / Ancient of Time). Shop: permanent; combat: this fight.
    id: 'rune_golden_handshake',
    name: 'Golden Handshake',
    cost: 1,
    text: 'When you **Gild** a minion, give your minions **+2/+2**.',
    reward: { kind: 'combatFlag', flag: 'runeGoldenHandshake' },
    sets: ['set2'],
  },
  {
    // Every Shop Tier step (a paid upgrade and a free one: Summit Passage, a Citadel commission).
    id: 'rune_late_bloomer',
    name: 'Late Bloomer',
    cost: 2,
    text: 'When you upgrade your Shop, gain **2 Gold** and give your minions **+3/+3**.',
    reward: { kind: 'combatFlag', flag: 'runeLateBloomer' },
    sets: ['set2', 'set3'], // + set3 2026-11-23 (owner Set 3 rune review board: approved carryover)
  },
  {
    // A running count of minions bought (the Starform included); the 4th, 8th, … costs 0.
    id: 'rune_loyal_customer',
    name: 'Loyal Customer',
    cost: 3,
    text: 'Every **4th** minion you buy is free.',
    reward: { kind: 'combatFlag', flag: 'runeLoyalCustomer' },
    sets: ['set2', 'set3'], // + set3 2026-11-23 (owner Set 3 rune review board: approved carryover)
  },
  // ── Set 2 rune batch, Basic tribal (owner review 2026-11-12, docs/devlog/2026-11-13-set2-runes-basic-tribal.md). ──
  // Shop hooks: packages/sim/src/set2RunesBasicTribal.ts. Combat halves: simulate.ts "SET 2 RUNES, BASIC TRIBAL".
  {
    // The `gold` meter as a per-TURN window (`resetEachTurn`) that pays once a turn (`oncePerTurn`).
    id: 'rune_deep_pockets',
    tribes: ['dwarf'],
    name: 'Deep Pockets',
    cost: 3,
    text: 'The first time you spend **8 Gold** each turn, get a random **Dwarf**.',
    reward: { kind: 'runeThreshold', meter: 'gold', per: 8, grantRandomTribe: 'dwarf', resetEachTurn: true, oncePerTurn: true },
    sets: ['set2', 'set3'], // + set3 2026-11-23 (owner Set 3 rune review board: approved carryover)
  },
  {
    // "Your Dwarves" = the board's Dwarves (`tribeBoard`, the Gator's Bite ruling), permanent (a Shop buff).
    // Owner 2026-11-22: a running count across turns that pays EVERY 4 cards (was once per turn, +2/+2); the
    // badge's x/4 meter is the countdown, the Mountain Trade shape.
    id: 'rune_rowdy_crowd',
    tribes: ['dwarf'],
    name: 'Rowdy Crowd',
    cost: 2,
    text: 'When you play **4** cards, give your **Dwarves +2/+3**.',
    reward: { kind: 'runeThreshold', meter: 'cardsPlayed', per: 4, buff: { target: 'tribeBoard', tribe: 'dwarf', attack: 2, health: 3 } },
    sets: ['set2'],
  },
  {
    // A kill = a Slaughter (the attacking Beast felled an enemy), the Rune of the Trophy reading. Permanent: `permaGain`.
    id: 'rune_bloodscent',
    tribes: ['beast'],
    name: 'Bloodscent',
    cost: 1,
    text: 'When a **Beast** kills a minion, it gains **+4/+4** permanently.',
    reward: { kind: 'combatFlag', flag: 'runeBloodscent' },
    sets: ['set2'],
  },
  {
    // Once per combat per side: the base card body (gilded = doubled base) with its Echo, grafted Echoes included.
    id: 'rune_last_howl',
    tribes: ['beast'],
    name: 'Last Howl',
    cost: 3,
    text: 'Resummon the first **Beast** with an **Echo** that dies each combat.',
    reward: { kind: 'combatFlag', flag: 'runeLastHowl' },
    sets: ['set2'],
  },
  {
    id: 'rune_trophy_hunter',
    tribes: ['beast'],
    name: 'Trophy Hunter',
    cost: 2,
    text: 'When a **Beast** kills a minion, gain **1 Gold** next turn. (3 per combat.)',
    reward: { kind: 'combatFlag', flag: 'runeTrophyHunter' },
    sets: ['set2'],
  },
  {
    id: 'rune_pitchforks',
    tribes: ['demon'],
    name: 'Pitchforks',
    cost: 4,
    text: '**Imps** deal **3** damage to **2** enemies when summoned.',
    previewCards: ['impscrap'],
    reward: { kind: 'combatFlag', flag: 'runePitchforks' },
    sets: ['set2'],
  },
  {
    // An aura-style graft (the Echoing Kobolds shape): every friendly Imp carries the Echo, board, hand and combat summons.
    // The dying Imp deals the hit, so it is Demon damage (owner 2026-11-13), and Pitchforks' hits are the Imp's too.
    id: 'rune_imp_legion',
    tribes: ['demon'],
    name: 'Imp Legion',
    cost: 3,
    text: 'Your **Imps** gain "**Echo:** deal **3** damage to the lowest-Health enemy."',
    previewCards: ['impscrap'],
    reward: { kind: 'combatFlag', flag: 'runeImpLegion' },
    sets: ['set2'],
  },
  {
    // The recurring-grant shape (Dragon Breath): one now, then one every Start of Turn.
    id: 'rune_guels_apprentice',
    tribes: ['demon'],
    name: "Guel's Apprentice",
    cost: 2,
    text: 'Get a **Staff of Guel**. Repeat every turn.',
    previewCards: ['staffofguel'],
    reward: { kind: 'recurringGrant', cards: ['staffofguel'] },
    sets: ['set2'],
  },
  {
    // "Permanently" = the permanent Shop buff channel Staff of Guel feeds (`applyRunShopBuff`).
    id: 'rune_collections',
    tribes: ['demon'],
    name: 'Collections',
    cost: 3,
    text: 'When you **Sell** a **Demon**, give minions in the Shop **+3/+2** permanently.',
    reward: { kind: 'combatFlag', flag: 'runeCollections' },
    sets: ['set2'],
  },
  {
    id: 'rune_flamekeeper',
    tribes: ['dragon'],
    name: 'Flamekeeper',
    cost: 1,
    text: 'After you cast a **Dragonflame**, give your **Dragons +2/+2** permanently.',
    previewCards: ['sp_dragonflame'],
    reward: { kind: 'combatFlag', flag: 'runeFlamekeeper' },
    sets: ['set2'],
  },
  {
    // A set price (never raises a cheaper one); discounts still stack on top. Any Tier.
    id: 'rune_hatchling_roost',
    tribes: ['dragon'],
    name: 'Hatchling Roost',
    cost: 2,
    text: '**Dragons** with a **Shout** cost **1 Gold**.',
    reward: { kind: 'combatFlag', flag: 'runeHatchlingRoost' },
    sets: ['set2'],
  },
  {
    // Owner rework 2026-11-13 (was "End of Turn: if you cast 3 or more Shop spells this turn, get a Dragonflame."). The
    // REPEATING `gold` meter (Rune of Spellslinging's shape): every 3 Gold spent gets a Dragonflame, the remainder carries
    // across turns, and it hears Big Spender's doubled count like every "spend Gold" trigger. The badge prints x/3.
    id: 'rune_dragon_hoard',
    tribes: ['dragon'],
    name: 'Dragon Hoard',
    cost: 1,
    text: 'Every **3 Gold** spent, get a **Dragonflame**.',
    previewCards: ['sp_dragonflame'],
    reward: { kind: 'runeThreshold', meter: 'gold', per: 3, grantCards: ['sp_dragonflame'] },
    sets: ['set2'],
  },
  {
    // "A minion with Rubies" = a FRIENDLY minion carrying Ruby stats (its Shop Rubies or this fight's).
    id: 'rune_ruby_dust',
    tribes: ['kobold'],
    name: 'Ruby Dust',
    cost: 2,
    text: 'When a minion with **Rubies** dies, cast a permanent **Ruby** on a random friendly **Kobold**.',
    previewCards: ['ruby'],
    reward: { kind: 'combatFlag', flag: 'runeRubyDust' },
    sets: ['set2', 'set3'], // + set3 2026-11-23 (owner Set 3 rune review board: approved carryover)
  },
  {
    // The extra Ruby lands on a random friendly non-Kobold (All-types bodies are Kobolds), so it never chains.
    id: 'rune_rough_cut',
    tribes: ['kobold'],
    name: 'Rough Cut',
    cost: 2,
    text: 'When you cast a **Ruby** on a **Kobold**, also cast one on a non-**Kobold**.',
    previewCards: ['ruby'],
    reward: { kind: 'combatFlag', flag: 'runeRoughCut' },
    sets: ['set2', 'set3'], // + set3 2026-11-23 (owner Set 3 rune review board: approved carryover)
  },
  // ── CASCADES, Dwarf + Kobold Basic runes (owner roster 2026-11-29). Numbers: core `CASCADES_DK_RUNES`;
  //    Shop engines: sim `cascadesDwarvesKobolds.ts`. The owner gave no Gold costs: these are placeholders. ──
  {
    // Both phases, once per Attack gain on a BOARD Dwarf, +2 Health per copy. Health-only and latched, so it cannot loop
    // with Kneel / Tankerchief (they answer the Attack gain, never the Health). Set 3's Anvil is its cousin (Health equal
    // to the Attack gained); Anvil is not in Cascades.
    id: 'rune_sharpened',
    tribes: ['dwarf'],
    name: 'Sharpened',
    cost: 2,
    text: 'When a **Dwarf** gains Attack, it also gains **+2 Health**.',
    reward: { kind: 'combatFlag', flag: 'runeSharpened' },
    sets: ['set5'], // Cascades only
  },
  {
    // Shop-only flag, read by the one sell-value helper (`sellValueOf`), so the sell coin shows it. On top of every
    // other sell value.
    id: 'rune_pawn_ticket',
    tribes: ['dwarf'],
    name: 'Pawn Ticket',
    cost: 1,
    text: 'Your **Dwarves** **Sell** for **1** more Gold.',
    reward: { kind: 'combatFlag', flag: 'runePawnTicket' },
    sets: ['set5'], // Cascades only
  },
  {
    // Shop-only flag. Counts Ruby CARDS cast from hand (one per card, however many times it casts). The 3rd comes back
    // as the same card. The badge prints x/3.
    id: 'rune_sleight_of_hand',
    tribes: ['kobold'],
    name: 'Sleight of Hand',
    cost: 2,
    text: 'Every **3rd Ruby** you cast from your hand returns to your hand.',
    previewCards: ['ruby'],
    reward: { kind: 'combatFlag', flag: 'runeSleightOfHand' },
    sets: ['set5'], // Cascades only
  },
  {
    // Shop-only flag. The same count as Sleight of Hand, on its own meter. The badge prints x/4.
    id: 'rune_loose_change',
    tribes: ['kobold'],
    name: 'Loose Change',
    cost: 1,
    text: 'Every **4th Ruby** you cast from your hand gives you **1 Gold**.',
    previewCards: ['ruby'],
    reward: { kind: 'combatFlag', flag: 'runeLooseChange' },
    sets: ['set5'], // Cascades only
  },
  {
    // Owner addition 2026-11-13 (Set 2 batch). Shop-only. On pickup: +3/+3 to the permanent run-wide Shop buff (every
    // offer now and every one that enters later, per copy). While held the row holds 6 MINIONS at every Tier and refills
    // the moment a minion leaves (packages/sim/src/shop.ts `refillShopMadness`), so a Hydraskus feast never runs dry.
    id: 'rune_shop_madness',
    name: 'Shop Madness',
    cost: 1,
    text: 'Minions in your Shop have **+3/+3**. Your Shop always has **6** minions.',
    reward: { kind: 'combatFlag', flag: 'runeShopMadness' },
    sets: ['set2'],
  },
  {
    // Owner addition 2026-11-13 (Set 2 batch): Indy's Golden Monkey as a rune. The `refresh` threshold is Indy's meter
    // exactly (the player pressing Refresh, a free one included; the turn's fresh row does not count), cumulative and
    // repeating; each trip REPLACES a random Shop minion with the Golden Monkey token (`replaceShopWith`). One meter per
    // copy held. The badge prints the live x/5.
    id: 'rune_golden_monkey',
    name: 'Golden Monkey',
    cost: 2,
    text: 'Every **5** Refreshes, replace a minion in your Shop with a **Golden Monkey**.',
    previewCards: ['n3_goldenmonkey'],
    reward: { kind: 'runeThreshold', meter: 'refresh', per: 5, replaceShopWith: 'n3_goldenmonkey' },
    sets: ['set2'],
  },
  {
    // Owner design 2026-11-13 (named Infernal at 6 Gold in the first draft; owner renamed it and moved it to 7). Dragon Hoard's REPEATING `gold` meter (remainder carried, Big Spender's doubled count
    // heard) with a Hydraskus-style bite as the payout: a seeded-random friendly Demon eats a seeded-random Shop minion
    // through `consumeShopMinion`, so every consume watcher hears it and Shop Madness refills the slot. No Demon or no
    // Shop minion: the 7 Gold still counts (the meter resets) and nothing is eaten. The badge prints x/7.
    id: 'rune_gold_for_grub',
    tribes: ['demon'],
    name: 'Gold for Grub',
    cost: 4,
    text: 'Every **7 Gold** spent, a random **Demon** consumes a minion in the Shop.',
    reward: { kind: 'runeThreshold', meter: 'gold', per: 7, demonConsumeShop: 1 },
    sets: ['set2'],
  },
  {
    // Owner design 2026-11-13. Shop-only. Every card that ENTERS the Shop (any roll, refill, top-up, swap-in, the spell
    // slot) rolls once per copy held, 30% each, for 1 Gold off (`ShopCard.quarterCut`, stamped in `stampNewShopOffers`);
    // the cards already in the Shop roll when the rune is taken. A card never re-rolls while it stays (a frozen card keeps
    // its cut). Stacks with every other discount, floored at 0. Opponent snapshots are unaffected.
    id: 'rune_end_of_quarter',
    name: 'End of Quarter',
    cost: 3,
    text: 'Every card in your Shop has a **30%** chance to cost **1** less.',
    reward: { kind: 'combatFlag', flag: 'runeEndOfQuarter' },
    sets: ['set2', 'set3'], // + set3 2026-11-23 (owner Set 3 rune review board: approved carryover)
  },
  {
    // Owner design 2026-11-13; rework 2026-11-14 ("buffs the Shop"). Shop-only (an Ale is only cast in the Shop). Every Ale
    // CAST (each repetition of a multiplied cast: Edward, Bottomless Cask, Shared Pour, Last Call) adds +2/+2 per copy to the
    // (+1/+1 until the owner's 2026-11-15 balance pass)
    // run-wide permanent Shop buff (`applyRunShopBuff`), so the Shop minions now AND every minion that enters the Shop later
    // carry the running total. The text prints that total live ("(Now +X/+X.)", `liveRuneText`).
    id: 'rune_drunk_shopkeeper',
    tribes: ['dwarf'],
    name: 'Drunk Shopkeeper',
    cost: 2,
    text: 'When you cast an **Ale**, Shop minions get **+2/+2** permanently.',
    reward: { kind: 'combatFlag', flag: 'runeDrunkShopkeeper' },
    sets: ['set2'],
  },
  {
    // Counted through a narrow helper, NOT `noteSpellCast` — the Ruby path already fires the Ruby+Spell umbrella
    // and spends the Grimoire charge, so reusing that function would double-fire every "every 3 casts" card.
    id: 'rune_spellstone',
    tribes: ['kobold'], // TRIBE GATE (owner 2026-09-18): a Ruby rune is Kobold-related — Rubies come from Kobolds
    name: 'Spellstone',
    cost: 1, // balance 9/23 (was 3)
    // MOVED Epic → Basic (owner 2026-11-23, Set 3 rune review: "Basic rune"); pool membership is the array.
    // Owner ask 2026-08-14: "counts as a Shop spell" now means it too — a Ruby picks up your Shop-spell buffs
    // on top of your Ruby buffs, and everything downstream of a Ruby's stats inherits that (combat-played
    // Rubies, Veinstorm's shop stamp, Motherlode, Mountainbond). Before this the rune made a Ruby count as a
    // spell for every purpose except the one thing a spell is actually worth. See `rubyStatBonus`.
    // HAND-CAST ONLY (owner 2026-12-01, R-SPELLSTONE-01: "make it hand-cast only, blazer stops counting"): "you cast" is
    // the player, so only a Ruby cast from hand is a Shop spell. A Ruby a minion or rune casts (Blazer, Mountainbond,
    // Assembler, Attacking Gems) never counts, in any phase. The bonuses half is every Ruby's, so it is its own sentence.
    text: '**Rubies** you cast from hand count as **Shop spells**. Your **Rubies** gain your **Shop spell** bonuses.',
    previewCards: ['ruby'], // names Rubies — forge hover shows the live Ruby (audit 2026-08-06)
    reward: { kind: 'runeSpellstone' },
    sets: ['set2', 'set3'], // + set3 2026-11-23 (owner Set 3 rune review board: approved carryover) | was: CUT FROM SET 3 (owner 2026-09-25: not on the owner's Set 3 rune list)
  },
  // ── WIZENED GEMS + PETAH, owner design 2026-11-23 (R-WIZENED-1123-01 / -02). Append only. ──
  {
    // A RUNNING meter (`runeWizenedGemsTick`), one count across turns and phases: 3 Shop spells cast (R-SHOPSPELL-01, any
    // caster, each repeat; a hand-cast Ruby too while the Spellstone is held) improve your Rubies +1/+1 for the run and mint one,
    // both once per copy held. Shop / End of Turn: `wizenedGemsOnCast` (packages/sim/src/wizenedGems.ts); combat:
    // `wizenedGemsCombat` (simulate.ts), paid mid-fight, the count carried home.
    id: 'rune_wizened_gems',
    tribes: ['kobold'], // TRIBE GATE (the standing Ruby ruling, owner 2026-09-18): a Ruby rune is Kobold-related
    name: 'Wizened Gems',
    cost: 3,
    text: 'When you cast **3 Shop spells**, improve your **Rubies** by **+1/+1** and get a **Ruby**.',
    previewCards: ['ruby'], // text names it: the forge hover shows the card
    reward: { kind: 'combatFlag', flag: 'runeWizenedGems' },
    sets: ['set2', 'set3'],
  },
  {
    // A Petah token (`b2_petah`, cards/set2/beasts.ts). Set 2 only, Beast runs (owner ruling 2026-11-23).
    id: 'rune_petah',
    tribes: ['beast'],
    name: 'Petah',
    cost: 3,
    text: 'Get a **Petah**.',
    previewCards: ['b2_petah'],
    reward: { kind: 'grant', cards: ['b2_petah'] },
    sets: ['set2'],
  },
  // ── CASCADES, DRAGONS (owner batch 2026-11-29) ──
  {
    // Data only: the `playDragon` meter at `per: 1` paying the `tribeBoard` buff (Gator's Bite's shape). Every Dragon
    // PLAYED from hand gives the Dragons on your BOARD +1/+2 (the played Dragon included, it has landed), permanent.
    // Play is a Shop-only action, so there is no combat half. The cost is a placeholder (the owner gave none).
    id: 'rune_roost',
    tribes: ['dragon'],
    name: 'Roost',
    cost: 2,
    text: 'After you play a **Dragon**, give your Dragons **+1/+2**.',
    reward: { kind: 'runeThreshold', meter: 'playDragon', per: 1, buff: { target: 'tribeBoard', tribe: 'dragon', attack: 1, health: 2 } },
    sets: ['set5'], // Cascades only
  },
  // ── CASCADES, Neutrals (owner roster 2026-11-29) ──
  {
    // One more OWN charge on every Equipment each turn, per copy held. A term of the one charge rule
    // (`equipmentOwnCapacity` in sim/equipment.ts), beside Grand Architect's aura; the shared bonus pool and
    // Overcharge's free activation sit on top, unchanged.
    id: 'rune_tool_belt',
    name: 'Tool Belt',
    cost: 2,
    text: 'Each of your **Equipment** can be used **1** more time each turn.',
    reward: { kind: 'combatFlag', flag: 'runeToolBelt' },
    sets: ['set5'], // Cascades only
  },
  {
    // A MINION Quest (the keyword) or an Evolve, paid where both settle (`settleMinionQuests`): 3 Gold per copy held.
    // One that settles at End of Turn or in a fight pays its Gold at the start of the next Shop. Evolves pay since
    // 2026-12-27 (owner, R-BOUNTY-EVOLVE-01).
    id: 'rune_bounty_board',
    name: 'Bounty Board',
    cost: 2,
    text: 'When you complete a **Quest** or a minion **Evolves**, gain **3 Gold**.',
    reward: { kind: 'combatFlag', flag: 'runeBountyBoard' },
    sets: ['set5'], // Cascades only
  },
  // ── OWNER BALANCE 2026-12-10: two runes moved here from the Epic forge, then four new Basic runes. Append only. ──
  {
    id: 'rune_delayed_duplication',
    tribes: ['beast'], // TRIBE GATE (owner tag pass 2026-09-18): the text names the tribe / its Rubies, Ales, Attachments, Imps, or it grants that tribe's minion
    name: 'Delayed Duplication',
    cost: 3, // owner 2026-10-23 -1 (was 4); balance 9/23 (was 5)
    // BASIC since 2026-12-10 (owner: "delayed duplication rune -> basic"): the def moved from EPIC_RUNES to RUNES.
    text: 'Get a **Stonehorn Archivist**.',
    reward: { kind: 'grant', cards: ['b2_stonehorn'] },
    sets: ['set1', 'set2'], // CUT FROM SET 3 (owner 2026-09-24: its tribe is not in Set 3)
  },
  {
    id: 'rune_ascension',
    // NEUTRAL (owner 2026-10-07: "not a Dragon rune") — the tribe gate is removed, so it is offered whatever tribes rolled.
    name: 'Ascension',
    cost: 3, // owner 2026-12-10: Basic and 3 Gold (was Epic, 2); balance 9/23 (was 5). The def moved from EPIC_RUNES to RUNES.
    text: 'Get a **Skybounder**.',
    reward: { kind: 'grant', cards: ['d2_ascendant'] },
    sets: ['set1', 'set2'], // CUT FROM SET 3 (owner 2026-09-24: its tribe is not in Set 3)
  },
  {
    // EARTHQUAKING: an Earthbreaker now, and every Earthbreaker the run owns pays its Shop-spell buff twice (both phases). 8 Gold from 3 (owner 2026-12-24).
    id: 'rune_earthquaking',
    tribes: ['dragon'],
    name: 'Earthquaking',
    cost: 8,
    text: 'Get an **Earthbreaker**. Your **Earthbreakers** trigger twice.',
    previewCards: ['d2_scalechanter'],
    reward: { kind: 'multi', rewards: [{ kind: 'grant', cards: ['d2_scalechanter'] }, { kind: 'combatFlag', flag: 'runeEarthquaking' }] },
    sets: ['set2'],
  },
  {
    // WALK THE PLANK: a Gangplank now, and every Gangplank buffs 3 different random Dwarves instead of 1 (both phases).
    id: 'rune_walk_the_plank',
    tribes: ['dwarf'],
    name: 'Walk the Plank',
    cost: 3,
    text: 'Get a **Gangplank**. Your **Gangplanks** buff **3** friendly **Dwarves**.',
    previewCards: ['dw_gangplank'],
    reward: { kind: 'multi', rewards: [{ kind: 'grant', cards: ['dw_gangplank'] }, { kind: 'combatFlag', flag: 'runeWalkThePlank' }] },
    sets: ['set2'],
  },
  {
    // ORCHESTRA: the recurring-grant shape (Guel's Apprentice): a Conductor now, then one every Start of Turn.
    id: 'rune_orchestra',
    name: 'Orchestra',
    cost: 2,
    text: 'Get a **Conductor**. Repeat every turn.',
    previewCards: ['n2_conductor'],
    reward: { kind: 'recurringGrant', cards: ['n2_conductor'] },
    sets: ['set2'],
  },
  {
    // GOOD BOY: a Kennelmaster now, and every Kennelmaster's summon buff gives Health equal to its Attack (both phases).
    id: 'rune_good_boy',
    tribes: ['beast'],
    name: 'Good Boy',
    cost: 4,
    text: 'Get a **Kennelmaster**. Your **Kennelmasters** also give Health.',
    previewCards: ['kennel'],
    reward: { kind: 'multi', rewards: [{ kind: 'grant', cards: ['kennel'] }, { kind: 'combatFlag', flag: 'runeGoodBoy' }] },
    sets: ['set2'],
  },
  // ── OWNER 2026-12-15: Questie. Append only. ──
  {
    // QUESTIE (owner 2026-12-15): "new basic rune: Questie - Discover a Quest minion. Get an Again! every 2 turns."
    // OWNER 2026-12-19 (Quest / Evolve split): the Again! half is gone (Again! is archived: a Quest resets by itself
    // now), and it costs 2 (was 3). The Discover opens on purchase: Quest minions up to your Shop tier, never an
    // Evolve minion (`discoverFilter('quest')` reads `isQuestMinion`).
    id: 'rune_questie',
    name: 'Questie',
    cost: 2,
    text: '**Discover** a **Quest** minion.',
    reward: { kind: 'discover', filter: 'quest' },
    sets: ['set5'], // Cascades only: Quest minions are Cascades cards
  },
];

/**
 * Epic Runes — the **Epic Runeforge's** stock. A second, higher-power forge that functions identically to the
 * Basic Runeforge (4 offered, buy ONE for Gold, one FREE re-roll per game shared with the Basic forge) but draws
 * from THIS set. Every hero visits it on turn 9; Guardian's power books one for turn 8, Rune of the Epic Forge
 * books another for turn 8, Rune of the Ornate Clock moves the turn-9 visit to next turn, and a quest reward can
 * open one too (`openEpicRuneforge`).
 *
 * The designed Epic roster is now wired out — **31 Epic runes** across grants, discovers, recurring-end-of-turn,
 * Start-of-Combat / Avenge combat flags, and recruit-phase mechanics (Copies, Reliquary, Rising Graves, Broodpit,
 * Spearline, Appraisal, Assembly, Stormcalling, Frontline Glory, Soul Taxes, Scales, Twin Gilding, Den Mother,
 * Banking, First Claws, Inheritance, Second Path, Twilight, Feast, Reconfiguration, Champion, Armory, Gilded Spark).
 */
export const EPIC_RUNES: RuneDef[] = [
  {
    // The epic half of the Gift pair: a CHOICE of Gift rather than a random one.
    // Owner balance 2026-10-10: "Discover a Gift. Repeat every 2 turns." (was every Start of Turn). A turn counter on the
    // run, Happy Birthday's pattern: the first Discover on purchase, then every `every` turn setups.
    id: 'rune_merry_christmas',
    name: 'Merry Christmas',
    cost: 3, // owner 2026-10-23 -1 (was 4)
    epic: true,
    text: 'Discover a **Gift**. Repeat every **2 turns**.',
    reward: { kind: 'runeMerryChristmas', every: 2 },
  },
  {
    id: 'rune_copies',
    name: 'Copies',
    cost: 3,
    epic: true,
    text: '**Start of Turn:** get a copy of a random minion on your board.', // owner wording 2026-09-23 (was "Start of shop")
    reward: { kind: 'runeCopies' },
  },
  {
    id: 'rune_reliquary',
    name: 'Reliquary',
    cost: 3,
    epic: true,
    text: '**End of Turn:** trigger your **2 left-most Echoes**.', // owner 2026-08-19: was one
    reward: { kind: 'recurringEndOfTurn', effect: 'triggerLeftmostEcho' },
    sets: ['set1', 'set2', 'set3'], // + set3 2026-11-23 (owner Set 3 rune review board: approved carryover) | was: CUT FROM SET 3 (owner 2026-09-25: not on the owner's Set 3 rune list)
  },
  // ── Batch 3: combat runes (Start of Combat + Avenge) ──
  {
    id: 'rune_rising_graves',
    tribes: ['undead'], // TRIBE GATE (2026-09-10): the text names undeads on the board
    name: 'Rising Graves',
    cost: 1,
    epic: true,
    text: '**Start of Combat:** give two friendly **Undead Rise**.',
    reward: { kind: 'combatFlag', flag: 'runeRisingGraves' },
    sets: ['set1'], // CUT FROM SET 3 (owner 2026-09-24: named in the Set 3 rune cut list)
  },
  {
    id: 'rune_broodpit',
    tribes: ['demon'], // TRIBE GATE (2026-09-10): Imps are Demons (owner 2026-09-10)
    name: 'Broodpit',
    cost: 3,
    epic: true,
    // Avenge (5) since owner 2026-12-03 (R-RUNE-BROODPIT-AVENGE5-01, was 4): two copies made 4 Imps per 4 deaths, an
    // endless loop that could not lose. Owner rebalance 2026-08-03 had it at 4 (was 3).
    text: '**Avenge (5):** summon **2 Imps with Taunt**.',
    previewCards: ['impscrap'], // text names it — the forge hover shows the card
    reward: { kind: 'combatFlag', flag: 'runeBroodpit' },
    sets: ['set1', 'set2'], // CUT FROM SET 3 (owner 2026-09-24: its tribe is not in Set 3)
  },
  {
    id: 'rune_spearline',
    tribes: ['undead'], // TRIBE GATE (owner 2026-09-25, Set 3 rune list): offered only when Undead is in the run, in every set
    sets: ['set1', 'set3'], // + set3 2026-09-14 (rune roster handoff: mechanically compatible carryover)
    name: 'Spearline',
    cost: 5, // owner 2026-10-23 -1 (was 6); owner 2026-09-27, Set 3 rune design pass (was 7)
    epic: true,
    text: '**Avenge (4):** summon a **Spear Warden**. It attacks immediately.',
    previewCards: ['knit'], // text names it — the forge hover shows the card
    reward: { kind: 'combatFlag', flag: 'runeSpearline' },
  },
  {
    id: 'rune_appraisal',
    name: 'Appraisal',
    cost: 2, // balance 9/23 (was 3)
    epic: true,
    text: '**Avenge (3):** improve your Shop spells by **+1/+1**.',
    reward: { kind: 'combatFlag', flag: 'runeAppraisal' },
    sets: ['set1', 'set2', 'set3'], // + set3 2026-11-23 (owner Set 3 rune review board: approved carryover) | was: CUT FROM SET 3 (owner 2026-09-25: not on the owner's Set 3 rune list)
  },
  // ── Batch 4: grant runes (existing cards + a Gilded-grant option) ──
  {
    id: 'rune_assembly',
    tribes: ['mech'], // TRIBE GATE (owner tag pass 2026-09-18): the text names the tribe / its Rubies, Ales, Attachments, Imps, or it grants that tribe's minion
    name: 'Assembly',
    cost: 5, // owner 2026-10-23 -1 (was 6)
    epic: true,
    text: 'Get a **Beatbot** and **2 Attachments**.',
    reward: { kind: 'grant', cards: ['beatboxer'], randomFilter: 'attachment', randomFilterCount: 2 },
    sets: ['set1'], // Fodder/Attachment/Mech/Undead mechanics — absent from set 2
  },
  {
    // The shop's two purchases discount each other, alternating.
    id: 'rune_cadence',
    name: 'Cadence',
    cost: 4, // owner 2026-10-23 -1 (was 5); owner balance 2026-08-11
    epic: true,
    text: 'After you buy a minion, your next **Shop spell** costs **1 less**. After you cast a **Shop spell**, your next **minion** costs **1 less**.',
    reward: { kind: 'runeCadence' },
  },
  {
    id: 'rune_stormcalling',
    tribes: ['dragon'], // TRIBE GATE (owner tag pass 2026-09-18): the text names the tribe / its Rubies, Ales, Attachments, Imps, or it grants that tribe's minion
    name: 'Stormcalling',
    cost: 3, // owner balance 2026-10-07 (was 4)
    epic: true,
    text: 'Get a **Karwind** and a random **Shout** minion.',
    // Ungilded (owner sheet 2026-07-31 — it granted a Gilded copy before).
    reward: { kind: 'grant', cards: ['karwind'], randomFilter: 'shout', randomFilterCount: 1 },
    sets: ['set1', 'set2'], // CUT FROM SET 3 (owner 2026-09-24: its tribe is not in Set 3)
  },
  {
    id: 'rune_frontline_glory',
    sets: ['set1'], // carried into set 3 on 2026-09-14; DROPPED from set 3 again by the owner 2026-09-16
    name: 'Frontline Glory',
    cost: 6, // owner 2026-10-23 -2 (was 8)
    epic: true,
    text: 'Get a **Gilded Yazzus** and **Front to Back**.',
    reward: { kind: 'grant', grantGolden: ['yazzus'], cards: ['fronttoback'] },
  },
  {
    // Owner 2026-08-20: ENABLED in every set (was gated to the disabled set 1) and repriced 4 -> 3. Soulsman
    // is an out-of-set UNDEAD body, granted rather than drawn — same acceptance as Rune of Pillaging.
    id: 'rune_soul_taxes',
    tribes: ['undead'], // TRIBE GATE (owner tag pass 2026-09-18): the text names the tribe / its Rubies, Ales, Attachments, Imps, or it grants that tribe's minion
    name: 'Soul Taxes',
    cost: 3,
    epic: true,
    text: '**Avenge (4):** gain **+1 max Gold**. Get **Soulsman**.',
    reward: { kind: 'multi', rewards: [{ kind: 'combatFlag', flag: 'runeSoulTaxes' }, { kind: 'grant', cards: ['soulsman'] }] },
    sets: ['set1', 'set3'], // OUT OF SET 2 (owner 2026-11-23: "remove soul taxes from set 2's offerings"); + set3 the same day (owner Set 3 rune review board)
  },
  // ── Batch 5: recruit-phase runes ──
  {
    id: 'rune_scales',
    tribes: ['dragon'], // TRIBE GATE (2026-09-10): the text names dragons on the board
    name: 'Scales',
    cost: 2,
    epic: true,
    text: 'Whenever you cast a **Shop spell**, give your **Dragons +4/+5**.', // owner 2026-08-11 (was +2/+2)
    reward: { kind: 'runeScales' },
    sets: ['set1', 'set2'], // CUT FROM SET 3 (owner 2026-09-24: its tribe is not in Set 3)
  },
  {
    id: 'rune_twin_gilding',
    name: 'Twin Gilding',
    cost: 6, // owner 2026-10-23 -1 (was 7)
    epic: true,
    text: 'You only need **2 copies** of cards to **Gild** them.',
    reward: { kind: 'runeTwinGilding' },
  },
  {
    id: 'rune_den_mother',
    tribes: ['beast'], // TRIBE GATE (2026-09-10): the text names beasts on the board
    sets: ['set1'],
    name: 'Den Mother',
    cost: 6, // owner 2026-10-23 -1 (was 7)
    epic: true,
    text: 'Get **Den Mother**. Your Den Mother also **buffs herself** when she buffs other Beasts.',
    reward: { kind: 'multi', rewards: [{ kind: 'grant', cards: ['mamabear'] }, { kind: 'runeDenMother' }] },
  },
  {
    id: 'rune_banking',
    tribes: ['mech'], // TRIBE GATE (2026-09-10): the text names mechs on the board
    name: 'Banking',
    cost: 6, // owner 2026-10-23 -1 (was 7)
    epic: true,
    text: '**End of Turn:** attach **Money Bots** to your left-most and right-most Mechs.',
    previewCards: ['moneybot'], // text names it — the forge hover shows the card
    reward: { kind: 'recurringEndOfTurn', effect: 'weldMoneyBotsEdgeMechs' },
    sets: ['set1'], // Fodder/Attachment/Mech/Undead mechanics — absent from set 2
  },
  // ── Batch 6: combat runes + Second Path ──
  {
    id: 'rune_first_claws',
    tribes: ['beast'], // TRIBE GATE (2026-09-10): the text names beasts on the board
    name: 'First Claws',
    cost: 4, // owner 2026-10-23 -1 (was 5); balance 9/23 (was 7)
    epic: true,
    text: '**Start of Combat:** your left-most and right-most **Beasts** attack immediately.',
    reward: { kind: 'combatFlag', flag: 'runeFirstClaws' },
    sets: ['set1', 'set2'], // CUT FROM SET 3 (owner 2026-09-24: its tribe is not in Set 3)
  },
  {
    id: 'rune_inheritance',
    name: 'Inheritance',
    cost: 3, // owner 2026-10-23 -1 (was 4)
    epic: true,
    text: 'When your **left-most minion dies**, your **right-most minion** gains its stats.',
    reward: { kind: 'combatFlag', flag: 'runeInheritance' },
    sets: ['set1', 'set2', 'set3'], // + set3 2026-11-23 (owner Set 3 rune review board: approved carryover) | was: CUT FROM SET 3 (owner 2026-09-25: not on the owner's Set 3 rune list)
  },
  {
    // Owner sheet 2026-07-31 (was: Discover a Greater-Quest reward minion).
    id: 'rune_second_path',
    name: 'Second Path',
    cost: 3, // owner 2026-10-23 -1 (was 4)
    epic: true,
    text: '**Discover 2 Tier 6** minions and set their stats to **20/20**.',
    reward: { kind: 'runeSecondPath' },
  },
  {
    id: 'rune_twilight',
    name: 'Twilight',
    cost: 3, // owner 2026-10-23 -1 (was 4)
    epic: true,
    text: 'Your **Start-of-Combat** effects trigger an **additional time**.',
    reward: { kind: 'combatFlag', flag: 'runeTwilight' },
  },
  // ── Batch 4b: the two new signature cards ──
  {
    id: 'rune_feast',
    tribes: ['demon'], // TRIBE GATE (owner tag pass 2026-09-18): the text names the tribe / its Rubies, Ales, Attachments, Imps, or it grants that tribe's minion
    sets: ['set1'],
    name: 'Feast',
    cost: 4, // owner 2026-10-23 -1 (was 5)
    epic: true,
    text: 'Get **Feasting Bogrot**.',
    reward: { kind: 'grant', cards: ['feastingbogrot'] },
  },
  {
    id: 'rune_reconfiguration',
    tribes: ['mech'], // TRIBE GATE (owner tag pass 2026-09-18): the text names the tribe / its Rubies, Ales, Attachments, Imps, or it grants that tribe's minion
    sets: ['set1'],
    name: 'Reconfiguration',
    cost: 5, // owner 2026-10-23 -1 (was 6)
    epic: true,
    text: 'Get **Reconfigurator**.',
    reward: { kind: 'grant', cards: ['reconfiguredcombinator'] },
  },
  // ── Batch 1 additions (grants / discovers — no new combat mechanics) ──
  {
    // Owner sheet 2026-07-31 (was: Discover a Tier 6 minion). The tribe resolves against the board at forge
    // time — the same dominant-tribe read Tribe Portal uses.
    id: 'rune_champion',
    name: 'Champion',
    cost: 3,
    epic: true,
    text: '**Discover** a **Tier 4, 5, and 6** minion of your **most common type**.',
    reward: { kind: 'runeChampion' },
  },
  {
    id: 'rune_armory',
    tribes: ['mech'], // TRIBE GATE (owner tag pass 2026-09-18): the text names the tribe / its Rubies, Ales, Attachments, Imps, or it grants that tribe's minion
    name: 'Armory',
    cost: 3,
    epic: true,
    text: 'Get **10 random Attachments**.',
    reward: { kind: 'grant', randomFilter: 'attachment', randomFilterCount: 10 },
    sets: ['set1'], // Fodder/Attachment/Mech/Undead mechanics — absent from set 2
  },
  {
    id: 'rune_gilded_spark',
    name: 'Gilded Spark',
    cost: 1,
    epic: true,
    text: 'Get a **Goldcrafter**. Get another in **2 turns**.',
    reward: { kind: 'grant', cards: ['goldcrafter'], repeatInTurns: 2 },
    sets: ['set1', 'set2'], // CUT FROM SET 3 (owner 2026-09-25: not on the owner's Set 3 rune list)
  },
  // ── Batch 7a additions (owner designs 2026-07-17; Rune of Mastery follows separately in 7b) ──
  {
    id: 'rune_transfusion',
    tribes: ['demon'], // TRIBE GATE (2026-09-10): the text names demons on the board
    name: 'Transfusion',
    cost: 3, // owner 2026-10-23 -1 (was 4)
    epic: true,
    text: 'Whenever a **Demon Consumes** Fodder, your **left-most minion** also gains its stats.',
    // Set 1 only — set 2 has no Fodder. Its set-2 twin consumes a SHOP minion instead (owner ruling 2026-07-29).
    reward: { kind: 'runeTransfusion' },
    sets: ['set1'], // Fodder/Attachment/Mech/Undead mechanics — absent from set 2
  },
  {
    id: 'rune_mirror_march',
    name: 'Mirror March',
    cost: 4, // owner 2026-10-23 -1 (was 5)
    epic: true,
    text: '**Start of Combat:** when you have room, summon a **copy of your left-most minion**.',
    reward: { kind: 'combatFlag', flag: 'runeMirrorMarch' },
    sets: ['set1', 'set2', 'set3'], // + set3 2026-11-23 (owner Set 3 rune review board: approved carryover) | was: CUT FROM SET 3 (owner 2026-09-25: not on the owner's Set 3 rune list)
  },
  {
    id: 'rune_recurrence',
    name: 'Recurrence',
    cost: 2, // balance 9/23 (was 4)
    epic: true,
    text: '**End of Turn:** cast the **first Shop spell** you cast this turn again, **twice**.',
    reward: { kind: 'recurringEndOfTurn', effect: 'recastFirstSpell' },
    sets: ['set1', 'set2', 'set3'], // + set3 2026-11-23 (owner Set 3 rune review board: approved carryover) | was: CUT FROM SET 3 (owner 2026-09-27, Set 3 rune design pass: tranche 0 cut list; keeps its other sets, never archived)
  },
  {
    id: 'rune_replication',
    tribes: ['mech'], // TRIBE GATE (2026-09-10): the text names mechs on the board
    name: 'Replication',
    cost: 1,
    epic: true,
    text: 'The first **Attachment** you play each turn also attaches a **copy** to your left-most Mech.',
    reward: { kind: 'runeReplication' },
    sets: ['set1'], // Fodder/Attachment/Mech/Undead mechanics — absent from set 2
  },
  {
    id: 'rune_conductor',
    name: 'Conductor',
    cost: 3, // owner 2026-10-23 -1 (was 4)
    epic: true,
    text: 'Your **End of Turn** effects trigger **2 more times**.',
    reward: { kind: 'runeConductor' },
  },
  {
    id: 'rune_undertow',
    name: 'Undertow',
    cost: 3, // owner 2026-10-23 -1 (was 4)
    epic: true,
    text: 'The first **4** minions summoned in combat gain **Ward**.',
    reward: { kind: 'combatFlag', flag: 'runeUndertow', amount: 4 },
    sets: ['set1', 'set2', 'set3'], // + set3 2026-11-23 (owner Set 3 rune review board: approved carryover) | was: CUT FROM SET 3 (owner 2026-09-25: not on the owner's Set 3 rune list)
  },
  {
    id: 'rune_mastery',
    sets: ['set1'], // CUT FROM SET 3 (owner 2026-09-25: not on the owner's Set 3 rune list)
    name: 'Mastery',
    cost: 6, // owner 2026-10-23 -1 (was 7)
    epic: true,
    text: 'Whenever one of your effects **Improves**, it improves an **additional time**.',
    reward: { kind: 'runeMastery' },
  },
  {
    id: 'rune_endless_appetite',
    tribes: ['demon'], // TRIBE GATE (2026-09-10): the text names demons on the board
    name: 'Endless Appetite',
    cost: 6, // owner 2026-10-23 -2 (was 8)
    epic: true,
    text: 'The first time you **Consume** Fodder each turn, all your other **Demons Consume** a copy of it.',
    reward: { kind: 'runeEndlessAppetite' },
    sets: ['set1'], // Fodder/Attachment/Mech/Undead mechanics — absent from set 2
  },
  // ── Set 2 rune batch (owner roster 2026-07-29) — "get a named minion" runes. Each names a card that now
  // exists, so they are pure grants; the rest of the roster needs new reward kinds and is not shipped yet.
  {
    // Owner add 2026-08-02: sell-to-invest. The bonus stats are everything above the printed base, so a
    // heavily-buffed body cashes out into the tavern rather than being lost.
    id: 'rune_liquidation',
    name: 'Liquidation',
    cost: 3, // owner 2026-10-23 -1 (was 4)
    epic: true,
    text: 'When you **Sell** a minion, give its **stats** to the **right-most Shop** minion.', // owner 2026-08-11 (was bonus stats)
    reward: { kind: 'runeLiquidation' },
    sets: ['set1', 'set2'], // CUT FROM SET 3 (owner 2026-09-25: not on the owner's Set 3 rune list)
  },
  {
    // Owner add 2026-08-02. Balance 9/23: every 15 Gold spent IMPROVES your Rubies +1/+2 and hands over a Ruby
    // (was 10 Gold → a Ruby cast on every minion).
    id: 'rune_gemspam',
    tribes: ['kobold'], // TRIBE GATE (owner 2026-09-18): a Ruby rune is Kobold-related — Rubies come from Kobolds
    name: 'Gemspam',
    cost: 3, // owner 2026-10-23 -1 (was 4); owner balance 2026-08-11
    epic: true,
    text: 'Every **15 Gold** spent, improve your **Rubies +1/+2** and get a **Ruby**.',
    previewCards: ['ruby'], // text names it — the forge hover shows the card
    reward: { kind: 'runeThreshold', meter: 'gold', per: 15, grantRuby: 1, improveRuby: { attack: 1, health: 2 } },
    sets: ['set2', 'set3'], // + set3 2026-11-23 (owner Set 3 rune review board: approved carryover) | was: CUT FROM SET 3 (owner 2026-09-25: not on the owner's Set 3 rune list)
  },
  {
    // Owner add 2026-08-02: a GIFT spell (not a Shop spell — see the token-gift branch in the reducer) that
    // copies a friendly minion EXACTLY: stats, buffs, keywords, gilding, per-instance improvements.
    id: 'rune_copycat',
    name: 'Copycat',
    cost: 3, // owner 2026-10-23 -1 (was 4); balance 9/23 (was 5)
    epic: true,
    text: 'Get a **Copycat**.',
    reward: { kind: 'grant', cards: ['copycat'] },
  },
  {
    id: 'rune_yazzus',
    name: 'Yazzus',
    cost: 3, // owner 2026-10-23 -1 (was 4); owner balance 2026-08-11 (6 → 4)
    epic: true,
    text: 'Get a **Yazzus**.',
    reward: { kind: 'grant', cards: ['yazzus'] },
    sets: ['set2', 'set3'], // Rubies / Ales / set-2 cards // + set3 2026-09-14 (rune roster handoff: mechanically compatible carryover)
  },
  {
    // NEUTRAL (owner 2026-09-25, Set 3 rune list): the Undead gate from the 2026-09-18 tag pass was removed, so
    // any run can be offered it.
    id: 'rune_lazarus',
    name: 'Lazarus',
    cost: 3, // balance 9/23 (was 5)
    epic: true,
    text: 'Get a **Lazarus**.',
    reward: { kind: 'grant', cards: ['lazarus'] },
    sets: ['set2', 'set3'], // Rubies / Ales / set-2 cards // + set3 2026-09-14 (rune roster handoff: mechanically compatible carryover)
  },
  {
    // Distinct from Rune of Mykel (which grants High King Mykel) — this one is the Brill grant. This rune was
    // DUPLICATED for a while (a second identical entry landed further down in the 96-rune batch, #762): the
    // Runeforge could stock it twice and the Compendium's duplicate React keys smeared it across the gallery.
    // `validateRunes` now rejects duplicate ids/names so a repeat cannot land silently.
    id: 'rune_high_king',
    tribes: ['dwarf'], // TRIBE GATE (2026-09-10): grants a Dwarf body (owner 2026-09-10: body grants are gated too)
    name: 'High King',
    cost: 3, // owner 2026-10-23 -1 (was 4)
    epic: true,
    // Owner 2026-11-29 ("make the high king rune give a brill and brills only require 8 gold to trigger"), for every set
    // that offers the rune: it also makes EVERY Brill the run owns pay on 8 Gold spent instead of 10
    // (`goldSpentEvery`, the same rule Deep Bond uses for Mountainbond).
    text: 'Get a **Dwarf King, Brill**. Your **Brills** only need **8 Gold** spent to trigger.',
    previewCards: ['dw_brill'],
    reward: { kind: 'multi', rewards: [{ kind: 'grant', cards: ['dw_brill'] }, { kind: 'combatFlag', flag: 'runeHighKing' }] },
    // Left set 3 on 2026-10-21 (owner: "add dwarf king brill to set 3's dwarf pool, archive the rune from set 3"): Brill
    // is buyable there now. Still a set-2 rune; an old set-3 run holding it resolves it by id through RUNE_INDEX.
    sets: ['set2'], // Rubies / Ales / set-2 cards
  },
  {
    id: 'rune_exgalloper',
    tribes: ['beast'], // TRIBE GATE (owner tag pass 2026-09-18): the text names the tribe / its Rubies, Ales, Attachments, Imps, or it grants that tribe's minion
    name: 'Exgalloper',
    cost: 3,
    epic: true,
    text: 'Get an **Exgalloper**.',
    reward: { kind: 'grant', cards: ['dw_exgalloper'] },
    sets: ['set2'], // Rubies / Ales / set-2 cards
  },
  {
    // Owner add 2026-08-03. Same shape as the other forge-only body grants (Brill, Mykel): the minion is
    // `token: true` so it exists ONLY through this rune.
    id: 'rune_baal',
    tribes: ['dwarf'], // TRIBE GATE (owner tag pass 2026-09-18): the text names the tribe / its Rubies, Ales, Attachments, Imps, or it grants that tribe's minion
    name: 'Baal',
    cost: 5, // owner 2026-10-23 -1 (was 6)
    epic: true,
    text: 'Get a **Baal**.',
    previewCards: ['dw_baal'], // text names it — the forge hover shows the card
    reward: { kind: 'grant', cards: ['dw_baal'] },
    sets: ['set2', 'set3'], // + set3 2026-11-23 (owner Set 3 rune review board: approved carryover) | was: CUT FROM SET 3 (owner 2026-09-24: named in the Set 3 rune cut list)
  },
  {
    id: 'rune_brisbane',
    tribes: ['dwarf'], // TRIBE GATE (owner tag pass 2026-09-18): the text names the tribe / its Rubies, Ales, Attachments, Imps, or it grants that tribe's minion
    name: 'Mykel',
    cost: 2, // balance 9/23 (was 4)
    epic: true,
    text: 'Get a **High King Mykel**.',
    reward: { kind: 'grant', cards: ['dw_brisbane'] },
    sets: ['set2', 'set3'], // + set3 2026-11-23 (owner Set 3 rune review board: approved carryover) | was: CUT FROM SET 3 (owner 2026-09-24: named in the Set 3 rune cut list)
  },
  {
    // 3 RANDOM Ales (owner 2026-07-29), not a fixed trio — the variety is the point.
    id: 'rune_double_fisting',
    tribes: ['dwarf'], // TRIBE GATE (owner tag pass 2026-09-18): the text names the tribe / its Rubies, Ales, Attachments, Imps, or it grants that tribe's minion
    name: 'Double Fisting',
    cost: 5, // owner 2026-10-23 -1 (was 6)
    epic: true,
    // Owner sheet 2026-07-31: the Ales RECUR — 2 random Ales every turn (owner balance 2026-08-11, was 3).
    text: 'Get an **Edward Keg-hands**, and **2 random Dwarven Ales** every turn.',
    reward: { kind: 'multi', rewards: [{ kind: 'grant', cards: ['dw_edward'] }, { kind: 'recurringEndOfTurn', effect: 'grantAles' }] },
    sets: ['set2', 'set3'], // Rubies / Ales / set-2 cards // + set3 2026-09-14 (rune roster handoff: mechanically compatible carryover)
  },
  {
    // Shares Bottomless Cellar's primitive — the run-wide Ale multiplier, additive with Edward Keg-hands.
    id: 'rune_bottomless_cask',
    tribes: ['dwarf'], // TRIBE GATE (owner tag pass 2026-09-18): the text names the tribe / its Rubies, Ales, Attachments, Imps, or it grants that tribe's minion
    name: 'Bottomless Cask',
    cost: 4, // owner 2026-10-23 -1 (was 5)
    epic: true,
    text: '**Dwarven Ales** you cast from hand trigger an **additional time**.',
    sets: ['set2', 'set3'], // + set3 2026-11-23 (owner Set 3 rune review board: approved carryover) | was: CUT FROM SET 3 (owner 2026-09-25: not on the owner's Set 3 rune list)
    reward: { kind: 'aleExtraCasts', amount: 1 },
  },
  {
    // The run-wide twin of the Motherlode quest — same primitive, no tribe filter (any friendly minion).
    id: 'rune_motherlode',
    tribes: ['kobold'], // TRIBE GATE (owner 2026-09-18): a Ruby rune is Kobold-related — Rubies come from Kobolds
    name: 'Motherlode',
    cost: 3, // owner 2026-10-23 -1 (was 4); balance 9/23 (was 5)
    epic: true,
    text: 'Whenever you get a **Ruby**, play a copy on **2 random friendly minions**.',
    previewCards: ['ruby'], // text names it — the forge hover shows the card
    reward: { kind: 'motherlode', count: 2 },
    sets: ['set2', 'set3'], // Rubies // + set3 2026-09-14 (rune roster handoff: mechanically compatible carryover)
  },
  {
    id: 'rune_adventuring',
    name: 'Adventuring',
    cost: 4, // owner 2026-10-23 -1 (was 5); balance 9/23 (was 6)
    epic: true,
    text: 'Your **Rally** effects trigger **twice**.',
    reward: { kind: 'rallyRepeat', scope: 'always' },
  },
  {
    id: 'rune_choir',
    name: 'Choir',
    cost: 3, // owner 2026-10-23 -1 (was 4)
    epic: true,
    text: 'Your **Shouts** trigger an **additional time**. Get a **Shout** minion.',
    reward: { kind: 'multi', rewards: [{ kind: 'shoutRepeat', scope: 'always' }, { kind: 'grant', randomFilter: 'shout' }] },
  },
  {
    id: 'rune_long_shift',
    name: 'Long Shift',
    cost: 3, // owner 2026-09-27, Set 3 rune design pass (was 2)
    epic: true,
    // Owner rework 2026-08-11: from a buy-meter to a double Discover. Reworded 2026-08-17 — the pair now fires
    // IMMEDIATELY on taking the rune and repeats every Start of Turn, rather than waiting for the next turn.
    // The window opens in the shop as normal (the "no window" ruling is only for END-of-turn discovers, which
    // fire mid-transition).
    text: 'Discover **2 Shop Spells**. Repeat every **Start of Turn**.',
    reward: { kind: 'runeLongShift' },
  },
  {
    id: 'rune_vanguard',
    name: 'Vanguard',
    cost: 1,
    epic: true,
    text: '**Start of Combat:** give your **three left-most** minions **Critical Strike** and **Ward**.',
    reward: { kind: 'combatFlag', flag: 'runeVanguard' },
    sets: ['set1', 'set2', 'set3'], // + set3 2026-11-23 (owner Set 3 rune review board: approved carryover) | was: CUT FROM SET 3 (owner 2026-09-25: not on the owner's Set 3 rune list)
  },
  {
    // The Warded sibling of Pit Without End — its own latch, so holding both pays both.
    id: 'rune_finality',
    tribes: ['demon'], // TRIBE GATE (2026-09-10): Imps are Demons (owner 2026-09-10)
    name: 'Finality',
    cost: 5, // owner 2026-10-23 -1 (was 6)
    epic: true,
    text: 'When your **last minion dies**, summon **3 Imps** with **Ward**.', // owner balance 2026-09-23 (was 7)
    previewCards: ['impscrap'], // text names it — the forge hover shows the card
    reward: { kind: 'combatFlag', flag: 'runeFinality', amount: 3 },
    sets: ['set1', 'set2'], // CUT FROM SET 3 (owner 2026-09-24: its tribe is not in Set 3)
  },
  {
    // The meter excludes Ales — the payout IS an Ale, so counting them would let the rune feed itself.
    id: 'rune_runic_exchange',
    tribes: ['dwarf'], // TRIBE GATE (owner tag pass 2026-09-18): the text names the tribe / its Rubies, Ales, Attachments, Imps, or it grants that tribe's minion
    name: 'Runic Exchange',
    cost: 2,
    epic: true,
    text: 'Every **3 Shop spells** you cast, get a random **Dwarven Ale**. Dwarven Ales do not count.',
    reward: { kind: 'runeThreshold', meter: 'spellCastNonAle', per: 3, grantAle: 1 },
    sets: ['set2'], // CUT FROM SET 3 (owner 2026-09-24: named in the Set 3 rune cut list)
  },
  {
    id: 'rune_cinder_ledger',
    tribes: ['demon'], // TRIBE GATE (2026-09-10): Imps are Demons (owner 2026-09-10)
    name: 'Cinder Ledger',
    cost: 3,
    epic: true,
    text: '**Avenge (3):** improve your **Imp Aura** by **+6/+6**.',
    previewCards: ['impscrap'], // text names it — the forge hover shows the card
    reward: { kind: 'combatFlag', flag: 'runeCinderLedger', amount: 6 },
    sets: ['set1', 'set2'], // CUT FROM SET 3 (owner 2026-09-24: its tribe is not in Set 3)
  },
  {
    id: 'rune_procession',
    name: 'Procession',
    cost: 3,
    epic: true,
    text: '**Avenge (4):** **double** your **right-most** minion’s stats.',
    reward: { kind: 'combatFlag', flag: 'runeProcession' },
  },
  {
    id: 'rune_shared_table',
    tribes: ['dwarf'], // TRIBE GATE (owner tag pass 2026-09-18): the text names the tribe / its Rubies, Ales, Attachments, Imps, or it grants that tribe's minion
    name: 'Shared Table',
    cost: 3,
    epic: true,
    text: 'Your **Dwarven Ale** casts each give **one friendly minion of each type +5/+5**.', // balance 9/23 (was +2/+2)
    reward: { kind: 'runeSharedTable', attack: 5, health: 5 },
    sets: ['set2', 'set3'], // Ales // + set3 2026-09-14 (rune roster handoff: mechanically compatible carryover)
  },
  {
    // The single-body Attack snowball next to The Old Hunt's board-wide aura — and its step GROWS, where the
    // quest's does not.
    id: 'rune_wild_hunt',
    tribes: ['beast'], // TRIBE GATE (2026-09-10): the text names beasts on the board
    name: 'Wild Hunt',
    cost: 3,
    epic: true,
    // Owner rework 2026-08-19: the grant went from board-wide +Health to the ATTACKER's own +Attack, at +2 a
    // swing. `amount` is BOTH the grant and the escalation step (see the wildHunt block in simulate), so one
    // number moves both halves together.
    text: 'When a **Beast** attacks, give it **+2 Attack** and improve this by **2** permanently.',
    reward: { kind: 'combatFlag', flag: 'runeWildHunt', amount: 2 },
    sets: ['set1', 'set2'], // CUT FROM SET 3 (owner 2026-09-24: its tribe is not in Set 3)
  },
  {
    // Owner rework 2026-09-23: the Golems gain REBIRTH — the keyword that returns a body ONCE with its full
    // current stats (exactly what the 2026-07-31 exact-copy Echo graft was hand-building; Rise was rejected
    // then because it resummons the PRINTED body). Granted at Start of Combat to the shards already on the
    // board and at the summon site to every shard that lands mid-fight.
    id: 'rune_living_treasure',
    tribes: ['kobold'], // RE-TAG Neutral -> Kobold (owner 2026-09-27, Set 3 rune design pass): Gemheart Golems are Kobold only
    name: 'Living Treasure',
    cost: 3, // owner 2026-10-23 -1 (was 4)
    epic: true,
    text: 'Your **Gemheart Golems** gain **Rebirth**.',
    previewCards: ['gemheart-shard'], // text names it — the forge hover shows the card
    reward: { kind: 'combatFlag', flag: 'runeLivingTreasure' },
    sets: ['set2', 'set3'], // Gemheart Golems are a set-2 Kobold token // + set3 2026-09-14 (rune roster handoff: mechanically compatible carryover)
  },
  {
    // Same "while you have room" shape as the Brood, with a body that strikes on arrival.
    id: 'rune_living_echoes',
    name: 'Living Echoes',
    cost: 4, // owner 2026-10-23 -1 (was 5)
    epic: true,
    text: 'When you have **space** on your board, summon a **Sunmane** that **attacks immediately**. **3 times** per combat.',
    previewCards: ['b2_sunmane'], // text names it — the forge hover shows the card
    reward: { kind: 'combatFlag', flag: 'runeLivingEchoes', amount: 3 },
    sets: ['set2'], // Sunmane is a set-2 Beast
  },
  {
    // Owner rework 2026-09-23: the Demon's stats are read WHEN THE FIRST SUMMON LANDS (its current stats at that
    // moment), no longer captured at Start of Combat — the text dropped "Start of Combat:", so it also left the
    // Start-of-Combat rune pass (Twilight no longer repeats it). No living Demon at that moment = nothing.
    id: 'rune_food_chain',
    tribes: ['demon'], // TRIBE GATE (2026-09-10): the text names demons on the board
    name: 'Food Chain',
    cost: 4, // owner 2026-10-23 -1 (was 5)
    epic: true,
    text: 'The **first minion you summon** in combat gains the stats of your **left-most Demon**.',
    reward: { kind: 'combatFlag', flag: 'runeFoodChain' },
    sets: ['set1', 'set2'], // CUT FROM SET 3 (owner 2026-09-24: its tribe is not in Set 3)
  },
  {
    id: 'rune_attacking_gems',
    tribes: ['kobold'], // TRIBE GATE (owner 2026-09-18): a Ruby rune is Kobold-related — Rubies come from Kobolds
    name: 'Attacking Gems',
    cost: 3, // owner 2026-10-23 -1 (was 4)
    epic: true,
    text: 'Cast a **Ruby** on all of your minions every friendly **attack** in combat.',
    previewCards: ['ruby'], // text names it — the forge hover shows the card
    reward: { kind: 'combatFlag', flag: 'runeAttackingGems', amount: 1 },
    sets: ['set2', 'set3'], // Rubies // + set3 2026-09-14 (rune roster handoff: mechanically compatible carryover)
  },
  {
    // "Permanently" required a new carry-back channel — every other one is tribe-scoped, so an untyped
    // whole-warband buff had nowhere to land and would have vanished at settle.
    id: 'rune_overflow',
    tribes: ['undead'], // RE-TAG Neutral -> Undead (owner 2026-09-27, Set 3 rune design pass): in Set 3 only Undead print Overflow
    name: 'Overflow',
    cost: 3, // owner 2026-10-23 -1 (was 4); owner balance 2026-08-11
    epic: true,
    text: '**Overflow:** give your minions **+4/+4 permanently**.',
    reward: { kind: 'combatFlag', flag: 'runeOverflow', amount: 4 },
  },
  {
    id: 'rune_counterpoint',
    name: 'Counterpoint',
    cost: 4, // owner 2026-10-23 -1 (was 5); balance 9/23 (was 7)
    epic: true,
    text: 'When a friendly minion **dies**, your **left-most** minion **attacks immediately**.',
    reward: { kind: 'combatFlag', flag: 'runeCounterpoint' },
    sets: ['set1', 'set2'], // CUT FROM SET 3 (owner 2026-09-25: not on the owner's Set 3 rune list)
  },
  {
    // Epic, like every other named-minion grant rune (Yazzus, Lazarus, Exgalloper, Mykel, the High King).
    id: 'rune_chimerus',
    tribes: ['dragon'], // TRIBE GATE (owner tag pass 2026-09-18): the text names the tribe / its Rubies, Ales, Attachments, Imps, or it grants that tribe's minion
    name: 'Chimerus',
    cost: 3,
    epic: true,
    text: 'Get a **Chimerus**.',
    reward: { kind: 'grant', cards: ['chimerus'] },
    sets: ['set1', 'set2'], // CUT FROM SET 3 (owner 2026-09-24: its tribe is not in Set 3)
  },
  // ── the 2026-08-07 owner Epic batch (14 runes) ──
  {
    id: 'rune_enchantment',
    name: 'Enchantment',
    cost: 2, // balance 9/23 (was 5)
    epic: true,
    // Balance 9/23: COMBAT casts only, +6/+8 (was +2/+3 per shop cast and +4/+6 in combat). See simulate.ts.
    text: 'When you cast a **Shop Spell** in combat, give your minions **+6/+8**.',
    reward: { kind: 'runeEnchantment' },
  },
  {
    id: 'rune_crown',
    name: 'Crown',
    cost: 3, // owner 2026-10-23 -1 (was 4)
    epic: true,
    text: 'After you cast **6 Shop spells**, your Shop spells give an extra **+4/+4**.',
    reward: { kind: 'runeCrown', per: 6, attack: 4, health: 4 },
    sets: ['set1', 'set2', 'set3'], // + set3 2026-11-23 (owner Set 3 rune review board: approved carryover) | was: CUT FROM SET 3 (owner 2026-09-25: not on the owner's Set 3 rune list)
  },
  {
    id: 'rune_lapidary',
    tribes: ['kobold'], // TRIBE GATE (owner 2026-09-18): a Ruby rune is Kobold-related — Rubies come from Kobolds
    name: 'Lapidary',
    cost: 3, // balance 9/23 (was 5)
    epic: true,
    text: '**End of Turn:** cast a **Ruby** on a random minion for every card you played this turn.', // owner 2026-08-11
    previewCards: ['ruby'],
    reward: { kind: 'runeLapidary' },
    sets: ['set2'], // CUT FROM SET 3 (owner 2026-09-24: named in the Set 3 rune cut list)
  },
  {
    id: 'rune_gem_golem',
    tribes: ['kobold'], // TRIBE GATE (2026-09-10): the text names kobolds on the board
    name: 'Gem Golem',
    cost: 5, // owner balance 2026-11-06 (was 3)
    epic: true,
    // Owner rework 2026-09-23: names the token — a real GEMHEART GOLEM (its printed 1/1) carrying the dead
    // Kobold's Rubies on top, and it lands whether or not the Kobold held any (the text no longer gates on it).
    text: 'When a friendly **Kobold** dies, summon a **Gemheart Golem** with its **Rubies**.',
    previewCards: ['gemheart-shard', 'ruby'], // text names both — the forge hover shows them
    reward: { kind: 'combatFlag', flag: 'runeGemGolem' },
    sets: ['set2', 'set3'], // Rubies // + set3 2026-09-14 (rune roster handoff: mechanically compatible carryover)
  },
  {
    // Owner add 2026-08-19. The Demon board's Shop-economy payoff: a wide Demon curve turns every play into
    // another look at the row. Rides the same play chokepoint as the Chipper Sticker (`fireSummonBuffs`).
    id: 'rune_refreshments',
    tribes: ['demon'], // TRIBE GATE (2026-09-10): the text names demons on the board
    name: 'Refreshments',
    cost: 1,
    epic: true,
    text: 'When you play a **Demon**, gain a **free refresh**.',
    reward: { kind: 'runeRefreshments' },
    sets: ['set1', 'set2'], // CUT FROM SET 3 (owner 2026-09-24: its tribe is not in Set 3)
  },
  {
    // Owner add 2026-08-19. A refresh-paced Health faucet on the slot the Shop's eaters and copiers already
    // fight over (Hellrider, Bob Blart, Market Tormentor), so it compounds with them rather than sitting apart.
    id: 'rune_embers',
    name: 'Embers',
    cost: 3, // owner 2026-10-23 -1 (was 4)
    epic: true,
    text: 'When you **refresh**, **double** the Health of the **right-most** minion in the Shop.',
    reward: { kind: 'runeEmbers' },
    sets: ['set1', 'set2'], // CUT FROM SET 3 (owner 2026-09-25: not on the owner's Set 3 rune list)
  },
  {
    // Owner rework 2026-08-19: was a BASIC 6-Gold rune for 3 Gold / +3 max. Promoted to Epic at 0 Gold for
    // 4 / +4 — a free Epic that pays for itself the turn you take it. Promoting a rune is an ARRAY move
    // (`RUNES` -> `EPIC_RUNES`), not a flag flip: `runeforgePool` reads membership, and `epic` is the kicker.
    id: 'rune_tip_jar',
    name: 'Tip Jar',
    cost: 0,
    epic: true,
    text: 'Gain **4 Gold** and increase your **maximum Gold** by **4**.',
    reward: { kind: 'multi', rewards: [{ kind: 'gainGold', amount: 4, immediate: true }, { kind: 'gainMaxGold', amount: 4 }] },
  },
  {
    // Owner add 2026-08-19. The Menagerie payoff as a rune: a full house of every active type, cashed once at
    // Start of Combat. Three bodies picked WITHOUT replacement, each doubled at its CURRENT stats — so it pays
    // more the later the board is built, and rewards holding a wide board rather than a single-tribe stack.
    id: 'rune_stoked_menagerie',
    name: 'Stoked Menagerie',
    cost: 3, // owner 2026-10-23 -1 (was 4); balance 9/23 (was 5)
    epic: true,
    text: '**Start of Combat:** if you control all **5 minion types**, **double** the stats of **3 random minions**.',
    reward: { kind: 'combatFlag', flag: 'runeStokedMenagerie' },
  },
  {
    id: 'rune_dragonscale',
    tribes: ['dragon'], // TRIBE GATE (2026-09-10): the text names dragons on the board
    name: 'Dragonscale',
    cost: 3, // owner 2026-10-23 -1 (was 4)
    epic: true,
    text: 'Whenever a friendly **Dragon** attacks, give it **Ward**. **3 times** per combat.',
    reward: { kind: 'combatFlag', flag: 'runeDragonscale', amount: 3 },
    sets: ['set1', 'set2', 'set3'], // + set3 2026-11-23 (owner Set 3 rune review board: approved carryover) | was: CUT FROM SET 3 (owner 2026-09-24: its tribe is not in Set 3)
  },
  {
    id: 'rune_tempered_time',
    name: 'Tempered Time',
    cost: 3, // owner 2026-10-23 -1 (was 4)
    epic: true,
    text: '**Start of Combat:** give each of your minions **Health** equal to **half its Attack**.',
    reward: { kind: 'combatFlag', flag: 'runeTemperedTime' },
    sets: ['set1', 'set2', 'set3'], // + set3 2026-11-23 (owner Set 3 rune review board: approved carryover) | was: CUT FROM SET 3 (owner 2026-09-25: not on the owner's Set 3 rune list)
  },
  {
    id: 'rune_savagery',
    tribes: ['beast'], // TRIBE GATE (2026-09-10): the text names beasts on the board
    name: 'Savagery',
    cost: 4, // owner 2026-10-23 -1 (was 5)
    epic: true,
    text: 'After you summon a **Beast** in combat, **double its Attack**.',
    reward: { kind: 'combatFlag', flag: 'runeSavagery' },
    sets: ['set1', 'set2'], // CUT FROM SET 3 (owner 2026-09-24: its tribe is not in Set 3)
  },
  {
    id: 'rune_crucible',
    name: 'Crucible',
    cost: 3, // owner 2026-10-23 -1 (was 4)
    epic: true,
    // Owner 2026-12-03 (R-RUNE-CRUCIBLE-EXACT-01): "Make this rune say summon exact copies instead of resummon them."
    text: '**Start of Combat:** destroy your **3 left-most** minions. After your last minion dies, summon **exact copies** of them.',
    reward: { kind: 'combatFlag', flag: 'runeCrucible', amount: 3 },
  },
  {
    id: 'rune_herald',
    name: 'Herald',
    cost: 4, // owner 2026-10-23 -1 (was 5)
    epic: true,
    text: '**Start of Combat:** trigger all your **Echoes**.',
    reward: { kind: 'combatFlag', flag: 'runeHerald' },
  },
  {
    id: 'rune_deep',
    name: 'Deep',
    cost: 4, // owner 2026-10-23 -1 (was 5); owner balance 2026-10-07 (was 6)
    epic: true,
    // Owner 2026-09-23: "Get … Repeat at Start of Turn" — the first minion lands on purchase (`payDeep` at the
    // reward site). Owner 2026-10-07: the repeat is now every 2 turns (`every`), counted from the purchase; the
    // forge badge shows the x/2 countdown.
    text: 'Get a random **Tier 7** minion. Repeat every **2 turns**.',
    reward: { kind: 'runeDeep', tier: 7, every: 2 },
  },
  {
    id: 'rune_guiding_candle',
    name: 'Guiding Candle',
    cost: 4, // planner balance 2026-12-01 (was 3; owner 2026-10-23 -1, was 4)
    epic: true,
    text: 'Your first **2 Shop refreshes** each turn contain only **Tier 6** minions.',
    reward: { kind: 'runeGuidingCandle', count: 2, tier: 6 },
  },
  {
    id: 'rune_muster',
    name: 'Muster',
    cost: 3,
    epic: true,
    text: 'Get a **free Shop refresh** filled with **plain copies** of your minions.',
    reward: { kind: 'runeMuster' },
  },
  {
    id: 'rune_foundry',
    tribes: ['dragon'], // TRIBE GATE (2026-09-10): the text names dragons on the board
    name: 'Foundry',
    cost: 3, // owner balance 2026-10-07 (was 4)
    epic: true,
    text: 'After you **Sell** **5 minions**, get a random **Dragon**.',
    reward: { kind: 'runeFoundry', per: 5 },
    sets: ['set1', 'set2'], // CUT FROM SET 3 (owner 2026-09-24: its tribe is not in Set 3)
  },
  {
    id: 'rune_corrupted_tome',
    name: 'Corrupted Tome',
    cost: 1, // balance 9/23 (was 4)
    epic: true,
    text: 'Whenever you get a **Triple Reward**, get **two** Triple Rewards instead.',
    previewCards: ['discoverspell'], // text names it — the forge hover shows the card
    reward: { kind: 'runeCorruptedTome' },
  },
  {
    id: 'rune_conduit',
    tribes: ['kobold'], // TRIBE GATE (owner 2026-09-18): a Ruby rune is Kobold-related — Rubies come from Kobolds
    name: 'Conduit',
    cost: 3, // owner 2026-10-23 -1 (was 4); balance 9/23 (was 5)
    epic: true,
    text: 'Your **Rubies** all bounce an additional time.',
    previewCards: ['ruby'], // text names it — the forge hover shows the card
    reward: { kind: 'runeConduit' },
    sets: ['set2', 'set3'], // + set3 2026-11-23 (owner Set 3 rune review board: approved carryover) | was: CUT FROM SET 3 (owner 2026-09-25: not on the owner's Set 3 rune list)
  },
  {
    id: 'rune_bucky',
    tribes: ['dwarf'], // TRIBE GATE (owner tag pass 2026-09-18): the text names the tribe / its Rubies, Ales, Attachments, Imps, or it grants that tribe's minion
    name: 'Bucky',
    cost: 2, // owner balance 2026-11-06 (was 3); owner 2026-10-23 -1 (was 4); balance 9/23 (was 7)
    epic: true,
    text: 'Get a **Bucky**.',
    previewCards: ['dw_bucky'], // text names it — the forge hover shows the card
    reward: { kind: 'grant', cards: ['dw_bucky'] },
    sets: ['set2', 'set3'], // Dwarven Ales // + set3 2026-09-14 (rune roster handoff: mechanically compatible carryover)
  },
  // ── batch 4, tranche 2 (2026-08-07): the three grant runes for the new T6 bodies ──
  {
    id: 'rune_ancient_den',
    tribes: ['beast'], // TRIBE GATE (owner tag pass 2026-09-18): the text names the tribe / its Rubies, Ales, Attachments, Imps, or it grants that tribe's minion
    name: 'Ancient Den',
    cost: 3, // owner 2026-10-23 -1 (was 4); balance 9/23 (was 6)
    text: 'Get a **Moss Colossus**.',
    previewCards: ['mossmemory_colossus'],
    epic: true,
    reward: { kind: 'grant', cards: ['mossmemory_colossus'] },
    sets: ['set1', 'set2'], // CUT FROM SET 3 (owner 2026-09-24: its tribe is not in Set 3)
  },

  // ── batch 4, tranche 4 (2026-08-07): the five hard Epics ──
  {
    // Balance 9/23: an End-of-Turn LUMP (R-REPEAT-01) — one +6/+6 per Shout triggered this turn, to every Dragon
    // (was: Dragons with a Shout gain "Echo: trigger this minion's Shout"; the combat flag is retired from
    // content but its engine branch stays for replays). The badge prints the live count and lump.
    id: 'rune_ancestral_roar',
    tribes: ['dragon'], // TRIBE GATE (2026-09-10): the text names dragons on the board
    name: 'Ancestral Roar',
    cost: 4, // owner 2026-10-23 -1 (was 5)
    text: '**End of Turn:** give your **Dragons +6/+6** for every **Shout** you triggered this turn.',
    epic: true,
    reward: { kind: 'recurringEndOfTurn', effect: 'runeAncestralRoar' },
    sets: ['set1', 'set2'], // CUT FROM SET 3 (owner 2026-09-24: its tribe is not in Set 3)
  },
  {
    id: 'rune_shared_scripture',
    name: 'Shared Scripture',
    cost: 5, // owner 2026-10-23 -1 (was 6)
    text: 'The first **Shop spell** cast by your warband in combat triggers your left-most **Shout** and **Rally**.',
    epic: true,
    reward: { kind: 'combatFlag', flag: 'runeSharedScripture' },
    sets: ['set1', 'set2'], // CUT FROM SET 3 (owner 2026-09-25: not on the owner's Set 3 rune list)
  },
  {
    id: 'rune_banquet_hall',
    name: 'Banquet Hall',
    cost: 4, // owner 2026-10-23 -1 (was 5)
    // Owner rework 2026-09-23: the turn's FIRST buy (any minion, Shop-buffed or not) hands its CURRENT stats,
    // in full, to 2 random OTHER friendly minions on the board (was: the first Shop-buffed buy dispersing its
    // bonus among one minion of each type). Once per turn, as before.
    text: 'The first minion you **buy** each turn gives its stats to **2 random** friendly minions.',
    epic: true,
    reward: { kind: 'runeBanquetHall' },
    sets: ['set1', 'set2', 'set3'], // + set3 2026-11-23 (owner Set 3 rune review board: approved carryover) | was: CUT FROM SET 3 (owner 2026-09-25: not on the owner's Set 3 rune list)
  },
  {
    id: 'rune_crucible_choir',
    name: 'Crucible Choir',
    cost: 4, // owner 2026-10-23 -1 (was 5); balance 9/23 (was 6)
    text: '**End of Turn:** trigger your left-most **Shout**, then your left-most **Echo**.',
    epic: true,
    reward: { kind: 'runeCrucibleChoir' },
    sets: ['set1', 'set2'], // CUT FROM SET 3 (owner 2026-09-25: not on the owner's Set 3 rune list)
  },

  {
    id: 'rune_shared_reflection',
    tribes: ['dragon'], // TRIBE GATE (2026-09-10): the text names dragons on the board
    name: 'Shared Reflection',
    cost: 3, // balance 9/23 (was 5)
    // Owner 2026-08-11: now also HANDS OVER a Mirrorwing, on top of the cast-on-adjacent-Dragons effect.
    text: 'Get a **Mirrorwing**. The first **Shop spell** cast on each **Mirrorwing** every turn also casts on adjacent **Dragons**.',
    previewCards: ['d2_mirrorwing'],
    epic: true,
    reward: { kind: 'multi', rewards: [{ kind: 'grant', cards: ['d2_mirrorwing'] }, { kind: 'runeSharedReflection' }] },
    sets: ['set2'],
  },
  // ── Aug-11 minion-grant runes (Epic) ──
  {
    id: 'rune_dawnclaw',
    tribes: ['beast'], // TRIBE GATE (owner tag pass 2026-09-18): the text names the tribe / its Rubies, Ales, Attachments, Imps, or it grants that tribe's minion
    name: 'Dawnclaw',
    cost: 4, // owner 2026-10-23 -1 (was 5)
    epic: true,
    text: 'Get a **Dawnclaw**. Your **Dawnclaws** also trigger their Echo at **Start of Combat**.',
    previewCards: ['b2_dawnclaw'],
    reward: { kind: 'multi', rewards: [{ kind: 'grant', cards: ['b2_dawnclaw'] }, { kind: 'combatFlag', flag: 'runeDawnclaw' }] },
    sets: ['set2'],
  },
  {
    id: 'rune_sylus',
    name: 'Sylus',
    cost: 4, // owner 2026-10-23 -1 (was 5)
    epic: true,
    text: "Get a **Sylus**. Your **Sylus** gain **Start of Combat:** double this minion's **Health**.",
    previewCards: ['sylus'],
    reward: { kind: 'multi', rewards: [{ kind: 'grant', cards: ['sylus'] }, { kind: 'combatFlag', flag: 'runeSylus' }] },
    sets: ['set1', 'set2', 'set3'], // + set3 2026-11-23 (owner Set 3 rune review board: approved carryover) | was: CUT FROM SET 3 (owner 2026-09-27, Set 3 rune design pass: tranche 0 cut list; keeps its other sets, never archived)
  },
  {
    id: 'rune_kobold_bebes',
    tribes: ['kobold'], // TRIBE GATE (owner tag pass 2026-09-18): the text names the tribe / its Rubies, Ales, Attachments, Imps, or it grants that tribe's minion
    name: 'Kobold Bebes',
    cost: 3, // owner 2026-10-23 -1 (was 4); balance 9/23 (was 6)
    epic: true,
    text: 'Get a **Kobebes** with **Taunt** and **Rise**.',
    previewCards: ['k_kobabyboldies'],
    reward: { kind: 'grant', cards: ['k_kobabyboldies'], grantKeywords: ['T', 'R'] },
    sets: ['set2'], // CUT FROM SET 3 (owner 2026-09-25: not on the owner's Set 3 rune list)
  },
  {
    id: 'rune_herzog', // id kept (saved runs store ids); renamed Rune of Herzog → Rune of the Vaultkeeper 2026-08-12
    tribes: ['dragon'], // TRIBE GATE (2026-09-10): the Vaultkeeper feeds your Dragons
    name: 'Vaultkeeper',
    cost: 4, // owner 2026-10-23 -1 (was 5)
    epic: true,
    // Owner balance batch 2026-10-10: Vaultkeeper's effect was replaced ("When this gains Attack, give adjacent Dragons
    // +3/+4"); owning this rune widens "adjacent Dragons" to ALL your other Dragons, in both phases (the shop reads
    // `runeVaultkeeper`, combat its `QuestCombatMods` twin). Same reward kinds, so a saved run that owns it keeps working.
    // Owner 2026-10-13: Vaultkeeper is a self-scaler again ("When you play a Dragon, gain +3/+3..."), so the rune is
    // back to its pre-10-10 effect and text: each gain is ALSO given to an adjacent Dragon (`tribePlayedGainSelfImproving`).
    text: 'Get a **Vaultkeeper**. Your **Vaultkeepers** also give their stats to an adjacent **Dragon**.',
    previewCards: ['d2_herzog'],
    reward: { kind: 'multi', rewards: [{ kind: 'grant', cards: ['d2_herzog'] }, { kind: 'runeVaultkeeper' }] },
    sets: ['set2'],
  },
  // ── Aug-11 economy runes (Epic) ──
  {
    id: 'rune_bargain_bin',
    name: 'Bargain Bin',
    cost: 5, // owner 2026-10-23 -1 (was 6); balance 9/23 (was 7)
    epic: true,
    // Owner 2026-09-25: "the refresh should only include SHOUT minions." The binned row draws only Shout minions
    // from the run's pool at your Tavern tier or below.
    text: 'Your first **Refresh** each turn fills the Shop with **Shout** minions that cost **1 Gold**. They **Sell** for **0 Gold**.',
    reward: { kind: 'runeBargainBin' },
  },
  {
    id: 'rune_sellers_market',
    tribes: ['dwarf'], // TRIBE GATE (owner 2026-09-25, Set 3 rune list): offered only when Dwarf is in the run, in every set
    name: "Seller's Market",
    cost: 3,
    epic: true,
    text: 'Whenever you **Sell** a minion, give your minions **+6/+8**.', // balance 9/23 (was +4/+3)
    reward: { kind: 'runeSellersMarket' },
  },
  {
    // Owner add 2026-08-12. Grants the rune-only Voidmother (T6 Beast 6/1, Echo: summon a Void Panther).
    id: 'rune_voidmother',
    tribes: ['beast'], // TRIBE GATE (owner tag pass 2026-09-18): the text names the tribe / its Rubies, Ales, Attachments, Imps, or it grants that tribe's minion
    name: 'Voidmother',
    cost: 3, // owner 2026-10-23 -1 (was 4)
    epic: true,
    text: 'Get a **Voidmother**.',
    previewCards: ['b2_voidmother'],
    reward: { kind: 'grant', cards: ['b2_voidmother'] },
    sets: ['set2'],
  },
  {
    // Owner add 2026-08-12. Combat flag (`runeJungle`): a Beast summoned in combat doubles its Health — the
    // Health sibling of Rune of Savagery. Read in `simulate` at the summon chokepoint.
    id: 'rune_jungle',
    tribes: ['beast'], // TRIBE GATE (2026-09-10): the text names beasts on the board
    name: 'Jungle',
    cost: 3, // planner balance 2026-12-01 (was 2); balance 9/23 (was 6)
    epic: true,
    text: 'Your **Beasts** gain **double their Health** when summoned in combat.',
    reward: { kind: 'combatFlag', flag: 'runeJungle' },
    sets: ['set2'],
  },
  {
    // Owner add 2026-08-12; rework 2026-09-23; R-AURA-03 2026-09-28: a friendly Beast dying gives all your Beasts
    // +N/+N — in combat for the fight (living Beasts + later summons, nothing carried back; `simulate`), in the Shop
    // a permanent warband buff (`fireOnFriendDeath`). Every 2 friendly COMBAT deaths Avenge(2) raises N permanently
    // (`RunState.beastialSwarmLevel`, N starts 2).
    id: 'rune_beastial_swarm',
    tribes: ['beast'], // TRIBE GATE (2026-09-10): the text names beasts on the board
    name: 'Beastial Swarm',
    cost: 4, // owner 2026-10-23 -1 (was 5)
    epic: true,
    text: 'When a friendly **Beast** dies, give all Friendly and summoned Beasts **+2/+2**. **Avenge (2):** Improve this.',
    reward: { kind: 'combatFlag', flag: 'runeBeastialSwarm' },
    sets: ['set2'],
  },
  {
    // Owner add 2026-08-12. Grants a Beardsley + the `runeZoo` combat flag: each Beardsley's summon buff scales
    // with the running combat-summon count (1st summon 1×, 2nd 2×, …). Stacks across Beardsleys and golden.
    id: 'rune_zoo',
    tribes: ['beast'], // TRIBE GATE (owner tag pass 2026-09-18): the text names the tribe / its Rubies, Ales, Attachments, Imps, or it grants that tribe's minion
    name: 'Zoo',
    cost: 5, // owner 2026-10-23 -1 (was 6)
    epic: true,
    text: 'Get a **Beardsley**. Your **Beardsleys** trigger **1 more time** for every summon in combat.',
    previewCards: ['b2_beardsley'],
    reward: { kind: 'multi', rewards: [{ kind: 'grant', cards: ['b2_beardsley'] }, { kind: 'combatFlag', flag: 'runeZoo' }] },
    sets: ['set2'], // not in Cascades (no Beardsley there): `SETS.set5.runes.exclude`
  },

  // ── 2026-08-19 owner rune batch: EPIC ─────────────────────────────────────────────────────────────────
  // The Epic tribe faucets are the Basic ones at DOUBLE rate (owner correction 2026-08-19 — the two lists
  // reading identically was a typo). Same cost, twice the bodies.
  {
    id: 'rune_epic_dwarf',
    tribes: ['dwarf'], // TRIBE GATE (2026-09-10): the text names dwarfs on the board
    name: 'Epic Dwarves',
    cost: 3,
    epic: true,
    text: 'Get **2 Dwarves**. Repeat every **Start of Turn**.',
    reward: { kind: 'runeTribeDrip', tribe: 'dwarf', count: 2 },
    sets: ['set2', 'set3'], // + set3 2026-09-14 (rune roster handoff: mechanically compatible carryover)
  },
  {
    id: 'rune_epic_dragon',
    tribes: ['dragon'], // TRIBE GATE (2026-09-10): the text names dragons on the board
    name: 'Epic Dragons',
    cost: 3,
    epic: true,
    text: 'Get **2 Dragons**. Repeat every **Start of Turn**.',
    reward: { kind: 'runeTribeDrip', tribe: 'dragon', count: 2 },
    sets: ['set2', 'set3'], // + set3 2026-11-23 (owner Set 3 rune review board: approved carryover)
  },
  {
    id: 'rune_epic_beast',
    tribes: ['beast'], // TRIBE GATE (2026-09-10): the text names beasts on the board
    name: 'Epic Beasts',
    cost: 3,
    epic: true,
    text: 'Get **2 Beasts**. Repeat every **Start of Turn**.',
    reward: { kind: 'runeTribeDrip', tribe: 'beast', count: 2 },
    sets: ['set2'],
  },
  {
    id: 'rune_epic_demon',
    tribes: ['demon'], // TRIBE GATE (2026-09-10): the text names demons on the board
    name: 'Epic Demons',
    cost: 3,
    epic: true,
    text: 'Get **2 Demons**. Repeat every **Start of Turn**.',
    reward: { kind: 'runeTribeDrip', tribe: 'demon', count: 2 },
    sets: ['set2'],
  },
  {
    id: 'rune_epic_kobold',
    tribes: ['kobold'], // TRIBE GATE (2026-09-10): the text names kobolds on the board
    name: 'Epic Kobolds',
    cost: 3,
    epic: true,
    text: 'Get **2 Kobolds**. Repeat every **Start of Turn**.',
    reward: { kind: 'runeTribeDrip', tribe: 'kobold', count: 2 },
    sets: ['set2', 'set3'], // + set3 2026-09-14 (rune roster handoff: mechanically compatible carryover)
  },
  {
    id: 'rune_dragon_breath',
    name: 'Dragon Breath',
    cost: 3, // owner 2026-10-23 -1 (was 4)
    epic: true,
    text: 'Get a **Dragonflame**. Repeat every **Start of Turn**. They cast **twice** from hand.',
    previewCards: ['sp_dragonflame'],
    reward: { kind: 'multi', rewards: [{ kind: 'recurringGrant', cards: ['sp_dragonflame'] }, { kind: 'runeSpellDouble', spellId: 'sp_dragonflame' }] },
    sets: ['set2'],
  },
  {
    // Rides the `friendlyDemonDealtDamage` emit, so it counts exactly what the Demon-damage minions count: a
    // LANDED hit (a Ward-absorbed one never reaches the emit), in a fight and in the Shop. Combat gains carry back only
    // for a body that is Engraved, the standing rule; Shop gains are permanent (R-DEMON-DMG-SHOP-01).
    id: 'rune_ruins',
    tribes: ['demon'], // TRIBE GATE (2026-09-10): the text names demons on the board
    name: 'Ruins',
    cost: 5, // owner 2026-10-23 -1 (was 6)
    epic: true,
    text: 'When a friendly **Demon** deals damage, give your minions **+2/+2**.',
    reward: { kind: 'combatFlag', flag: 'runeRuins' },
    sets: ['set2'], // Demons + the Demon-damage trigger
  },

  // ── 2026-08-19 owner rune batch (third wave) ──────────────────────────────────────────────────────────
  {
    // BACK to Epic 2026-08-19 (owner) — the def moves between arrays, since `runeforgePool` reads membership.
    // Reworked with it: the clause is no longer a second EAT but the meal SHARED SIDEWAYS to the neighbours.
    id: 'rune_blart',
    tribes: ['demon'], // TRIBE GATE (owner tag pass 2026-09-18): the text names the tribe / its Rubies, Ales, Attachments, Imps, or it grants that tribe's minion
    name: 'Blart',
    cost: 4, // planner balance 2026-12-01 (was 3; owner 2026-10-23 -1, was 4)
    epic: true,
    text: 'Get a **Bob Blart**. Whenever your **Bob Blarts** trigger, grant the stats to an **adjacent minion**, too.', // owner 2026-12-10: one neighbour (was both)
    previewCards: ['dm_gourmand'],
    reward: { kind: 'multi', rewards: [{ kind: 'grant', cards: ['dm_gourmand'] }, { kind: 'runeBlart' }] },
    sets: ['set2'],
  },
  {
    // Budgeted at 2 per combat in the sim — re-granting Rise on a Rise is otherwise unbounded, since each
    // return would arm the next forever.
    id: 'rune_deathtouched_apple',
    // TRIBE GATE (owner 2026-09-23, Balance 9/23: "make deathtouched apple an undead rune, so it is not in set 2"): Rise is
    // the Undead keyword, so the rune is Undead-related — offered only in a run that rolled Undead. Set 2 fields no
    // Undead (`SETS.set2.tribes`), so it can never appear there; set 1 and set 3 runs with Undead still see it.
    tribes: ['undead'],
    name: 'Deathtouched Apple',
    cost: 3, // owner 2026-10-23 -1 (was 4)
    epic: true,
    text: 'When a minion **Rises**, give it **Rise**. (2 uses per combat)',
    reward: { kind: 'combatFlag', flag: 'runeDeathtouchedApple' },
  },
  {
    id: 'rune_held_strength',
    name: 'Held Strength',
    cost: 3,
    epic: true,
    // OWNER REWORK 2026-08-27 (q-runedup-oneshot revise): "rune of the held strength should not be a one-shot
    // rune and should be a 'Start of Combat: give xyz' rune" — now a standing Start-of-Combat grant, read
    // live off the hand each fight.
    text: '**Start of Combat:** give your **left and right-most minions** the stats of the **left-most minion card in your hand**.',
    reward: { kind: 'runeHeldStrength' },
  },
  {
    // Chipper's own shape as a run-wide rune. "ANOTHER" is load-bearing — the Demon you just played never
    // feeds itself (that is Chipper's `self: true`, a different card).
    id: 'rune_chipper_sticker',
    tribes: ['demon'], // TRIBE GATE (2026-09-10): the text names demons on the board
    name: 'Chipper Sticker',
    cost: 4, // owner 2026-10-23 -1 (was 5)
    epic: true,
    text: 'Whenever you play a **Demon**, another friendly **Demon** Consumes a minion in the Shop.',
    reward: { kind: 'runeChipperSticker' },
    sets: ['set2'], // Consume-from-the-Shop
  },
  {
    id: 'rune_rising_echoes',
    tribes: ['undead'], // RE-TAG Neutral -> Undead (owner 2026-09-27, Set 3 rune design pass): the Rise half is the Undead keyword
    name: 'Rising Echoes',
    cost: 3, // owner 2026-10-23 -1 (was 4)
    epic: true,
    text: 'Discover an **Echo** minion. Give it **Rise** and **Taunt**. Your first **Echo** triggers an additional time in combat.',
    reward: { kind: 'multi', rewards: [
      { kind: 'discover', filter: 'deathrattle', grantKeywords: ['R', 'T'] },
      { kind: 'echoRepeat', scope: 'firstEachCombat' },
    ] },
  },
  {
    // The triggered cast is a REAL cast (spell power, the spell counters) but latched against re-entry — the
    // cast it fires would otherwise re-enter the hook that cast it.
    id: 'rune_might',
    name: 'Might',
    cost: 5, // owner 2026-10-23 -1 (was 6)
    epic: true,
    text: 'Whenever you cast a spell, cast **Might of Aeon**.',
    previewCards: ['mightofaeon'],
    reward: { kind: 'runeMight' },
  },

  // -- 2026-08-20 owner rune batch: EPIC ---------------------------------------------------------------
  {
    // Living Magic's budget at 2 uses - the same reward kind, one number apart.
    id: 'rune_perfect_recall',
    name: 'Perfect Recall',
    cost: 3, // balance 9/23 (was 6)
    epic: true,
    text: '**Twice per turn**, after you cast a spell, get a **copy** of it.',
    reward: { kind: 'runeSpellEcho', uses: 2 },
  },
  {
    id: 'rune_ninefold_commerce',
    name: 'Ninefold Commerce',
    cost: 3, // owner 2026-10-23 -1 (was 4); balance 9/23 (was 6)
    epic: true,
    text: 'Get a **Ninefold Broker**.',
    reward: { kind: 'grant', cards: ['n2_ninefold'] },
  },
  {
    id: 'rune_borrowed_echoes',
    name: 'Borrowed Echoes',
    cost: 2, // balance 9/23 (was 5)
    epic: true,
    text: 'Get an **Echo Mimic**.',
    reward: { kind: 'grant', cards: ['n2_echomimic'] },
    sets: ['set1', 'set2'], // CUT FROM SET 3 (owner 2026-09-25: not on the owner's Set 3 rune list)
  },
  {
    // RENAMED from the owner's "Rune of the Muster" (2026-08-20): that name is already taken by the free-refresh
    // rune, and two runes cannot share a name inside one set (`validateRunes`).
    id: 'rune_muster_general',
    tribes: ['dwarf'], // TRIBE GATE (owner tag pass 2026-09-18): the text names the tribe / its Rubies, Ales, Attachments, Imps, or it grants that tribe's minion
    name: 'Muster General',
    cost: 3, // owner 2026-10-23 -1 (was 4); balance 9/23 (was 5)
    epic: true,
    text: 'Get a **Muster General**.',
    reward: { kind: 'grant', cards: ['n2_muster'] },
  },
  {
    // END OF TURN, as the owner's sheet always said. It shipped as Start of Combat only because there was no
    // recruit-phase Rally dispatch in the engine (Rally is an `onAttack` COMBAT trigger). The Effect Arena's
    // Rally family (Step 3 item 4) put every Rally body on one shared implementation, and `fireRallies` /
    // `fireShopRally` (Step 4) dispatch them from the shop — so the rune now pays out where it reads, one
    // BEAT PER RALLY so each has room to animate.
    id: 'rune_lasting_cadence',
    name: 'Lasting Cadence',
    cost: 6, // owner balance 2026-11-06 (was 4)
    epic: true,
    text: '**End of Turn:** trigger **all** your **Rally** effects.',
    reward: { kind: 'runeLastingCadence' },
  },
  {
    // The SECOND cross-phase dispatcher rune (2026-08-20), built on Lasting Cadence's motion: the Effect
    // Arena's Start-of-Combat family (Step 3 item 4) put every SC body on one shared implementation, and
    // `fireShopStartOfCombat` (Step 4) dispatches them from the shop at End of Turn — one BEAT PER EFFECT
    // so each has room to animate. Combat behaviour is untouched: the real Start of Combat still fires.
    id: 'rune_combat_prowess',
    name: 'Combat Prowess',
    cost: 4, // owner 2026-10-23 -1 (was 5)
    epic: true,
    text: 'Your **Start of Combat** effects also trigger at **End of Turn**.',
    reward: { kind: 'runeCombatProwess' },
  },
  {
    // RENAMED from the owner's "Rune of Living Geodes" (2026-08-20) - Rune of the Living Geode already exists
    // and is a different rune (the Geode Guardian grant). Engraving + Gemstorm in one Avenge.
    id: 'rune_deepening_vein',
    tribes: ['kobold'], // TRIBE GATE (2026-09-10): the text names kobolds on the board
    name: 'Deepening Vein',
    cost: 4, // owner 2026-10-23 -1 (was 5)
    epic: true,
    text: '**Avenge (3):** improve your **Rubies** by **+1/+1** and cast a **Ruby** on every friendly **Kobold**.',
    previewCards: ['ruby'],
    reward: { kind: 'combatFlag', flag: 'runeDeepeningVein' },
    sets: ['set2', 'set3'], // + set3 2026-11-23 (owner Set 3 rune review board: approved carryover) | was: CUT FROM SET 3 (owner 2026-09-25: not on the owner's Set 3 rune list)
  },
  {
    // RENAMED from the owner's "Rune of Evolution" (2026-08-20) - Rune of Evolution already exists and is the
    // transform-your-board rune.
    id: 'rune_abomination',
    name: 'Abomination',
    cost: 4, // owner 2026-10-23 -1 (was 5)
    epic: true,
    text: 'Get an **Evolving Abomination**.',
    reward: { kind: 'grant', cards: ['n2_abomination'] },
  },
  {
    id: 'rune_bottomless_portrait',
    tribes: ['demon'], // TRIBE GATE (owner tag pass 2026-09-18): the text names the tribe / its Rubies, Ales, Attachments, Imps, or it grants that tribe's minion
    name: 'Bottomless Portrait',
    cost: 4, // owner 2026-10-23 -1 (was 5)
    epic: true,
    text: 'Get an **Arcane Behemoth**.',
    reward: { kind: 'grant', cards: ['dm_behemoth'] },
    sets: ['set1', 'set2'], // CUT FROM SET 3 (owner 2026-09-24: its tribe is not in Set 3)
  },
  // ── Set 3 batch 2 (2026-09-16) — tranche C ──
  {
    // Rolled per Starform consume opportunity (seeded `rngCursor`); the spell slot first, else the right-most spell
    // offer in the row — see `redGiantSpellBite` in `sim/starform.ts`.
    id: 'rune_red_giant',
    tribes: ['celestial'], // TRIBE GATE: the Starform is the Celestials' token
    name: 'Red Giant',
    cost: 4, // owner 2026-10-23 -1 (was 5)
    epic: true,
    text: 'Your **Starform** has a **50%** chance to also **Consume** Shop spells. When it does, get a copy of that spell and give your Starform **+8/+8**.',
    previewCards: ['ce3_starform'],
    reward: { kind: 'runeRedGiant' },
    sets: ['set4'], // MOVED from Set 3 with the Celestials (owner 2026-10-14: "move celestials to set 4 along with their runes etc.")
  },
  {
    // Printed bodies, drawn at random (without replacement) from this combat's Undead death list; once per fight.
    id: 'rune_final_gate',
    tribes: ['undead'], // TRIBE GATE: the text names Undead on the board
    name: 'Final Gate',
    cost: 5, // owner 2026-10-23 -1 (was 6)
    epic: true,
    text: 'The first time each combat your board becomes empty, summon **three** random **Undead** that died this combat.',
    reward: { kind: 'combatFlag', flag: 'runeFinalGate' },
    sets: ['set3'],
  },
  {
    // "Summoned from your hand" = a Spirit hand-summon or Rope Wrangler's Echo in combat (`pendingHandSummon`).
    id: 'rune_dreamed_graves',
    tribes: ['spirit'], // RE-TAG Neutral -> Spirit (owner 2026-09-27, Set 3 rune design pass): hand summons are the Spirit line
    name: 'Dreamed Graves',
    cost: 3, // owner 2026-10-23 -1 (was 4)
    epic: true,
    text: 'The first minion summoned from your hand each combat gains **Rebirth**.',
    reward: { kind: 'combatFlag', flag: 'runeDreamedGraves' },
    sets: ['set3'],
  },

  // ── Set 3 batch 2 (2026-09-16) — tranche A ──────────────────────────────────────────────────────────────
  // The Epic half of the tranche. SET 3 ONLY, every one. Two runes from the owner's sheet were deferred here
  // because their effect lives in combat — Rune of the Open Hand and Rune of the Waking Reserve — and shipped
  // in tranche D (the end of this array).
  {
    id: 'rune_epic_celestial',
    tribes: ['celestial'],
    name: 'Epic Celestials',
    cost: 3,
    epic: true,
    text: 'Get **2 Celestials**. Repeat every **Start of Turn**.',
    reward: { kind: 'runeTribeDrip', tribe: 'celestial', count: 2 },
    sets: ['set4'], // MOVED from Set 3 with the Celestials (owner 2026-10-14: "move celestials to set 4 along with their runes etc.")
  },
  {
    id: 'rune_epic_spirit',
    tribes: ['spirit'],
    name: 'Epic Spirits',
    cost: 3,
    epic: true,
    text: 'Get **2 Spirits**. Repeat every **Start of Turn**.',
    reward: { kind: 'runeTribeDrip', tribe: 'spirit', count: 2 },
    sets: ['set3'],
  },
  {
    id: 'rune_epic_undead',
    tribes: ['undead'],
    name: 'Epic Undead',
    cost: 3,
    epic: true,
    text: 'Get **2 Undead**. Repeat every **Start of Turn**.',
    reward: { kind: 'runeTribeDrip', tribe: 'undead', count: 2 },
    sets: ['set3'],
  },
  {
    id: 'rune_meteor_shower',
    tribes: ['celestial'],
    name: 'Meteor Shower',
    cost: 2,
    epic: true,
    text: 'After you cast your first **Star Crash** each turn, get another **Star Crash**.',
    previewCards: ['starcrash'],
    reward: { kind: 'runeMeteorShower' },
    sets: ['set4'], // MOVED from Set 3 with the Celestials (owner 2026-10-14: "move celestials to set 4 along with their runes etc.")
  },
  {
    // Owner rework 2026-09-18: EVERY spell counts (Shop spells, Rubies, Clues, Gifts — the same `spellIdsThisTurn`
    // basis as Charted Skies), and the 3rd cast each turn hands over 2 copies of the SECOND one (a Gift is never
    // copy food — the standing rule — so a Gift in second place pays nothing). Once per turn.
    // No `tribes` gate: names no tribe (see Charted Skies).
    id: 'rune_astral_refrain',
    name: 'Astral Refrain',
    cost: 4, // owner 2026-10-23 -1 (was 5)
    epic: true,
    text: 'After you cast **3** spells, get **2 copies** of the **second** one.',
    reward: { kind: 'runeAstralRefrain', at: 3 },
    sets: ['set3'],
  },
  {
    // The Discover pick arrives stamped `extraCasts: 1` (read by `spellCasts`, so the x N badge previews it).
    // No `tribes` gate: names no tribe (see Charted Skies).
    id: 'rune_astral_draft',
    name: 'Astral Draft',
    cost: 3, // owner 2026-10-23 -1 (was 4); 6 → 4 (owner 2026-09-18)
    epic: true,
    text: '**Start of Turn:** **Discover** a Shop spell. It casts an additional time.',
    reward: { kind: 'runeAstralDraft' },
    sets: [], // CUT FROM SET 3 (owner 2026-09-27, Set 3 rune design pass): was Set-3-only, so it is now offered in no set (never archived)
  },
  {
    // "A minion in your hand gains stats" = the reducer's per-action HAND stat diff (shop phase; every source).
    // Owner rework 2026-09-18: EVERY hand gain is mirrored (no per-turn latch) — each gainer's own +A/+H lands on a
    // random friendly BOARD minion.
    // Spirit-gated by the owner's Set 3 rune list (2026-09-25), though the text names no tribe.
    id: 'rune_dream_mirror',
    tribes: ['spirit'], // TRIBE GATE (owner 2026-09-25, Set 3 rune list): offered only when Spirit is in the run, in every set
    name: 'Dream Mirror',
    cost: 4, // owner 2026-10-23 -1 (was 5)
    epic: true,
    text: 'When a minion in your hand **gains stats**, also give those stats to a random friendly minion.',
    reward: { kind: 'runeDreamMirror' },
    sets: ['set3'],
  },
  {
    // Spirit-gated (see the Dream Mirror).
    id: 'rune_waking_dreams',
    tribes: ['spirit'], // TRIBE GATE (owner 2026-09-25, Set 3 rune list): offered only when Spirit is in the run, in every set
    name: 'Waking Dreams',
    cost: 4, // owner 2026-10-23 -1 (was 5)
    epic: true,
    text: 'When a minion in your hand gains stats, give your minions **+4/+3**.',
    reward: { kind: 'runeWakingDreams', attack: 4, health: 3 },
    sets: ['set3'],
  },
  {
    id: 'rune_shared_revelry',
    tribes: ['spirit'],
    name: 'Shared Revelry',
    cost: 4, // owner 2026-10-23 -1 (was 5)
    epic: true,
    text: 'The first **Flame**, **Tide** and **Grove Reveler** you **Sell** each turn trigger twice.',
    previewCards: ['sp3_flamereveler', 'sp3_tidereveler', 'sp3_grovereveler'],
    reward: { kind: 'runeSharedRevelry' },
    sets: ['set3'],
  },
  {
    // Shares its name with the Tier-7 Spirit (Grand Procession), which is allowed — rune names are unique among
    // RUNES, and the card's own return is on SELL where this one is on PLAY.
    id: 'rune_grand_procession',
    tribes: ['spirit'],
    name: 'Second Showing', // RENAMED (owner 2026-09-27, Set 3 rune design pass): clashed with the T7 minion Grand Procession; id unchanged
    cost: 5, // owner 2026-10-23 -1 (was 6)
    epic: true,
    text: 'The first **2 Revelers** you play each turn return a plain copy to your hand.',
    previewCards: ['sp3_flamereveler', 'sp3_tidereveler', 'sp3_grovereveler'],
    reward: { kind: 'runeProcessionPlay', count: 2 },
    sets: ['set3'],
  },
  {
    // Spirit + Celestial: `tribes` is an ANY-OF gate, so a Spirit-only run can still be offered this (the granted
    // Celestial resolves from the set pool regardless of the rolled tribes). Owner rework 2026-09-18: every 3
    // Revelers SOLD (the shared per-turn `revelersSoldThisTurn` meter) pay one Celestial per copy held; and while
    // held, the Revelers' sell buffs (Flame → Attack, Tide → Health) reach your Celestials as well as your Spirits
    // (`revelerSell` reads the flag — one audience rule, not per card).
    id: 'rune_festival_circuit',
    tribes: ['spirit', 'celestial'],
    name: 'Festival Circuit',
    cost: 3, // owner 2026-10-23 -1 (was 4)
    epic: true,
    text: 'After you **Sell** **3 Revelers**, get a random **Celestial**. Your **Revelers** buff **Celestials**.',
    previewCards: ['sp3_flamereveler', 'sp3_tidereveler', 'sp3_grovereveler'],
    reward: { kind: 'runeFestivalCircuit', count: 3 },
    sets: [], // PARKED 2026-10-14: was ['set3']. Its Celestial half moved to Set 4 (owner swap) and its other tribe stayed in Set 3, so it works in neither set; offered nowhere (never archived) pending an owner call
  },
  {
    // RENAMED from the owner's "Rune of the Crown" (2026-09-16) — Rune of the Crown already exists (the Epic
    // "after 6 Shop spells, spells give +4/+4"). Same engine as the Bubble Crown: a `playSpirit` meter raising
    // the run's spell power (`spellBonus`), which every stat spell's live text already prints.
    id: 'rune_spirit_crown',
    tribes: ['spirit'], // the sheet tagged Spirit + Celestial; the text names only Spirits, so only Spirit gates it (owner rule)
    name: 'Spirit Crown',
    cost: 3, // owner 2026-10-23 -1 (was 4); owner 2026-09-27, Set 3 rune design pass (was 6)
    epic: true,
    text: 'When you play **3** Spirits, improve your Shop spells by **+1/+1**.',
    reward: { kind: 'runeThreshold', meter: 'playSpirit', per: 3, buff: { target: 'spells', attack: 1, health: 1 } },
    sets: ['set3'],
  },
  {
    // No `tribes` gate: "Get a Handy Flame" names no tribe (the sheet tagged Spirit; the token pays off any hand minion).
    id: 'rune_handy_flame',
    tribes: ['spirit'], // TRIBE GATE (owner tag pass 2026-09-18): the text names the tribe / its Rubies, Ales, Attachments, Imps, or it grants that tribe's minion
    name: 'Handy Flame',
    cost: 4, // owner 2026-10-23 -1 (was 5)
    epic: true,
    text: 'Get a **Handy Flame**.',
    reward: { kind: 'grant', cards: ['sp3_handyflame'] },
    sets: ['set3'],
  },

  // ── Set 3 batch 2 (2026-09-16) — tranche B ──────────────────────────────────────────────────────────────
  {
    // Rides `fireStarformRemoved('consume')`: the first Consume each turn (the buy, a Demon, a card) re-creates a
    // token and tops it up to EXACTLY the consumed stats (a Zenith rebirth in the same moment is topped up, not
    // stacked). Latched once per turn; a duplicate re-arms a second Consume.
    id: 'rune_open_constellation',
    name: 'Open Constellation',
    cost: 5, // owner 2026-10-23 -1 (was 6)
    epic: true,
    tribes: ['celestial'],
    text: "After you **Consume** your first Starform each turn, create another Starform with the consumed Starform's stats.",
    previewCards: ['ce3_starform'], // the text names the token — the forge hover shows it
    reward: { kind: 'runeOpenConstellation' },
    sets: ['set4'], // MOVED from Set 3 with the Celestials (owner 2026-10-14: "move celestials to set 4 along with their runes etc.")
  },
  {
    // `collapseHits`: the "2 unique originals" become EVERY friendly Celestial; Nova Herald's extras still land
    // on top. A rules change already fully on → sweetener duplicate.
    id: 'rune_supernova',
    name: 'Supernova',
    cost: 5, // owner 2026-10-23 -1 (was 6)
    epic: true,
    tribes: ['celestial'],
    text: 'When you **Collapse** a Starform, grant half its stats to **all** your Celestials instead of three.',
    previewCards: ['ce3_starform'], // the text names the token — the forge hover shows it
    reward: { kind: 'runeSupernova' },
    sets: ['set4'], // MOVED from Set 3 with the Celestials (owner 2026-10-14: "move celestials to set 4 along with their runes etc.")
  },
  {
    // Every Starform Shop consume (Black Hole's three, the Attractor, Roundabout, the creation meal) hands a
    // PLAIN copy of the eaten minion to hand — overflow-safe like every rune grant. One copy per copy held.
    id: 'rune_stolen_constellations',
    name: 'Stolen Constellations',
    cost: 5, // owner 2026-10-23 -1 (was 6)
    epic: true,
    tribes: ['celestial'],
    text: 'Whenever your Starform **Consumes** a minion, get a plain copy of that minion.',
    previewCards: ['ce3_starform'], // the text names the token — the forge hover shows it
    reward: { kind: 'runeStolenConstellations' },
    sets: ['set4'], // MOVED from Set 3 with the Celestials (owner 2026-10-14: "move celestials to set 4 along with their runes etc.")
  },
  {
    // Measured at the cast (`castSpell`): the DELTA a stat spell actually granted its board target (spell power
    // included) is what the Starform receives — a Rune of the Spellmarket shape. 3 casts per copy held per turn.
    id: 'rune_spellweaving',
    name: 'Spellweaving',
    cost: 3,
    epic: true,
    tribes: ['celestial'],
    text: 'The first **3** stat-granting Shop spells you cast each turn also give their stats to your Starform.',
    previewCards: ['ce3_starform'], // the text names the token — the forge hover shows it
    reward: { kind: 'runeSpellweaving', count: 3 },
    sets: ['set4'], // MOVED from Set 3 with the Celestials (owner 2026-10-14: "move celestials to set 4 along with their runes etc.")
  },
  {
    // `equipmentCostOf` prices the first activation at 0 and the reducer skips `spendEquipmentCharge` for it.
    // One free activation per copy held each turn.
    id: 'rune_overcharge',
    name: 'Overcharge',
    cost: 4, // owner 2026-10-23 -1 (was 5)
    epic: true,
    text: "Your first **Equipment** activation each turn is **free** and doesn't consume its charge.",
    reward: { kind: 'runeOvercharge' },
    sets: ['set3'], // Cascades offers it too, through `SETS.set5.runes.include`
  },
  {
    // The sell path fires the sold minion's Equipment through `fireEquipmentTriggers` — no Gold, no charge — a
    // targeted one at a random OTHER friendly minion, a Choose One at a random branch (owner note 2026-09-16).
    // The Star Destroyer never counts (it has no minion to sell). No per-turn cap (owner 2026-09-18): EVERY Equip
    // minion sold fires, and every fire stamps its own `use` cue (with the random target) so each one plays.
    id: 'rune_dismantling',
    name: 'Dismantling',
    cost: 3, // owner 2026-10-23 -1 (was 4)
    epic: true,
    text: 'When you **Sell** an **Equip** minion, activate its Equipment for free before **Selling** it.',
    reward: { kind: 'runeDismantling' },
    sets: ['set3'],
  },
  {
    // Distinct Equipment ids activated THIS turn; at 3 they all re-trigger (targeted → a random friendly minion,
    // Star Destroyer excluded) and the set resets. Badge prints x/3.
    id: 'rune_counterrotation',
    name: 'Counterrotation',
    cost: 4, // owner 2026-10-23 -1 (was 5)
    epic: true,
    text: 'After activating **3** different Equipment, trigger them again.',
    reward: { kind: 'runeCounterrotation', count: 3 },
    sets: ['set3'],
  },
  {
    // A GRAFT (`grantedEffects`, like Contract Rewrite / Rune of Rebirth): every Equip minion on the board carries
    // the Echo — a real Echo in both phases (multipliers and strips apply). Idempotent → sweetener duplicate.
    id: 'rune_last_tool',
    name: 'Last Tool',
    cost: 4, // owner 2026-10-23 -1 (was 5)
    epic: true,
    text: "Your **Equip** minions gain \"**Echo:** this minion's Equipment costs **0** next turn.\"",
    reward: { kind: 'runeLastTool' },
    sets: ['set3'],
  },
  {
    // A GRAFT on every friendly Undead: "when THIS body Rises, summon a Spear Warden" — fired off the shared
    // `onRise` moment in both phases (the riser hears its own return, AFTER its Echo — the Echo-then-Rise order),
    // so a Rune of Rebirth Rise counts too. The Warden is the set-1 card (`knit`, its current base stats + its
    // death-count aura), summoned beside the riser when there is room. One Warden per copy held.
    // Owner rework 2026-09-18: was a 1/1 Skeleton.
    id: 'rune_endless_march',
    name: 'Endless March',
    cost: 4, // owner 2026-10-23 -1 (was 5)
    epic: true,
    tribes: ['undead'],
    text: 'After a friendly **Undead** **rises**, summon a **Spear Warden**.',
    previewCards: ['knit'],
    reward: { kind: 'runeEndlessMarch' },
    sets: ['set3'],
  },

  // ── Set 3 batch 2 (2026-09-16) — tranche D: the two combat-side runes tranche A deferred ────────────────
  // Both fire off the hand-summon machinery in `packages/core/src/combat/simulate.ts` (the Spirit hand-summons,
  // Rope Wrangler's Echo) with a shop twin in `recruit.ts`. NOT tribe-gated: the owner's sheet files both under
  // Spirits, but the codified rule (owner 2026-09-10, `tribeGate.test.ts`) gates only where the TEXT names a
  // tribe on the board — and neither text names one (the Dreamed Graves precedent). Flagged in the tranche-D PR.
  {
    // "Summon a minion from your hand" = the same `pendingHandSummon` moment Rune of Dreamed Graves reads (a Spirit
    // hand-summon, Rope Wrangler's Echo, the Waking Reserve's copy) — every one, landed. The receiver is a random
    // OTHER friendly minion; the grant is the summoned body's CURRENT Attack/Health. One grant per copy held.
    // Shop half: the shop hand-summons (Tide Caller / Seedling Spirit / Rope Wrangler fired in the shop) pay it
    // permanently.
    id: 'rune_open_hand',
    tribes: ['spirit'], // TRIBE GATE (owner 2026-09-25, Set 3 rune list): offered only when Spirit is in the run, in every set
    name: 'Open Hand',
    cost: 4, // owner 2026-10-23 -1 (was 5)
    epic: true,
    text: 'When you summon a minion from your hand, give its stats to another friendly minion.',
    reward: { kind: 'combatFlag', flag: 'runeOpenHand' },
    sets: ['set3'],
  },
  {
    // Highest Attack + Health in hand (ties → the left-most); only when the board has room; the copy is a real
    // summon (Undertow / Packcraft / Hatchery apply) and counts as a hand-summon for Dreamed Graves / the Open
    // Hand — but the hand card is NOT marked as summoned, so a Spirit may still summon it later this fight.
    // One copy per rune copy held. Shop twin: the Start-of-Combat replays (Combat Prowess / Lasting Cadence).
    id: 'rune_waking_reserve',
    tribes: ['spirit'], // TRIBE GATE (owner 2026-09-25, Set 3 rune list): offered only when Spirit is in the run, in every set
    name: 'Waking Reserve',
    cost: 5, // owner 2026-10-23 -1 (was 6)
    epic: true,
    text: 'Start of Combat: summon a copy of your highest-stat minion in hand when you have room. This does not mark that hand card as summoned.',
    reward: { kind: 'combatFlag', flag: 'runeWakingReserve' },
    sets: ['set3'],
  },
  // ── SET 3 NEW-CONCEPT RUNES, Spirits (owner review board 2026-11-23): three Epics. Set-3-only, Spirit-gated. ──
  {
    // The Reveler payout (`revelerSell`) also lands on the minions in your hand, with the SAME audience rule: Flame /
    // Tide pay the Spirits in hand, Grove every minion in hand. A hand buff is permanent (R-HAND-02).
    id: 'rune_bonfire',
    tribes: ['spirit'],
    name: 'Bonfire',
    cost: 4,
    epic: true,
    text: 'Your **Reveler** bonuses also apply to the minions in your hand.',
    previewCards: ['sp3_flamereveler', 'sp3_tidereveler', 'sp3_grovereveler'],
    reward: { kind: 'combatFlag', flag: 'runeBonfire' },
    sets: ['set3'],
  },
  {
    // Combat only (the text says so): every minion that LANDS from your hand (the `pendingHandSummon` moment the Open
    // Hand reads) fires your left-most Rally once per copy, a free Rally with every Rally multiplier folded. Bounded:
    // a hand card summons once per combat.
    id: 'rune_kindred_rally',
    tribes: ['spirit'],
    name: 'Kindred Rally',
    cost: 4,
    epic: true,
    text: 'When you summon a minion from your hand in combat, trigger your left-most **Rally**.',
    reward: { kind: 'combatFlag', flag: 'runeKindredRally' },
    sets: ['set3'],
  },
  {
    // Every stat gain on a minion in your hand is paid again (once more per copy), as it lands: `addBuff` outside combat
    // (Shop, End of Turn, Start of Turn, settle), `buffHand` in combat. It fires no trigger, so it cannot loop. Starting
    // stats, a Gild and a SET are not gains (`withoutDeepSlumber`).
    id: 'rune_deep_slumber',
    tribes: ['spirit'],
    name: 'Deep Slumber',
    cost: 4,
    epic: true,
    text: 'Minions in your hand gain **double** stats from every source.',
    reward: { kind: 'combatFlag', flag: 'runeDeepSlumber' },
    sets: ['set3'],
  },
  {
    // Moved Basic -> EPIC (owner Ruby batch 2026-09-24; Epic because it lives in EPIC_RUNES, `epic: true` is the
    // kicker). "When you sell 4 minions, get 2 random Rubies and improve your Rubies by +1/+1." — the payout draws
    // each Ruby from all six types (`mintRandomRubies`), after the improve (`INVESTMENT_SELLS` in recruit.ts).
    id: 'rune_investment',
    tribes: ['kobold'], // TRIBE GATE (owner 2026-09-18): a Ruby rune is Kobold-related — Rubies come from Kobolds
    name: 'Investment',
    cost: 4, // owner 2026-10-23 -1 (was 5); balance 9/23 (was 3)
    epic: true,
    text: 'When you **Sell 4 minions**, get **2 Special Rubies** and improve your **Rubies** by **+1/+1**.',
    previewCards: ['ruby'], // names Rubies — forge hover shows the live Ruby (audit 2026-08-06)
    reward: { kind: 'runeSellRubies', count: 2 },
    sets: ['set2', 'set3'], // Rubies // + set3 2026-09-14 (rune roster handoff: mechanically compatible carryover)
  },
  // ── Set 3 rune batch 3 (owner 2026-09-25): Epic ────────────────────────────────────────────────────────────
  {
    // Owner ruling 2026-09-25: selling repeats THE OPTION CHOSEN when the minion was played (`chosenOption`, or
    // every option when it resolved both: `chosenBoth`). Minions only; a body that never chose does nothing.
    id: 'rune_sold_choices',
    tribes: ['kobold'],
    name: 'Sold Choices',
    cost: 4, // owner 2026-10-23 -1 (was 5)
    epic: true,
    text: 'Your **Choose One** cards trigger their effect when sold as well.',
    reward: { kind: 'runeSoldChoices' },
    sets: ['set3'],
  },
  {
    // A graft on every friendly Gemheart Golem (board, hand, later arrivals, combat summons): Rally keyword +
    // `rallyGiveAttackToRight`. Combat Rally; the Shop's Rally replays fire it too (their buff is permanent).
    id: 'rune_aggressive_golems',
    tribes: ['kobold'],
    name: 'Aggressive Golems',
    cost: 4, // owner 2026-10-23 -1 (was 5)
    epic: true,
    text: "Your **Gemheart Golems** gain \"**Rally:** give this minion's Attack to the minion to the right.\"",
    previewCards: ['gemheart-shard'],
    reward: { kind: 'combatFlag', flag: 'runeAggressiveGolems' },
    sets: ['set3'],
  },
  {
    // Hooked in `playRubyOn`, the one combat Ruby-play primitive: after a Ruby lands, it hops twice (per copy held)
    // to random OTHER living friendly minions, stats only (R-RUBY-02's hop). Shop casts are unaffected.
    id: 'rune_ruptured_rubies',
    tribes: ['kobold'],
    name: 'Ruptured Rubies',
    cost: 5, // owner 2026-10-23 -1 (was 6)
    epic: true,
    text: 'Your **Rubies** cast in combat bounce **twice**.',
    previewCards: ['ruby'],
    reward: { kind: 'combatFlag', flag: 'runeRupturedRubies' },
    sets: ['set3'],
  },
  // ── Set 3 Dwarf runes (owner 2026-10-23): Epic ───────────────────────────────────────────────────────────────────
  {
    // Heard on every sale path (`fireOnMinionSold`): the first 2 Dwarves Sold each turn (All-types bodies count) each
    // return a PLAIN copy (fresh, non-gilded, printed stats) to your hand, hand cap respected, one copy per rune copy
    // held. The per-turn count (`returnCustomersThisTurn`) resets at the turn flip. Shop-only (selling is a Shop action).
    id: 'rune_return_customers',
    tribes: ['dwarf'],
    name: 'Return Customers',
    cost: 3,
    epic: true,
    text: 'The first **2 Dwarves** you **Sell** each turn return a plain copy to your hand.',
    reward: { kind: 'combatFlag', flag: 'runeReturnCustomers' },
    sets: ['set3'],
  },
  // ── Set 3 Kobold runes (owner 2026-10-22): Epic ───────────────────────────────────────────────────────────────
  {
    // A Start of Combat rune (Twilight repeats it): one PERMANENT Ruby on each living friendly Kobold (All-types bodies
    // count), through `playRubyOn(..., permanent)`, the Combatative Rubies permanence: the Ruby's stats carry back to
    // the Shop board. Each Kobold is its own caster (the Gemstorm convention: a rune has no body).
    id: 'rune_red_start',
    tribes: ['kobold'],
    name: 'Red Start',
    cost: 3,
    epic: true,
    text: '**Start of Combat:** cast a **permanent Ruby** on your **Kobolds**.',
    previewCards: ['ruby'],
    reward: { kind: 'combatFlag', flag: 'runeRedStart' },
    sets: ['set3'],
  },
  {
    // Heard at each phase's one Ruby-CAST chokepoint, beside Rosey (`roseyHearsRubies` in the Shop, `onRubyCast` in
    // combat), once PER RUBY (the Trouble ruling). Each Ruby gives a seeded-random friendly minion +4/+5 PERMANENTLY
    // (combat: `permaGain`, carried back like Rosey's). A plain buff no Ruby watcher hears, so it cannot loop.
    id: 'rune_roseys_garden',
    tribes: ['kobold'],
    name: "Rosey's Garden",
    cost: 3, // owner 2026-10-23 -1 (was 4)
    epic: true,
    text: 'When you cast a **Ruby**, give a random minion **+4/+5** permanently.',
    previewCards: ['ruby'],
    reward: { kind: 'combatFlag', flag: 'runeRoseysGarden' },
    sets: ['set3'],
  },
  // ── SET 3 RUNE DESIGN PASS (owner 2026-09-27), tranche 1: Undead Epics. All Set-3-only, Undead-gated. ──
  {
    // A DERIVED Aura Health term, ceil(Aura Attack / 2) per copy, where Aura Attack is the whole Undead Aura (the
    // Lantern channel + the buy channel). Kept inside `undeadHealthBonus` by `syncSoulFurnace`, so every fold
    // (board, hand, Shop, combat seeding, served snapshots) reads it; combat re-derives it live.
    id: 'rune_soul_furnace',
    tribes: ['undead'],
    name: 'Soul Furnace',
    cost: 4, // owner 2026-10-23 -1 (was 5)
    epic: true,
    text: 'Your **Undead Aura** also gives **Health** equal to **half** its **Attack**.',
    reward: { kind: 'combatFlag', flag: 'runeSoulFurnace' },
    sets: ['set3'],
  },
  {
    // Every Rise, both phases: the risen body's Echo triggers (the shared forced-Echo path, so every Echo
    // multiplier and every "an Echo fired" rune hears it). Once per copy held.
    id: 'rune_restless',
    tribes: ['undead'], // owner-ruled (Rise is the Undead keyword), see tribeGate.test.ts
    name: 'Restless',
    cost: 4, // owner 2026-10-23 -1 (was 5)
    epic: true,
    text: 'After a friendly minion **Rises**, trigger its **Echo**.',
    reward: { kind: 'combatFlag', flag: 'runeRestless' },
    sets: ['set3'],
  },
  {
    // The first friendly minion you destroy in the Shop each turn (and that lacks Rise) gains Rise before it dies,
    // so the shared Rise return brings it back. Both destroy paths; the latch resets each turn.
    id: 'rune_open_grave',
    tribes: ['undead'], // owner-ruled (Rise is the Undead keyword), see tribeGate.test.ts
    name: 'Open Grave',
    cost: 3, // owner 2026-10-23 -1 (was 4)
    epic: true,
    text: 'The first friendly minion you destroy in the **Shop phase** each turn gains **Rise** before it dies.',
    reward: { kind: 'combatFlag', flag: 'runeOpenGrave' },
    sets: ['set3'],
  },
  // ── SET 3 NEW-CONCEPT RUNES, UNDEAD EPICS (owner review 2026-11-23). All Set-3-only, Undead-gated. ──
  {
    // A body that already Rose (combat: this fight's Rise returns; Shop: a Rise return this run) dies, any death: a
    // Skeleton with the body's Attack at death (the Anvilshade `attackFloor`, Auras on top), beside it, per copy held.
    id: 'rune_second_burial',
    tribes: ['undead'], // owner-ruled (Rise is the Undead keyword), see tribeGate.test.ts
    name: 'Second Burial',
    cost: 4,
    epic: true,
    text: 'When a friendly minion that already **Rose** dies, summon a **Skeleton** with its **Attack**.',
    previewCards: ['u3_skeleton'],
    reward: { kind: 'combatFlag', flag: 'runeSecondBurial' },
    sets: ['set3'],
  },
  {
    // A Start of Combat rune (Twilight repeats it): a plain Spear Warden summon whose death-count bonus counts twice
    // (the run's Warden enchant at summon, and every Warden death this fight). Shop twin: the Start of Combat replays.
    id: 'rune_night_watch',
    tribes: ['undead'],
    name: 'Night Watch',
    cost: 3,
    epic: true,
    text: '**Start of Combat:** summon a **Spear Warden**. It gets double its bonus.',
    previewCards: ['knit'],
    reward: { kind: 'combatFlag', flag: 'runeNightWatch' },
    sets: ['set3'],
  },
  {
    // Every Undead Aura rise, both phases (each writer of the Aura's Attack or Health, never the Soul Furnace's derived
    // term): the friendly Undead gain +1/+1 permanently per copy. CAP (builder call, flagged to the owner): 5 times per
    // turn, the Shop and that turn's combat together. A plain buff, never an Aura rise, so it cannot loop.
    id: 'rune_requiem',
    tribes: ['undead'],
    name: 'Requiem',
    cost: 4,
    epic: true,
    text: 'Whenever your **Undead Aura** improves, give your **Undead +1/+1** permanently. (5 times per turn.)',
    reward: { kind: 'combatFlag', flag: 'runeRequiem' },
    sets: ['set3'],
  },
  {
    // OWNER REWORK: a combat Avenge (5) rune (`runeAvenge`, so Rune of Fury repeats it). A random Undead from the run's
    // pool at or below your tier reaches the combat hand (the Body Counting grant), then a copy is summoned from hand
    // through the Spirit hand-summon path (`summonCopyFromHand`); the card stays in hand. A full hand or board: the
    // card is still granted (hand cap at settle), nothing is summoned.
    id: 'rune_undying_legion',
    tribes: ['undead'],
    name: 'Undying Legion',
    cost: 4,
    epic: true,
    text: '**Avenge (5):** get a random **Undead** minion and summon it from hand.',
    reward: { kind: 'combatFlag', flag: 'runeUndyingLegion' },
    sets: ['set3'],
  },
  // ── SET 3 RUNE DESIGN PASS (owner 2026-09-27), tranche 2: Celestial Epics. No Event Horizon (owner); its slot is
  //    filled by the Meteor Storm (owner pick, same day). ──
  {
    // Every friendly Celestial Shout FIRE gives your Celestials +2/+2 per copy (Shop: permanent; combat: this fight).
    id: 'rune_starsong',
    tribes: ['celestial'],
    name: 'Starsong',
    cost: 3, // owner 2026-10-23 -1 (was 4)
    epic: true,
    text: 'After a friendly **Celestial** triggers its **Shout**, give your **Celestials +2/+2**.',
    reward: { kind: 'combatFlag', flag: 'runeStarsong' },
    sets: ['set4'], // MOVED from Set 3 with the Celestials (owner 2026-10-14: "move celestials to set 4 along with their runes etc.")
  },
  {
    // Owner ruling 2026-09-27 ("meteor shower is fine"): fills the Celestial Epic slot the Event Horizon left. RENAMED
    // from the owner's "Rune of the Meteor Shower": that name is already the Set 3 Celestial Epic `rune_meteor_shower`
    // (E2, "get another Star Crash"), and two runes cannot share a name. Every Star Crash cast (Shop or combat, any
    // caster) casts once more per copy on a DIFFERENT random friendly Celestial; the extra cast never repeats itself.
    id: 'rune_meteor_storm',
    tribes: ['celestial'],
    name: 'Meteor Storm',
    cost: 4, // owner 2026-10-23 -1 (was 5)
    epic: true,
    text: 'Whenever you cast a **Star Crash**, cast it again on a different friendly **Celestial**.',
    previewCards: ['starcrash'],
    reward: { kind: 'combatFlag', flag: 'runeMeteorStorm' },
    sets: ['set4'], // MOVED from Set 3 with the Celestials (owner 2026-10-14: "move celestials to set 4 along with their runes etc.")
  },
  {
    // Every friendly Celestial Echo TRIGGER (both Echo chokepoints) casts a Star Crash on a random friendly Celestial,
    // the rune as caster (a real cast: spell counters and cast watchers hear it). Once per copy.
    id: 'rune_guiding_star',
    tribes: ['celestial'],
    name: 'Guiding Star',
    cost: 4, // owner 2026-10-23 -1 (was 5)
    epic: true,
    text: 'Whenever a friendly **Celestial** triggers its **Echo**, cast a **Star Crash** on a random friendly **Celestial**.',
    previewCards: ['starcrash'],
    reward: { kind: 'combatFlag', flag: 'runeGuidingStar' },
    sets: ['set4'], // MOVED from Set 3 with the Celestials (owner 2026-10-14: "move celestials to set 4 along with their runes etc.")
  },
  // ── SET 3 RUNE DESIGN PASS (owner 2026-09-27), tranche 3: Dwarf Epics. All Set-3-only, Dwarf-gated. ──
  {
    // Every Attack gain on a friendly BOARD Dwarf, both phases, also gives that much Health (per copy). A Health gain
    // never re-fires it, so it cannot loop with Kneel / Tankerchief.
    id: 'rune_anvil',
    tribes: ['dwarf'],
    name: 'Anvil',
    cost: 4, // owner 2026-10-23 -1 (was 5)
    epic: true,
    text: 'Whenever a friendly **Dwarf** gains **Attack**, it also gains that much **Health**.',
    reward: { kind: 'combatFlag', flag: 'runeAnvil' },
    sets: ['set3'],
  },
  {
    // Every card added to your hand (the shared "card to hand" event: `fireOnGainCard` / combat `onGainCard`) gives
    // your Dwarves +1/+1 per copy: the board in the Shop (permanent), the living Dwarves in combat (for the fight).
    id: 'rune_satchel',
    tribes: ['dwarf'],
    name: 'Satchel',
    cost: 3, // owner 2026-10-23 -1 (was 4)
    epic: true,
    text: 'Whenever a card is added to your hand, give your **Dwarves +1/+1**.',
    reward: { kind: 'combatFlag', flag: 'runeSatchel' },
    sets: ['set3'],
  },
  // ── SET 3 RUNE DESIGN PASS (owner 2026-09-27), tranche 4: HYBRID Epics. Set-3-only, gated to BOTH tribes. ──
  {
    // Dwarf + Undead. Owner 2026-09-27: "should just inherit the undead aura stat not just attack". Your non-Undead
    // Dwarves get the WHOLE live Undead Aura (the Lantern channel + the buy channel as Attack, the Aura's Health incl.
    // the Soul Furnace's term) through the same fold the Undead use: board, hand, Shop, combat seeding, and live
    // mid-fight rises. An Undead Dwarf already has it (never twice).
    id: 'rune_grim_toast',
    tribes: ['dwarf', 'undead'],
    name: 'Grim Toast',
    cost: 3, // owner 2026-10-23 -1 (was 4)
    epic: true,
    text: 'Your **Dwarves** also get your **Undead Aura**.',
    reward: { kind: 'combatFlag', flag: 'runeGrimToast' },
    sets: ['set3'],
  },
  {
    // Kobold + Celestial: the first 4 Rubies cast each turn (Shop through that turn's combat) also give the Starform
    // their stats, per copy (combat: banked, lands when the Shop opens).
    id: 'rune_gem_star',
    tribes: ['kobold', 'celestial'],
    name: 'Gem Star',
    cost: 3, // owner 2026-10-23 -1 (was 4)
    epic: true,
    text: 'The first **4 Rubies** you cast each turn also give your **Starform** their stats.',
    previewCards: ['ce3_starform', 'ruby'],
    reward: { kind: 'combatFlag', flag: 'runeGemStar' },
    sets: [], // PARKED 2026-10-14: was ['set3']. Its Celestial half moved to Set 4 (owner swap) and its other tribe stayed in Set 3, so it works in neither set; offered nowhere (never archived) pending an owner call
  },
  {
    // Kobold + Spirit. Owner 2026-09-27: "do keepsake gem made stronger" — EVERY Ruby (not the first each turn) and
    // Epic 4. Each Ruby cast on a minion (Shop: `fireOnRubyPlayed`, every landing site; combat: `playRubyOn`) also
    // lands its stats on the left-most minion in your hand, per copy, as a plain stat grant that fires no Ruby watcher
    // (so it cannot loop). An empty hand: nothing.
    id: 'rune_keepsake_gem',
    tribes: ['kobold', 'spirit'],
    name: 'Keepsake Gem',
    cost: 3, // owner 2026-10-23 -1 (was 4)
    epic: true,
    text: 'Your **Rubies** also cast on the left-most minion in your hand.',
    previewCards: ['ruby'],
    reward: { kind: 'combatFlag', flag: 'runeKeepsakeGem' },
    sets: ['set3'],
  },
  // ── SET 3 NEW HYBRID RUNES (owner review board 2026-11-23): Epic. ──
  {
    // Undead + Spirit: each minion in your hand that gains stats (Shop: the reducer's per-action hand diff, the Dream Mirror
    // boundary; combat: `buffHand`) raises the Undead Aura +1 Attack per copy (the Lantern channel, permanent, R-AURA-02).
    // The first 5 gains each turn pay (Shop through that turn's combat; combat reads what is left, the Gem Star shape).
    id: 'rune_haunted_hand',
    tribes: ['undead', 'spirit'],
    name: 'Haunted Hand',
    cost: 3,
    epic: true,
    text: 'When a minion in your hand gains stats, give your **Undead Aura +1 Attack**. **(5 times per turn)**',
    reward: { kind: 'combatFlag', flag: 'runeHauntedHand' },
    sets: ['set3'],
  },
  // ── SET 3 RUNE DESIGN PASS (owner 2026-09-27), tranche 5: the Menagerie capstone. ──
  {
    // "While you control all 5 minion types, your minions count as every type." The condition reads NATURAL types only
    // (printed tribes, All-types cards, a spell-added tribe), never Unity's own grant, so it cannot sustain itself. Shop:
    // the board carries `unityTribes` while it holds (`syncUnity`, read by `isTribe`). Combat: the side's living
    // minions carry `universalTribe` while it holds, re-checked after every death and summon (`syncUnityCombat`).
    id: 'rune_unity',
    name: 'Unity',
    cost: 5, // owner 2026-10-23 -1 (was 6)
    epic: true,
    text: 'While you control all **5** minion types, your minions count as **every type**.',
    reward: { kind: 'combatFlag', flag: 'runeUnity' },
    sets: ['set3'],
  },
  // ── Owner add 2026-10-03: "add this rune to set 2 and 3: All Drakko - 4 cost: Get a Drakko with Dragon/Spirit type." ──
  // Follow-ups the same day: pool "Epic"; name "Rune of Drakko"; gate "if either tribe is in a set it should be offered.
  // categorize it as a dragon and/or spirit rune"; and the rework: "it SHOULD triple with regular drakkos ... Drakko is a
  // Dragon/Spirit this game. this makes all drakkos in shop and everywhere a dragon/spirit. it isnt a new minion, it's
  // just a drakko that has new types."
  {
    // Grants a REGULAR Drakko (`drummer`, so it triples with any other) and installs a RUN-LEVEL type override:
    // `RunState.cardTribes.drummer = ['dragon', 'spirit']`. Every Drakko of the run (Shop, hand, board, Gilded, Discover,
    // combat) then counts as both through the shared tribe predicates. Union-only, so a second copy changes nothing.
    id: 'rune_drakko',
    tribes: ['dragon', 'spirit'], // TRIBE GATE: offered when EITHER is one of the run's tribes (the gate is an OR)
    // Forge-synergy override: the text tagger has no Spirit pattern yet (Set 3 tribes deferred there), so name both.
    synergy: ['dragon', 'spirit'],
    name: 'Drakko',
    cost: 3, // owner 2026-10-23 -1 (was 4)
    epic: true,
    text: 'Get a **Drakko**. **Drakko** is a **Dragon** and a **Spirit** this game.',
    previewCards: ['drummer'],
    // The override lands FIRST, so the granted copy arrives already typed (its arrival watchers read Dragon / Spirit).
    reward: { kind: 'multi', rewards: [{ kind: 'cardTribes', cardId: 'drummer', tribes: ['dragon', 'spirit'] }, { kind: 'grant', cards: ['drummer'] }] },
    sets: ['set2', 'set3'],
  },
  // ── SET 3 DRAGON RUNES, EPIC A (owner 2026-10-21). Set 3 only, all Dragon-gated. Costs are the 2026-10-21 draft's
  //    (docs/set3-dragon-rune-draft-30.md); the texts are the owner's. See docs/devlog/2026-10-21-set3-dragon-runes-epic-a.md. ──
  {
    // `runeWarCouncil` combat flag: Start of Combat, Runebind (a real Whisper cast, the rune as caster) on 3 different
    // random living Dragons, per copy held. Twilight repeats it like every "Start of Combat:" rune.
    id: 'rune_war_council',
    tribes: ['dragon'], // TRIBE GATE: the text names Dragons
    name: 'War Council',
    cost: 4, // owner 2026-10-23 -1 (was 5)
    epic: true,
    text: '**Start of Combat:** Cast **Runebind** on **3** random **Dragons**.',
    previewCards: ['w4_runebind'], // text names it: the forge hover shows the Whisper
    reward: { kind: 'combatFlag', flag: 'runeWarCouncil' },
    sets: ['set3'],
  },
  {
    // `runeGrowingInferno` combat flag: every friendly Dragon swing casts Growth (the rune as caster), per copy held.
    id: 'rune_growing_inferno',
    tribes: ['dragon'],
    name: 'Growing Inferno',
    cost: 4, // owner 2026-10-23 -1 (was 5)
    epic: true,
    text: '**Dragon** attacks in combat cast **Growth**.',
    previewCards: ['growth'],
    reward: { kind: 'combatFlag', flag: 'runeGrowingInferno' },
    sets: ['set3'],
  },
  {
    // A `whisperFromHand` THRESHOLD (one tick per Whisper card cast from hand; repeats and rune/minion casts do not
    // tick), banking its remainder, paying EVERY 3 (the counting-rune convention): a Shop-spell Discover.
    id: 'rune_secret_exchange',
    tribes: ['dragon'], // TRIBE GATE: Whispers come from Dragons
    name: 'Secret Exchange',
    cost: 3, // owner 2026-10-23 -1 (was 4)
    epic: true,
    text: 'After you cast **3 Whispers** from hand, **Discover** a **Shop spell**.',
    reward: { kind: 'runeThreshold', meter: 'whisperFromHand', per: 3, discoverSpell: 1 },
    sets: ['set3'],
  },
  {
    // `runeRuneboundBrood` combat flag, read in BOTH phases: a Drake Pup summoned on your side casts Runebind on itself
    // (combat: `summonEntryEffects`; Shop: `runeboundBroodShop`), per copy held.
    id: 'rune_runebound_brood',
    tribes: ['dragon'],
    name: 'Runebound Brood',
    cost: 3, // owner 2026-10-23 -1 (was 4)
    epic: true,
    text: '**Drake Pups** you summon cast **Runebind** on themselves.',
    previewCards: ['d3_drakepup', 'w4_runebind'],
    reward: { kind: 'combatFlag', flag: 'runeRuneboundBrood' },
    sets: ['set3'],
  },
  {
    // `runeUnbrokenScales` combat flag: a side-wide budget of 2 Dragon Ward losses per fight; each pays +10/+10 (per
    // copy held) then the Ward re-forms (Foamguard's three beats).
    id: 'rune_unbroken_scales',
    tribes: ['dragon'],
    name: 'Unbroken Scales',
    cost: 4, // owner 2026-10-23 -1 (was 5)
    epic: true,
    text: 'The first **2** times your **Dragons** lose **Ward** each combat, give it **+10/+10** and **Ward**.',
    reward: { kind: 'combatFlag', flag: 'runeUnbrokenScales' },
    sets: ['set3'],
  },
  {
    // `runeRunicTransposition` combat flag, read in BOTH phases: a Whisper landing on a Dragon adds Attack equal to the
    // Health it gives, on top of its own Attack (owner: a +2/+3 Whisper gives +5 Attack and +3 Health), as part of the
    // Whisper's own grant (temporary like it; a Hum keeps it). Per copy held.
    id: 'rune_runic_transposition',
    tribes: ['dragon'],
    name: 'Runic Transposition',
    cost: 3, // owner 2026-10-23 -1 (was 4)
    epic: true,
    text: '**Whispers** that give a **Dragon** Health also give it that much **Attack**.',
    reward: { kind: 'combatFlag', flag: 'runeRunicTransposition' },
    sets: ['set3'],
  },
  {
    // A `shopSpellFromHand` THRESHOLD (one tick per Shop spell card cast from hand: no Whispers, Gifts, Rubies or
    // reward spells; multi-casts are one play), paying EVERY 3: the run's spell power +1/+1 (the `spells` target).
    id: 'rune_wyrms_hoard',
    tribes: ['dragon'],
    name: "Wyrm's Hoard",
    cost: 3, // owner 2026-10-23 -1 (was 4)
    epic: true,
    text: 'After you cast **3 Shop spells** from hand, permanently improve your **Shop spells** by **+1/+1**.',
    reward: { kind: 'runeThreshold', meter: 'shopSpellFromHand', per: 3, buff: { target: 'spells', attack: 1, health: 1 } },
    sets: ['set3'],
  },
  // ── OWNER BATCH 2026-10-07: the Dragon runes (Epic half) + the Wise Armory. ──
  {
    // A `shout` THRESHOLD paying a named card (`grantCards`, the Deep Feast shape). Cross-phase like the Chorus:
    // combat Shout fires advance the same meter and a mid-fight trip pays the Whelp into the hand.
    // A Brood Whelp's own Shout never counts (owner 2026-12-11, `exceptShoutsFrom`): the Whelps no longer feed themselves.
    id: 'rune_whelps',
    tribes: ['dragon'], // TRIBE GATE: it grants a Dragon
    name: 'Whelps',
    cost: 3,
    epic: true,
    text: "When you trigger **3 Shouts**, get a **Brood Whelp**. (Doesn't count Brood Whelps)",
    previewCards: ['d2_broodwhelp'], // text names it — the forge hover shows the card
    reward: { kind: 'runeThreshold', meter: 'shout', per: 3, grantCards: ['d2_broodwhelp'], exceptShoutsFrom: ['d2_broodwhelp'] },
    sets: ['set2'],
  },
  {
    // A sell-Dragon meter. Every third Dragon sold hands over a PLAIN copy of one of those three, picked off the run
    // cursor: the Voicekeeper minion's and Rune of the Collector's copy rule (base stats, never gilded).
    id: 'rune_voicekeeper',
    tribes: ['dragon'], // TRIBE GATE: the text names Dragons
    name: 'Voicekeeper',
    cost: 2,
    epic: true,
    text: 'When you **Sell** **3 Dragons**, get a copy of one.',
    reward: { kind: 'runeVoicekeeper', per: 3, tribe: 'dragon' },
    sets: ['set2'],
  },
  {
    // A grant rune for a forge-only body (the Rune of Bucky shape). Firebird casts Dragonflame on every Shout.
    id: 'rune_flaming_dragon',
    tribes: ['dragon'], // TRIBE GATE: it grants a Dragon
    name: 'Flaming Dragon',
    cost: 3, // owner 2026-10-23 -1 (was 4)
    epic: true,
    text: 'Get a **Firebird**.',
    previewCards: ['d2_firebird'], // text names it — the forge hover shows the card
    synergy: ['dragon', 'shout', 'spells'], // the text names only the body; its synergies are the Firebird's
    reward: { kind: 'grant', cards: ['d2_firebird'] },
    sets: ['set2'],
  },
  {
    // RUNE-OWNED EQUIPMENT (`runeEquip`): the Egg is held for the rest of the run, never tied to a board body.
    id: 'rune_dragons_egg',
    tribes: ['dragon'], // TRIBE GATE: the text names Dragons
    name: "Dragon's Egg",
    cost: 2,
    epic: true,
    text: "**Equip Dragon's Egg (2):** Discover a **Dragon**.",
    reward: { kind: 'runeEquip', equipmentId: 'dragons_egg' },
    sets: ['set2', 'set3'], // + set3 2026-11-23 (owner Set 3 rune review board: approved carryover)
  },
  {
    // RUNE-OWNED EQUIPMENT (`runeEquip`). No tribe: spells are every run's.
    id: 'rune_wise_armory',
    name: 'Wise Armory',
    cost: 3,
    epic: true,
    text: '**Equip Spell Generator (2):** give your spells **+1/+1** and get a random spell that gives stats.',
    reward: { kind: 'runeEquip', equipmentId: 'spell_generator' },
    sets: ['set2'],
  },
  // ── OWNER BATCH 2026-10-07: the Beast runes (Epic half). ──
  {
    // A `playBeast` THRESHOLD at `per: 1` paying the `tribeBoard` buff: every Beast PLAYED from hand gives the Beasts
    // on your BOARD +6/+6 (the played Beast included, it has landed), permanent, in the Shop. Hand Beasts are not
    // "your Beasts" here (owner ask 2026-10-07: board Beasts; contrast Echoing Shouts' `tribe`, board + hand).
    // Play is a Shop-only action, so there is no combat half.
    id: 'rune_gators_bite',
    tribes: ['beast'], // TRIBE GATE: the text names Beasts
    name: "Gator's Bite",
    cost: 3,
    epic: true,
    text: 'When you play a **Beast**, give your **Beasts +6/+6**.',
    reward: { kind: 'runeThreshold', meter: 'playBeast', per: 1, buff: { target: 'tribeBoard', tribe: 'beast', attack: 6, health: 6 } },
    sets: ['set2'], // owner 2026-10-07: this batch is Set 2 only
  },
  // ── SET 3 DRAGON RUNES, EPIC B (owner 2026-10-21): the four Whisper Epics. All four act in the Shop, where Whispers are
  //    cast from hand; each arms a `questFlags` flag (`combatFlag`, the Open Grave shape) read by the Shop hooks in
  //    sim/whisper.ts. Costs are placeholders pending the owner (none were given). ──
  {
    // The first Whisper cast FROM HAND on each Dragon each turn keeps everything that cast added (stats, Whisper
    // keywords, Seed stacks): Hum's keep, per Dragon (`lastingWordsUsedThisTurn`). A Yazzus / Opened Vault repeat is a
    // second cast, so only the first is kept; a copy cast by anything else (Twin Tongues, Whisp) is not from hand.
    id: 'rune_lasting_words',
    tribes: ['dragon'], // TRIBE GATE: the text names Dragons
    name: 'Lasting Words',
    cost: 4, // owner 2026-10-23 -1 (was 5)
    epic: true,
    text: 'The first **Whisper** you cast from hand on each **Dragon** each turn is permanent.',
    reward: { kind: 'combatFlag', flag: 'runeLastingWords' },
    sets: ['set3'],
  },
  {
    // Every targeted Whisper cast FROM HAND is cast again (a full cast, same multiplier) on a random OTHER friendly
    // Dragon it may legally land on (seeded off the run cursor), once per copy held. No other Dragon: nothing. The copy
    // is not from hand, so it never feeds Lasting Words, Opened Vault or this rune again.
    id: 'rune_twin_tongues',
    tribes: ['dragon'],
    name: 'Twin Tongues',
    cost: 4, // owner 2026-10-23 -1 (was 5)
    epic: true,
    text: '**Whispers** cast from hand also cast on another friendly **Dragon**.',
    reward: { kind: 'combatFlag', flag: 'runeTwinTongues' },
    sets: ['set3'],
  },
  {
    // Get a Shush (its Equip is the Jar of Secrets). Each Jar of Secrets ACTIVATION arms one charge (never more than one
    // waiting); the next Whisper cast from hand spends it and resolves one more time on the same target, per copy held.
    id: 'rune_opened_vault',
    tribes: ['dragon'], // TRIBE GATE: it grants a Dragon
    name: 'Opened Vault',
    cost: 4, // owner 2026-10-23 -1 (was 5)
    epic: true,
    text: 'Get a **Shush**. After you activate **Jar of Secrets**, your next **Whisper** cast from hand casts twice.',
    previewCards: ['d3_shush'],
    reward: { kind: 'multi', rewards: [{ kind: 'grant', cards: ['d3_shush'] }, { kind: 'combatFlag', flag: 'runeOpenedVault' }] },
    sets: ['set3'],
  },
  {
    // The first Dragon sold each turn hands its Whisper stat bonuses (this turn's temporary Whisper stats plus every
    // Whisper stat it has kept for good, `whisperStatBonusesOf`) to your left-most Dragon as a permanent buff.
    id: 'rune_bequeathed_secrets',
    tribes: ['dragon'],
    name: 'Bequeathed Secrets',
    cost: 4, // owner 2026-10-23 -1 (was 5)
    epic: true,
    text: 'The first **Dragon** you **Sell** each turn gives its **Whisper** stat bonuses to your left-most **Dragon** permanently.',
    reward: { kind: 'combatFlag', flag: 'runeBequeathedSecrets' },
    sets: ['set3'],
  },
  // ── DUOS-ONLY EPIC RUNES (owner design 2026-10-30, R-DUOS-RUNES-01). Append only. ──
  {
    id: 'rune_shoutful_bounty',
    name: 'Shoutful Bounty',
    cost: 4,
    epic: true,
    duos: true,
    text: 'When you trigger **2** Shouts, give your teammate a random spell. **(Three per turn)**',
    reward: { kind: 'duosRune', rune: 'shoutfulBounty', per: 2, cap: 3 },
  },
  {
    id: 'rune_echoing_results',
    name: 'Echoing Results',
    cost: 3,
    epic: true,
    duos: true,
    text: 'When you trigger **3** Echoes, give your teammate a random minion. **(Two per turn)**',
    reward: { kind: 'duosRune', rune: 'echoingResults', per: 3, cap: 2 },
  },
  {
    id: 'rune_salesman_of_the_year',
    name: 'Salesman of the Year',
    cost: 3,
    epic: true,
    duos: true,
    text: 'The first **2** minions you **Sell** each turn **Pass** to your teammate.',
    reward: { kind: 'duosRune', rune: 'salesman', uses: 2 },
  },
  {
    id: 'rune_megamimed',
    name: 'Megamimed',
    cost: 4,
    epic: true,
    duos: true,
    text: 'Get a **Megamimic**.',
    previewCards: ['duo_megamimic'],
    reward: { kind: 'grant', cards: ['duo_megamimic'] },
  },
  // ── SET 2 RUNE BATCH, EPIC NEUTRAL (owner 2026-11-12, docs/design/2026-11-12-set2-rune-batch.md). Set 2 only. ──
  {
    // Shop: after every Refresh (the Refresh button, the Open Enrollment site), one minion offer is from the Tier above
    // your Shop (`offerTopShelf`, reducer.ts), per copy held. At the top Tier it does nothing (owner ruling 2026-11-12).
    id: 'rune_top_shelf',
    name: 'Top Shelf',
    cost: 3,
    epic: true,
    text: 'Every Refresh offers **1** minion from the Tier above your Shop. At your top Tier, your **2** right-most offers are always that Tier.', // owner 2026-11-23 (Set 3 rune review): the top-Tier guarantee (was nothing at the top)
    reward: { kind: 'combatFlag', flag: 'runeTopShelf' },
    sets: ['set2', 'set3'], // + set3 2026-11-23 (owner Set 3 rune review board: approved carryover)
  },
  {
    // Combat (Start of Combat rune pass, Twilight repeats it) + its Combat Prowess Shop replay. Renamed from "Opening
    // Act" (owner 2026-11-12: that name belongs to Fi's hero quests).
    id: 'rune_double_bill',
    name: 'Double Bill',
    cost: 4,
    epic: true,
    text: '**Start of Combat:** trigger your left-most and right-most **Shouts**.',
    reward: { kind: 'combatFlag', flag: 'runeDoubleBill' },
    sets: ['set2', 'set3'], // + set3 2026-11-23 (owner Set 3 rune review board: approved carryover)
  },
  {
    id: 'rune_bulwark_line',
    name: 'Bulwark Line',
    cost: 3,
    epic: true,
    text: '**Start of Combat:** give your **Taunt** minions **Ward**.',
    reward: { kind: 'combatFlag', flag: 'runeBulwarkLine' },
    sets: ['set2'],
  },
  {
    // `offerBuyPrice` (reducer.ts): -1 per copy held on every Shop MINION offer (the Starform included), floored at 0.
    id: 'rune_wholesale',
    name: 'Wholesale',
    cost: 4,
    epic: true,
    text: 'Minions in the Shop cost **1** less.',
    reward: { kind: 'combatFlag', flag: 'runeWholesale' },
    sets: ['set2', 'set3'], // + set3 2026-11-23 (owner Set 3 rune review board: approved carryover)
  },
  {
    // Start of Turn after a LOST combat (a draw is not a loss): a minion Discover from your Shop Tier + 1, capped at 7.
    // Owner 2026-11-15: free (was 3 Gold) and 10 Armor the moment it is taken (`armorOnPick`).
    id: 'rune_grudge',
    name: 'Grudge',
    cost: 0,
    epic: true,
    armorOnPick: 10,
    text: 'Gain **10 Armor**. After you lose a combat, **Discover** a minion from the Tier above your Shop. (Up to Tier 7.)',
    reward: { kind: 'combatFlag', flag: 'runeGrudge' },
    sets: ['set2', 'set3'], // + set3 2026-11-23 (owner Set 3 rune review board: approved carryover)
  },
  {
    // Combat: a side-wide budget (1 per copy) per fight; the Ward comes back at once as a normal Ward, so every
    // Ward-loss trigger (Mirror Sheen, Shatterproof) hears it lose again (owner ruling 2026-11-12).
    id: 'rune_bastion',
    name: 'Bastion',
    cost: 4,
    epic: true,
    text: 'The first minion of yours to lose **Ward** each combat gains **Ward**.',
    reward: { kind: 'combatFlag', flag: 'runeBastion' },
    sets: ['set2', 'set3'], // + set3 2026-11-23 (owner Set 3 rune review board: approved carryover)
  },
  {
    id: 'rune_mirror_sheen',
    name: 'Mirror Sheen',
    cost: 3,
    epic: true,
    text: 'When a minion of yours loses **Ward**, it deals damage equal to its Attack to a random enemy.',
    reward: { kind: 'combatFlag', flag: 'runeMirrorSheen' },
    sets: ['set2'],
  },
  // ── SET 2 RUNE BATCH, EPIC TRIBAL (owner 2026-11-12, docs/design/2026-11-12-set2-rune-batch.md). Append only. ──
  {
    // Shop: every mechanic that counts Gold spent counts each Gold x2 (x3 with two copies), owner 2026-11-17 ("all spend
    // mechanics should function in the same way"): the "spend N Gold" meters, the "for each Gold spent this turn" readers
    // (Baby Gastrid, Rope Wrangler, Patch Job, Spending, Ancients), the run counts (Wanderer, Indy, Summit's lock) and the
    // "Spend N Gold" quests. One place: `spendGold` + `countedGoldSpent*` (packages/sim/src/goldSpent.ts). Only the Gold
    // paid and the real economy stats stay real.
    id: 'rune_big_spender',
    tribes: ['dwarf'],
    name: 'Big Spender',
    cost: 4,
    epic: true,
    text: 'Each Gold you spend counts **twice** for everything that counts Gold spent.',
    reward: { kind: 'combatFlag', flag: 'runeBigSpender' },
    sets: ['set2', 'set3'], // + set3 2026-11-23 (owner Set 3 rune review board: approved carryover)
  },
  {
    // Shop: every Dwarf minion bought ticks a run-long meter; each 5th raises max Gold by 1 per copy (`maxGoldBonus`,
    // above the cap). Repeats (owner 2026-11-12). The badge prints the meter and the max Gold given so far.
    id: 'rune_royal_treasury',
    tribes: ['dwarf'],
    name: 'Royal Treasury',
    cost: 4,
    epic: true,
    text: 'When you buy **5** **Dwarves**, gain **+1** maximum Gold.',
    reward: { kind: 'combatFlag', flag: 'runeRoyalTreasury' },
    sets: ['set2', 'set3'], // + set3 2026-11-23 (owner Set 3 rune review board: approved carryover)
  },
  {
    // Combat: Start of Combat, the left-most Beast without Rise gains Rise (Twilight repeats it). Both phases: a Beast
    // that Rises gains +5/+5 (combat-only in a fight, permanent in the Shop).
    id: 'rune_feral_return',
    tribes: ['beast'],
    name: 'Feral Return',
    cost: 4,
    epic: true,
    text: '**Start of Combat:** give your left-most **Beast** **Rise**. **Beasts** that **Rise** gain **+5/+5**.',
    reward: { kind: 'combatFlag', flag: 'runeFeralReturn' },
    sets: ['set2'],
  },
  {
    // Combat: a Beast with a Rally that is chosen as an attack's target fires its Rally (a free Rally, every Rally
    // multiplier folded) as the swing winds up, before the hit.
    id: 'rune_pack_tactics',
    tribes: ['beast'],
    name: 'Pack Tactics',
    cost: 4,
    epic: true,
    text: "Your **Beasts'** **Rallies** also trigger when that Beast is attacked.",
    reward: { kind: 'combatFlag', flag: 'runePackTactics' },
    sets: ['set2'],
  },
  {
    // Combat: a friendly Beast that kills an enemy minion by attacking (the Slaughter kill) fires the left-most Rally.
    id: 'rune_blood_frenzy',
    tribes: ['beast'],
    name: 'Blood Frenzy',
    cost: 4,
    epic: true,
    text: 'When a **Beast** kills a minion, trigger your left-most **Rally**.',
    reward: { kind: 'combatFlag', flag: 'runeBloodFrenzy' },
    sets: ['set2'],
  },
  {
    // Combat: a friendly Demon's attack (as it winds up) or death sends 1 damage to every enemy minion, DEALT BY THAT
    // DEMON (owner 2026-11-13: "Hellfire only counts as Demon damage"): one Demon-damage reaction per landed hit (Rad
    // Rachel, Impossible Todd, Ruinous Lord, Rune of Ruins), the Demon's Pummel, its Execute. The Fel Spikes spray rule.
    id: 'rune_hellfire',
    tribes: ['demon'],
    name: 'Hellfire',
    cost: 3,
    epic: true,
    text: 'When a **Demon** attacks or dies, deal **1** damage to all enemies. This counts as **Demon** damage.',
    reward: { kind: 'combatFlag', flag: 'runeHellfire' },
    sets: ['set2'],
  },
  {
    // Combat (owner rework 2026-11-13): an enemy minion killed by one of YOUR minions (the minion credited with the
    // lethal hit: an attack, Cleave, an Echo / Rally / Bleed it deals, a Hellfire volley) sends its Attack as damage to
    // ONE random enemy minion. 3 times per combat per copy. Its own hit has no minion source, so it cannot chain; a
    // 0-Attack death spends nothing. Not Demon damage.
    id: 'rune_wildfire',
    // Demon tag DROPPED (owner 2026-11-23, Set 3 rune review): any warband's kills feed it, so it is offered in every run.
    name: 'Wildfire',
    cost: 4,
    epic: true,
    text: "When one of your minions kills an enemy, deal that enemy's **Attack** as damage to a random enemy minion. (**3** times per combat.)",
    reward: { kind: 'combatFlag', flag: 'runeWildfire' },
    sets: ['set2', 'set3'], // + set3 2026-11-23 (owner Set 3 rune review board: approved carryover)
  },
  {
    // Owner rework 2026-11-21 (was "Your first Shout each turn also triggers at Start of Combat"): the Shop records the
    // first Shout CARD played from hand this turn (`eldersVoiceShout`: card id, gild, a snapshot of the body). At End
    // of Turn that Shout fires twice through `replayBattlecry`, the body on board if it is still there, else a
    // stand-in whose self-part fizzles. Two ticks per copy, each its own beat; Drakko folds inside the replay, Chronos
    // repeats the End of Turn. Shop-only (no End of Turn runs in combat).
    id: 'rune_elders_voice',
    tribes: ['dragon'],
    name: "Elder's Voice",
    cost: 3,
    epic: true,
    text: '**End of Turn:** Repeat the first **Shout** played from hand this turn twice.',
    reward: { kind: 'runeEldersVoice' },
    sets: ['set2'],
  },
  {
    // The `refresh` meter (the player's Refresh presses) at `per: 3`, paying the Mountain Trade Ruby shower.
    id: 'rune_vein_finder',
    tribes: ['kobold'],
    name: 'Vein Finder',
    cost: 3,
    epic: true,
    text: 'After every **3rd** Refresh, cast a **Ruby** on all your minions.',
    previewCards: ['ruby'],
    reward: { kind: 'runeThreshold', meter: 'refresh', per: 3, rubyAll: true },
    sets: ['set2', 'set3'], // + set3 2026-11-23 (owner Set 3 rune review board: approved carryover)
  },
  {
    // Combat: Start of Combat, 2 PERMANENT Rubies (`playRubyOn(..., permanent)`, the Red Start shape) on every living
    // friendly minion, per copy. Twilight repeats it.
    id: 'rune_gem_rain',
    tribes: ['kobold'],
    name: 'Gem Rain',
    cost: 4,
    epic: true,
    text: '**Start of Combat:** cast **2** permanent **Rubies** on all your minions.',
    previewCards: ['ruby'],
    reward: { kind: 'combatFlag', flag: 'runeGemRain' },
    sets: ['set2', 'set3'], // + set3 2026-11-23 (owner Set 3 rune review board: approved carryover)
  },
  {
    // Owner addition 2026-11-13 (Set 2 batch): the Badger shape. One Immune Iggy (the Set 3 Dragon `d3_iggy`; CARD_INDEX
    // is global, so a Set 2 rune may hand it out) granted ONCE, on pickup, with Ward stamped on THAT copy only
    // (`grantKeywords` writes the fresh BoardCard, never the shared CardDef). A full hand overflows like every grant rune.
    id: 'rune_iggy_iggy',
    tribes: ['dragon'],
    name: 'Iggy Iggy',
    cost: 3,
    epic: true,
    text: 'Get an **Immune Iggy** with **Ward**.',
    previewCards: ['d3_iggy'],
    reward: { kind: 'grant', cards: ['d3_iggy'], grantKeywords: ['DS'] },
    sets: ['set2'],
  },
  {
    // Owner design 2026-11-14 (an EPIC rune, owner change the same day). Gold for Grub's bite on the `anySpell` meter at `per: 1`: every spell cast (a Shop spell, a
    // Gift, a Ruby, the same "spells" the Bubble Crown counts) trips it once, and the payout is the shared
    // `demonConsumeShop` bite (a seeded-random friendly Demon eats a seeded-random Shop minion through `consumeShopMinion`).
    // No Demon or no Shop minion: nothing is eaten and the rune does not fire. One meter per copy held.
    id: 'rune_spell_appetite',
    tribes: ['demon'],
    name: 'Spell Appetite',
    cost: 3,
    epic: true,
    text: 'When you cast a spell, a random friendly **Demon** consumes a minion in the Shop.',
    reward: { kind: 'runeThreshold', meter: 'anySpell', per: 1, demonConsumeShop: 1 },
    sets: ['set2'],
  },
  {
    // Owner design 2026-11-14 (Set 2 Epic Dragon rune). ONE sequence of DIFFERENT spells on the run, shared by the Shop,
    // End of Turn and combat (core `advanceSequence`; the Shop hook `sequencingOnCast`, combat's `spellResolved`). A repeat
    // neither counts nor resets; the 3rd different spell hands over a copy of the FIRST (one per copy held, normal hand
    // cap) and the sequence starts over. Gifts, tokens and Second Draft never join (never copy food).
    id: 'rune_sequencing',
    tribes: ['dragon'],
    name: 'Sequencing',
    cost: 3,
    epic: true,
    text: 'When you cast **3** different spells, get a **copy** of the first one.',
    reward: { kind: 'combatFlag', flag: 'runeSequencing' },
    sets: ['set2', 'set3'], // + set3 2026-11-23 (owner Set 3 rune review board: approved carryover)
  },
  // ── SET 2 EPIC RUNES, owner design 2026-11-23 (R-SET2-EPIC-1123-01..06). Set 2 only. Append only. ──
  {
    // A Mountainbond now, and a RUN-WIDE threshold: every Mountainbond you own (board, hand, found later) pays every 5
    // Gold spent instead of 8 (`goldSpentEvery`, packages/sim/src/recruit.ts, read by `applyGoldSpent` and by both
    // live-text chains). A second copy adds a second Mountainbond; the threshold stays 5.
    id: 'rune_deep_bond',
    tribes: ['dwarf', 'kobold'],
    name: 'Deep Bond',
    cost: 4,
    epic: true,
    text: 'Get a **Mountainbond**. Your **Mountainbonds** only need **5 Gold** spent to trigger.',
    previewCards: ['dw_mountainbond'],
    reward: { kind: 'multi', rewards: [{ kind: 'grant', cards: ['dw_mountainbond'] }, { kind: 'combatFlag', flag: 'runeDeepBond' }] },
    sets: ['set2'],
  },
  {
    // A GILDED Bellringer Voss stamped `noTripleReward` on THAT copy (the BoardCard, never the CardDef): playing it skips
    // `grantGildedPlayRewards` (the Triple Reward and everything that rides it: Midas' Pouch, Membrance x Bonds).
    id: 'rune_golden_bell',
    name: 'Golden Bell',
    cost: 3,
    epic: true,
    text: 'Get a **Gilded Bellringer Voss**. It does not give a **Triple Reward** when played.',
    previewCards: ['n2_bellringer', 'discoverspell'], // the Triple Reward its text names
    reward: { kind: 'grant', grantGolden: ['n2_bellringer'], noTripleReward: true },
    sets: ['set2'],
  },
  {
    // A Party Crasher now, and a RUN-WIDE widen: every Party Crasher this side owns casts its Avenge Rubies on its
    // Kobolds AND its Beasts (a Kobold Beast once). Combat (`avengePlayRubies` reads `uninvitedGuestsFor`); rides the
    // snapshot's `questMods`, so an opponent's Party Crasher widens too.
    id: 'rune_uninvited_guests',
    tribes: ['kobold', 'beast'],
    name: 'Uninvited Guests',
    cost: 4,
    epic: true,
    text: 'Get a **Party Crasher**. **Party Crashers** also cast their **Rubies** on your **Beasts**.',
    previewCards: ['k_gemstorm', 'ruby'],
    reward: { kind: 'multi', rewards: [{ kind: 'grant', cards: ['k_gemstorm'] }, { kind: 'combatFlag', flag: 'runeUninvitedGuests' }] },
    sets: ['set2'],
  },
  {
    // Golden Bell's shape on the Dragon side: a Gilded Transcendant with no Triple Reward on play.
    id: 'rune_gilded_wings',
    tribes: ['dragon'],
    name: 'Gilded Wings',
    cost: 3,
    epic: true,
    text: 'Get a **Gilded Transcendant**. It does not give a **Triple Reward** when played.',
    previewCards: ['d2_transcendence', 'discoverspell'], // the Triple Reward its text names
    reward: { kind: 'grant', grantGolden: ['d2_transcendence'], noTripleReward: true },
    sets: ['set2'],
  },
  {
    // Shop: the first 3 TARGETED spells cast from hand each turn (a Shop spell with a target, a Ruby, an aimed Clue /
    // Tower Shield / Whisper: Yazzus' set) cast twice, one extra cast per copy held. The Hunch x Bonds shape
    // (`doubleTapCastMult` / `noteDoubleTapCast`, packages/sim/src/recruit.ts). From hand only, like every cast
    // multiplier (the from-hand gate, owner 2026-09-24), so it has no combat half.
    id: 'rune_double_tap',
    name: 'Double Tap',
    cost: 4,
    epic: true,
    text: 'The first **3** targeted spells you cast each turn cast **twice**.',
    reward: { kind: 'combatFlag', flag: 'runeDoubleTap' },
    sets: ['set2'],
  },
  {
    // A Spellmaiden token (`n2_spellmaiden`, cards/set2/neutral.ts): selling it multiplies the run's Shop spell power.
    id: 'rune_spellmaiden',
    name: 'Spellmaiden',
    cost: 3,
    epic: true,
    text: 'Get a **Spellmaiden**.',
    previewCards: ['n2_spellmaiden'],
    reward: { kind: 'grant', cards: ['n2_spellmaiden'] },
    sets: ['set2'],
  },
  // ── FURLBOGGEN + HUNTSMAN, owner design 2026-11-23 (R-WIZENED-1123-03 / -04). Set 2 and Set 3. Append only. ──
  {
    // A Furlboggen token (`k_furlboggen`, cards/set2/kobolds.ts).
    id: 'rune_furlboggen',
    tribes: ['kobold'], // TRIBE GATE (the standing Ruby ruling, owner 2026-09-18): a Ruby rune is Kobold-related
    name: 'Furlboggen',
    cost: 4,
    epic: true,
    text: 'Get a **Furlboggen**.',
    previewCards: ['k_furlboggen'],
    reward: { kind: 'grant', cards: ['k_furlboggen'] },
    sets: ['set2', 'set3'],
  },
  {
    // A Huntsman token (`n2_huntsman`, cards/set2/neutral.ts).
    id: 'rune_huntsman',
    name: 'Huntsman',
    cost: 3,
    epic: true,
    text: 'Get a **Huntsman**.',
    previewCards: ['n2_huntsman'],
    reward: { kind: 'grant', cards: ['n2_huntsman'] },
    sets: ['set2', 'set3'],
  },
  // ── CASCADES, BEASTS (owner design 2026-11-29). Cascades only. Append only. ──
  {
    // A Griff now (`b2_griff`, cards/set5/beasts.ts: it summons itself from your hand when a friendly Beast dies in
    // combat), and a RUN-WIDE widen: every Griff in your hand may be summoned TWICE per combat instead of once
    // (`handSummonOnDeath` in simulate.ts reads the flag; it rides the snapshot's `questMods`, so an opponent's Griff
    // gets it too). A second copy adds a second Griff; the cap stays two.
    id: 'rune_griffs_nest',
    tribes: ['beast'],
    name: "Griff's Nest",
    cost: 3,
    epic: true,
    text: 'Get a **Griff**. **Griff** can be summoned **twice** per combat.',
    previewCards: ['b2_griff'],
    reward: { kind: 'multi', rewards: [{ kind: 'grant', cards: ['b2_griff'] }, { kind: 'combatFlag', flag: 'runeGriffsNest' }] },
    sets: ['set2', 'set5'], // Cascades, and The Outskirts since 2026-12-10 (owner: "add the griff rune to the outskirts")
  },
  // ── OWNER DESIGN 2026-12-10: three new Epic runes. The Outskirts (and Cascades through its rules). Append only. ──
  {
    // MAMA DRAKE: every Shop spell cast (R-SHOPSPELL-01, the Runic Hoard's call sites) gives every minion on your board
    // +4 Health, per copy. Shop only.
    id: 'rune_mama_drake',
    name: 'Mama Drake',
    cost: 3,
    epic: true,
    text: 'When you cast a **Shop Spell**, give your minions **+4 Health**.',
    reward: { kind: 'combatFlag', flag: 'runeMamaDrake' },
    sets: ['set2'],
  },
  {
    // SHARPENED MUGS: Sharpened's rule (Cascades Basic, +2) at +3, for The Outskirts. Both phases, once per Attack gain on
    // a BOARD Dwarf, per copy; Health-only and latched, so it cannot loop. Withheld from Cascades (`SETS.set5.runes.exclude`),
    // which has Sharpened.
    id: 'rune_sharpened_mugs',
    tribes: ['dwarf'],
    name: 'Sharpened Mugs',
    cost: 3,
    epic: true,
    text: 'When a **Dwarf** gains Attack, give it **+3 Health**.',
    reward: { kind: 'combatFlag', flag: 'runeSharpenedMugs' },
    sets: ['set2'],
  },
  {
    // SYMPHONY: a Conductor now, and every Conductor Shout the run fires resolves twice (both phases).
    id: 'rune_symphony',
    name: 'Symphony',
    cost: 4,
    epic: true,
    text: 'Get a **Conductor**. Your **Conductors** trigger twice.',
    previewCards: ['n2_conductor'],
    reward: { kind: 'multi', rewards: [{ kind: 'grant', cards: ['n2_conductor'] }, { kind: 'combatFlag', flag: 'runeSymphony' }] },
    sets: ['set2'],
  },
];

/**
 * THE RUNE ARCHIVE (owner 2026-08-04) — the rune counterpart of `cards/archive.ts`: removed from play, not
 * from code. An archived rune is in NEITHER forge stock, so it can never be offered — but it stays in
 * `RUNE_INDEX`, so a saved run that already owns it keeps its badge, text and reward machinery.
 * Brokerage went in alongside its subject: Ruby Broker was archived the same day.
 */
export const ARCHIVED_RUNES: RuneDef[] = [
  // ── 2026-12-10 owner balance: the AMPLIFIED Equipment state is shelved for now, so every rune that grants it is
  //    archived (Amplification, Grand Workshop, Empty Hands). The Amplified machinery stays in the engine. ──
  {
    // ARCHIVED 2026-12-10 (owner: "drop the amplified effect for now ... archive any cards/minions/runes that amplify
    // equipment"). Moved verbatim apart from `sets: []`. Its id still resolves for a saved run that owns it.
    // AMPLIFIED is a new Equipment STATE (owner design 2026-09-16): the charge indicator turns BLUE while an
    // Equipment holds a stack; the stack is spent by the next activation, which then triggers twice. The End-of-Turn
    // pass marks every held Equipment the player did not activate (`amplifyUnactivated`). The text is the owner's
    // one-liner (2026-09-18) — what Amplified MEANS (triggers twice, no extra Gold, max 1) is the glossary pill's job.
    id: 'rune_amplification',
    name: 'Amplification',
    cost: 3, // owner 2026-10-23 -1 (was 4)
    text: '**Equipment** you do not use becomes **Amplified**.',
    reward: { kind: 'runeAmplification' },
    sets: [], // archived; was: sets: ['set3']
  },
  {
    // ARCHIVED 2026-12-10 (owner: "drop the amplified effect for now ... archive any cards/minions/runes that amplify
    // equipment"). Moved verbatim apart from `sets: []`. Its id still resolves for a saved run that owns it.
    // Amplify = the Amplified state Rune of Amplification introduces (one stack per Equipment; triggers twice).
    id: 'rune_grand_workshop',
    name: 'Grand Workshop',
    cost: 5, // owner 2026-10-23 -1 (was 6)
    epic: true,
    text: '**Amplify** your Equipment. **Start of Turn:** repeat this.',
    reward: { kind: 'runeGrandWorkshop' },
    sets: [], // archived; was: sets: ['set3']
  },
  {
    // ARCHIVED 2026-12-10 (owner: "drop the amplified effect for now ... archive any cards/minions/runes that amplify
    // equipment"). Moved verbatim apart from `sets: []`. Its id still resolves for a saved run that owns it.
    // The Discover is filtered to Equip minions; the PICK's card id joins `equipmentFreeCards`, so that card's
    // Equipment costs 0 for the run — sold and re-bought included (owner note 2026-09-16: by CARD) — and is
    // PERMANENTLY Amplified (owner 2026-09-18): every activation triggers twice, no stack ever spent
    // (`equipmentAmplifiedCards`, read beside the per-id stack).
    id: 'rune_empty_hands',
    name: 'Empty Hands',
    cost: 3, // owner 2026-10-23 -1 (was 4)
    epic: true,
    text: '**Discover** an Equip minion. Its Equipment costs **0** and is **Amplified** permanently.',
    reward: { kind: 'runeEmptyHands' },
    sets: [], // archived; was: sets: ['set3']
  },
  // ── 2026-10-13 owner Set 3 batch: Rune of the Red Storm and Rune of Storming Veins archived (both Set-3-only; their
  //    Veinstorm left set 3). Rune of the Living Geode is shared with live Set 2, so it only left Set 3 (`sets`). ──
  {
    // ARCHIVED 2026-10-13 (owner Set 3 batch: "archive them"). Was a Basic rune. Moved verbatim apart from `sets: []`.
    // A Veinstorm on pickup, then every Veinstorm CAST (any caster; hooked in `castSpell`, once per resolution)
    // also casts a Ruby on 2 random friendly Kobolds. Veinstorm has no combat cast, so this is a Shop rune.
    id: 'rune_red_storm',
    tribes: ['kobold'],
    name: 'Red Storm',
    cost: 3, // owner 2026-10-23 -1 (was 4)
    text: 'Get a **Veinstorm**. **Veinstorms** also cast a **Ruby** on **2** friendly **Kobolds**.',
    previewCards: ['veinstorm', 'ruby'],
    reward: { kind: 'runeRedStorm' },
    sets: [], // history: was ['set3'] (Set 3 only); archived 2026-10-13
  },
  {
    // ARCHIVED 2026-10-13 (owner Set 3 batch: "archive them"). Was an Epic rune. Moved verbatim apart from `sets: []`.
    // A Veinstorm on pickup; a Veinstorm cast FROM HAND casts 2 additional times (added like every "additional
    // time" multiplier, R-MULT-06: a cast by a minion, rune or Equipment resolves once). +2 per copy held.
    id: 'rune_storming_veins',
    tribes: ['kobold'],
    name: 'Storming Veins',
    cost: 3, // owner 2026-10-23 -1 (was 4)
    epic: true,
    text: 'Get a **Veinstorm**. **Veinstorms** cast **2 additional** times from hand.',
    previewCards: ['veinstorm'],
    reward: { kind: 'runeStormingVeins', extra: 2 },
    sets: [], // history: was ['set3'] (Set 3 only); archived 2026-10-13
  },
  // ── 2026-10-07 owner balance batch: fourteen runes archived from EVERY set (owner: "archive everywhere"). Defs
  //    verbatim apart from `sets: []` (the old tag is kept in the comment as history), so a saved run or replay that
  //    holds one keeps its badge, text and reward machinery through `RUNE_INDEX`. ──
  {
    // ARCHIVED 2026-10-07 (owner balance batch: "archive everywhere", all sets). Was a Basic rune. Moved verbatim.
    // NB: Resonance Idol is ARCHIVED (owner call 2026-08-19) — it is out of the draw pool, so this rune is the
    // ONLY way to obtain one. Deliberate, and the exception to the archive rule in `cards/archive.ts` that a
    // reward must not name an archived id: here the reward IS the point. Archived cards still resolve through
    // `CARD_INDEX`, so the grant works.
    id: 'rune_ruby_resonance',
    tribes: ['kobold'], // TRIBE GATE (owner tag pass 2026-09-18): the text names the tribe / its Rubies, Ales, Attachments, Imps, or it grants that tribe's minion
    name: 'Ruby Resonance',
    cost: 2, // owner 2026-10-23 -1 (was 3)
    text: 'Get a **Resonance Idol**.',
    previewCards: ['k_resonance'],
    reward: { kind: 'grant', cards: ['k_resonance'] },
    sets: [], // history: was ['set2'] (CUT FROM SET 3 (owner 2026-09-25: not on the owner's Set 3 rune list)); archived 2026-10-07
  },
  {
    // ARCHIVED 2026-10-07 (owner balance batch: "archive everywhere", all sets). Was a Basic rune. Moved verbatim.
    // Cross-currency smuggling: each turn, the first Ruby pays an Ale and the first Ale pays a Ruby.
    id: 'rune_contraband',
    tribes: ['kobold'], // TRIBE GATE (owner 2026-09-18): a Ruby rune is Kobold-related — Rubies come from Kobolds
    name: 'Contraband',
    cost: 2, // owner 2026-10-23 -1 (was 3); balance 9/23 (was 6)
    text: 'The first **Ruby** you cast each turn gives you a random **Dwarven Ale**. The first **Dwarven Ale** you cast gives you a **Ruby**.',
    previewCards: ['ruby'], // text names it — the forge hover shows the card
    reward: { kind: 'runeContraband' },
    sets: [], // history: was ['set2'] (CUT FROM SET 3 (owner 2026-09-24: named in the Set 3 rune cut list)); archived 2026-10-07
  },
  {
    // ARCHIVED 2026-10-07 (owner balance batch: "archive everywhere", all sets). Was a Basic rune. Moved verbatim.
    // Rubies are ordinary Set 2 cards, so "get 5 Rubies" is a plain card grant.
    id: 'rune_gemcutting',
    tribes: ['kobold'], // TRIBE GATE (owner 2026-09-18): a Ruby rune is Kobold-related — Rubies come from Kobolds
    name: 'Gemcutting',
    cost: 1, // 4 → 1 (owner 2026-08-02)
    // Rubies minted at a FIXED line, not the run's 1/1+bonus line (owner sheet 2026-07-31). Balance 9/23: 6 at +4/+4 (was 5 at +3/+3).
    text: 'Get **6 Rubies** that give **+4/+4**.',
    previewCards: ['ruby'], // names Rubies — forge hover shows the live Ruby (audit 2026-08-06)
    reward: { kind: 'mintRubies', count: 6, attack: 4, health: 4 },
    sets: [], // history: was ['set2'] (CUT FROM SET 3 (owner 2026-09-24: named in the Set 3 rune cut list)); archived 2026-10-07
  },
  {
    // ARCHIVED 2026-10-07 (owner balance batch: "archive everywhere", all sets). Was a Basic rune. Moved verbatim.
    // The Engraving's shape with a MOVING axis: the same `gainRubyBonus` carry-back, but which half it feeds
    // flips at every turn setup. The axis in force rides into combat on the mod (see `runeShiftingFacets`),
    // so a fight always resolves the axis the shop was showing.
    id: 'rune_shifting_facets',
    tribes: ['kobold'], // TRIBE GATE (owner 2026-09-18): a Ruby rune is Kobold-related — Rubies come from Kobolds
    name: 'Shifting Facets',
    cost: 2, // owner 2026-10-23 -1 (was 3)
    text: '**Avenge (3):** improve your **Rubies** by **+1 Health**. Each turn this **alternates** between Health and Attack.',
    previewCards: ['ruby'],
    reward: { kind: 'combatFlag', flag: 'runeShiftingFacets' },
    sets: [], // history: was ['set2'] (CUT FROM SET 3 (owner 2026-09-24: named in the Set 3 rune cut list)); archived 2026-10-07
  },
  {
    // ARCHIVED 2026-10-07 (owner balance batch: "archive everywhere", all sets). Was a Basic rune. Moved verbatim.
    // Balance 9/23: the FIRST Ruby cast each turn pays 3 Gold NOW (`grantGold` + `oncePerTurn`; was 5 Rubies in a
    // turn → 3 Gold next turn). A per-1 meter, so the badge reads 1/1 once it has paid this turn.
    id: 'rune_gem_dividend',
    tribes: ['kobold'], // TRIBE GATE (owner 2026-09-18): a Ruby rune is Kobold-related — Rubies come from Kobolds
    name: 'Gem Dividend',
    cost: 2, // owner 2026-10-23 -1 (was 3)
    text: 'When you cast a **Ruby**, gain **3 Gold**. (Once per turn.)',
    previewCards: ['ruby'],
    reward: { kind: 'runeThreshold', meter: 'castRuby', per: 1, grantGold: 3, oncePerTurn: true },
    sets: [], // history: was ['set2'] (CUT FROM SET 3 (owner 2026-09-25: not on the owner's Set 3 rune list)); archived 2026-10-07
  },
  {
    // ARCHIVED 2026-10-07 (owner balance batch: "archive everywhere", all sets). Was an Epic rune. Moved verbatim.
    // The two currencies feed each other's power, one step per turn each.
    id: 'rune_gemscript',
    tribes: ['kobold'], // TRIBE GATE (owner 2026-09-18): a Ruby rune is Kobold-related — Rubies come from Kobolds
    name: 'Gemscript',
    cost: 3, // owner 2026-10-23 -1 (was 4)
    epic: true,
    text: 'The first **Shop spell** you cast each turn gives your **Rubies +1/+1**. The first **Ruby** you cast gives your **Shop spells +1/+1**.',
    previewCards: ['ruby'], // text names it — the forge hover shows the card
    reward: { kind: 'runeGemscript' },
    sets: [], // history: was ['set2'] (CUT FROM SET 3 (owner 2026-09-25: not on the owner's Set 3 rune list)); archived 2026-10-07
  },
  {
    // ARCHIVED 2026-10-07 (owner balance batch: "archive everywhere", all sets). Was an Epic rune. Moved verbatim.
    id: 'rune_gemstorm',
    tribes: ['kobold'], // TRIBE GATE (2026-09-10): the text names kobolds on the board
    name: 'Gemstorm',
    cost: 2,
    epic: true,
    text: '**Avenge (2):** cast **2 Rubies** on each friendly **Kobold**.',
    previewCards: ['ruby'], // names Rubies — forge hover shows the live Ruby (audit 2026-08-06)
    reward: { kind: 'combatFlag', flag: 'runeGemstorm', amount: 2 },
    sets: [], // history: was ['set2'] (CUT FROM SET 3 (owner 2026-09-25: not on the owner's Set 3 rune list)); archived 2026-10-07
  },
  {
    // ARCHIVED 2026-10-07 (owner balance batch: "archive everywhere", all sets). Was an Epic rune. Moved verbatim.
    id: 'rune_redirection',
    tribes: ['kobold'], // TRIBE GATE (owner 2026-09-18): a Ruby rune is Kobold-related — Rubies come from Kobolds
    name: 'Redirection',
    cost: 3, // owner 2026-10-23 -1 (was 4)
    epic: true,
    text: 'Rubies played on your **left-most** minion also cast on your **right-most** minion.',
    previewCards: ['ruby'], // names Rubies — forge hover shows the live Ruby (audit 2026-08-06)
    reward: { kind: 'runeRedirection' },
    sets: [], // history: was ['set2'] (CUT FROM SET 3 (owner 2026-09-24: named in the Set 3 rune cut list)); archived 2026-10-07
  },
  {
    // ARCHIVED 2026-10-07 (owner balance batch: "archive everywhere", all sets). Was an Epic rune. Moved verbatim.
    id: 'rune_ruby_shrapnel',
    tribes: ['kobold'], // TRIBE GATE (owner 2026-09-18): a Ruby rune is Kobold-related — Rubies come from Kobolds
    name: 'Ruby Shrapnel',
    cost: 4, // owner 2026-10-23 -1 (was 5)
    text: 'When a **Ruby**-buffed minion dies, split its Ruby bonus stats among your surviving minions.',
    previewCards: ['ruby'],
    epic: true,
    reward: { kind: 'combatFlag', flag: 'runeRubyShrapnel' },
    sets: [], // history: was ['set2'] (CUT FROM SET 3 (owner 2026-09-24: named in the Set 3 rune cut list)); archived 2026-10-07
  },
  {
    // ARCHIVED 2026-10-07 (owner balance batch: "archive everywhere", all sets). Was a Basic rune. Moved verbatim.
    id: 'rune_last_call',
    tribes: ['dwarf'], // TRIBE GATE (owner tag pass 2026-09-18): the text names the tribe / its Rubies, Ales, Attachments, Imps, or it grants that tribe's minion
    name: 'Last Call',
    cost: 2, // owner balance 2026-08-11 (1 → 2)
    text: '**Avenge (4):** get **2 random Dwarven Ales**.', // owner 2026-08-11 (was Avenge 3 / 1 Ale)
    reward: { kind: 'combatFlag', flag: 'runeLastCall' },
    sets: [], // history: was ['set2'] (CUT FROM SET 3 (owner 2026-09-24: named in the Set 3 rune cut list)); archived 2026-10-07
  },
  {
    // ARCHIVED 2026-10-07 (owner balance batch: "archive everywhere", all sets). Was an Epic rune. Moved verbatim.
    // Rides the run's single gold-GAIN chokepoint (`gainGold`), added for this rune — Gold was credited in a
    // dozen places, and wiring eleven would have shipped a rune that silently misses the twelfth.
    id: 'rune_profit_sharing',
    tribes: ['dwarf'], // TRIBE GATE (2026-09-10): the text names dwarfs on the board
    name: 'Profit Sharing',
    cost: 3, // owner 2026-10-23 -1 (was 4)
    epic: true,
    text: 'Whenever you **gain Gold**, give your **Dwarves +3/+3**.',
    reward: { kind: 'runeProfitSharing', tribe: 'dwarf', attack: 3, health: 3 },
    sets: [], // history: was ['set2', 'set3'] (Dwarves // + set3 2026-09-14 (rune roster handoff: mechanically compatible carryover)); archived 2026-10-07
  },
  {
    // ARCHIVED 2026-10-07 (owner balance batch: "archive everywhere", all sets). Was an Epic rune. Moved verbatim.
    // The Chef banks what it handed out each shop turn; this rune spends LAST turn's total as a combat Rally.
    // Per-instance, so two Chefs each pay their own tally.
    id: 'rune_chef',
    tribes: ['dwarf'], // TRIBE GATE (2026-09-10): the text names dwarfs on the board
    name: 'Chef',
    cost: 4, // owner 2026-10-23 -1 (was 5); balance 9/23 (was 6)
    epic: true,
    text: 'Your **Chef Gary Toasts** gain **Rally:** buff **another** random Dwarf for the combined stats this granted last turn.',
    previewCards: ['dw_chef'], // text names it — the forge hover shows the card
    reward: { kind: 'combatFlag', flag: 'runeChef' },
    sets: [], // history: was ['set2'] (CUT FROM SET 3 (owner 2026-09-24: named in the Set 3 rune cut list)); archived 2026-10-07
  },
  {
    // ARCHIVED 2026-10-07 (owner balance batch: "archive everywhere", all sets). Was an Epic rune. Moved verbatim.
    // Two stacked `shoutRepeat: always` grants — the reward stacks by design (see the reducer branch), so this
    // is +2 triggers rather than a new flag. Rune of the Choir is the +1 version at a lower cost.
    id: 'rune_blasting_voices',
    name: 'Blasting Voices',
    cost: 5, // owner 2026-10-23 -1 (was 6)
    epic: true,
    text: 'Your **Shouts** trigger **2 extra times** in combat.',
    reward: { kind: 'multi', rewards: [{ kind: 'shoutRepeat', scope: 'always' }, { kind: 'shoutRepeat', scope: 'always' }] },
    sets: [], // history: was ['set1', 'set2'] (CUT FROM SET 3 (owner 2026-09-25: not on the owner's Set 3 rune list)); archived 2026-10-07
  },
  {
    // ARCHIVED 2026-10-07 (owner balance batch: "archive everywhere", all sets). Was a Basic rune. Moved verbatim.
    id: 'rune_last_word',
    tribes: ['dragon'], // TRIBE GATE (2026-09-10): the text names dragons on the board
    name: 'Last Word',
    cost: 2, // balance 9/23 (was 4)
    text: 'The first **Dragon** with a **Shout** you **Sell** each turn triggers its Shout before being sold.',
    reward: { kind: 'runeLastWord' },
    sets: [], // history: was ['set1', 'set2'] (CUT FROM SET 3 (owner 2026-09-24: its tribe is not in Set 3)); archived 2026-10-07
  },
  // ── 2026-09-24 owner rulings: the two runes the Set 3 cut left in no set, archived ("remove them"). ──
  {
    // ARCHIVED 2026-09-24 (owner rulings: "remove them" — in no set after the Set 3 rune cuts). Was a Basic rune.
    // "After every third Spirit you play" = the threshold engine on a `playSpirit` meter (progress carries across
    // turns, like the Dragon's Pantry), paying the HAND (`target: 'hand'`).
    id: 'rune_full_hand',
    tribes: ['spirit'],
    name: 'Full Hand',
    cost: 3, // owner 2026-10-23 -1 (was 4)
    text: 'After every **3rd** Spirit you play, give the minions in your hand **+4/+4**.',
    reward: { kind: 'runeThreshold', meter: 'playSpirit', per: 3, buff: { target: 'hand', attack: 4, health: 4 } },
    sets: [], // history: cut from Set 3 2026-09-24 (it was Set-3-only), then archived the same day
  },
  {
    // ARCHIVED 2026-09-24 (owner rulings: "remove them" — in no set after the Set 3 rune cuts). Was an Epic rune.
    // Settled at combat carry-back off the `reborn` events of friendly Undead (the Rise that returned; a
    // board-full Rise that stayed dead is not a Rise). Needs a Starform standing after the fight. +15/+15 per
    // Rise per copy held. `tribes` is any-of: offered when EITHER tribe rolled.
    id: 'rune_grave_orbit',
    name: 'Grave Orbit',
    cost: 4, // owner 2026-10-23 -1 (was 5)
    epic: true,
    tribes: ['undead', 'celestial'],
    text: 'After combat, give your Starform **+15/+15** for each friendly **Undead** that Rose.',
    previewCards: ['ce3_starform'], // the text names the token — the forge hover shows it
    reward: { kind: 'runeGraveOrbit', attack: 15, health: 15 },
    sets: [], // history: cut from Set 3 2026-09-24 (it was Set-3-only), then archived the same day
  },
  {
    // ARCHIVED 2026-09-24 (owner beast/dragon batch: Moonhowl Mentor archived with its set-2 runes). Was an Epic rune.
    // Shares the Moonhowl Mentor's per-turn teach ceiling rather than owning its own, so holding both raises the
    // cap instead of the two firing independently.
    id: 'rune_white_wolf',
    name: 'White Wolf',
    cost: 3, // owner 2026-10-23 -1 (was 4)
    epic: true,
    text: 'Once per turn, when you **buy a Shop spell**, teach it to a **Mage-Pup**.',
    previewCards: ['b2_magepup'], // text names it — the forge hover shows the card
    reward: { kind: 'runeWhiteWolf' },
    sets: ['set2'], // Mage-Pup is a set-2 Beast token
  },
  // ── 2026-09-23 owner archive batch ("Balance 9/23: archives and Picnic") — eleven runes retired from EVERY
  //    set's forge stock in one pass (owner: "archive rune of emberline from all sets", "archive centerline", …).
  //    Each def is verbatim, so a saved run or replay that holds one keeps its badge, text and reward machinery
  //    through `RUNE_INDEX`; `sets` / `tribes` tags are kept as history (an archived rune is in no forge anyway).
  {
    // ARCHIVED 2026-09-23 (owner, Balance 9/23). Rune of Emberline.
    id: 'rune_emberline',
    tribes: ['demon'], // TRIBE GATE (2026-09-10): Imps are Demons (owner 2026-09-10)
    name: 'Emberline',
    cost: 2, // owner 2026-10-23 -1 (was 3)
    text: 'The first **Imp** that dies each combat gives its stats to the next Imp you summon.',
    previewCards: ['impscrap'],
    reward: { kind: 'combatFlag', flag: 'runeEmberline' },
  },
  {
    // ARCHIVED 2026-09-23 (owner, Balance 9/23). Rune of the Centerline.
    id: 'rune_centerline',
    name: 'Centerline',
    cost: 2, // owner 2026-10-23 -1 (was 3)
    text: '**Start of Combat:** if your **end minions** have different types, give your **middle** minion **Ward** and **Critical Strike**.',
    reward: { kind: 'combatFlag', flag: 'runeCenterline' },
  },
  {
    // ARCHIVED 2026-09-23 (owner, Balance 9/23). Rune of the Cindergem.
    id: 'rune_cindergem',
    tribes: ['demon'], // TRIBE GATE (2026-09-10): Imps are Demons (owner 2026-09-10)
    name: 'Cindergem',
    cost: 3, // owner 2026-10-23 -1 (was 4)
    text: 'Every **3 Rubies** you cast, improve your **Imps by +4/+4**.',
    previewCards: ['impscrap'], // text names it — the forge hover shows the card
    reward: { kind: 'runeThreshold', meter: 'castRuby', per: 3, buff: { target: 'imps', attack: 4, health: 4 } },
    sets: ['set2'], // Rubies
  },
  {
    // ARCHIVED 2026-09-23 (owner, Balance 9/23). Rune of the Second Litter.
    id: 'rune_second_litter',
    tribes: ['beast'], // TRIBE GATE (2026-09-10): the text names beasts on the board
    name: 'Second Litter',
    cost: 2, // owner balance 2026-08-11
    text: 'The first **Beast** summoned each combat summons **another copy**.',
    reward: { kind: 'combatFlag', flag: 'runeSecondLitter' },
  },
  {
    // ARCHIVED 2026-09-23 (owner, Balance 9/23). Rune of the Spare Chair.
    id: 'rune_spare_chair',
    name: 'Spare Chair',
    cost: 3, // owner 2026-10-23 -1 (was 4)
    text: 'If you begin combat with exactly **6 minions**, the first minion you summon gains **Ward** and attacks immediately.',
    reward: { kind: 'combatFlag', flag: 'runeSpareChair' },
  },
  {
    // ARCHIVED 2026-09-23 (owner, Balance 9/23). Rune of Moonhowl.
    id: 'rune_moonhowl',
    name: 'Moonhowl',
    cost: 4, // owner 2026-10-23 -1 (was 5)
    text: 'Your **Mage-Pups** gain "**Echo:** cast the Shop spell this learned."',
    previewCards: ['b2_magepup'],
    epic: true,
    reward: { kind: 'combatFlag', flag: 'runeMoonhowl' },
    sets: ['set2'],
  },
  {
    // ARCHIVED 2026-09-23 (owner, Balance 9/23). Rune of Taurus.
    // Owner add 2026-08-02: the set-1 Taurus (T6, Engraves its neighbors), rune-granted — same named-minion
    // shape as Rune of Yazzus. Grants from CARD_INDEX, so it works regardless of the run's pinned set.
    id: 'rune_taurus',
    name: 'Taurus',
    cost: 3,
    epic: true,
    text: 'Get a **Taurus**.',
    reward: { kind: 'grant', cards: ['taurus'] },
  },
  {
    // ARCHIVED 2026-09-23 (owner, Balance 9/23). Rune of the Ashen Heir.
    id: 'rune_ashen_heir',
    tribes: ['demon'], // TRIBE GATE (owner tag pass 2026-09-18): the text names the tribe / its Rubies, Ales, Attachments, Imps, or it grants that tribe's minion
    name: 'Ashen Heir',
    cost: 4, // owner 2026-10-23 -1 (was 5)
    text: 'Get an **Ashen Heir**.',
    previewCards: ['ashen_heir'],
    epic: true,
    reward: { kind: 'grant', cards: ['ashen_heir'] },
  },
  {
    // ARCHIVED 2026-09-23 (owner, Balance 9/23). Rune of the Old Pack.
    id: 'rune_old_pack',
    tribes: ['beast'], // TRIBE GATE (2026-09-10): the text names beasts on the board
    name: 'Old Pack',
    cost: 5, // owner 2026-10-23 -1 (was 6)
    epic: true,
    text: 'The first **Beast** you **Resummon** each combat returns with its **full stats**.',
    reward: { kind: 'combatFlag', flag: 'oldPack' },
  },
  {
    // ARCHIVED 2026-09-23 (owner, Balance 9/23). Rune of the Open Market.
    id: 'rune_open_market',
    name: 'Open Market',
    cost: 2,
    epic: true,
    text: 'The first time you **Consume a Shop minion** each turn, give your **Shop +3/+3** permanently.',
    reward: { kind: 'runeOpenMarket', attack: 3, health: 3 },
    sets: ['set2', 'set3'], // Shop-minion Consume is a set-2 Demon mechanic // + set3 2026-09-14 (rune roster handoff: mechanically compatible carryover)
  },
  {
    // ARCHIVED 2026-09-23 (owner, Balance 9/23). Rune of the Warpath.
    // Owner add 2026-08-02: an extra attack every round, paid for by board ORDER — the two ends of your line.
    id: 'rune_warpath',
    name: 'Warpath',
    cost: 4, // owner 2026-10-23 -1 (was 5)
    epic: true,
    text: 'After your **left-most** minion attacks, your **right-most** minion attacks.',
    reward: { kind: 'combatFlag', flag: 'runeWarpath' },
  },
  // ── 2026-08-18 owner archive batch (each retired alongside its now-archived subject minion) ──────────────
  {
    // ARCHIVED 2026-08-18 (owner). Was an Epic rune. Quil (b2_quil) itself stays in the pool.
    id: 'rune_wildscript',
    name: 'Wildscript',
    cost: 4, // owner 2026-10-23 -1 (was 5)
    epic: true,
    text: 'Get a **Quil**.',
    previewCards: ['b2_quil'],
    reward: { kind: 'grant', cards: ['b2_quil'] },
  },
  {
    // ARCHIVED 2026-08-18 (owner) — Water Dragon archived
    id: 'rune_flooded_vault',
    name: 'Flooded Vault',
    cost: 4, // owner 2026-10-23 -1 (was 5)
    text: "When **Water Dragon’s** Avenge triggers, also cast the **left-most spell** in your hand without consuming it.",
    previewCards: ['d2_curator'],
    reward: { kind: 'combatFlag', flag: 'runeFloodedVault' },
    sets: ['set2'],
  },
  {
    // ARCHIVED 2026-08-18 (owner) alongside Imp Wrangler (dm_wrangler).
    id: 'rune_wrangler',
    name: 'Wrangler',
    cost: 2, // owner 2026-10-23 -1 (was 3)
    text: 'Get an **Imp Wrangler**. Imps summoned by your **Imp Wranglers** have **Ward** and **Taunt**.',
    previewCards: ['dm_wrangler'],
    reward: { kind: 'multi', rewards: [{ kind: 'grant', cards: ['dm_wrangler'] }, { kind: 'combatFlag', flag: 'runeWrangler' }] },
    sets: ['set2'],
  },
  {
    // ARCHIVED 2026-08-18 (owner) alongside Broodwright (dm_broodwright).
    id: 'rune_broodmaster',
    name: 'Broodmaster',
    cost: 4, // owner 2026-10-23 -1 (was 5)
    text: 'Whenever a **Broodwright** buffs an Imp, it also gains those stats.',
    previewCards: ['dm_broodwright', 'impscrap'], // text names the Imp too
    epic: true,
    reward: { kind: 'runeBroodmaster' },
    sets: ['set2'],
  },
  {
    // ARCHIVED 2026-08-18 (owner) alongside Prismcaster (k_prismcaster).
    id: 'rune_battle_refraction',
    tribes: ['kobold'], // TRIBE GATE (owner 2026-09-18): a Ruby rune is Kobold-related — Rubies come from Kobolds
    name: 'Battle Refraction',
    cost: 5, // owner 2026-10-23 -1 (was 6)
    text: 'Your **Prismcasters** also repeat **Rubies** played during combat.',
    previewCards: ['k_prismcaster'],
    epic: true,
    reward: { kind: 'combatFlag', flag: 'runeBattleRefraction' },
    sets: ['set2'],
  },
  // ── 2026-08-12 owner archive batch (each retired alongside its subject minion, except Spellhide) ─────────
  {
    // Archived 2026-08-12 (owner) alongside Groveweaver.
    id: 'rune_groveweaver',
    name: 'Groveweaver',
    cost: 5, // owner 2026-10-23 -1 (was 6)
    epic: true,
    text: 'When your **Groveweavers** buff a friendly Beast, they also buff **themselves**.',
    previewCards: ['b2_groveweaver'], // text names it — the forge hover shows the card
    reward: { kind: 'runeGroveweaver' },
  },
  {
    // Archived 2026-08-12 (owner) alongside Runebloom Matriarch.
    // Doubles Runebloom Matriarch's per-spell trigger — recruit-phase, where the card actually fires.
    id: 'rune_matriarch',
    name: 'Matriarch',
    cost: 4, // owner 2026-10-23 -1 (was 5)
    epic: true,
    text: 'Your **Matriarchs** trigger spells in combat an **additional time**.',
    previewCards: ['b2_runebloom'], // text names it — the forge hover shows the card
    reward: { kind: 'runeMatriarch' },
    sets: ['set2'], // Runebloom Matriarch is a set-2 Beast
  },
  {
    // Archived 2026-08-12 (owner) alongside Badgington.
    // Pure data: the existing grant reward already carries `grantKeywords`, so the Badger is a Badgington
    // handed over with Flurry (W) and Ward (DS) stamped on.
    id: 'rune_badger',
    name: 'Badger',
    cost: 4, // owner 2026-10-23 -1 (was 5)
    text: 'Get a **Badgington** with **Flurry** and **Ward**.',
    previewCards: ['badgington'], // text names it — the forge hover shows the card
    reward: { kind: 'grant', cards: ['badgington'], grantKeywords: ['W', 'DS'] },
  },
  {
    // Archived 2026-08-12 (owner). Its `runeSpellhide` reward stays wired for saved runs that hold it.
    id: 'rune_spellhide',
    name: 'Spellhide',
    cost: 3, // owner 2026-10-23 -1 (was 4)
    text: 'The first stat-granting **Shop spell** you cast on a **Beast** each turn is cast on it again at **Start of Combat**.',
    reward: { kind: 'runeSpellhide' },
  },
  {
    // Archived 2026-08-08 (owner) alongside Scavvers itself — with the card out of every set pool the rune
    // had nothing left to modify. The def stays so a saved run holding it still resolves through `RUNE_INDEX`.
    id: 'rune_second_life',
    name: 'Second Life',
    cost: 3, // owner 2026-10-23 -1 (was 4)
    text: 'Your **Scavvers** have **Taunt** and **Rise**.',
    previewCards: ['b2_scavenger'],
    epic: true,
    reward: { kind: 'runeSecondLife' },
    sets: ['set2'],
  },
  {
    // Archived 2026-08-07 (owner), the day it shipped. The def stays here so a saved run that already holds it
    // still resolves through `RUNE_INDEX`; it is simply no longer stocked by the Runeforge.
    //
    // NOTE: this was the ONLY way to obtain a Runesnout Archivist (the card is `token: true`, so it never
    // rolls in the tavern). With the rune out of stock the Archivist is unreachable in a new run — its card,
    // its effects and its art all remain wired and tested, ready for whatever grants it next.
    id: 'rune_wild_memory',
    name: 'Wild Memory',
    cost: 4, // owner 2026-10-23 -1 (was 5)
    text: 'Get a **Runesnout Archivist**.',
    previewCards: ['runesnout_archivist'],
    epic: true,
    reward: { kind: 'grant', cards: ['runesnout_archivist'] },
  },
  {
    // Archived 2026-08-07 (owner) alongside Menagerie Mammoth's (now Wooly's) rework — its subject no longer has the
    // Attack-only grant this rune symmetrised. The def and `runeMammoth` flag stay for saved runs.
    id: 'rune_mammoth',
    name: 'Mammoth',
    cost: 3, // owner 2026-10-23 -1 (was 4)
    epic: true,
    text: 'Each **Wooly** also gives **Health**, 1:1 with its Attack.',
    previewCards: ['b2_mammoth'], // text names it — the forge hover shows the card
    reward: { kind: 'combatFlag', flag: 'runeMammoth' },
    sets: ['set2'], // the Mammoth is a set-2 Beast
  },
  {
    // Archived 2026-08-07 (owner): out of both forge stocks, but the def and its `runeRemains` combat flag stay
    // so a saved or replayed run that already owns it keeps its badge, text and payout.
    id: 'rune_remains',
    name: 'Remains',
    cost: 2, // owner 2026-10-23 -1 (was 3)
    text: 'When you summon **5 minions** in combat, **permanently** give minions in the **Shop +3/+3**.',
    reward: { kind: 'combatFlag', flag: 'runeRemains', amount: 3 },
  },
  {
    id: 'rune_brokerage',
    tribes: ['kobold'], // TRIBE GATE (owner 2026-09-18): a Ruby rune is Kobold-related — Rubies come from Kobolds
    name: 'Brokerage',
    cost: 2,
    epic: true,
    text: 'Your **Ruby Brokers** can be triggered **endlessly**.',
    previewCards: ['k_rubybroker'], // its subject is in the MINION archive — the pair retire together
    reward: { kind: 'runeBrokerage' },
    sets: ['set2'], // Rubies
  },
  {
    // ARCHIVED 2026-10-10 (owner balance batch: "it only worked with Mushy's Growth", and Mushy now gets a Dragonflame).
    // Was an Epic rune, `sets: ['set2']`. Moved verbatim apart from `sets: []`, so a saved run or replay that holds it
    // keeps its badge, text and reward machinery through `RUNE_INDEX` (the Growth accrual simply never ticks again).
    id: 'rune_living_growth',
    name: 'Living Growth',
    cost: 3, // balance 9/23 (was 5)
    text: 'Whenever **Mushy** creates a **Growth**, improve future Growths by **+1/+1**.',
    previewCards: ['d2_scalefeather', 'growth'],
    epic: true,
    reward: { kind: 'runeLivingGrowth' },
    sets: [],
  },
];

// SEASON 1 RUNE FORKS (set 6, dev only): each appended to its base's forge, after every shipped rune, so no existing
// forge position moves. Gated to `set6`, which withholds their bases (`runes.set6.ts`).
{
  const s6 = season1RuneForks(RUNES, EPIC_RUNES);
  RUNES.push(...s6.basic);
  EPIC_RUNES.push(...s6.epic);
}

/** Lookup across BOTH runesets AND the archive — the forge stocks share one id space with the archived
 *  runes, so the owned-rune badges / card lookups resolve any rune a run has ever picked up. */
export const RUNE_INDEX: Record<string, RuneDef> = Object.fromEntries(
  [...RUNES, ...EPIC_RUNES, ...ARCHIVED_RUNES].map((r) => [r.id, r]),
);

/** Zod-validate every rune in BOTH sets (shape + reward palette), and reject DUPLICATE ids or names.
 *  Throws on a malformed rune. The duplicate check exists because a second identical Rune of the High King
 *  actually shipped (2026-07-31): `RUNE_INDEX` silently collapses duplicate ids, the Runeforge stocked the
 *  rune twice, and the Compendium's duplicate React keys smeared extra copies across the gallery. */
export function validateRunes(runes: RuneDef[] = [...RUNES, ...EPIC_RUNES, ...ARCHIVED_RUNES]): void {
  const ids = new Set<string>();
  // Names are unique PER SET, not globally: the Menagerie deliberately exists twice under one name — a set-1
  // and a set-2 twin with disjoint `sets`, so no single run can ever be offered both. A rune with no `sets`
  // is available everywhere and therefore collides with every scope.
  const names = new Map<string, Set<string>>();
  for (const r of runes) {
    RuneDefSchema.parse(r);
    if (ids.has(r.id)) throw new Error(`duplicate rune id: ${r.id}`);
    ids.add(r.id);
    // A Season 1 fork shares its base's name on purpose: set 6 withholds the base (`runes.exclude`), so no run is
    // ever offered both, and the base's own scopes are checked as usual.
    const scopes = r.id.startsWith(SEASON1_FORK_PREFIX) ? [] : r.sets ?? ['*'];
    const seen = names.get(r.name) ?? new Set<string>();
    for (const sc of scopes) {
      if (seen.has(sc) || seen.has('*') || (sc === '*' && seen.size > 0)) {
        throw new Error(`duplicate rune name in one set: ${r.name} (${sc})`);
      }
      seen.add(sc);
    }
    names.set(r.name, seen);
  }
}

/**
 * RUNE DUPLICATE CLASSIFICATION (owner rulings 2026-08-27, decisions q-runedup-*). Since the duplicate-
 * stacking pass, EVERY duplicate does something: most stack per their family rule (recurring effects fire per
 * copy, meters pay double at the trip, repeats add +1, one-shots re-grant, engines double their output); the
 * two sets below are the ruled exceptions. The sim's buy path and forge filter consume these
 * (`packages/sim/src/runeDup.ts`); the Runeforge card shows the matching pill while Duplication is held.
 */
/** Duplicates that pay the universal SWEETENER (Gold = half the rune's printed cost rounded up, plus a free
 *  refresh) instead of stacking — each is genuinely idempotent. Per-rune reasons in `runeDup.ts`. */
export const RUNE_DUP_SWEETENER: ReadonlySet<string> = new Set([
  'rune_twin_gilding', 'rune_spellstone', 'rune_trophy', 'rune_engraving_gems', 'rune_centerline',
  'rune_vanguard', 'rune_living_treasure', 'rune_chef', 'rune_ancestral_roar', 'rune_moonhowl',
  // Set 3 batch 2, tranche B (2026-09-16): a rules change already fully on (Supernova), an idempotent graft
  // (the Last Tool), an idempotent 0-cost arm (Quick Release).
  'rune_supernova', 'rune_last_tool', 'rune_quick_release',
  // Set 3 design pass (2026-09-27): a rules change already fully on (Scattered Light) and a one-charge-a-turn arm
  // (the Open Grave: a second copy has no second 'first destroy').
  'rune_scattered_light', 'rune_open_grave',
  // …and the Grim Toast (tranche 4): the Aura is either shared with your Dwarves or not.
  'rune_grim_toast',
  // …and Unity (tranche 5): your minions either count as every type or not.
  'rune_unity',
  // …and Lasting Words (Set 3 Dragon Epic B, 2026-10-21): a Whisper cast is either permanent or not.
  'rune_lasting_words',
  // …and Loyal Customer (Set 2 batch, 2026-11-12): a buy is either free or not; a second copy has no second free buy.
  'rune_loyal_customer',
  // …and Bulwark Line (Set 2 Epic neutral, 2026-11-12): a Taunt minion either has Ward or not.
  'rune_bulwark_line',
  // …and the Bonfire (Set 3 new-concept Spirit Epic, 2026-11-23): the Reveler payout either reaches the hand or not.
  'rune_bonfire',
]);

/** Duplicates that do NOTHING — owner ruled unique ("rune of the ornate clock should do nothing if
 *  duplicated, that one is unique"). The forge filter never re-offers them once owned. */
export const RUNE_DUP_UNIQUE: ReadonlySet<string> = new Set(['rune_ornate_clock']);

/** True when a second copy of `rune` genuinely stacks (the overwhelming majority since 2026-08-27) — the
 *  Runeforge shows a sweetener/no-stack pill for the exceptions while Rune of Duplication is held, so the
 *  promise on the card stays honest. */
export function runeStacks(rune: RuneDef): boolean {
  return !RUNE_DUP_SWEETENER.has(rune.id) && !RUNE_DUP_UNIQUE.has(rune.id);
}

/** A buff / cast label as the player should read it. Rune names are bare since the owner dropped the prefix
 *  (2026-10-22: "let's remove 'rune of' for all the runes, so they just show the rune name, like Borrowed
 *  Time"), but a save, recorded snapshot or replay from before then still carries labels like
 *  "Rune of the Anvil". Display surfaces run a stored label through this so old data reads like new. */
export function bareRuneLabel(label: string): string {
  return label.replace(/^Rune of (?:the )?(?=\S)/, '');
}
