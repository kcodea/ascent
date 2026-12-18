# Stat milestones: Lock In

Mike picked concept C of five ("C - lock in, own color"). A medallion that reaches a milestone lifts off, turns over, its
new parts lock on (290 ms) and it slaps back down (420 ms). Shop, hand and combat, both sides. Rule: R-MILESTONE-LOCKIN-01.

- **The medallion is DOM, the light is Pixi.** `fx/milestoneCoin.ts` flies a copy built from the badge's own classes (so the
  Milestone Frame tuner applies) in a layer above the FX canvas; the badge is hidden meanwhile. `fx/lockInDraw.ts` draws the
  light with Land Ho's shapes and shader, which now holds five colour ramps. Both read one clock (`LockInShot.t`).
- **The trigger is the SHOWN number** (`useWornMilestone` in `Card.tsx`). It decides in a microtask: a Shop buff commits its
  final number first and places its hold in the parent's layout effect, after the badge's own.
- **First-play stalls.** The first medallion of a session froze a frame for 130-210 ms, twice: the GPU was building programs
  for mask-image cut-outs and a gradient drawn at partial opacity. Fixed by removing masks from the flash, glint and parts,
  giving the shadow its own layer (`will-change`), and drawing one unseen behind the boot splash (`warmMedallion`). Tracing
  `createGraphicsPipeline` (category `disabled-by-default-skia.gpu`) names the exact program, which beat guessing by far.
- **From the slap on, the copy IS the resting badge.** The flying copy is drawn for depth and size, so its glow, shading and
  sharpness never quite matched, and it was first sized from the badge's number pill (72%). `seatCopy` swaps in a clone of
  the real badge under the slap's flash. At rest it is placed as whole-pixel card + offset, the way the browser places the
  real one; any other rounding sits up to 1 px off.
- **It follows the minion through other elements.** Picked up, a minion is the `.dragcard`; put down, it is a new card in its row.
  `follow` in `milestoneCoin.ts` moves the flight to whichever one is the minion now, and ends it when there is none (sold).
  The badge is hidden by an animation, not a style, so a cloned ghost of the card keeps its badge.
- Steady cost, 14 medallions at once on the dev build: median frame unchanged.
