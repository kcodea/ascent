# 2026-12-07: hero skins for five style packs (skins batch 34)

Owner asked for per-pack hero kits ("a folder that contains folders separated by pack type, with 20 randomly selected
heroes, a style sheet, and a prompt"), then sent five sets back and asked to ship what we had: "i want all of the hero
skins and other costmetic additions we added in this".

- **The kits** are on the owner's Desktop, `Ascent Hero Skin Packs/` (one folder per style pack except Chibi): 20 heroes
  drawn at random from the 44 playable heroes, spread so each hero lands in 5 or 6 packs, plus the pack's reference image,
  a style sheet and a hero-portrait prompt (face large in the upper middle so the 60% centre crop keeps it).
- **The skins**: 100 hero skins in `cosmetics.ts`, skins batch 34, twenty each for Crayon, Low Poly, 8 Bit, Sketchbook
  and Stained Glass, each joining its style pack in `PACK_STYLE_MEMBERS`. Ids continue each hero's numbering across the
  packs (`skin_midas_6` is Crayon Midas, `skin_midas_7` Low Poly Midas).
- **Rarity** per pack repeats the Chibi hero spread (R-PROG-SKINS-32): 3 Common, 6 Rare, 8 Epic, 3 Legendary, the busiest
  paintings higher. Claude's picks, for the owner to confirm.
- **Names** follow each set's minion skins: "Crayon X", "Low Poly X", "8 Bit X", "Sketch X", "Glass X". Shortened to 20
  characters: Poly Emerald Warden, 8 Bit Keshi, 8 Bit Risen, Glass Risen.
- **Not here yet**: Plushie, Encore, Voxel, Sports, Sci-Fi, Scribble and Watercolor have kits but no art.
- Hero skins take no `finishes.json` entry (minion-only), so a duplicate refunds Aether. Masters are in
  `Skins\Hero Skins\<Rarity>\`.

**A script bug caught in a dry run:** the first version rebuilt each pack's member list from `skin_` ids only, which would
have dropped the frames, card plates and attacks from the 8 Bit and Stained Glass packs. It now keeps every member.

**To go live:** deploy `progression-inventory` (catalog sync), then a desktop release for the art.
