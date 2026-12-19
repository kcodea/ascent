# 2026-12-19 — Quest / Evolve split: Quests reset, Evolve minions are not Quests

Owner design 2026-12-18/19. Rules: R-MINIONQUEST-RESET-01, R-MINIONQUEST-OVERFLOW-01, R-EVOLVE-NOT-QUEST-01,
R-MINIONQUEST-REROLL-01 (`packages/rules/src/registry/approved/keywords.ts`); R-EVOLVE-TEXT-01, R-MINIONQUEST-01/-04/-05
and R-MINIONQUEST-GILD-01 reworded to match.

## What changed

- **Two kinds, one engine.** Both still ride `CardDef.quest` (one counter, one tally, one combat half). The split is by
  reward: `isEvolveMinion(def)` (reward `evolve`) and `isQuestMinion(def)` (every other `quest` card), both in
  `packages/core/src/types.ts`. Read those, never `!!def.quest`, wherever "a Quest" matters.
- **Quests reset.** `startOfTurnMinionQuests` (sim `minionQuest.ts`) replaces the reducer's bare `tickMinionQuestTurns` +
  `settleMinionQuests` at Start of Turn, in one order: reset every Quest already paid (board and hand, so a paid Gilded
  copy in hand resets too) → note the Quests a fight / End of Turn filled but did not pay → count `turns` → pay → reset
  the noted ones. So a Shop completion stays complete for the rest of that turn; a fight completion is paid and reset
  on the next Start of Turn; Time Capsule (filled BY the Start of Turn count) stays complete until the following one.
- **Lost overflow** needed no new code beyond the reset to 0: a paid Quest is not armed (`minionQuestArmed`), so it
  counts nothing until the reset.
- **Triple Seeker re-rolls** at each reset (`resetMinionQuests`), from `ownTypePool` (the same pool as the show-up roll,
  now one helper), on the run cursor.
- **Evolve minions** print "When <goal>, **Evolve** into **X**." (the owner's wording, numbers unchanged). Bounty Board
  only pays for a non-evolve completion (`settleMinionQuests`); Questie's Discover filter is `isQuestMinion`.
- **Content.** Time Capsule: 2 turns. Questie: 2 Gold, "Discover a Quest minion." (the Again! cadence is gone). Again!
  (`sp_again`) moved verbatim to `cards/archive.ts`: in no pool, still resolves, `spellResetQuest` still works.
- Docs: GAME-RULES "Quest (minion keyword)" and the Cascades Again!/Questie/Time Capsule bullets; the rules wiki Evolve
  answer. Doc Bot: `contracts:extract`, `docbot:text`, `rules:seed` re-run; the report total is 1336 (Again! left).

## Verification

`packages/sim/src/questEvolveSplit.test.ts` (new, 13 tests) plus the updated `cascadesNeutrals`, `minionQuest`,
`cascadesBeasts` and UI text tests. With the sources reverted to main, 23 of the new/updated tests fail. Typecheck and
lint green; beats:audit and the card audit green.

## Open / for the owner

- A Quest a fight fills is paid AND reset on the next Start of Turn (builder reading of "resets at the start of the
  next turn"). On screen the tally reads 0 while that Start of Turn's Quest-complete beat plays.
- A run that bought Questie before this keeps its stored Again! cadence (`runeCadenceGrants`); Again! still works.
- Repeatable rewards worth a balance look: Moshmellows (Shop +7/+5 every 5 Demons), Piggy (+1 max Gold every 6 sells),
  Triple Seeker (a Triple Reward every 5 plays), Gilligan (goal 1, so in effect once per turn: get a Tune-Up).
