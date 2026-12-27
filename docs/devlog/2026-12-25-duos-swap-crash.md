# Duos: swapping to your teammate's board crashed the game

**Report (player, 2026-12-25):** switching to a teammate's board and back shows "Continue", sometimes the loading screen, and the round's purchases are gone.

**Cause.** `useSwapState` (screenSwap.ts) resets a state during render on a swap and stops once the state "is at rest". A resting value that is a fresh object never compares equal, so it reset forever (React error 301). `drakkoOffers` (#3260, live since v0.2.39) was the first such state, so every swap crashed. The boundary hides a first crash; a second within 10 s shows Continue, which reloaded the page. A live match restores only the last round locked with the server, so the open round's purchases were lost.

**Fix.** The hook remembers the value this swap put in, so it resets once per swap whatever the value is. In a live match the first Continue remounts instead of reloading.

**Why tests missed it.** The hook was tested with a Set, and nothing swapped the real Recruit screen. `duosSwapRecruit.test.tsx` now does.
