# 2026-11-30: Cascades (Set 5), the Quest keyword, and thirteen card changes that reach The Outskirts

One branch (`feat/outskirts-32`), two very different halves:

- **Hidden:** Cascades, a new set that is switched off. Nothing in it reaches a player.
- **Live on merge:** thirteen existing cards changed in place (nine of them are sold in The Outskirts) and Rune of
  the High King.

Rules: `R-LOCATION-14`, `R-SETGATE-01`, `R-MINIONQUEST-01..05`, `R-MINIONQUEST-GILD-01`, `R-MINIONQUEST-TALLY-01`,
`R-FX-MINIONQUEST-01`, `R-NOGILD-01`, `R-GRIFF-01`, `R-EQUIP-AIM-01`, `R-EQUIP-CHARGES-01`, `R-EQUIP-COST-01`,
`R-AFTER-SWING-01`, `R-AIM-ANSWER-01`, `R-RUNE-HIGHKING-01`, `R-CARDNOTES-1129-01..13`.

## How it got here

The work began as "the Outskirts 32": grow Set 2 to 32 minions a tribe with Quest and Equip minions. The four card
batches were built into Set 2. Then the owner ruled:

> "This set change is going to be for a different location instead of the outskirts. Can you fix it so the outskirts
> remains as is and this is for a location called cascades"

and, on the thirteen existing cards the roster notes had changed:

> "The changes for minions in the cascades and outskirts should take the changes made here. Like tort should go to
> ward avenge 5 etc."

So Set 2 went back to exactly what `main` has, the new roster became Set 5, and the thirteen shared card defs kept
their changes in every set.

## What reaches live players

The Outskirts (Set 2) is the live set. Checked against `poolFor('set2')`:

| Card | Change | In The Outskirts |
|---|---|---|
| Vicious | gives a summoned Beast +3/+4 (was +5/+5), improving by +3/+4 | yes |
| Tort | gains Ward; Avenge 5 (was 4) | yes |
| Derenor | every 5 minions bought (was 4) | yes |
| Pickles | Tier 3, 3/4 (was Tier 2, 3/3) | yes |
| Scrapper | Tier 3, 5/1, Echo gives Rubies +2 Attack (was Tier 2, 3/1, +1) | yes |
| Cave Cutter | second option is 2 Special Rubies (was 4 Rubies) | yes |
| Dawnclaw | Echo triggers both adjacent Shouts (was one); Gilded each twice | yes |
| Grim | its Echo also grows with Spell Power | yes |
| Runic Beetle | Rise and +2/+1, or give a Beast "Echo: summon a T-Rex Baby with Taunt" (was Rise and +1/+1, or Flurry and +3 Attack) | yes |
| Cavern Fiend | Consumes a random Shop minion (was the highest Health one) | no (Underbelly, Cascades) |
| Matriarch | +4 Health per spell (was +3) | no (Underbelly, Cascades) |
| Pourman | Tier 3 (was 2) | no (Underbelly, Cascades) |
| Valyou | Tier 6 (was 5) | no (Underbelly, Cascades) |

- **Rune of the High King** (a Set 2 Epic rune): "Get a Dwarf King, Brill. Your Brills only need 8 Gold spent to
  trigger." Owner: "Make the high king rune give a brill and brills only require 8 gold to trigger". One threshold
  rule (`goldSpentEvery`), every Brill the run owns, Gilded too; Brill prints 8 while the rune is held.
- The **Dawnclaw rune** fires the card's own Echo, so it follows the card to both neighbours.
- The patch note (`patchNotes.ts`, 2026-11-30 "Outskirts Balance") lists the nine and the rune, and nothing else.

Three fixes also ride along (the first reaches live games through generated lobby seats, the third through every replayed fight):

- **Scripted players answer an aim with a legal target** (`pendingAimAnswer`, `sim/aimAnswer.ts`). The lobby seat
  recorder answered every aim with the left-most body; an aim with its own rule refused it and the recording ended
  (`autoplayRun(11, 'soren')` stopped at wave 6). Generated lobby seats use this.
- **The legacy balance bot takes the first offer of a hero-power Discover** instead of stalling for good.
- **A silent Gold rider between two death summons no longer splits the summon pull** in the replay order
  (`choreo/clashOrder.ts`, R-COMBAT-GOLD-EVENT-01). Both were latent and found by existing sweeps.

## Cascades (Set 5)

- `SETS.set5`: `enabled: false`, `location: 'Cascades'`, `inherits: 'set2'`, `excludes` fifteen Set 2 minions,
  `own` = fifteen shared minions from other sets, then the new cards in `packages/content/src/cards/set5/`.
- **306 cards: 194 buyable minions, 74 Shop spells.** 32 Kobolds, 32 Dragons, 32 Beasts, 33 Demons, 32 Dwarves, 35
  Neutrals (a dual-type minion counts in both). 16 Quest minions, 16 Equip minions.
