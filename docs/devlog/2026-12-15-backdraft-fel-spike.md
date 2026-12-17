# 2026-12-15: Backdraft throws fel spikes

Owner: "backdraft needs the fel spikes effect added to him".

A plain `launchOnDeath` binding was not enough. When a Demon died to a normal hit, Backdraft's damage sat in the same beat as that
hit and death, so the spike would have flown before the Demon died. Its hits are now one `wave`, which is its own beat after the
death, and it launches through the thrown-hit channel the runes use (`runeHits.ts`). A Ward that absorbs a wave hit now names the
dealer (`shield.source`, waves only), so that spike still leaves Backdraft.

Small engine effect of the wave, matching every other volley: a Gilded Backdraft's two hits both land before either target dies.
