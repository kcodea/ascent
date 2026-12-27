# Front to Back: Clap Shut

The owner picked "Clap Shut" with the Paper sound mix. Rule: R-FX-FRONT-TO-BACK-01. Code: `packages/ui/src/bookClap/`.

- **Strength** is read from what one cast gives, Attack and Health together: over 100, then over 500. Colour per strength was tried twice
  and dropped: all three are gold.
- **Pages** are four painted pages in one picture, bent as strips in one instanced draw (`pageMesh.ts`). The light is the shared `FireStage`,
  so a play is three draw calls.
- **Repeat casts** share one book. It claps again every 300 ms and each clap adds its own part of the number. In combat, casts that merged
  into one moment have only their total, so it is split evenly.
- **Who casts it** never changes the look: your cast (`castBook` in `Recruit.tsx`), a minion or a rune in the Shop (`fireOne`), End of Turn
  (`spellOnTarget`), and combat for both sides (`combatBook` in `useCombatReplay.ts`).
- **Held copies** print the improved number at once, like all live text. Only the light on it waits for the last clap.
