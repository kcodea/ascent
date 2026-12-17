# The Echo skull follows the dying minion

Mike asked to try it: "have the echo effect follow the unit as it travels". The skull was drawn once at the old slot, so when
the row closed up or a summon opened a slot, the fading body slid away from under it.

The row reflows by CSS width animations, so there is no transform to read, and the existing `trackUnits` follow reads
`getBoundingClientRect` every frame. `slotFollow.ts` computes the slot instead: each slot is a known width and gap, opened or
closed by `dyingcollapse` / `summonexpand`, whose progress comes from the running animation's own clock. Layout is read once,
when the skull starts. If the easing, the gap or those keyframes change in `styles.css`, `slotFollow.ts` must change too.

The poof's particles ride along: most of the slide happens after the skull bursts.
