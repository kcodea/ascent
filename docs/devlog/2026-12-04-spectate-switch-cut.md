# 2026-12-04 — Spectate: the switch cut, and no hover peek on the rail

Two owner fixes to the spectate theater (#3026).

- **The hover peek card is gone** (owner: "this mouseover here doesnt need to be there, it's redundant"). `PeekCard`,
  its state, its per-hover rect read and the `.lvt-peek*` CSS are deleted. A tile keeps its own hover nudge; a click, Q / E
  and 1 to 9 still switch. R-SPECTATE-LIVERAIL-01 updated.
- **The switch is a broadcast cut** (owner: "the transition into the other player's screen is kinda jarring, like the
  loading with the small portrait"). `LiveSwitchVeil` (a full-window veil with a small framed round portrait) became
  `LiveSwitchCut` (LiveTheater.tsx): a navy panel over the GAME AREA only (it starts at the rail's right edge, so the rail
  stays in view and its WATCHING marker moves to the new game at once) sweeps in from the rail's side (320 ms, the house
  ease-out `cubic-bezier(0.22, 1, 0.36, 1)`), carrying the incoming player's large faded hero art, name, crest, hero and
  step; the copy and art follow a beat behind. It holds while `useLiveSwitch.to` is set, and at least `CUT_HOLD_MS`
  (300 ms) once in, then sweeps off to the right (300 ms ease-in). The bar's contents are keyed by game, so they remount
  and fade in once instead of popping every value. Transform / opacity only, one-shot; reduced motion is a 150 ms
  crossfade. R-SPECTATE-SWITCH-01 updated.

Dev: `?fakeLiveRoom=1` adds `window.__liveSwitchDemo(i, loadMs)` (a negative `loadMs` waits for
`window.__liveSwitchLand()`, for frame-by-frame captures) and `setLiveSwitchTimeoutForTests` stretches the 12 s give-up.
Tests: two new cases in `liveTheaterHud.test.tsx` (no peek; the cut's area, marker, hold and exit; the least hold on a fast
load).

## Scope addition: where a watched game's end takes you (R-SPECTATE-END-04)

Owner: "when a spectator's game ends they should be taken back to the live games area if they dont have auto director
on, which would take them to another game if possible". Before, every live lobby end shut the end gate and opened it on
the Play menu (`titleView: 'modes'`) with the end notice; Auto-follow then counted down 8 s on the notice.

- **Auto-follow off, or no game to go to:** the same gate and notice (place, XP, Watch next), but the doors open on the
  **Live Games page** (`showLiveGames`, `titleView: 'menu'`). R-SPECTATE-END-01's "Play menu" now holds for Versus only.
- **Auto-follow on and a game is watchable** (`watchNextOf` with the director's focuses): no gate, no notice; the one
  switch path (`switchLiveGame`) takes you there behind the cut. `endWatchedGame` gained a `handoff` that skips the gate
  but still sends the last beat and queues the watch XP. A join that fails lands on Live Games.
- Wiring: liveWatch.ts exposes `setLiveEndHandoff`; liveSwitch.ts registers it at load (liveWatch never imports the
  switch). Tests: four cases in `liveGames.test.ts`; the existing viewer test now expects Live Games.
