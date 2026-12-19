# Card plates batch 9: twenty plates, fourteen Common (2026-11-29)

Owner: 8 Bit Storm was the only Common card plate, so it turned up in nearly every pack. Claude wrote a prompt kit (style
sheet, silhouette template, 20 prompts); the owner asked "i want more to be common", generated them, and sent
"here are the cards" (ASCENT-Card-Plates.zip). The masters now sit in `C:/Game Assets/Ascent Art/Skins/Card Plates/<Rarity>/`.

## Built like batches 7-8

`npm run plates:build -- --id <id> --frame <master> --interior <name> --fit`, then the Collection image from the fit.
`frameX = 0.006 + (399.1 - opening centre px at 800 wide) / 533.3`: it centres each opening where Galaxy's sits (the
formula reproduces Galaxy, Gryphon and the 8 Bit plates). Openings are 94% to 100.5% of Galaxy's width.

| Plate | Rarity | Master | Interior | frameX | Sx | Sy | Y |
|---|---|---|---|---|---|---|---|
| Driftwood | Common | Driftwood Plate.png | grey | 0.008 | 1.036 | 1.014 | 0.0019 |
| Hearth Brick | Common | Hearth Brick Plate.png | darkbrown | 0.007 | 1.058 | 1.018 | 0.0019 |
| Tanned Leather | Common | Tanned Leather Plate.png | darkbrown | 0.008 | 1.008 | 1.011 | 0.0066 |
| Iron Banded | Common | Iron Banded Plate.png | dark | 0.006 | 0.997 | 0.983 | 0.0075 |
| Slate | Common | Slate Plate.png | grey | 0.008 | 1.022 | 0.983 | -0.0019 |
| Wicker | Common | Wicker Plate.png | darkbrown | 0.007 | 1.032 | 1.009 | 0.0047 |
| Cobblestone | Common | Cobblestone Plate.png | darkbrown | 0.01 | 1.042 | 1.01 | 0.0056 |
| Parchment Scroll | Common | Parchment Scroll Plate.png | darkbrown | 0.011 | 1.015 | 1.002 | 0 |
| Pine Log | Common | Pine Log Plate.png | darkbrown | 0.008 | 1.008 | 1.002 | 0.0038 |
| Sandstone | Common | Sandstone Plate.png | darkbrown | 0.009 | 1.022 | 1.003 | 0.0028 |
| Old Bone | Common | Old Bone Plate.png | dark | 0.005 | 1.058 | 1.023 | 0.0028 |
| Copper Pipe | Common | Copper Pipe Plate.png | grey | 0.007 | 1.015 | 1.013 | 0.0066 |
| Clay Pot | Common | Clay Pot Plate.png | darkbrown | 0.008 | 1.008 | 0.995 | 0 |
| Toadstool | Common | Toadstool Plate.png | darkbrown | 0.009 | 1.029 | 1.001 | -0.0047 |
| Coral Reef | Rare | Coral Reef Plate.png | water | 0.006 | 1.037 | 0.971 | -0.0084 |
| Autumn Leaves | Rare | Autumn Leaves Plate.png | darkbrown | 0.007 | 1.004 | 0.993 | 0.0113 |
| Blacksmith's Forge | Rare | Blacksmith's Forge Plate.png | magma | 0.005 | 1.066 | 1.024 | 0.0075 |
| Stained Glass | Epic | Stained Glass Plate.png | dark | 0.006 | 1.015 | 0.996 | -0.0028 |
| Clockwork | Epic | Clockwork Plate.png | darkbrown | 0.005 | 0.987 | 0.997 | 0.0056 |
| Starfall | Ancient | Starfall Plate.png | dark | 0.006 | 0.994 | 1.012 | -0.0131 |

## Calls for the owner to confirm

- **Interiors** follow the kit's suggestions, except that the four Brown picks (Tanned Leather, Wicker, Parchment Scroll,
  Sandstone) wear Dark Brown with no darkening, per the 2026-10-18 ruling that no plate sits on Brown.
- **Seats are the script's fit, untuned.** Check them in the Card Plate Editor.
- **Stained Glass** shares its name with the Stained Glass portrait frame (Amethyst already does the same).

## What moved

A first crate (and the pack pool) holds 204 Common, 246 Rare, 244 Epic, 153 Legendary and 39 Ancient items. Card plates are
10.4% of a first crate (was 7.4%). 105 active plates; the Collection total is 936. Rule R-PROG-PLATE-08.

## Deploy

After the merge, deploy `progression-inventory` from `main` (the catalog sync). No SQL. The art reaches players with the
next release.
