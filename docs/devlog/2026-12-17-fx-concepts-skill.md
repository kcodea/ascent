# 2026-12-17: a repo skill for animation concepts

`ascent-fx-concepts` packs up how the Hellfire, Fel Spikes, Mirror Sheen and Imp buff concept sheets were made, so either
owner's Claude can do it. Kevin asked for it after the Imp buff sheet.

- `SKILL.md` has the look rules from owner feedback (the newest, from Mike: minions lie flat on the table, so rings pulse
  out from the card and nothing rises from its feet), the steps, and the drawing calls.
- `kit/` is the sketch engine (WebGL2, no library), two worked examples (`buff`, `attack`), `prep.mjs` (makes a working folder
  and pulls card art from the repo) and `shot.mjs` (frame strips, speed, page checks, local serving).

It is a sketching tool only. Nothing in the game loads it. Checked by making both examples from a clean folder: no page errors,
no missing files, fits desktop and phone width, and every concept draws in about 1 ms or less per frame (worst 5%) on Kevin's PC.
