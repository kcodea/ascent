# 2026-12-29: a shorter pause when a game opens the Shop

Every game has one long frame between the hero pick and the first Shop. On a real gaming PC it was 0.2 to 0.3 s. A
cloud profile of that moment showed work the frame did not need. Three things moved out of it (R-PERF-SHOP-OPEN-01):

- **The first opponent.** Drawing the lobby rail names your next fight, and that played the opponent's whole recorded
  game. `recordingUpTo` now plays it as far as round 1, and the slices from R-PERF-SEAT-SLICES-01 carry on
  from there. Boards come out in wave order, so an early board equals the finished recording's.
  From the first fight on every opponent's whole recording is built, so a save still holds it (R-LOBBY-SERVE-01).
- **Two layout reads.** The rail's reflow and the bottom left buttons read positions inside the commit. Both now read
  them just before the next paint.
- **One sound.** The reverb for the wipe's crank is prepared on idle time.

Cloud result, three runs each, all opponents generated: the longest task went from 540 to 650 ms (median 598) down to
407 to 537 ms (median 503). Not timed on a real PC.

Still inside the hero pick: `canFieldBoard` plays a first turn for each generated live opponent, about 0.14 s in the
same profile. Moving it means doing that work during hero select.
