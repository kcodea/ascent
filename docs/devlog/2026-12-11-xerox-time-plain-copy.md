# Xerox x Ancient of Time: plain copy, not exact (2026-12-11)

Owner bug report: "xerox ancient of time should be get a basic copy, not an exact copy".

`xeroxStartOfTurn` pushed `exactBoardCopy`, so every turn handed over a full duplicate of a buffed or Gilded minion.
It now goes through `grantMinionToHandOrBoard(state, def, false)`, the grant every other "plain copy" uses (printed
card plus run-wide card buffs, never Gilded, claims a pool copy). The text says "plain copy", the game's word for it.

The other Xerox pairings (Death, War, Bonds, Copy Machine itself) still make exact copies. Rule: R-ANCXEROX-07.
