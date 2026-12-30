# The effects overhaul: building the approved effects

Mike approved 79 replacement effects on 2026-12-28 ("ok they are all done"). This folder is the fixed list and what you need to build it.

| File | What it is |
|---|---|
| `approved.json` | The 79 approved effects: `id`, `group`, the picked idea, its colour, its `moves` as `[move, start ms, settings]`, and `tune` (Mike's own dials) |
| `sketch/*.js.txt` | The page's drawing code. `moves` and `moves2` hold every move, `stage` shows how they are played. Reference only |
| `look.mjs`, `strips.mjs`, `sheet.mjs` | Play effects in the real game in a hidden browser and save pictures |

## Batches (`group` in `approved.json`)

All seven are done: 1. Board and Gold: `board` (R-FX-BOARD-LOOKS-01). 2. `power` (R-FX-POWER-LOOKS-01). 3. `hand` (R-FX-HAND-LOOKS-01). 4. `spell`, `ruby` (R-FX-SPELL-LOOKS-01). 5. `rune`, `ancient` (R-FX-RUNE-LOOKS-01). 6. `combat`, `card` (R-FX-COMBAT-LOOKS-01). 7. `gear` (R-FX-GEAR-LOOKS-01).

Removed after they shipped, so in `approved.json` but not in the game: `discover` (owner 2026-12-28, "we dont need it"). Do not build it again.

Changed since (owner 2026-12-29, no clear ripple): `refresh` is a bar of light across the button, then motes off its end (`pillMoves.ts`); a spell cast with no target plays
`spell-light`, the card itself turning to light. `spell-sparks` is only for a spell aimed at a minion, and is now a flash, sparks and a glow. Choose One spells play one of the two when the pick or the aim casts them (`choiceCast.ts`).

## How to build one

The shared code is `packages/ui/src/moveFx/`:

- `looks.ts`: the effects. One entry is an effect. **Write your batch's looks in your own file** (`spellLooks.ts`, using `look()` from `look.ts`) and spread
  it into `LOOKS` with one line, so batches built at the same time do not edit the same lines.
- `moves.ts`: the moves. The same goes for a new move: your own file (`spellMoves.ts`, importing from `moveKit.ts`), one spread line in `MOVES`.
- `moveMesh.ts`: every approved colour is there already. `moveFx.ts`: the player, `playLook(id, { to, from, speed, colour })`.

An id in `LOOKS` that is also a workbench def is taken over everywhere at once: `playDef` sends it to the look (`playBoardLook`), with its sound,
speed, colour and targets. So most effects need only their entry, and no caller changes.

From the sketch to the game: `kind: 'haze'` is `kind: RIB.haze`, `style: 'snake'` is `path: PATH.snake`, `shape` is `FLY`, `over: true` is `over: 1`, and
`c` is the last item of a step. Every setting is a number. `draw` is `wisps` with `inn: 1`, `n: 14`, `far: 1.3`, `w: 14`. A sketch step without a `gap` still
staggered its targets a little (`gap()` in `stage`): write the gap you want. `motes` with
`inn: 1` is `gather`. `carry` is only the page moving a card about, to show that an effect follows it: leave it out.

Every move the approved effects need is written. A move that only one batch used is in that batch's own file (`spellMoves.ts`, `gearMoves.ts` and so on).

**An effect that must not travel with a dragged card** (Paymaster Pimm's coins) has `put: true`: once the card is picked up it plays on in the slot. With `stays: true` it also
plays to its end there after a sale.

**An effect that lasts as long as a state** (Cia, Funeral on Loan) has `lasts: true` and is made only of moves marked `loops`, which repeat without a seam every
`ms`. The caller ends it (`playDef(..., { loop: true, uids, hidden })`). While its card is dragged it is drawn on the canvas above, in front of the card.
**An effect over a dialog** (the offer of Ancients) has `above: true`, and all of it is in front. **On a full screen over the board** (the post-game rank) it has
`above: { face }`; `face` is the picture to draw again between its two layers.

Batch 4 added `rope`, `rise` and `band` (`spellMoves.ts`), and to the player: `from` can be a card (the effect follows it) or a bare place; `self: true` on a
look plays it on the giver; `knock` pushes along the line from the giver (`ux`, `uy`); an effect whose card leaves the page fades in 220 ms. A caller of `playDef`
that knows where a cast came from passes `origin`. When a number or a card must wait for the landing, export the landing time beside the look
(`SPELL_HIT`, `LASSO_HIT`) and read it at the caller, so the two cannot drift apart.

A look sent from a button names that button in `from` (batch 2). The status bar's buttons cover the table's canvas, so a look on them is `front: true`.

## Rules that came from Mike's notes

- What lands on a minion lands on its FRONT: `over: 1`. Wide rings and bands stay behind, or they cross Attack and Health. Batches 5 to 7 have many of these.
- Never darken the board. Never cover Attack or Health. Gone in about a second.
- The effect goes where its card goes: pass `card`, never a place read once.
- Rune, tribe, rank and Ancient effects take the colour of the thing that plays them (`colour: null` in the list).

## Seeing it

Pictures at full speed miss most of an effect, so play it slowly:

```
cd apps/web && VITE_PERF_BENCH=1 npx vite --port 5391 --strictPort --host 127.0.0.1
FROM=1 IDS=lasso,spell-bounce node docs/fx-overhaul/look.mjs <out> docs/fx-overhaul/strips.mjs
node docs/fx-overhaul/sheet.mjs <out> 300 lasso spell-bounce
```

Take another port (`PORT=5392`) for each checkout. In that build the page also has `__playLook`, `__looks`, `__moves` and `__looksLive`. Then play the real
thing once too (a real cast, a real sale): the caller is where most of batch 1's bugs were.

What bit batch 1: React replaces a card's element when an offer swaps, which ends what follows it (the player finds it again once); a minion sold is gone from
the page before the sale is presented (`holdSold`); the local type check and web build need `NODE_OPTIONS=--max-old-space-size=12000`; run
`npm run perf:apm -- --dist <bench build> --guard --secs 15` before the pull request.

What batch 5 added to the player: `from` (where a look's giver stands), `stagger` (each next target of one gift starts that much later), `above` (it plays over a
dialog: without it the dialog hides all but the flash), and a caller's `colour` and `wait`. A node on the HUD needs `over: 1` for its line of light, because its gold
frame lies over the table's effects. A minion's buff goes through `playRuneBuffUnit` / `fireBuffFx`
in `buffFxRender.ts`, and the number waits for the landing time next to the looks (`TRAIL_HIT`, `TENDRIL_HIT`).

What batch 6 added to the player: `part` (the look sits on a part of its card, such as the medallion, and follows it), `tribe` (it takes the colour of the tribe of
the card it plays on), `rest` with a caller's `until` (it holds at that moment until the caller lets go), and a caller's `giver` (an element that stands in for a
giver that has left the board). A keyword event that rides another moment is played by the `keywordFx` channel, not by the `keyword` kinds' own binding.
