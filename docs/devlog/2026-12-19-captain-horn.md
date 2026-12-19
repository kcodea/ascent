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
- **The Shop and beat timelines had to give him room.** A chain link and a beat last until every horn has sounded (620 ms apart).
- **Gains in a beat arrive 45 to 70 ms apart**, so a Dwarf asked for within 440 ms joins the Shout already under way.

## Not covered

- Levels were worked out from the concept page's mix; nobody has heard them in the game yet.
- Alone on the board he still blows the horn in the Shop and in a fight, but not at Start or End of Turn (nothing is sent to show it on).
