# From letting go of a card to the next frame

Michael asked for a performance sweep. The gauntlet's `shop-actions` scene read one frame in eight late, but it dispatches up to
150 actions 60 ms apart, about 16 a second: a stress test, not play. `npm run perf:apm` uses a real mouse at a chosen pace.

On Michael's PC (RTX 4090, about 173 Hz, nobody at it, main 8e00544c1 against v0.2.44, two runs each, alternating):

| | main | v0.2.44 |
|---|---|---|
| Frames over 6.25 ms at 6 actions a second | 19.4 / 20.2 % | 14.6 / 13.8 % |
| Main thread per action at 6 a second | 122 / 120 ms | 107 / 108 ms |
| Release to the first frame, median, at 6 a second | 25.0 / 25.7 ms | 5.4 / 5.9 ms |

- **Half the sells at 2 a second were not accepted on main.** The script, not the game: it let go of each minion on top of a lobby rail
  seat, whose scout card then opened over the last board slot and took the next press. The script now lets go clear of the rail.
- **The bought card was measured after `body.dragging` came off** (the triple braid's source), a forced restyle on every buy and
  against R-PERF-APM-03. It reads with the drop's other rects now. In a cloud trace the read went from 4.3 to 0.9 ms, but most of
  that restyle moved to the row slide's own measuring: a buy's total did not change beyond noise.
- **The 20 ms is not explained yet.** It does not show without a real GPU. `perf:apm -- --release-trace` is new for it: per kind of action,
  what fills the time from the release to the next frame, with the GPU process beside the main thread.
