# Category pack art: Portrait Frames, Titles, Attack Animations

Written 2026-11-28 for the owner to paste into ChatGPT. Same method as `prompts.md` (section 1) beside this file: attach
a STYLE reference and the LAYOUT template, describe only the part that changes.

Attach these two images every time:

1. `category-style-reference.png` (beside this file): the four Category packs already in the game (Hero Skin, Minion
   Skin, Emote, Card Plate), side by side. This is the family the new packs join.
2. `pack-template.png` (beside this file): the exact silhouette and where each part goes.

What the game needs from every pack image, so it drops in with no hand fixing (same as every other pack):

- 1024 x 1536, transparent background, the pack filling the box x 43..981, y 75..1477 (939 x 1403).
- The dashed tear line straight across at y = 231 (one ninth of the way down the pack). The game cuts the image there.
- Flat, straight on, no perspective, no shadow, no glow outside the foil: the game adds its own light, tilt and gloss.

---

## The style sheet (what makes a Category pack a Category pack)

Read off the four packs in `category-style-reference.png`. Every new Category pack keeps all of these:

| Part | The rule |
|---|---|
| Top crimp | A solid band in the pack's darkest colour, fine vertical ridges, a row of small gold ornaments, a dashed tear line under it. |
| Emblem | ONE large gold emblem at the top, centred, that says what the pack gives at a glance (a helm on a shield for Hero Skins, a beast's head for Minion Skins, a speech bubble for Emotes, an empty frame for Card Plates). Gold metal with small teal or red gems. |
| Logo | ASCENT in the gold serif lettering, "COLLECTIBLE CARD GAME" in small capitals under it, just below the emblem. |
| Scene | One continuous painted scene filling the body: a floating island with a grand stone stair climbing to a castle or hall, more small floating islands in the sky, the scene's details themed to the category. |
| Pack name | Gold serif lettering at the bottom, centred, "<Category> Pack". |
| Bottom crimp | Same as the top, without the tear line. |
| Colour | ONE colour family per pack, used in the crimps, sky and scene. The family must not clash with a pack already in the shop. |

Colours already taken, so the new packs avoid them:

- Category packs: sky blue with crimson crimps (Hero Skin), jungle green (Minion Skin), cream and sunny yellow (Emote),
  royal purple (Card Plate).
- Rarity packs: grey (Common), blue (Rare), purple (Epic), gold (Legendary), opal (Ancient).

The three new colour families: **Portrait Frames** = teal and silver, **Titles** = scarlet and ivory, **Attack
Animations** = ember orange and charcoal.

---

## The prompt (paste once per pack, then swap in its block below)

```
ATTACH 2 IMAGES: (1) category-style-reference.png  (2) pack-template.png

I am making a sealed foil card pack for my fantasy collectible card game, ASCENT. I have attached two images:

IMAGE 1 - STYLE REFERENCE: four packs from the game, side by side. They are one family: each gives one kind of
cosmetic, and the emblem at the top shows which. Make a FIFTH pack that clearly belongs to this family. Match their
art style, finish, level of detail, gold lettering and layout exactly.

IMAGE 2 - LAYOUT TEMPLATE: a diagram, not artwork. The grey shape is the exact silhouette and size the pack must have.
The labelled dashed boxes show where each part of the design goes.

Create ONE card pack wrapper, seen flat and straight on.

=== LAYOUT RULES (follow exactly) ===
- Output a portrait 2:3 image, 1024 x 1536, with a fully TRANSPARENT background.
- The pack must fill the same box as the grey shape in the template: same width, same height, same position, centred.
  Do not make it smaller, larger, tilted or rotated. The four edges are straight and vertical / horizontal.
- TOP: a crimped, heat-sealed foil strip in the pack's darkest colour, with fine vertical ridges, exactly as tall as the
  pink band in the template. No key artwork in it: only a row of small gold ornaments.
- TEAR LINE: one straight dashed line running the full width of the pack, exactly where the template's dashed pink
  line is. Nothing important crosses it.
- EMBLEM: one large gold emblem centred in the blue ring, like the emblems in Image 1.
- GAME LOGO: the word ASCENT in the same gold serif lettering as Image 1, with "COLLECTIBLE CARD GAME" in small
  capitals under it, inside the green box.
- PACK NAME: the pack's name in the same gold serif lettering as Image 1, centred inside the amber box.
- BOTTOM: a crimped foil edge with fine vertical ridges, as tall as the lower pink band.
- Behind the emblem and logo: one continuous painted scene filling the body of the pack from the tear line to the
  bottom crimp: a floating island with a grand stone stair climbing to a building, more small floating islands in the
  sky, like Image 1.

=== STYLE RULES ===
- Match Image 1: painted, slightly stylised, polished fantasy game art; clean shapes, soft painterly shading.
- One dominant colour family for the whole pack (given below), with lighter and darker tones of it, plus gold for the
  lettering, emblem and trim.
- Evenly lit and flat: NO glossy highlights, NO reflections, NO lens flares, NO drop shadow, NO glow around the pack,
  NO wrinkles or creases, NO perspective or 3D tilt. (The game adds light, gloss and movement itself.)
- Crisp, clean silhouette with nothing sticking out past the pack's edges.

=== DO NOT INCLUDE ===
A background, a table, hands, a second pack, loose cards, price tags, stickers, barcodes, watermarks, signatures, any
other readable text, or any marking from the template (no pink bands, coloured boxes, dashed guide lines or labels).

=== THE PACK (this is the part I change each time) ===
[paste one block from below]
```

Then, in the same chat, the foil shine mask (the game uses it to place the holo sheen):

```
Now make a second image for the SAME pack, same size and position: a black and white mask. White where the foil should
catch a rainbow sheen (the emblem's metal, the logo lettering, the pack name, the trim, any gems), black everywhere
else, soft grey edges. No colour, no text other than the lettering's own shapes, same 1024 x 1536 frame, the pack in
exactly the same place.
```

---

## The three packs

### Portrait Frames

```
Pack name: "Portrait Frame Pack"
Colour family: deep teal and sea green, with silver-white highlights and gold trim
Emblem: an ornate round gold portrait frame (a hero's medallion border) with laurel leaves curling around it, a small
  teal gem at the top and one at the bottom, its centre EMPTY and dark (it frames nothing yet)
Scene behind it: a grand portrait gallery on a floating island: a long stone stair climbing to an arched hall whose
  walls hold rows of empty round and oval gilded frames; smaller floating islands each carrying a single hanging frame
Mood: stately and ceremonial, a hall of honour waiting for your face
Extra notes: the emblem must read as a FRAME, not a mirror or a coin: an empty centre, a thick ornate border. Keep it
  distinct from the Card Plate pack's emblem, which is a tall rectangular frame.
```

### Titles

```
Pack name: "Title Pack"
Colour family: scarlet and crimson, with ivory parchment and gold trim
Emblem: a gold-edged ivory ribbon banner unfurling in a gentle wave across a small gold crest with a single star, the
  banner BLANK (no lettering on it)
Scene behind it: a herald's hall on a floating island: a long stone stair lined with tall scarlet banners on poles
  climbing to a tower with trumpets raised from its balcony; smaller floating islands each flying one long pennant
Mood: proud and triumphant, a name being announced to a crowd
Extra notes: the banner must stay blank: the only lettering on the pack is the ASCENT logo and the pack name.
```

### Attack Animations

```
Pack name: "Attack Animation Pack"
Colour family: ember orange and fiery red over charcoal and smoke grey, with gold trim
Emblem: a gold sword crossed with a crackling lightning bolt over a round gold shield, with a burst of sparks and a
  sweeping slash trail arcing behind them
Scene behind it: an arena on a floating island at dusk: a long stone stair climbing to a colosseum gate, glowing
  slash trails, sparks and small bursts of flame and lightning in the air above it; smaller floating islands with
  braziers burning on them
Mood: fierce and kinetic, the instant a blow lands
Extra notes: motion is the theme: use streaks, trails and sparks, but keep them painted and contained INSIDE the pack,
  with no glow spilling past its edges.
```

---

## When the art comes back

Save each image (and its mask) in `C:\Game Assets\Ascent Art\UI` and tell Claude. It cuts the wrapper, the shine and the
relief maps the same way as the other Category packs, and wires each pack to its look id: `category-portrait_frame`,
`category-title`, `category-hero_attack`.
