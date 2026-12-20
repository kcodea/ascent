# 2026-12-19: Warhorn Captain sounds the horn (R-CAPTAIN-HORN-01)

Mike, after the concept page ("Sound the Horn", movement "Rears back and blows", sound "Soft thump, bright ting"): "Build it".

## What shipped

Warhorn Captain's Shout no longer throws the Dwarf ribbon. He rears back, leans into the horn, a hard gold flash leaves him, and a
short streak of light runs to each Dwarf he buffs. Each Dwarf's number goes up as its own light lands, nearest first.

- `captainHorn/hornDraw.ts`: the picture, a pure function of `t` in card units. `hornTiming.ts`: every time in it.
- `captainHorn/hornFx.ts`: the pooled play. `soundHorn` for a fight, `askHorn` for the phases that hand out one gain at a time.
- `captainHorn/hornNumber.ts`: the withheld number, handed over one Shout at a time.
- `choreo/captainHorn.ts`: which buffs are his.
- `sfx.captainHorn`: the two approved clips, once per Shout. There is no horn sound (owner ruling).
- `fireMesh.ts` gained two shapes on the holy gold fuel (a thin streak and a shiny ring).

## The non-obvious parts

- **A doubled Shout reached the Shop as one gain.** `captureBuffFx` wraps every repeat, so Drakko's two Shouts were one record with
  the sum and no count. Shout gains now carry `shoutFires`, and End of Turn gains carry `shouts` (who, and how often). Both are
  display only. A fight already logs one `shout` per fire.
- **The number steps.** A hold covers the whole committed gain, so each Shout reveals its own share of it (`steppedRevealPlan`). A
  chain (Gilded Dawnclaw beside him) plays link by link, so the share still to come is announced up front (`expectHorns`).
- **The Shop and beat timelines had to give him room.** A chain link and a beat last until every horn has sounded (400 ms apart).
- **Gains in a beat arrive 45 to 70 ms apart**, so a Dwarf asked for within 370 ms joins the Shout already under way.

## Overlap, not a queue (2026-12-20)

Mike, testing the horn with Drakko's beat: "We can't have them waiting for each other in order, and instead we need them to be able to
pair with each other to happen more at the same time." He made it the rule for all the new effects: the flow of a fight stays close to
what it was before them.

- Horns start 400 ms apart (was 620), so the next one leaves as the one before lands its numbers. A beat is held 450 ms per horn, not 620.
- Blown again while still leaning, the Captain goes on from that pose (`begin` blends out of it) instead of jumping to flat.
- **The second gain went up before its light.** The first number's counter was still running when the second beat placed its hold,
  and it spent that one too. A unit's old counters now stop when a new hold is placed (`useCombatReplay`, `cancelRollForUid`);
  `hornRolls.test.tsx` fails without it.
- Drakko's beat must not wait for the horn when both are on main: they play over each other.

## Not covered

- Levels were worked out from the concept page's mix; nobody has heard them in the game yet.
- Alone on the board he still blows the horn in the Shop and in a fight, but not at Start or End of Turn (nothing is sent to show it on).
