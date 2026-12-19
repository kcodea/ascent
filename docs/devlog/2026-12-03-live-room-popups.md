# 2026-12-03 — Spectating settings, other games' pop-ups, Watch next

Third stacked `feat/live-room` PR (on the theater).

- **Settings** (`live/spectatingSettings.ts`): one row list drawn by BOTH panels (shell Social tab and the in-game
  SettingsPanel), so the Settings parity check holds and they cannot drift. Saved via `spectatorPrefs.ts`.
- **Pop-ups** (`live/livePopups.ts` pure, `LivePopup.tsx` host): `decideMoment` (settings gate, never the watched or a
  finished game, Jump to Final 2s wins over popping), `offer` / `tick` / `dismiss` (one shown, one newest waiting, 6 s
  show, 8 s gap that a close does not shorten). A 1 s check only while something is up; the card is a portal on
  <body>, outside the scaled stage, left of the rail when open (`--lvt-railw`).
- **Watch next** (`watchNextOf`, `SpectatorEndNotice`): featured else hottest, never the ended / full game; Auto-follow
  counts down 8 s. The notice now carries the ended game's `target`.

Verified: `livePopups.test.ts`, settings parity (`phInfoPages.test.tsx`), typecheck + lint, screenshots.
