# Gorr x Ancient of Time: the End of Turn refresh no longer overfills the Shop (2026-12-24)

Owner: "the way this ancient triggers is janky, it like overflows the shop then corrects".

- Cause: every offer that entered the row inside a trigger was announced as a Shop Madness refill. A refill is drawn beside the
  offer it replaced, which the eat then hides. A refresh eats nothing, so old and new offers were drawn together until the commit.
  The spell slot and the freeze waited for the commit too.
- The trigger diff now tells a roll apart (`shopRollsMade`) and emits one `shopChanged: refreshed` with the whole row and the
  spell, then `shopChanged: frozen`. This covers any End of Turn effect that refreshes the Shop, not only this Ancient.
- On the beat: the power lights, the new row deals in as the Refresh button deals it (260 ms), then the ice grows and pale blue
  light runs along the Shop's edge (900 ms). All approved pieces, no new art. A sped-up replay just swaps the row.
- A refresh in the projection resets earlier Shop climbs: its offers already carry them. Rule: R-SHOP-EOT-REFRESH-01.
