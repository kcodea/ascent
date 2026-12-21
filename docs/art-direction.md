# ASCENT art direction (locked 2026-12-21)

This is the contract for every new minion picture. It comes from the Art Direction board: Kevin and Mike each voted on
all 174 minion pictures and on 40 look questions. Kevin settled the 43 places they disagreed on 2026-12-21. Where this
file and an older doc disagree, this file wins.

Older background that still holds: `docs/art-restyle/STYLE-GUIDE.md` and `docs/art-prompt-system.md` §1b. Those
two are local docs and may not be in your checkout.

## 1. Whole-game rules

| Question | Ruling |
|---|---|
| Painted or 3D film look | **Painted only.** No glossy 3D toy or film-render look. |
| Lighting | **Warm light, a bright rim round the whole outline, and one coloured glow.** Flat even light is a defect. |
| Background | **A real place, softly blurred.** Not a plain backdrop. |
| Framing | **One character, full body.** Groups and close-ups are rare exceptions, only when the card needs them. |
| Magic effect | **Not required.** Show a glowing effect only when it *is* the card's mechanic. |
| Mood | **Lean serious.** Characters have adult attitude. Cute is for genuinely small or young creatures. |
| Modern-day things | **Rare exceptions only.** Fantasy world by default. |
| Gold trim | **Only where it fits** the character. Not on every card. |
| Old 512 px pictures | **Keep the good ones.** Redo only the ones that look wrong. |

## 2. Recipe (unchanged since 2026-10-29)

- One character with ONE absurd body feature that IS the card's mechanic (a beard, ears or tail; never a giant held prop).
- A calm, readable pose. Eye-level or low camera, side or three-quarter. Never top-down.
- Name the character's main colour, then a background in a contrasting hue that is rich, saturated and deep (never
  pastel). A dark character is separated by its bright rim light and a mid-tone saturated ground, not by a pale one.
  No yellow or gold backgrounds by default. No two cards in a batch share a background colour. (Mike 2026-12-21: the
  pastel backgrounds of the first tests made the subject harder to see.)
- Remakes of an existing card: say the character's main colours twice (in SUBJECT and again in ACTION), or the style
  references pull the palette toward their own colours.
- One soft, out-of-focus setting made of two or three big shapes in one hue, mostly outdoors. No textures, tiles,
  rain or particles. No detailed architecture.
- Make 3 versions per card and let the owner pick. Never remake a picture the owner already calls a winner.

## 3. Tribe blocks

