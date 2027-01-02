# From letting go of a card to the next frame

Michael asked for a performance sweep. The gauntlet's `shop-actions` scene read one frame in eight late, but it dispatches up to
150 actions 60 ms apart, about 16 a second: a stress test, not play. `npm run perf:apm` uses a real mouse at a chosen pace.

On Michael's PC (RTX 4090, about 173 Hz, nobody at it, main 8e00544c1 against v0.2.44, two runs each, alternating):

| | main | v0.2.44 |
|---|---|---|
| Frames over 6.25 ms at 6 actions a second | 19.4 / 20.2 % | 14.6 / 13.8 % |
| Main thread per action at 6 a second | 122 / 120 ms | 107 / 108 ms |

- **Half the sells at 2 a second were not accepted on main.** The script, not the game: it let go of each minion on top of a lobby rail
  seat, whose scout card then opened over the last board slot and took the next press. The script now lets go clear of the rail.
- **The bought card was measured after `body.dragging` came off** (the triple braid's source), a forced restyle on every buy and
  against R-PERF-APM-03. It reads with the drop's other rects now. In a cloud trace the read went from 4.3 to 0.9 ms, but most of
  that restyle moved to the row slide's own measuring: a buy's total did not change beyond noise.
- **A release is 1 to 5 ms slower on main, not 20.** The tool first said 25 ms against 5. It read the frame's own timestamp, which is the
  frame's scheduled start and can lie before the end of a handler that is still running, so the two builds were measured to different
  frames. It uses the time the callback ran now. `perf:apm -- --release-trace` is new and showed it: per kind of action, what fills the
  time from the release to the next frame. Old `release -> first frame` numbers do not compare with new ones.
- **Refresh is the action that got slower: 37 to 41 ms on main, 21 to 23 ms on v0.2.44** (only one or two samples a run). Its seven new cards (232
  elements) were styled three times in one press: to place them, after `applyFanOut` wrote `--deal-dx`, and after `orderBadges` wrote
  `--bz` (new since v0.2.44). Both variables inherited, so each write restyled the whole card for a value only the card itself reads. They
  are registered `inherits: false` now (R-PERF-OWN-VAR-01). In the cloud, 16 refreshes a build, one run each: handler and style together went from 44.4 ms
  (main) to 38.1 ms, style from 19.5 to 14.4 ms. On Michael's PC (main 7473e876a
  against this branch, two alternating runs, 7 refreshes each): release to frame 28.8 / 28.3 ms on main, 21.1 / 24.6 ms with the fix; style 15.7 / 15.0
  against 8.4 / 10.8 ms. Plays and sells gained 1.5 to 6 ms in both pairs, buys about 1 ms, casts nothing clear. At 6 actions a second the
  burst as a whole is nearly the same (mean frame 7.4 / 7.5 against 7.3 / 7.3 ms).
- **The tool's sells** still landed on the scout card at 1080p after the first fix: the drop point itself is over a seat. The mouse now
  moves off after each play, and every sell is accepted on both builds.
