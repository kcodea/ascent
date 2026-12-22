# 2026-12-22: Undead buffs play Soul Dive (R-TRIBE-BUFF-01)

Owner, on the concept page: "lets do soul dive E". A change to dive the souls into the card's middle with a plume was built and then
withdrawn the same night: it was meant for another effect ("We need to undo what we just did for soul dive."). This is the rim ending.

## What shipped

Every Undead that buffs other minions and has no effect of its own plays Soul Dive in place of the teal ribbon, in the Shop, at Start and
End of Turn and in fights, on both sides. Two pale souls leave the giver for each ally on either side of the row, swell to about +130% mid-flight
(rising toward the camera, never up the screen), circle part of the way round the card's rim and slide in under it. The card glows, one soft
ring rolls out and a few motes leave it. All of it lies under the cards. Each ally is reached at `390 + 0.13 × distance` ms (concept units),
and its number goes up then. Squatimus, Bicycle Bob and Flowing Monk keep their Overflow; the Undead Aura keeps its soul edges. Kobold and
Celestial are now the only tribes on the ribbon.

- `packages/ui/src/tribeBuff/looks/soulDive.ts`, ported line for line from the concept's option E.
- One line each in `tribeTiming.ts` (`TRIBE_LOOK.undead`, `HIT`, `TAIL`), `tribeDraw.ts` and `tribeMix.ts`; an Undead row in the Dev menu's
  "Tribe buff looks" to play it from the middle minion.

## The non-obvious parts

- **The sound is Grave Fog's** (`reaping-wind`, then `evolve-land` with its loudest moment on the first hit). At the concept's levels it
  rendered at about -34 dB over its loudest 400 ms; it is raised ×2.6 to about -26 dB, beside Demon (-27.5), Spirit (-24.3), Uncoil (-24.2),
  Paragon (-26.9) and Green Lights (-27.0) measured the same way. Dwarf, Mech, Neutral, Pack Run and Soft Breath measure about -34 dB.
- No Undead are in Cascades; it was filmed in a Set 3 scene.

## Verified

`tribeBuff/tribeBuff.test.ts` (every Undead plays it, hit times, all of it under the cards, picture budget, sound).
Filmed in the real game in headless Chrome beside the concept's option E at the
same moments: the giver in the middle of a full Shop row and the giver at the row's end. Not filmed: one ally alone, a fight and the enemy
side. Not heard: the sound.
