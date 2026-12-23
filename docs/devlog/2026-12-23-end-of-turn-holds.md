# 2026-12-23: a Quest read 7 of 7, then 6 of 7, as the gate closed

Owner report: Eugie's counter reached 7/7 at End of Turn, read 6/7 going into combat, and "freeze is lost". Two causes.

- **The count was late, not the display (R-GAIN-CARD-EOT-02).** `battlecryGrantMinion` pushes its card without firing
  "card added to hand", so the reaction came from `settleAction`'s hand check, which runs AFTER `faceOmen` has built the
  fight. The run said 7, the fight's own snapshot said 6. Gangplank, Heavy Payroll and the Satchel lost their buff for that
  fight the same way. `withRecruitTrigger` now fires `fireHandArrivals` as every End of Turn step closes, and
  `endRecruitTurn` sweeps once more before the fight. New End of Turn grants need nothing extra.
- **The Shop redrew on the phase flip (R-SHOP-HOLDS-COVER-01).** The run flips to combat about 0.57 s before the gate covers
  the screen. The ice, the Freeze / Refresh / tier buttons, prices, clock, Equipment charge and hero power glow were keyed on
  the bare phase. They now ask `shopHeldForCover` (Recruit) or `combatStaged` (StatusBar). Anything new in the Shop that
  changes for the fight must ask the same.

The boards that were filmed did not change stats, keywords, summons, transforms or Gold at the commit. That is only those boards:
a minion that arrives during End of Turn did (see above), which is what this fixed.
