# ASCENT art direction (locked 2026-12-21)

This is the contract for every new minion picture. It comes from the Art Direction board: Kevin and Mike each voted on
all 174 minion pictures and on 40 look questions. Kevin settled the 43 places they disagreed on 2026-12-21. Where this
file and an older doc disagree, this file wins. The look itself (sections 2 and 4) was set the same day after five test
rounds: Kevin's references plus Mike's notes ("habitat backgrounds, true to reality, and a backlight so the subject
pops"). Mike: "id MUCH rather this".

Older background that still holds: `docs/art-restyle/STYLE-GUIDE.md` and `docs/art-prompt-system.md` §1b. Those
two are local docs and may not be in your checkout.

## 1. Whole-game rules

| Question | Ruling |
|---|---|
| Painted or 3D film look | **Painted only.** No glossy 3D toy or film-render look. |
| Lighting | **A strong warm backlight** that throws a bright rim around the whole silhouette. The character is the brightest, most saturated, sharpest thing in the picture. |
| Background | **The creature's real habitat**, ordinary and true to reality in natural colours (a horse in a field, an armadillo in a desert, a miner at a mine). Simple, low horizon, heavily blurred. Never tinted toward one hue, never neon, never pastel. |
| Framing | **One character, close, whole body in frame.** Groups and close-ups are rare exceptions. |
| Magic effect | **Not required.** At most one small glow, only when it *is* the card's mechanic. |
| Mood | **Lean serious.** Characters have adult attitude. Cute is for genuinely small or young creatures. |
| Modern-day things | **Rare exceptions only.** Fantasy world by default. |
| Gold trim | **Only where it fits** the character. Not on every card. |
| Old 512 px pictures | **Keep the good ones.** Redo only the ones that look wrong. |

## 2. Recipe

- One character with one body feature that IS the card's mechanic (a beard, ears or tail; never a giant held prop).
- Say the character's main colours TWICE (in SUBJECT and again in ACTION). The references pull palettes toward their own
  colours otherwise.
- Pick the habitat for the creature: where would it actually live or work? Daylight with a blue sky by default.
- **Per-card knob (Mike):** a card may ask for night, dusk or a darker background instead of daylight. Keep it the same
  real habitat, just darker, and keep the backlight.
- Make 3 versions per card and let the owner pick. Never remake a picture the owner already calls a winner.

## Style references

Five pictures, the same for every tribe, in `C:\Game Assets\Ascent Art\Art References\Natural 2026-12-21\`:
Demon Horse and Armadiyo (Mike's habitat examples), Black Belt Brian, Grim and Vaultkeeper (Kevin's picks).

## 3. Tribe blocks

Paste the tribe's block into the SUBJECT part of the prompt.

### Beast
> A real animal first: primal, wild and believable, imbued with the natural magic of Ascent. It carries one glowing
> rune or swirl on its body. Light tribal gear is fine, and bare and wild is fine. Fierce or cute follows the card's size
> and role. Any wild place behind it. Gold trim only on big cards. Upright animal-people are rare exceptions.


### Demon
> A horned monster: a fierce spirit with a subtle playful streak, made of old ethereal magic. Any skin colour.
> A spade tail and bat wings are not required. Menacing by default, comic only when the card's role calls for it.
> Gold and jewellery only on big cards.


### Dragon
> Between humanoid and primal. Small cards are cute babies; big cards are regal, menacing adults. Bare scales, with a
> job outfit only for a named role. Bat wings by default; other wings, or none, are fine now and then. Snake-, bird- and
> flame-shaped dragons are allowed. Plain scales; gold trim and gems only on big cards.


### Dwarf
> Two kinds: jolly drunken brewers, or tech-savvy warriors with crystal-powered robotics, armour and weapons. Round or
> pointed ears. Fantasy hair colours are fine. Most are bearded; women and the young may be beardless. Short and stocky,
> with rare exceptions.


### Kobold
> A tiny, small, stocky creature with big ears. A kindred, hard-working miner of rare gems, with slightly humorous
> mining tools and powerful gem magic. Mostly red rubies. Any skin colour. Any place, not only caves. Other jobs are fine.


### Neutral
> A classic humanoid with simple shapes that never steals the spotlight. Objects and creatures are allowed too. Any
> colours; neutral schemes are preferred. A big signature prop is not required. Heroic or comedic follows the card's role.


### Undead (not voted yet)
Undead was not on the board. Use the general recipe and don't overdo skeletons. Ask the owner before batching Undead.

## 4. The rendering block (locked 2026-12-21, paste verbatim)

```
Match the attached reference cards exactly in rendering, lighting, colour and camera. A close three-quarter view: the character fills the frame, with its whole body in frame (never cropped at the shoulders, wings or tail), square 1:1. Rendering: polished painted fantasy card illustration with soft, rounded painterly shading and believable materials: fur in soft clumps, scales that read as scales, worn leather, real stone and wood. BACKGROUND IS THE HABITAT: the ordinary, real place this creature would actually live or work, chosen for it (a horse in a grassy field, an armadillo in a desert, a miner at a mine entrance), painted true to reality in its natural daylight colours, usually a bright blue sky with soft white clouds when outdoors. Keep it mundane and simple: a few big shapes, a low horizon, heavily blurred, low detail, no busy props or architecture. LIGHTING MAKES THE SUBJECT POP: a strong warm BACKLIGHT behind the character throws a bright glowing rim of light around its whole silhouette; the character is the brightest, most saturated and sharpest thing in the image, the background calmer and lighter in saturation. At most one small glowing magic accent where the card needs it.
```

Negatives (verbatim):

```
No text, letters, numbers, card frame, logo, or watermark; no colour-graded, tinted or single-hue background; no neon colours; no swirling glow trails or energy ribbons; no pastel or washed-out character; no detailed or sharp-focus background; no busy architecture or furniture; no photoreal rendering; no character cropped at the shoulders, wings or tail; no chibi; no flat cel-shading or thick outlines; one character only.
```

The 2026-10-28 "frozen" block is retired. Its colour-wheel complement grade made every background one tinted hue
(Mike: "stone is blood red or neon pink instead of just grey").

## 5. Prompt shape

```
<Card Name>, one square 1:1 finished card illustration for Ascent. SUBJECT: <tribe block>. A <personality> <role>
<species>, <main colours, in caps>, <size and build>, <the body feature that is the mechanic>. ACTION: the <main colour>
<species> <one moment that is the card's mechanic>. Habitat: <the real place it lives or works>[, at night]. <RENDERING
BLOCK> <NEGATIVES>
```

## 6. Tools

`C:\Users\kevin\ascent-art-tools\board-art.ps1` adds the tribe block, the rendering block and the five references for
you. See the `ascent-art` skill.