Paste the tribe's block into the SUBJECT part of the prompt. Attach that tribe's 5 reference pictures as style
references (`C:\Game Assets\Ascent Art\Art References\Locked 2026-12-21\<tribe>\`).

### Beast
> A real animal first: primal, wild and believable, imbued with the natural magic of Ascent. It carries one glowing
> rune or swirl on its body. Light tribal gear is fine, and bare and wild is fine. Fierce or cute follows the card's size
> and role. Any wild place behind it. Gold trim only on big cards. Upright animal-people are rare exceptions.

References: Echohorn, Spots, Void Panther, Runic Beetle, Elderhorn.

### Demon
> A horned monster: a fierce spirit with a subtle playful streak, made of old ethereal magic. Any skin colour.
> A spade tail and bat wings are not required. Menacing by default, comic only when the card's role calls for it.
> Gold and jewellery only on big cards.

References: Grobbus, Malphas, Impossible Todd, Sparky, Hydraskus.

### Dragon
> Between humanoid and primal. Small cards are cute babies; big cards are regal, menacing adults. Bare scales, with a
> job outfit only for a named role. Bat wings by default; other wings, or none, are fine now and then. Snake-, bird- and
> flame-shaped dragons are allowed. Plain scales; gold trim and gems only on big cards.

References: Spell Warden, Flutterbutter, Karwind, Scalefeather, Orivax.

### Dwarf
> Two kinds: jolly drunken brewers, or tech-savvy warriors with crystal-powered robotics, armour and weapons. Round or
> pointed ears. Fantasy hair colours are fine. Most are bearded; women and the young may be beardless. Short and stocky,
> with rare exceptions.

References: Beer Gut Bud, Anvilshade, Edward Keg-hands, Wardkeeper, Baby Gastrid.

### Kobold
> A tiny, small, stocky creature with big ears. A kindred, hard-working miner of rare gems, with slightly humorous
> mining tools and powerful gem magic. Mostly red rubies. Any skin colour. Any place, not only caves. Other jobs are fine.

References: Prospector, Delvey, Cave Cutter, Gem Carver, Scrapper.

### Neutral
> A classic humanoid with simple shapes that never steals the spotlight. Objects and creatures are allowed too. Any
> colours; neutral schemes are preferred. A big signature prop is not required. Heroic or comedic follows the card's role.

References: Bellringer Voss, Drakko, Black Belt Brian, Lastlight, Sylus.

### Undead (not voted yet)
Undead was not on the board. Use the general recipe and don't overdo skeletons. Ask the owner before batching Undead.

## 4. The rendering block (frozen 2026-10-28, paste verbatim)

```
Rendering: polished stylized CARTOON fantasy card illustration in the look of a modern digital collectible-card game — clean smooth painted shading in broad simple planes, crisp confident edges, no visible brush texture, soft rounded simplified forms with real weight; surface detail SIMPLIFIED (scales, fur and feathers suggested as a few big soft shapes, never drawn individually) with readable simplified materials (bevelled metal with a glint, chunky faceted glowing gems, cracked stone with glow seams). Proportions and mood are set by the character described above, NOT by a house cuteness default: brutes are hulking and heavy-jawed, elders gaunt and hooked, rogues wiry and sly, monsters toothy and menacing, and only genuinely small or young creatures get big-headed cute proportions; every face carries a specific adult attitude (smirk, sneer, scowl, glee, menace, weariness). Saturated jewel colours, strong rim light and magical glows, one crisp focal action, high contrast between the character and a softly blurred bokeh environment whose whole colour grade is the colour-wheel COMPLEMENT of the character's dominant colour (a green-glowing black creature on warm rose-amber, a purple creature on warm gold, a red creature on cool teal), so the silhouette pops by hue and not only by blur; hair, fur, straw, feathers and bone spines are painted as three to five big clumped shapes, never as strands. SUBJECT SEPARATION: the background is a rich, saturated, DEEP colour that contrasts the character in hue, darker than the character, with a soft dark vignette toward the corners; the character is lit brighter than anything behind it, with a bright rim light tracing the whole outline. The background is never pastel, milky, misty or washed out.
```

Negatives (verbatim):

```
No text, letters, numbers, card frame, logo, or watermark; no busy or sharp-focus background; no background element as bright as the character; no pastel, washed-out, milky or misty background; no photoreal rendering; no individually rendered scales, feathers or fur strands; no chibi; no flat cel-shading or thick outlines; no muted or grimy palette; no glossy 3D toy look; one character only unless the card's mechanic needs a second figure.
```

## 5. Prompt shape

```
<Card Name>, one square 1:1 finished card illustration for Ascent. SUBJECT: <tribe block>. A <personality>, <role>
<species>, <size and build anchor>, <exact palette>, <one absurd body feature that is the mechanic>. ACTION: <one calm
moment that is the card's mechanic>. Composition: <eye-level or low camera, side or three-quarter>; character large in
frame, full body, readable at thumbnail size. Background: a heavily blurred <one outdoor setting>, graded in <a rich, deep
contrasting colour>. <RENDERING BLOCK> <NEGATIVES>
```

## 6. Tools

`C:\Users\kevin\ascent-art-tools\board-art.ps1` adds the tribe block and the locked references for you. See the
`ascent-art` skill.
