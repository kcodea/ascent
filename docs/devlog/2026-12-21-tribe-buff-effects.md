# 2026-12-21: Six tribe buff effects in place of the shared ribbon (R-TRIBE-BUFF-01)

Owner, with six concepts locked on the private page: "Okay, I want to build all of those into the game now."

## What shipped

A minion that buffs its allies and has no effect of its own used to throw one ribbon, recolored per tribe. Six groups now have their own:
Dwarf "Polish", Demon "Smoke Pact", Spirit "Ribbon on Still Water", Mech "Signal Out", Neutral "From Below" and, for minions printed as
every type, "Aurora Braid" (each ally lit in its own tribe's color; it replaces the bolt on Paragon and the beam on Standard Bearer, whose
voice lines stay). Beast, Dragon, Undead, Kobold and Celestial keep the ribbon until each has an approved effect.

One module for all six, `packages/ui/src/tribeBuff/`:

- `tribeTiming.ts`: which card plays which look (`lookOf`), and when an ally at a given distance is reached (`tribeHitAt`).
- `looks/`: one file per tribe, a pure function of `t` in concept units, drawn with the fel-fire mesh; `tribeKit.ts` and `tribeArt.ts` hold the shared strokes.
- `tribeMesh.ts`: the color ramps, the extra shapes, and the light on a card, cut to its outline without its badges.
- `tribeFx.ts`: the pooled play. `askTribe` is called per ally and gathers a giver's moment (60 ms) into one play; it answers when that ally is reached.
- `tribeGift.ts`, `tribeMix.ts`, `frameShape.ts`: which Shop records play one, the sounds, and the card outline decoded off the main thread.

To give another tribe its effect: add its look to `LOOKS` / `HIT` / `TAIL`, its picture to `looks/` and `TRIBE_ART` and its sound to `TRIBE_MIX`.

## The non-obvious parts

- **The number follows the picture, not the other way round.** `fireBuffFx` returns the ally's hit time; combat feeds the same times to
  `scheduleSteppedRoll`, so three gifts to one minion are three steps.
- **Rings are pressed in by a quarter** (`SPREAD`). Game cards stand about 170 apart, the concept's 236, and at full width the rings ran onto the neighbours.
- **Shop rows slide on the CSS `translate` property.** A sold or played giver starts the row moving in the same frame, so a play reads
  where each card will rest (`rowSlide.ts`), or its rings stay at the old spots.
- **The table "bend" of the concepts is a faint pale swell**, and a lifted card casts no extra shadow: the board is never darkened.
- **The first play used to cost one 20 to 30 ms frame.** Almost all of it was the browser decoding a 1240 x 1500 frame picture inside
  `texImage2D`, not the shader. `img.decode()` does not help (the copy still decodes); `createImageBitmap` on the fetched file does it on
  another thread. Worst frame of a first play after that: about 6 ms (dev build).
- **Runes, quests and hero powers keep the gold trail**: Neutral means Neutral minions. A Shout-chain ribbon is a link, not a buff, and stays.

## Verified

`tribeBuff/tribeBuff.test.ts`. Filmed in the real game in headless Chrome beside the concept strips: Dwarf, Demon, Spirit, Mech and Paragon in a
fight, two givers at once, a fallen giver, the enemy side; Dwarf, Neutral and Spirit in the Shop; End of Turn. Not filmed from a real trigger:
Demon, Mech and Paragon in the Shop, Neutral in a fight, Start of Turn. Fight length at 1x, before and after: 21.7 / 21.6 s, 21.9 / 21.9 s,
22.1 / 22.2 s, 22.8 / 23.0 s. The sounds could not be heard here.
