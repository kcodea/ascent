# A watched hero select stands at the game's location

Owner report with a screenshot: a watcher of a ranked hero select saw the menu backdrop, not the location (R-LOCATION-19).

- **Cause.** The backdrop comes from the game's set. A Versus watcher reads it off the match row. A Live Games watcher has no match row, and the
  hero select frame carried no set, so there was nothing to read.
- **Fix.** `HeroSelectFrame.setId`, sent by the player and checked against `SETS` on arrival. The set, never the seed: a seed would tell a
  watcher more than the screen does. A frame without one (an older build) falls back to the Versus match row, else the plain backdrop.
- **Also.** "Watching: Lobby" sat under the watcher's own plate, because the line takes the Back button's corner when there is no Back. It now starts beside the plate, and is not drawn in the Versus stands, where the player switcher runs along the top.
