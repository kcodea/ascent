# Rebirth burns back in white

Owner, 2026-12-29: "do A, but add in the animation from C in white without the number s staying", "make rebirth not color agnostic - it
should be its own keyword effect like rise/etc have", then "looks good - build it" (R-REBIRTH-FX-01).

- `packages/ui/src/rebirthReturn/` replaces the `rebirth-flame` look (tribe colored), the blue flame pillar and its embers, and the
  borrowed whoosh. It follows the shape of `riseReturn/`: burn at the death, gather in the end of the wait before the return, land with it.
- The picture has one clock. It stands still at `REBIRTH.rest` while the ember waits, so a long Echo between death and return needs nothing.
- The card comes back with the numbers it returns with. In a fight they are read from the log (`riseAhead().back`) and put on two hidden
  badges so the picture can be painted early; in the Shop the new body is already there, unseen, and is painted as it is.
- A body with both Rebirth and Rise plays Rebirth, because the engine resolves it first.
- The hold after a return dropped from 700 ms to 200 ms: the body used to take 900 ms to form after its beat started, and now it is whole
  when the beat starts.
- In the Shop a Rebirth lands 760 ms after the death instead of 460, so the burn is not squeezed.
- The crown a living minion wears was not part of the ask and is still blue-white.
