# ASCENT art direction (locked 2026-12-21)

This is the contract for every new minion picture. It comes from the Art Direction board: Kevin and Mike each voted on
all 174 minion pictures and on 40 look questions. Kevin settled the 43 places they disagreed on 2026-12-21. Where this
file and an older doc disagree, this file wins. The rendering (section 4) is the board-art style that made the Season 1
planner art, which Kevin called "our best art results" on 2026-12-21, plus Mike's notes on light colour and night. Five
test rounds of other blocks the same day (pastel haze, deep colour grades, habitat plus backlight) were tried and dropped.

Older background that still holds: `docs/art-restyle/STYLE-GUIDE.md` and `docs/art-prompt-system.md` §1b. Those
two are local docs and may not be in your checkout.

## 1. Whole-game rules

| Question | Ruling |
|---|---|
| Painted or 3D film look | **Painted only.** No glossy 3D toy or film-render look. |
| Lighting | **Warm light, a bright rim, one soft glow.** Pick a light colour per card and vary it across cards. Never default to teal or cyan-blue (Mike, 2026-12-21). |
| Background | **A calm, believable place, out of focus,** that contrasts the character in value. Night or a darker background is fine when the card suits it (Mike: midnight for a white subject). |
| Colour | **Deep, grounded colours on a dark, quiet background.** No pink and no pastel (Mike, 2026-12-21). No colour added just to be colourful. |
| Framing | **One character, 70 to 80 percent of the frame, whole silhouette readable.** Groups and close-ups are rare exceptions. |
| Magic effect | **Not required.** One soft glowing accent at most, usually the card's mechanic. |
| Mood | **Lean serious.** Characters have adult attitude. Cute is for genuinely small or young creatures. |
| Modern-day things | **Rare exceptions only.** Fantasy world by default. |
| Gold trim | **Only where it fits** the character. Not on every card. |
| Old 512 px pictures | **Keep the good ones.** Redo only the ones that look wrong. |

## 2. Recipe

- Build the whole design around ONE bold, inventive visual idea, like the references: one character with one feature
  that IS the card's mechanic.
- Name the main colours. Vary light and background colours across a batch so the board doesn't turn one hue.
- **Per-card knob (Mike):** a card may ask for night, midnight or a darker background.
- **Fixing a picture that's nearly right:** recolour it instead of redrawing. Attach the in-game picture and change only
  the background and light (Theo navy and Gulaag midnight, 2026-12-21). The minion stays exactly as drawn.
- Make 3 versions per card and let the owner pick. Never remake a picture the owner already calls a winner.

## Style references

Five per tribe, in `C:\Game Assets\Ascent Art\Art References\`, listed in `refs-<tribe>.txt` beside the scripts:

| Tribe | References |
|---|---|
| Beast | Kong, Grim, Wooly, Fetch, Kennelmaster |
| Demon | Chipper, Contract Butcher, Evolving Abomination, Monstrocity, Pit Warden |
| Dragon | Matriarch, ImmuneIggy, Tolan, Woozy, Peeper |
| Dwarf | Lieutenant Thane, Billings, Paymaster Pimm, Edward Keg-hands, Young Thane |
| Kobold | Jewel, Jeweler, Hot Hands, Lapidary, Jailbreaker |
| Neutral | Black Belt Brian, Drakko, Mercenary, Buddy Buddy, Soul Broker |

The tool takes at most 5 reference pictures. To redraw an existing character in this style, swap one tribe reference
for the character's picture (Suulomades, 2026-12-21).

## 3. Tribe blocks

`board-art.ps1` adds the tribe's block to every prompt (from `tribe-blocks.json`).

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

## 4. The style line (locked 2026-12-21, paste verbatim)

```
Style: match the attached reference cards exactly: soft matte painterly 3D, smooth simplified forms, a calm believable out-of-focus setting that contrasts the character in value, one soft glowing accent, very little ornament. The whole design is built around ONE bold, inventive visual idea, like the references. One character filling 70 to 80 percent of the frame, whole silhouette readable, square 1:1, no text, border or logo. Choose a light colour for this card and vary it across cards: never default to teal or cyan-blue lighting. Night or a darker background is fine when the subject asks for it.
```

It says "painterly 3D" and still reads as painted: soft matte shading, never glossy plastic. Keep it as written; it is
the line that made the art the owner picked.

## 5. Prompt shape

```
<Card Name>, new card art. Tribe look: <tribe block> Subject: <identity and main colours>, <the one bold idea that is the
mechanic>, <pose and camera>, <setting>[, at night]. <STYLE LINE>
```

## 6. Tools

`C:\Users\kevin\ascent-art-tools\board-art.ps1 -Jobs <json>` builds that prompt for you: the tribe block, the style
line and the tribe's 5 references. `-RefsFile` swaps the references for a one-off. `codex-art.ps1` restyle mode
(`-Sources`) does recolours. See the `ascent-art` skill.
