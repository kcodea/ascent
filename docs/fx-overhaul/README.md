# The effects overhaul: building the approved effects

Mike approved 79 replacement effects on 2026-12-28 ("ok they are all done"). This folder is the fixed list and what you need to build it.

| File | What it is |
|---|---|
| `approved.json` | The 79 approved effects: `id`, `group`, the picked idea, its colour, its `moves` as `[move, start ms, settings]`, and `tune` (Mike's own dials) |
| `sketch/*.js.txt` | The page's drawing code. `moves` and `moves2` hold every move, `stage` shows how they are played. Reference only |
| `look.mjs`, `strips.mjs`, `sheet.mjs` | Play effects in the real game in a hidden browser and save pictures |

## Batches (`group` in `approved.json`)

1. Board and Gold: `board` (done, R-FX-BOARD-LOOKS-01). 2. `power`. 3. `hand`. 4. `spell`, `ruby`. 5. `rune`, `ancient`. 6. `combat`, `card`. 7. `gear`.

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
staggered its targets a little (`gap()` in `stage`): write the gap you want. A pose that lasts, or that follows a card for as long as a state holds
(Cia, Funeral on Loan), needs a play that does not end by itself, which the player does not have yet.

Moves that several batches need are written. The rest, and the batch that needs each: `spent` (2), `veil`, `mistloop`, `carry`, `hold`, `ringof`,
`drift`, `glint` (3), `rope`, `rise` (4), `orbit`, `slash`, `call` (6), `lift`, `crank`, `hop` (7).

## Rules that came from Mike's notes

- What lands on a minion lands on its FRONT: `over: 1`. Batches 5 to 7 have many of these.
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
frame lies over the table's effects. `edge` outlines a card and leaves its Attack and Health clear. A minion's buff goes through `playRuneBuffUnit` / `fireBuffFx`
in `buffFxRender.ts`, and the number waits for the landing time next to the looks (`TRAIL_HIT`, `TENDRIL_HIT`).

What batch 6 added to the player: `part` (the look sits on a part of its card, such as the medallion, and follows it), `tribe` (it takes the colour of the tribe of
the card it plays on), `rest` with a caller's `until` (it holds at that moment until the caller lets go), and a caller's `giver` (an element that stands in for a
giver that has left the board). A keyword event that rides another moment is played by the `keywordFx` channel, not by the `keyword` kinds' own binding.
