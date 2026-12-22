# 2026-12-22: the warble trial for a helpful Refresh

Mike's idea for Smart Refreshes: "the normal shop appears then briefly it goes SD:FIEWPEWIP as everything warbles and refracts as the new minions emerge in their place". Built beside the approved flash with sparks, which stays the default. DEV only: Dev menu, "Helpful Refresh: warble".

- **The engine records the row as drawn** (`helpfulRefresh.was`: the offers it changed, uid kept). No RNG draw or outcome changed, and nothing in the engine reads it. A save without it gets the approved look.
- **The cards hold the real offers' uids the whole time**, and the first press anywhere shows the real row first (`refreshWarble.ts`), so a click is never blocked or aimed at a card that is not there.
- **`openWarble` (`glassLens.ts`)** is one lens over the row whose filter strength is rewritten per frame. That repaints the row, so it is for one short play and never a loop. Chromium only; elsewhere, and under reduced motion, the row still swaps with its sparks.
- **A changed offer remounts at the swap.** Reusing the card rolled its numbers from the old minion's to the new one's.
- Headless Chrome says `HeadlessChrome/`, which `lensSupported()` rejects: set a normal user agent to film a lens.
