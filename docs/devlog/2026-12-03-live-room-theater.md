# 2026-12-03 — The spectate theater: Live Games rail, strip, switching

Second stacked `feat/live-room` PR (on the Live Games hub). Owner ask: the approved "Concept 1 · Theater Rail" spectate
screen, plus (coordinator follow-up) a holistic spectator HUD pass.

- **Theater scale, not a layout change** (`stage.ts` `setStageTheater`, R-SPECTATE-THEATER-01). The stage gets one more
  uniform scale through the CSS `scale` property (compositor only, independent of the fit's and the hero cameras'
  `transform`). `fit.s` becomes `s * k`, so `toStage` / `rectToStage` / `gameBox` and every Pixi scale stay right with
  no call-site change. The window-sized `canvas.pixi-screen` layers take `scale: 1 / k` so a measured screen point is
  still the right Pixi point (verified: every canvas rect stays [0, 0, W, H] with the rail open).
- **Why the rail is on the RIGHT**: the stage's rule is "origin = window top-left" and ~130 `toStage` calls treat a
  position and a length the same. Scaling about the top-left keeps that true; a left rail needs an offset that every
  one of those calls would have to learn. Flagged for the owner.
- **HUD fold**: one Leave (on the rail while it is open), my plate + stands stay top-left in the game (the emote wheel,
  fellow emotes and chat bubbles anchor to them in stage space, so moving them outside the stage would break those).
  Prev / Next use the existing rebindable `spectatePrev` / `spectateNext` keys.
- **Switching** (`liveSwitch.ts`, R-SPECTATE-SWITCH-01): one path, a veil until the new game's first frame; the
  watch-to-the-end reward is per game (test: the old game's end no longer reaches or pays the watcher).
- **Bench**: `__bench.liveRoom()` on a `VITE_PERF_BENCH=1` build for prod-bundle frame measurements.

Verified: `liveTheater.test.ts`, `liveTheaterHud.test.tsx`, spectator HUD tests; typecheck + lint; screenshots at
1280 / 1600 / 2560 (open, peek, shut); prod bench frame times in the PR body.
