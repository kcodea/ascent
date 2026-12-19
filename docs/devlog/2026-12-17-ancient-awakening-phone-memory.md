# Phone app: the Ancient awakening could close the game (R-ANCIENT-PHONE-MEMORY-01)

Owner: "the game suddenly blips and returns to the main menu ... when the ancient summon animation occurred".

**What a blip to the main menu means.** iOS ended the page's process and Capacitor reloaded it
(`webViewWebContentProcessDidTerminate`). It is not a JS error: `ErrorBoundary` remounts with the store intact (still in the
game) or shows "Game paused", and every other reload is a button.

**Likely cause (inferred, not reproduced on a device).** The six panels were the most layers the game ever holds. Modelled at
874 x 402 @3x: 44 MB of layers in the Shop, 262 MB with six Ancients up, 276 MB at the peak, plus 70 MB of decoded panel art.

**Fix, phones only (`LITE_ART`).** Figures are laid out at the size they are drawn (they were painted about twice that, then
scaled down), no outline glow copy, no slow push-in, the seam painted into the background, the edge light only while it pulses,
the omen dropped once faded, the Shop not drawn while fully covered, fallen panels removed, figures loaded at 1024 px.
Now 111 MB with six up and 187 MB at the peak.

**Trap:** `npm run perf:phone-run` stops at the first fight, so it never saw this. The crash log now records `ancient <beat>`.
