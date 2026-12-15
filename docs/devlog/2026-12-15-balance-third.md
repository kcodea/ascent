# 2026-12-15: third balance list

Owner list, eleven changes (rule R-BALANCE-1215-03):

- Tiers: Fine Dining T1, Small Print T2 (and Consume 3), Beastmaster T5, Moshmellows T3, White Belt Walter T6, Grim T4.
- Numbers: Grim +6/+5 (was +8/+8), Fatecarver +7/+7, Broodfire +2/+2 (was +3/+3).
- **Derenor** counts minions PLAYED, not bought. `applyCardsPlayed` gained the same `minion` flag `applyCardsBought` has, so a
  `minionsOnly` play meter ignores spells and Rubies. The meter moved from `buyTick` to `playTick`; the live counter text is the
  generic `cardsPlayed` branch, so nothing was added there.
- **Gilligan**'s Reward is a Tune-Up (`reward: { kind: 'card', cardId: 'sp_tuneup' }`). The `boardBuffImprove` reward kind has no
  card using it now; it and its text helper are left in place.
- **Stopwatch** fires at End of Turn. Its gift (`battlecryGainRandomMinion`) pushed straight into the hand, the same gap as Steward of
  Spells earlier today: Gangplank would fire after the fight was built, with no beat. The factory now fires the "card added
  to hand" round itself and stamps the uid (R-GAIN-CARD-EOT-01). Regression tests in `gainCardEndOfTurn.test.ts`.

Builder readings not yet confirmed by the owner: Derenor counts minions only; a Gilded Gilligan gets 2 Tune-Ups; Broodfire going
to +2/+2 is a cut; Grim's Gilded form is +12/+10.

About 75 pinned tests moved to the new numbers. The paused balance bot's 'rally' curriculum case is pinned again (Grim at Tier 4
changes the Tier 4 Shop it sees).
