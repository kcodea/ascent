# 2026-12-07: the post-game result is three columns, the Aether its own beat

Owner: "make the aether gain its own beat in the placement reveal. lets shift to three columns".

- The post-game screen's result beat (`packages/ui/src/postGame/PostGameScreen.tsx`) is rank, Account XP, Aether: three slots of
  one size. The Aether was a block at the bottom of the XP plate's breakdown, shown only when the XP sweep finished.
- `AetherPostgame` (in `progression/ProgressionPostgame.tsx`) is the new plate: the lines ("Played", the place), then the total
  lands with one pop, then the wallet's new balance (`result.aetherBalance`). It starts when the XP plate reports `onDone`, and
  plays once per settled run (its own key in the "presented" list, `<runId>#aether`).
- `ProgressionPostgame` takes `aether: 'inline' | 'separate'`. Every other mount (the tutorial card, the spectator notice, the
  Versus / Duos result) keeps the inline block; only the post-game screen separates it.
- The Aether slot is in the grid from the first frame of a game that can pay (Aether on, not Practice), so the row never
  re-centres. It is dropped only if the settlement answers with no Aether at all. Practice keeps the XP alone in the middle.
- No sound on the Aether beat yet, and no count-up on the numbers: both left for the owner to ask for after seeing it.
- Rule R-POSTGAME-02.
