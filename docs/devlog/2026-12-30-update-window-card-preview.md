# The card preview is in front of the update window

A player's report, taken up by Kevin: in the "Updated to vX" window, a card's preview was dimmed and cut off (R-PATCHNOTES-CARDS-02).

- **Cause.** The rows and their preview were built for the Patch Notes page. The update window lists the same rows, but its dimmer is on
  layer 2500 and the preview was on 700, in the same host. Every row with a preview had it.
- **Fix.** The preview is on 2600. Opened from the update window, it also starts right of the window where it fits. An old and new pair is
  too wide for that at 16:9, so it goes as far right as the screen allows. The Patch Notes page places it as before.
