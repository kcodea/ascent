# 2026-12-15: Neutral balance list, Culling Knife random Beast, Steward of Spells and Gangplank

Owner balance list, second of the day.

## What changed

- **Culling Knife** (Umbra): destroy a friendly non-Beast, a RANDOM friendly Beast takes its stats (was: the granting
  Umbra). New `EquipmentDefinition.randomSecondTribe` narrows the `randomSecond` heir pool; `equipmentRandomSecondPool`
  is the one place that reads it.
- **Time Capsule**: Quest is now "survive a turn" (1 turn, was 5). Reward Discovers from the tier above you. New
  `MinionQuestReward.discover.aboveShopTier`: Shop tier plus N when the Quest pays, capped at the run's top tier
  (6, or 7 with Tier 7 access).
- **Mercenary** Tier 4 to Tier 3 (stats kept 4/4). **Pocket Watch** sells 4 (was 6). **Triple Seeker** plays 5 (was 6).
- **Paragon**: text only. "Whenever you trigger a Rally, give a friendly minion of each type +3/+3 permanently and
  improve this."

## Builder readings the owner has not confirmed

- The random Beast is never the Umbra that granted the Knife (the standing R-TARGET-03), so the Knife needs another
  Beast on the board. Giving `mayTargetSelf` would have read as "you may aim at the granter" to the self-target audit.
- "The tier above you" is read when the Quest pays, not when the card is bought. At the top tier it Discovers from
  the top tier. The card text prints no live tier number.
- Gilded Time Capsule Discovers twice.

## A bug the list exposed: Steward of Spells, then Gangplank

Moving Mercenary to Tier 3 shifted the random path of the beat conservation sweep, which then failed at seed 11:
"dw_youngthane changed by +2/+2 with NO beat claiming it". Not caused by the list. Steward of Spells pushed its End of
Turn spell copy straight into the hand, so Gangplank ("when a card is added to your hand") fired later from `reduce`'s
end-of-action hand diff. By then the fight was already built: the buff missed that fight and had no beat.

Fix: `spellCopyRecent` fires `fireOnGainCard` itself and stamps `gainCardFiredUids`, the same contract as
`mintHandSpells` and `conjureToHand`. Rule R-GAIN-CARD-EOT-01. `gainCardEndOfTurn.test.ts` fails without the fix
(the Dwarf fights at 3/1 instead of 5/3, and the buff has no event).

Other End of Turn effects that push to hand directly may have the same shape. Not audited here.
