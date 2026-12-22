# Execute: Mike's red rim, and the kill goes Straight Through (2026-12-22)

Owner: "use mike's idea for execute - build it". Rule: R-FX-EXECUTE-THROUGH-01. Stacked on `feat/rise-amplified` (the look is
drawn by the same baker as Rise's).

- **The look** is baked (`scripts/kwfx/executeLook.mjs`, one element per card). The live rings, the splits, both Execute tuners and
  their configs are gone.
- **Getting it**: `fx/executeGivenLaunch.ts` still decides who gave what and when; `executeFx/` draws it. `execute-beam`, its two
  sound defs and `execute-ding.mp3` are gone. A card can still bind its own "On Execute given" effect.
- **The kill**: `executeFx/executeFx.ts`. The old crescent was decided from the attack's own moment, but a melee Execute's `poison`
  event is in the NEXT moment, so for ordinary swings it never played on the hit. The swing now reads its own blow (`cutBlow`), plays on
  the contact and marks the event, and the later moment skips what is marked. `onStrikeLead` tells it 270 ms ahead (or from the
  release) so the sound's blade and the two lights can lead the hit.
- **Left behind by older Executes and removed**: a red wash over the victim's card (`.poisoned`) and a square red outline round the
  spender (`.venomspent`), both animating `filter`. Films showed the square under the new ring.
- **Several at once** (Cleave): the flash is shared between them, or three side by side add up to one white blob.
- **Sounds** are two lists in `executeFx/executeSound.ts`. The owner approved both after the build (Hot grip, Cut and crunch).
- **After the first build** the owner had the two thin red rings that spread from the victim and the attacker on the hit removed, and
  kept the damage number exactly as it was, over the kill.
- **The phone's sound budget is nearly full.** Six shared clips put it over, so the Execute clips load only with the four minions that have
  or give Execute (`CARD_FX_CLIPS`; a test fails if a new one is missed), and two clips lost a near-silent tail.
