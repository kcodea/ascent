# 2026-12-22: Undead buffs play Soul Dive (R-TRIBE-BUFF-01)

Owner, on the concept page: "lets do soul dive E", then for its ending: "Can we have the wisp trail actually head into the center of the card
itself and then have a plume of aura that erupts outward from there instead of the edge of the card?"

## What shipped

Every Undead that buffs other minions and has no effect of its own plays Soul Dive in place of the teal ribbon, in the Shop, at Start and
End of Turn and in fights, on both sides. Two pale souls leave the giver for each ally on either side of the row, swell to about +130% mid-flight
(rising toward the camera, never up the screen), barely circle the rim and dive into the card's middle. A plume follows: a short glow on the
art, eleven soft wisps out past the rim, a widening halo, one ring and six motes. Each ally is reached at `390 + 0.13 × distance` ms (concept
units), and its number goes up then. Squatimus, Bicycle Bob and Flowing Monk keep their Overflow; the Undead Aura keeps its soul edges.
Kobold and Celestial are now the only tribes on the ribbon.

- `packages/ui/src/tribeBuff/looks/soulDive.ts`: the souls on the surface over the cards (cut out round every Attack and Health), the plume
  under them. The wisps are pressed in by `SPREAD` like every other look's rings.
- One line each in `tribeTiming.ts` (`TRIBE_LOOK.undead`, `HIT`, `TAIL`), `tribeDraw.ts` and `tribeMix.ts`; an Undead row in the Dev menu's
  "Tribe buff looks" to play it from the middle minion.

## The non-obvious parts

- **The sound is Grave Fog's** (`reaping-wind`, then `evolve-land` with its loudest moment on the first hit). At the concept's levels it
  rendered at about -34 dB over its loudest 400 ms; it is raised ×2.6 to about -26 dB, beside Demon (-27.5), Spirit (-24.3), Uncoil (-24.2),
  Paragon (-26.9) and Green Lights (-27.0) measured the same way. Dwarf, Mech, Neutral, Pack Run and Soft Breath measure about -34 dB.
- **Near-white**: measured on the same frames as the concept, the game's row has no more near-white pixels than the concept's (a little more
  while the soul heads fly, less at the landing).
- No Undead are in Cascades; it was filmed in a Set 3 scene.

## Verified

`tribeBuff/tribeBuff.test.ts` (every Undead plays it, hit times, souls over the cards, picture budget, sound). Filmed in the real game in
headless Chrome beside the concept's frames: the giver in the middle of a full Shop row, the giver at the row's end, and part of a fight (a
fallen Undead's Echo buffing four allies). Not filmed: one ally alone and the enemy side (the capture rig failed on those). Not heard: the
sound.
