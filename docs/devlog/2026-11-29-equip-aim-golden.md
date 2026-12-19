# 2026-11-29: Equipment can target Gilded minions with the Swap hero

Player report (Discord, forwarded by the owner): "for some reason I cannot cast bloodpot on my gilded dragon. is it only allowed once per
minion now?" It worked on a plain Alchemist Frank.

- **Cause:** the hero power and an Equipment share one aim gesture in `Recruit.tsx`. Its target picker ran Swap's "never a Gilded
  minion" check (`heroTargetsNoGolden`, the `displace` power) for EVERY aim, so with the Swap hero an armed Equipment could not pick a
  Gilded minion. The reducer never refused it; only the picker did. Any other hero was unaffected, which is why it looked random.
- **Fix** (R-TARGET-EQUIP-GOLDEN-01): the check now goes through `heroAimRefusesGolden(equipArmed, ...)` in `aimTargetRules.ts`, which
  is false whenever an Equipment is the armed aim.
- Nothing is "once per minion": Bloodpot can go on the same minion every turn.