- **New:** 42 buyable minions (16 Quest minions, 12 Equip minions with 12 new Equipment, 14 others) and 8 cards
  they hand out or become (Griff, Kong, six evolved forms), 5 Shop spells (Pocket Change, Last Orders, Tune-Up, Dig Site, Mirror Image) and 8 runes
  (Sharpened, Pawn Ticket, Sleight of Hand, Loose Change, Roost, Tool Belt, Bounty Board, Griff's Nest).
- **Rules: it follows Set 2** (`SetDef.rulesLike: 'set2'`). Every set gate (runes, run-level quests, Ancients) is
  now read through `gatedIn` / `runeOfferedIn` / `rulesSetOf` in `sets.ts` instead of fifteen inline
  `sets.includes(setId)`. Its own corrections are two lists on its def: no Zoo; plus Efficient Tooling, Overcharge
  and Empty Hands. 176 Basic and 150 Epic runes (Set 2: 168 and 148).
- **Sets 1 to 4 are what `main` has**, proven by `setsUnchangedFromMain.test.ts` against a fingerprint taken on a
  clean `origin/main` (`fixtures/originMainPools.json`, written by `tools/set-pool-fixture.ts`): pool ids in order,
  Basic and Epic rune ids in order, a hash of every card def. Its only allow-list is the thirteen card ids.
- **Not inherited, on purpose:** recorded opponents (a Cascades table is all generated seats), guides, achievements
  tied to a set, the location art, the strength reference, the tutorials. See `docs/card-sets.md`.

### How to play it (dev build only)

`npm run dev`, then Menu, Practice, Sandbox, the **Locations** row, pick **Cascades**, Start. It plays a full
eight-seat game against generated bots on the Cascades pool and writes nothing (no Practice row, no XP). The row is
compiled out of a player build. The Scene Builder's set picker stages a single board. For the animations: Dev menu,
Counters and Progress, **Quest FX** (Scene Builder runs only).

## Engine features

- **Quest, the minion keyword** (`CardDef.quest`, `sim/minionQuest.ts`, `tickMinionQuests` in `simulate.ts`). One
  goal counted on the copy on your board, one reward paid once. Twelve goal kinds, six reward kinds. Owner on the
  listed assumptions: "Assumptions look good. Gilded hibernstor would grant a gilded griff though". So: progress
  counts only on the board; a reward that cannot resolve mid-fight waits for the next Shop; an evolve keeps stats and
  happens mid-fight; a Gilded Quest minion takes the highest progress of its three copies and doubles numeric
  rewards; a card reward from a Gilded one is one Gilded copy. From 2026-11-25: a Quest minion that dies stops
  tracking for that fight, what it counted stays, a Risen copy does not track.
- **Triple Seeker** rolls its type when it is offered in the Shop (owner: "Has a random type every time it shows
  up"), and can't be Gilded.
- **The tally and the two animations.** Owner: "quest minions need their tallies below them like avenge and other
  counters. we need a quest complete animation, and we need an evolve animation." The tally is the shared step
  counter. Quest complete and evolve are three committed FX defs played by `questFx.ts`; in a fight the replay order
  stages the completion as its own beat (`choreo/questBeats.ts`); one table of times (`questFxConfig.ts`) drives the
  combat clock and the Shop.
- **One Equipment aim rule** (`sim/equipmentAim.ts`): friendly, tribe-gated, Shop-aimed and two-step aims. The
  reducer, the picker, the bots and an un-aimed fire all ask it.
- **Equipment charges and cost**, one rule each (`equipmentOwnCapacity`, `equipmentCostOf`): Tool Belt, Grand
  Architect, Tune-Up.
- **An after-the-swing queue** in combat (Bloodmoon Alpha, Pit Lord).
- **`noGild` and one guard** (`core/gild.ts` `canBeGilded`). `gildEntryPoints.test.ts` lists every write of the
  Gilded flag from the source.
- **Griff** summons itself from the hand on a friendly Beast death, once per combat, twice with Griff's Nest.

## What is NOT done

- **No location art, so no reveal.** The gate opens straight onto hero select (`docs/locations.md`).
- **No Cascades achievements and no guides.** Owner: Cascades gets "its own achievements that are location
  specific", and "General achievements are location agnostic". None is designed yet.
- **Bots only.** No recorded opponents, no baked pool.
- **The new cards have no art** (none is wired until the owner names it); they show the tribe placeholder.
- **Balance is untested.** No balance sim, report or bot curriculum was run on Cascades. The numbers are the owner's
  placeholders.
- **The owner has not seen** the tally or the animations, and has not played Cascades.

### Known gaps of the Quest animations

- An evolve earned at End of Turn now plays on the Shop board before the fight (it had none in the first version).
- A reward paid at the start of the next Shop is wired to that minion's Start of Turn beat, but that path was never
  watched.
  - The "effects do not draw at 2560x1440" report was really a load-order bug: a def read before the Pixi primitives had loaded was cached empty for the session. Fixed in `fx/playDef.ts`.
- Skip and accelerated playback are covered by tests only.
- The Pixi effects have no reduced-motion handling (the same as the existing defs).
- Frames above the 4.17 ms budget were measured during the chain: up to 15 ms in the Shop and up to 17.6 ms in
  combat. Ordinary combat swings spiked similarly. The cause was not profiled.

## Builder judgement calls waiting for the owner

Collected from code comments and tests. Each is built and pinned as described; none was ruled on.

**Numbers**
1. The Gold costs of the eight Cascades runes are placeholders (the owner gave none): Sharpened 2, Pawn Ticket 1,
   Sleight of Hand 2, Loose Change 1, Roost 2, Tool Belt 2, Bounty Board 2, Griff's Nest 3.
2. The stats and numbers of the new minions are the roster's placeholders, untested for balance.
3. Vicious: the improve step is +3/+4 (the base grant again), so 3/4, 6/8, 9/12.
4. Grim: Spell Power is added to each stat, and Gilded doubles the total. An enemy Grim reads the enemy side.
5. High King: every Brill the run owns uses 8, a Gilded one too.

**Quest**
6. A Triple Seeker that reaches the hand without a Shop offer rolls its type there.
7. A "becomes" reward (Stopwatch, Flashover) is an evolve into a form with the same name.
8. An evolve Quest is the same for a Gilded copy (Young Thane, Vault Guard, Silverback).
9. The Shop-only goals (play, Consume, Sell, Gold spent, Rubies) have no combat half. A bot or recorded seat gets no
   Shop-side reward. A Duos reserve board that tags in mid-fight does not track.
10. "Buff this minion N times" counts one per stat gain; a Gild is not a gain. Rubies won in a fight count when they
    arrive in hand.
11. Stopwatch's own sale never counts. Its sold form gives a minion of exactly your Shop Tier.
12. Bounty Board pays per copy held, and at the start of the next Shop when the Quest completed out of the Shop.
13. Quest complete is an exclamation point that bursts into sparks and dust; evolve is shake, lift, flip, land. Both were
    rebuilt to the owner's description after he rated the first look 1/10. Timings are one table (`QUEST_FX`).

**Equipment**
14. Two Grand Architects do not stack. A Gilded one is three uses and (2) less.
15. Tune-Up gives back every own charge, not one. Its discount ends with the turn.
16. Cost order: the flat cuts add, then the "costs 0" rules win, never below 0.
17. Soul Jar may be aimed at Pit Warden itself. Every other Equipment refuses its own granting minion.
18. An Amplified second trigger with nothing left to aim at picks a random legal target. Napkin's eater is a random
    friendly Demon.
19. Leash is refused with a full hand; the Beast gains +3/+3 as a hand card. Culling Knife's heir takes the Beast's
    current stats (Gilded: double), and nothing is paid until both picks are made.
20. "Get a random Demon / Dwarf" (Summons, Enlistment) is at or below your Shop Tier. Hoard falls back to the nearest
    lower tier that has Shop spells.
21. Gilded forms with nothing to double: Lapidary gives one more Special Ruby; Gem Gambler rolls one die for twice the
    Rubies; Gem Bastion is unchanged.

**Beasts, Demons, Dragons**
22. Griff: "once per combat" is per Griff card; a full board spends nothing; a Rise or Rebirth death counts; a Beast
    destroyed in the Shop does not summon it; a second Griff's Nest adds a Griff and the cap stays two.
23. Bloodmoon Alpha: a Shop Rally counts as an attack; only Beasts alive at that moment gain.
24. War Colt counts Beasts played from the start of the game, its own play included.
25. Hellfire Tyrant's own damage never wakes a Tyrant, on either side (a loop guard).
26. Runic Beetle: the Echo is permanent when given in the Shop and lasts the fight when the Shout fires again in a
    fight; what it summons is fixed when given; two Beetles on one Beast are two Echoes.
27. Cavern Fiend Gilded Consumes 2, each drawn separately. The Dawnclaw rune fires the card's own Echo, so with the rune a Dawnclaw
    also triggers both neighbours at Start of Combat.

**Spells and runes**
28. Pocket Change: a dual-type minion is one type; a cast that cannot pay is refused and keeps the card.
29. Mirror Image gives a plain copy: base stats, never Gilded.
30. Last Orders only doubles an Ale cast from hand, this turn.
31. Sharpened is Health only and cannot loop with Tankerchief or Kneel; a fight being settled is not a new gain.
32. Sleight of Hand and Loose Change count Ruby cards (a Ruby that casts twice is one).

**Set**
33. Cascades follows Set 2 for Ancients and run-level quests. A Cascades run does not count toward the "Set 2"
    achievement category.
34. Jeweler's id is `k_jewelsmith`, because "Jewel" (`k3_jeweler`) already exists.

## Verification

See the PR body for the exact check results. Not verified: anything on a real screen by the owner, Cascades balance,
a Cascades game in a production build (the Locations row is compiled out of one), and the animation gaps above.
