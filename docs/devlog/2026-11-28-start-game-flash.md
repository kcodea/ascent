# 2026-11-28: The start of a game no longer flashes

**Report (owner):** "I'm seeing some flashing in the start game animation after the hero select thing. Flashes like once or twice."

**Found by measuring, not guessing.** A production bench build (`VITE_PERF_BENCH=1`) driven headless on the real GPU through
Practice, hero select and the real Select Hero press, with a ~100 fps CDP screencast and a per-frame log of the overlays. Average
brightness of each frame (0 to 255) showed both flashes plainly. Nothing mounted late, decoded late or unmounted early: it was the
dims.

**Flash 1 (the big one).** The lobby reveal was held for the frame opening (#2874, R-LOCATION-06) with its dim forced to zero, so
the ring opened onto a fully lit board (brightness up to ~146, with the ring's edge light peaking on top) and at 90% of the opening
`lobbyReveal.release()` slammed the reveal's dark dim in over 260 ms (down to ~45). Lit, then dark, inside half a second.
Fix: the reveal's dim stands from its first frame (it is under the launch canvas, so nobody sees it arrive); only the line-up waits
for the release. The ring's edge light now fades to nothing by the end of the opening, where the draw after it has none (it was cut
from ~27% in one frame).

**Flash 2.** The reveal lifts its dim as the rail builds, then the Good Luck intro fades its own dim in: the board was fully lit
(~117) for most of a second in between. Fix: the reveal publishes when its dim lifts and for how long (`lobbyReveal.liftDim`,
`useLobbyRevealDimLift`), and the Good Luck overlay, which now mounts its dim (only) at zero while it waits behind the reveal, brings
it up over exactly that span: a crossfade. The same node carries on under the words, so their usual fade-in is skipped when the
hand-off happened. Without a reveal the words fade their dim in as before. The Good Luck dim is a pool in the middle, so the rail at
the edge still builds on a clear board.

**The halo pop.** `LaunchCharge.release()` started a second animation on the halo while its beat was still running. Two animations on
one property are run by the page, and the page is busy starting the opening there, so the halo jumped out in a frame. Now the beat is
cancelled and the going-out starts from the halo's current opacity and transform (one style read, once).

**Measured, same machine, same drive (Practice, offline):**

| | Before | After |
|---|---|---|
| Frame opening | ~50 up to **146**, then down to **45** in 0.3 s | ~50, the ring's own light to 91, settling at **43** (the board is dimmed under it) |
| Reveal to Good Luck | lifts to **117**, then dims again | holds **82 to 86** through the hand-off |
| End | | lights once, to 116, as the words end |

Rule R-START-FLASH-01; tests in `LobbyReveal.test.tsx` (they fail without the fix). Probe: a scratch Playwright script, not committed.
