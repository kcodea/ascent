# Tankerchief, fresh from the forge

- Kevin, after several rounds of playable concepts: "Fresh from the forge isn't bad but don't have other minions react from it, only tankerchief", then "Build it".
  It replaces the stock self-buff rings for what Tankerchief gives himself (R-TANKERCHIEF-FORGE-01). Kneel shares the factory and was not asked for.
- An earlier pick, a rush of gold light up through his art, was built and then set aside before it shipped. The rounds that failed were drawn with a home-made
  engine; the one that landed uses the game's own effect moves. Draw concepts with `moveFx` from the start.
- The picture is a look, `tankerchief-forge` (`moveFx/forgeLook.ts`), copied move for move from the concept. `tankerForge/forgeFx.ts` only says when:
  he bursts as the gains that set him off land, and triggers under 460 ms apart share a burst.
- `playLook` has a new option, `into`: start part way in, so a call that comes late still bursts on the number.
- A look can now be an `ember`: the light on the card is the card's own picture glowing from within. The usual flat light washed his art out to pale grey, and the
  concept kept it clear. It is painted once per card and frame (`emberCard` in `moveFx/lights.ts`).
- In combat it hangs on `scheduleRoll` / `scheduleSteppedRoll`, the two places any number is delivered, so every path (a wave, a wind-up, a chain, a stray buff)
  gets it.
- At End of Turn his gain arrives inside the beat of whatever raised the other Dwarf, so a Kringle beat used to run a ribbon from Kringle to him. `statsChanged` now
  carries `own`, the part a watcher gave itself, read off its own row of its buff list (`ownLedger`).
- Two stock effects had to step aside. In the Shop the outer `captureBuffFx` recorded his gain as a gift from the Dwarf that gained, so his grant now claims its own
  share (`SELF_SHARES`). In a fight he was an attack watcher, so the blue and gold watcher rings played first; `watcherPulseUids` skips a unit in `forgeRef`,
  and so does `lightOwn` (a giver that raised itself) and the `selfBuffed` binding in `score.ts` (the stock gold ring).
- Sound: the concept's two clips, `evolve-charge-b` and `titanhammer`, at its levels.
- Known gap, not new: an End of Turn effect that is not dispatched per tick (Abyssal Feeder, Feasting Bogrot) sets him off at the commit, after the Shop has closed,
  so nothing is seen there.
