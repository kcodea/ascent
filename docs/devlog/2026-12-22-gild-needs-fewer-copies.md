# A Gild that starts to need fewer copies counts at once (2026-12-22)

Owner report: Disco Dan's Ancient of Bonds did nothing for a player with 2 copies on the board.

The pick wrote the lower count (`ancients.gildAt2`), but nothing ran `checkTriples` until another card arrived. Rune of
Twin Gilding, Gilded Shortcut and a gained Midas' Touch lower the count the same way. `fewerCopiesTripleSweep` in
`reducer.ts` compares `gildCopiesNeeded` before and after every action and checks once when it fell (R-TRIPLE-FEWER-01).
Locked hand cards still wait for their lock.

The golden trail in the Shop now asks for the count per card too, so a Setlist Gild sends 2 trails, not 3.
