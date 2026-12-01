# 2026-12-01: a triple sums every copy (Battlegrounds logic, R-GILD-STATS-01 + R-GILD-SUM-02)

The owner asked what three 200/200 copies triple into. It was 400/400: `combineIntoGolden` kept the two best copies
(by total stats), summed them, and threw the third away. Ruling: "It needs to follow battlegrounds logic". A follow-up
the same day extended it to improving values ("Text-scaling cards like Kennelmaster would need the same decision: sum
all three copies' growth instead of the best two. Say if you want it." Owner: "yes").

## Stats (R-GILD-STATS-01)

`goldenStatsFromCopies` (`packages/sim/src/reducer.ts`), called by `combineIntoGolden`, the one combine every triple
route reaches (natural triple of 3, a Gild at 2 under Midas / Twin Gilding / Gilded Shortcut, board and hand copies,
buy, Discover, copy-to-hand, Start of Turn and carry-back triples):

```
attack = 2 * def.attack + max(0, sum over ALL combined copies of (copy.attack - def.attack))
health = 2 * def.health + max(0, sum over ALL combined copies of (copy.health - def.health))
```

- The base is the card's PRINTED base. A run body has no per-instance base field: every copy is minted at the def's
  stats plus its creation auras (`conjuredStats`), and those auras are changes the copy carries, as in Battlegrounds.
- The buff ledger merges every copy's rows. When a stat's net change is negative, the floor applies and a
  `Gilded minimum` row (`GILD_FLOOR_SOURCE`) records the top-up, so the inspect panel still adds up to the stats.
- Temporary Whisper marks now merge from every copy too, since every copy's stats are in the golden.

Tests: `packages/sim/src/tripleSumsAllCopies1201.test.ts` (597/597, plain 6/6, -2/-2 + +7/+7 + plain = 11/11, shrunk
copies floor at 6/6, separate Attack / Health floors, a 2-copy Gild with and without a negative net, a mixed board +
hand triple). Six of the eight fail on the old merge; the plain triple and the positive 2-copy Gild are identical
under both rules.

## Rubies and carried bonuses (owner add-on: "make sure rubies and that style 'carrying' buff also comes over")

A Ruby lands as stats + a 'Ruby' ledger row (+ its keyword), so the stat merge and the keyword union already carry
every copy's Rubies. `gildCarriedMerge` (`reducer.ts`) audits the rest of `BoardCard`:

| Field(s) | Rule |
| --- | --- |
| `impBank`, `attachments`, `eotBonus`, `rallySpreadAtk`, `chefGranted` | sum |
| `sellBonus` | sum, under Starpath Vendor's cap |
| `manaBonus`, `rallyMechAtk`, `rallySpellWeld`, `spellAuraBonus`, `fodderAuraBonus`, `seedEchoes(Temp)`, `whisperKept` | sum (already did) |
| `addedTribes`, `tempGrants` | union |
| `allTribes`, `bloodlust`, `bloodlustRally`, `partingCry` | OR |
| `grantedEffects` | per distinct graft: `min + sum(count - min)` (a shared standing graft once, every earned graft) |
| `copiedEcho` / `copiedEchoName` | concatenated |
| `pendingCombatKeywords` (run state) | entries naming a copy move to the Gilded uid, one per keyword |
| `bloodbinderMode` | first copy's (a turn toggle) |
| progress meters, `spellProgress`, `ascendProgress`, `damageDealt`, `whisperTick`, quest | furthest copy (R-GILD-PROGRESS-01, unchanged) |
| `boughtWave` | earliest (unchanged) |
| per-turn / per-pass latches, hand locks, spell-only fields, `sellOverride`, `closedCasket`, `resummon`, `echoStripped`, `unityTribes`, `chosenOption` | not carried (as before) |

## Improving values (R-GILD-SUM-02, supersedes R-GILD-SUM-01)

The Gilded copy pays its printed Gilded value plus the growth EVERY copy earned, summed, never doubled.
`gildedAccrualMerge` (`packages/sim/src/recruit.ts`) replaces the five `summonBonus` branches (half-sum of the top two,
"base + top two", highest copy, Karthus top two, universal top two). Audited against every `summonBonus` writer:

- Cards that read `(base + accrual) x golden` store HALF the summed accrual: the x2 read pays each copy's growth once.
  Kennelmaster +16, +10, +4 (sb 15, 9, 3) -> sb 13.5 -> (1 + 13.5) x 2 = +29.
- Face-value accruals (`base x golden + accrual`, each improve already x golden) store the plain sum:
  `FACE_VALUE_ACCRUAL_EFFECTS` = Karthus, Crypt Drake, Thundeer, Muster General. Sergey's `hpGrantBonus` likewise.
- Flowing Monk's flat `overflowBonus` = every copy's surplus over its base grant (countdown still starts fresh).

The per-card table in `packages/sim/src/gildedImproveSum1025.test.ts` checks `grant(golden) = grant(0, golden) +
sum(grant(copy) - grant(0))` for 19 cards, each with its old value; 25 of its 31 tests fail on the old merge. Both text
chains (`instView` and the combat `liveCardText`) print the new value with no half-count: `packages/ui/src/gildMergeText.test.ts`.

A side effect worth knowing: the old "highest copy" merge (Pack Leader, Den Mother, Hunter) and the universal top-two
merge (Rouge Rogue, Sunscale, Oona) were not halved, so the x2 read DOUBLED the earned growth. Those Gilded copies now
pay less in some cases (Den Mother copies granting +8, +4 and +4: was +16, now +4 + 6 + 2 + 2 = +14).

## Not changed (follow-ups)

- An in-place gild (`gildMinion`: Indy, Golden Touch) adds the printed base with no floor, and halves the accrual only
  for `GOLD_SCALED_ACCRUAL_CARDS`; Hunter, Den Mother, Rouge Rogue, Sunscale and the rest read x golden but are not in
  that set, so an in-place gild still doubles their earned growth. Worth an owner call.
- Levels read off a progress meter (Spirit Pup / Archmagus Guel `spellProgress`, Rosey, Aspect, Leeds) keep the
  furthest copy (R-GILD-PROGRESS-01). Runescale already summed every copy.

Player text: patch note (2026-12-01), the rules wiki's triple answer, GAME-RULES.md.
