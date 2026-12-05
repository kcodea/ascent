# Card frames

The minion oval, the Taunt shield, the spell arch and the tier badges are BUILT by `npm run frames:build`
(`scripts/build-minion-frames.mjs`) from layered source art in `assets-src/card-frames/`. Do not edit the files in
`minion/`, `taunt/`, `spell/` or `tier/` by hand: change the source layers or
`packages/ui/src/minionFrame/minionFrames.json` and run the build again. The build also writes the measured numbers
the stylesheet uses (`packages/ui/src/minionFrame/minionFrame.measured.json`), and `minionFrame.test.ts` fails until
`styles.css` matches them. Spec: `docs/superpowers/specs/2026-12-01-card-frames-tier-shields-design.md`.

Precedence per card: spell (or Ruby) → arch · else Taunt → shield · else → oval. If a frame image fails to load,
the card shows its art with no frame.

## `minion/` — the oval (every non-Taunt minion)

A ring with the minion's tribe gem on each side (a pair, one above the other, for a printed two-tribe pairing), one
image per look and metal (`silver-beast.webp`, `gilded-beast-dragon.webp`), plus `shadow-<metal>.webp` (the inner
shadow, traced from the ring) and `outline.webp` (the silhouette the hover glow and the tint are masked to). Source:
`assets-src/card-frames/minion/<metal>/ring.png` and `side-<colour>.png`.

## `taunt/` — the Taunt heater shield (2026-12-01)

The same looks as the oval on a heater shield: the tribe gems sit on the shield's side blocks at the oval's gem size.
`silver-<tribe>.webp`, `gilded-<tribe>-<tribe2>.webp`, `shadow-<metal>.webp`, `outline.webp`. The build repaints the
shield's soft edge from its own metal, centres its opening on a 1120 x 1536 canvas, and traces the art window (the
opening grown by 6px) into the stylesheet's `--heater` clip. Source: `assets-src/card-frames/taunt/<metal>.png`.

## `spell/` — the spell arch (2026-12-01)

A bare silver arch for every spell, Ruby and Gift: `silver.webp`, `window.webp` (the art window mask: the opening
grown by 6px) and `shadow-silver.webp`. Source: `assets-src/card-frames/spell/silver.png`; `gold.png` is stored for a
gilded spell and not built. The Set 4 Whisper arch keeps the older painted art (`whisper-spell-frame.webp`, on the
geometry of `spell-frame-arch.webp` and `spell-art-window-arch.webp`, which stay for it).

## `tier/` — the tier badge

One numbered shield per tier and metal (`silver-3.webp`, `gilded-7.webp`), trimmed from
`assets-src/card-frames/tier/<metal>-<n>.png`. A minion shown as part of a board shows no badge
(R-TIER-BADGE-BOARD-01).
