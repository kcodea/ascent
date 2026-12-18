# Gangplank's buff is Land Ho

The owner asked for moving concepts for Gangplank, picked Land Ho, asked for more weight on the landing and no sparks on
the art ("id rather the subject light up like white hot for a moment"), then picked variation A, Lens Snap, in Dwarf gold.

What plays, per Dwarf buffed: a wink on the spyglass, a pool of light that slides along the row, a lens that closes on the
card's rim, and at 400 ms the hit. The card is white for 55 ms and cools through gold in about 200 ms while two rings, 30
shards and some flecks leave from under it. It ends at 1020 ms.

How it is built:

- `fx/landHoDraw.ts` is the whole picture as arithmetic on the effect's own clock, ported from the concept sketch.
  `primitives/landHo.ts` draws it as two meshes, the same split the fel skewer uses: the light and the white-hot card on
  the normal FX canvas, everything that lies on the table on the canvas under the cards. So no ring or shard can cover a
  stat badge. One shared shader per canvas, pooled vertex buffers, built at load.
- `fx/defs/gangplank-land-ho.json` adds two `react` layers on the target: a small squeeze from 300 ms and the punch at 400.
  The punch layer is the target layer combat reads the hit time from.
- The spyglass tip is a fixed offset in Gangplank's painting (`TIP_X`, `TIP_Y`). If his art changes, move it.

Binding, which is the part that is easy to get wrong:

- Combat needed no new code. `dw_gangplank` is bound at `buffWave` with `fanOut: 'buffed'`, the route King Oona and Paragon
  use: `fireBuffCasts` plays it in place of the tendril and rolls the number at the def's hit time.
- The Shop had no such route: a source card's own buff def only played in combat. Every Shop path (a Shop action, Start of
  Turn, End of Turn) draws its tendril through `fireBuffFx`, so the swap is there, once. It is opt-in per binding
  (`inShop: true`), so King Oona, Paragon and Standard Bearer keep the Shop tendril they have. They can opt in later.
- In the Shop a buff's number normally rolls at once. When Land Ho plays, `fireBuffFx` re-places whatever is withholding
  that number to land at the hit, unless an effect already owns it.

After the owner's first look ("looks geat but i dont hear any sound effects", and it must stay on the cards as they move):

- The def sets `followSource`, so each frame both ends are re-read from where their cards are drawn.
- Two sound layers at 0 and 400 ms: the stock gold buff trail's cast clip, and a light impact (`ancient-tendril-fortune-hit`; the owner
  asked for a different one than the stock trail's impact). They are a starting point for the
  owner to swap in the workbench. In the Shop a burst rings once (`runeBuffTrailSoundAllowed`), as the stock trail does.

Not done: the tests cover the drawing and the Shop swap, not the combat replay.

After the owner's second look ("lower the volume by 25% on the sound", and the effect 25% smaller):

- Both sound layers are at 60% of their first level (25% down, then 20% more on the owner's next listen).
- The `landHo` primitive has a `reach` setting, and the def plays at 0.75. It scales what pushes out from the card (rings,
  shards, flecks, glows, the fan of light, the lens's open size, the card's punch). The white-hot card stays the card's
  size, because a card-shaped flash smaller than the card would look wrong.
- `prewarm.test.ts` expected 9 prewarm steps; `main` has 10 since this effect and Mirror Sheen (#3226) each added one and
  merged side by side. Fixed here.
