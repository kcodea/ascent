# 2026-12-17: a stray second press no longer sells a minion

A player reported "I sell a gold and my Valyou disappears" (run 1456, round 13, 1:56). The replay shows Golden Ale cast
over the warband mid-flick, then a second press 60 ms later on Valyou, which the same flick carried into the sell zone.
The sim was right: it received a normal `sell` for Valyou. The likely cause is a mouse button losing its hold for a
moment; the replay does not record raw button events, so that part is inferred.

**Rule (R-STRAY-PRESS-SELL-01):** a board minion pressed less than 90 ms after a DIFFERENT card was let go cannot be sold
and springs back. `strayPress.ts` holds the check; `Recruit.tsx` records each release and marks the next drag.

**Why 90 ms and why "different card".** Measured over all 1,372 stored replays (46,719 sells). Release to press:

| | Gap |
|---|---|
| The three accidents (runs 1456 twice, 483) | 49, 58, 60 ms |
| Fastest real sell of a different minion | 113 ms |
| Selling the minion just played, top 10% of games by late APM | often 80 to 110 ms |

A flat "200 ms between drops" cutoff was rejected: fast players really play and sell the same minion 203 ms apart.

Both times are the events' `timeStamp`, not `performance.now()` in the handlers, so a slow frame cannot shorten the gap.

**Checked in a real browser** (prod bench build, real mouse events): the slip (34 ms, Golden Ale then Valyou) keeps Valyou and
the Ale still pays; the same moves at 161 ms sell; playing a minion and selling that same minion at 66 and 81 ms sells.

**Not covered:** a stray press later than 90 ms, and a stray press that only rearranges the board.
