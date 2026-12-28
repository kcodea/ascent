# Equipment item effects, batch 7 of the effects overhaul

The eleven Equipment effects Mike approved (R-FX-GEAR-LOOKS-01). They are entries in `moveFx/gearLooks.ts`, on the shared player.

- **Where they go.** `playDef` sent a look one target and no giver. `gearFx.ts` adds both ends: from the Equipment button, to the
  aimed minion, to every minion an untargeted one touched (`equipReach`, read off the run and passed as `reach`), or to the
  two cards of the Choose One window that Prismatic Pick opens.
- **Over the window.** Prismatic Pick plays on the canvas above the Choose One (`above` on a look). The page's sketch had a row of minions;
  in the game the window covers the board, so the ribbons run to the cards in it.
- **Timing.** Spiritbinder's numbers wait for its smoke (330 ms, was 200). A minion that Deathfibrillator destroys stands until the line
  reaches it (400 ms, was 200).
- **`stays`**: an aimed minion can die under the effect, which then finishes where it stood.
- Pictures of a slow machine lie: with software drawing the effect clock lags the wall clock. Step the effect's own clock instead.
