---
name: ascent-fx-concepts
description: Make moving animation concepts for ASCENT to choose from, before anything is built in the game. A page with 4 or 5 playable effect ideas on the real board with real cards, speed and scrub controls, and side and color switches. Use when asked for concepts, mockups, options or new ideas for an attack, buff, rune, summon or other combat or shop effect. Not for wiring a chosen effect into the game (use ascent-choreography).
---

# ASCENT animation concepts

The output is ONE page with 4 or 5 ideas that really move, on the real board, so Kevin and Mike can pick in
seconds. Nothing in the game changes until one of them picks.

## Look rules (each one came from owner feedback)

1. **Minions lie flat on the table and the camera looks straight down.** Nothing has feet or a floor under it.
   - Rings take the card's oval shape and pulse OUT from the card. Never a squashed ring under the bottom edge.
   - Flames and sparks leave the whole rim, outward. They do not rise up the screen, and sparks do not fall.
   - "Up" is toward the camera: draw it bigger, with a shadow that slides away and softens. A slam is the
     reverse, then the card squashes.
   - An aura or ring around a minion travels WITH it while it moves (a lunge, a leap, a slide along the row). It never stays behind.
2. **Effect style, not clip art.** Light, fire, shards, ribbons, sparks and the card's own painted art. No drawn
   props (no train, claw, glove), unless the effect is a joke on purpose.
3. **Every concept is a different idea, not a recolor.** One sentence should say what happens and why it fits
   this card. If two sentences sound alike, drop one.
4. **Color means something.** Beast buffs are green, Demon and Imp buffs are purple, Demon fire damage is fel green. Ward is blue. Dwarves are gold.
   Glowing runes belong to Beasts: a Dwarf's magic is holy light running along the ground.
   Check what already uses a color before taking it. Offer a color switch when unsure.
5. **One clean hit.** Anticipation, hold, release. The number changes ON the hit, once, and stays readable: no
   flash, star or ring on the stat badges. Everything is gone within about a second.
6. **Both sides look the same**, turned over where direction matters.
7. **No sparks or stars on the art.** On a hit the card itself goes white hot for a moment, then cools through the
   effect's own color. Everything else leaves the rim on the table, under the card.
8. The bar is the Griff summon, the quest complete and the evolve effects.
9. **Never darken the board** or anything behind the cards, unless the owner asks for it on that effect
   (R-FX-NO-DARKEN-01): no dimming, no shade, no dark smoke. Dust is pale.
10. **A minion that makes another one go off again** (Sylus, Drakko, Chronos) reacts on ITSELF, sends one small mark to the other minion, and then
   that minion's OWN effect plays again, unchanged, once per repeat. Keep it light: it can happen many times in a fight.
11. **Subtle and arcane over literal.** Lean on smoky tendrils, wisps and soft light. Use few image cutouts.

## Steps

1. **Read what the game does now.** Find the card or rune, what triggers the effect, how often it can fire in one
   fight, and what plays today. Find the odd cases: no target on the board, six targets, three triggers in a row,
   the source dying. The odd cases decide which ideas survive, so they become buttons on the page.
2. **Look at the card's own art** (`packages/ui/src/art/`). Its colors and character are the best source of ideas.
3. **Write 4 or 5 one-line ideas**, then build them.
4. **Make the working folder** in your scratchpad, outside the repo:
   ```
   node .claude/skills/ascent-fx-concepts/kit/prep.mjs <folder> buff impscrap brood
   node .claude/skills/ascent-fx-concepts/kit/prep.mjs <folder> attack dm_backdraft rune:rune_hellfire
   ```
   `buff` = one minion powers up others. `attack` = one or more minions hit others. Run it again with more ids to add art.
   It needs `npm install` done once in the checkout.
5. **Edit `fx.js`** (the concepts), then the rows of cards at the top of `app.js` and the title, buttons and notes in `index.html`.
6. **Look at the frames yourself.** Expect two or three rounds of fixes. Check every concept at its key moments, plus each odd case:
   ```
   node .claude/skills/ascent-fx-concepts/kit/shot.mjs <folder> strip "D:200,400,540,640:imps=3" "D:400,580:imps=6,side=foe"
   node .claude/skills/ascent-fx-concepts/kit/shot.mjs <folder> page
   node .claude/skills/ascent-fx-concepts/kit/shot.mjs <folder> perf
   ```
   The pictures land in `<folder>-shots`. The checker uses its own hidden browser. Never use anyone's open one.
7. **Share it** as a private artifact: `index.html`, `engine.js`, `fx.js`, `app.js` and everything in `img/`, keeping the paths.
   Without artifact tools, run `shot.mjs <folder> serve` and give the local link. Send one picture with every concept at its peak too.
8. **Report briefly:** a small table (letter, name, what happens, when it hits), your pick and why, the odd cases, and one question: which letter and color.
9. **Feedback:** keep the same link and letters, and fix the same mistake in all the concepts, not only the one they named.
   A new look rule goes in the list above, in the same PR as the effect.

## How a concept is written (`fx.js`)

Everything is a pure function of `t` in ms, so it can be paused, slowed and scrubbed. No `Math.random`: use `R(index, seed)`.
In the `buff` example time 0 is the trigger:

```js
const D = { key: 'D', name: 'Big Self', line: 'One sentence.', beats: 'Key times in ms', hit: 520, end: 1000,
  src: (t) => ({ s: 1.05 }),             // the source's pose
  tgt(t, d) { return { s, x, y, rot, flash, dim, tc }; },   // each target's pose
  row(e, t, S, list) {},                 // optional: drawn once for the whole row
  draw(e, t, S, T, i, d) {} };           // drawn per target. S, T: {x, y, k}, k = size. d: {i, n, reach}
```

The `attack` example differs: `impact` in place of `hit`, and `d` holds the direction (`x, y, L, a, nx, ny`), so measure along it.
Its concepts were drawn before rule 1. Copy its structure and travel, not its rising flames.

Drawing calls on `e` (`engine.js`):
- `e.q(kind, x, y, halfWidth, halfHeight, rotation, heat, alpha, additive, seed, p0, p1, p2)`: one piece.
  Kinds: `GLOW SPARK FLAME SMOKE RING HOLE TONGUE STAR DARK PATCH`. For `FLAME` and `TONGUE`, `p0` burns it away from 0 to 1. For `RING`, `p0` is the thickness.
- `e.strip([[x, y, halfWidth, heat, alpha, erode], ...], seed, frequency, phase, additive)`: a ribbon of fire along a path.
- `e.cry(x, y, angle, length, width, {...})`: a crystal spike. `e.piece(...)`: a cut shard of a card.
- `e.cur = e.under` draws beneath the cards, `e.over` above them. Put it back to `e.over` after.
- Colors are the palettes in `PAL` (dark to hot, 5 steps). `heat` 0 to 1 picks along them. Add a palette there.
- Helpers in the buff example: `lick` (a flame leaving a point), `edge` (a point on the card's rim), `pulse` (a ring out from
  the card), `motes`, `land` (the shared "stats went up" hit), `call` (an ember from source to target).

The board is 1600 by 760, and a card is about 190 by 230.

## After they pick

Build it in the game with **ascent-choreography**, as a Pixi effect. The sketch is the reference for look and timing, not
code to paste. It must work in the Shop, at End of Turn and in combat, for both sides and at every combat speed, inside the
240 fps bar, and it adds a rule to the oracle (`packages/rules/src/registry/approved/`). The sketch's `perf` numbers are only a first
check, not proof for the game.
