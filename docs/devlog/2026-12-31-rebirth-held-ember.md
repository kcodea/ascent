# Rebirth's standing look is Held ember (2026-12-31)

The owner, on seeing an Exgalloper in the Runeforge still wearing blue fire after the white death and return shipped (PR 3413): "okay this
needs to change the blue effect thing too, make it fit the animation we built". From four looks on a concept page: "C held ember".

- **The look:** the ember the minion comes back from is lit at the foot of its card. It breathes, white fire licks up both lower sides, and
  the rim carries its light. Same colors (`REBIRTH_FUEL`) and same fire shapes as the death and return.
- **Drawn, not photographed.** Rebirth joins Rise and Execute: `scripts/kwfx/rebirthLook.mjs` is the source, `rise-bake.mjs` paints it, for the
  oval and for the Taunt shield. The loop is 6 s and closes exactly. The two pictures went from 1.7 MB to 0.75 MB.
- **Gone:** the blue veil on the painting, the blue glow on the frame, the crown and its embers, `rebirthCrown`, `rebirthConfig`, and
  the dev-menu Rebirth tuner (its sliders moved only those).
- The Rebirth pill in card text takes the same white and cold blue.
