# 2026-12-21: Dragon, Beast and Armadiyo buff effects, a softer Paragon, and one table for who plays what (R-TRIBE-BUFF-01)

Mike, relayed from the concept session: "lock in uncoil and build it for dragons", "can we also wire in soft breath as another option to
use? for now we will default to uncoil", the Armadiyo effect "could serve as another option for general beaset tribe buff stuff", "lock in
pack run with the "before" sound effect", and on Paragon "its hard to see the colors coming through".

## What shipped

- **Dragon "Uncoil"** (`looks/uncoil.ts`): every Dragon that buffs others with no effect of its own. A white thread, three tendrils that
  curl in OVER the card and strike its middle, a ripple through the card, coils round the rim, one warbling pearl aura.
- **Beast "Pack Run"** (`looks/packRun.ts`): every Beast that buffs others with no effect of its own.
- **Armadiyo "Green Lights"** (`looks/greenLights.ts`): lights that tear OVER the cards from his last place to each Beast.
- **Dragon "Soft Breath"** (`looks/softBreath.ts`): built, on no card. Players do not see it yet.
- **Paragon / Standard Bearer**: the wave on a card keeps only a thin pale core; the rest is the ally's own tribe color.
- **Who plays what is one table**, `tribeBuff/tribeTiming.ts`: `TRIBE_LOOK` (per tribe), `CARD_LOOK` (per card, Armadiyo). To give a
  Dragon the spare, add `d2_<id>: 'softBreath'` to `CARD_LOOK`; to switch every Dragon, change `TRIBE_LOOK.dragon`.
- **Dev switch**: Dev menu, Buffs & Auras, "Tribe buff looks". It sets `TRIAL_LOOK`, read only when `import.meta.env.DEV`, kept in
  localStorage on that browser. A player build never mounts the Dev menu, and `lookOf` ignores the trial there.

## The non-obvious parts

- **A second surface over the cards** (`TribeStage.over`, `OVER_FUEL`). It lies above the stat badges, so its shader cuts a soft hole
  round every Attack and Health of the row (`Fuel.holes`, a `vec4` uniform array). The badges are measured once when a play starts
  (`readNumbers`) and carried by each card's `CardFollow` every frame (`keepNumbers`), including cards the buff does not reach.
- **The pearl light** (`PEARL_LIGHT` in `tribeMesh.ts`): the concept drew a height map and shaded it once, bending the board through it.
  The board is the page's and light cannot bend it, so each clear shape is shaded on its own, mixing toward white, never added on
  top of other light (added light washed the auras out white: 12% near-white pixels against the concept's 2%).
- **The card ripple bends the card itself** (`CardLightMesh.setPicture`): a copy of the card, art decoded off-thread (`artPicture`),
  is shown through the rings with a soft color split, at most 10 px. Its slope is worked out exactly, not from pixel differences (those
  drew a dotted pattern and bright bands that read as a swirl). Not on phones, and not past the second play at once.
- **A Beast summoned after Armadiyo's Echo** gets a `buff` from him at once (the combat tribe aura, `applyTribeAuras`). `groupBuffCasts`
  marks a buff whose target was summoned right before it (`arrived`), and Green Lights is not played for it: it keeps the ribbon.
- **A card's own Shop effect** (`minionBuffed` binding) keeps it in the Shop only (`buffLook.ts`): Broodfire uncoils in a fight.
- Uncoil leans each ally away from the giver (`pose.at().lean`), a `rotate` on the same Web Animation as its scale.

## Verified

`tribeBuff/tribeBuff.test.ts`, `cardFollow.test.ts`. Each look filmed beside its concept strip and measured (lit area, near-white share,
color strength per frame); Brood Whelp in the Shop; a Dragon and Beasts in a fight; Armadiyo dying, alive, with Sylus and on the enemy side.
