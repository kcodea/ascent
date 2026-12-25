# 2026-12-23: the free fall drop is switched off for now

Kevin asked to revert the drop animation (R-PLAY-FREE-FALL-01, shipped in v0.2.40) for now. It is a switch, not a code revert:
`FREE_FALL_ON` in `packages/ui/src/freeFall.ts` is `false`, so `armFall` refuses every play and the paths reduced motion already
used take over (the 0.12 s slide, the old plate dissolve, no wait on sounds, dust, Shouts, buffs or summons).

- **To bring it back:** set `FREE_FALL_ON` to `true`. To try it in a dev build, use "Drop on / off" in the Free Fall tuner.
- **Kept:** the lower line a minion must pass to be played, and playing one from anywhere above the board.
