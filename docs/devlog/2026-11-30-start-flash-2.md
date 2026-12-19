# 2026-11-30: The start of a game no longer flashes white

**Report (owner):** "im still getting the white flashes in the start game animation" (after #2908, R-START-FLASH-01).

**Found by measuring.** A production bench build (`VITE_PERF_BENCH=1`) served on its own port, driven by an isolated headless
Chromium on the real GPU with the frame rate capped: Practice's gate, the ENTER press, the location reveal, hero select, the real
Select Hero press, the frame opening, the lobby reveal, Good Luck, the first shop. A CDP screencast of every composited frame and a
per-frame log of which overlay was up. Mean brightness (0 to 255) of each frame, whole screen and centre, and the share of
near-white pixels. The Outskirts and the Cascades, 16:9 and 21:9, a first and a second run in one profile. The rig is
`.local/start-flash/capture.mjs` in the main checkout (not committed).

**Three white frames, every start, everywhere.** One whole frame of pure white (255 on every pixel, between frames of 50 to 120):

| Moment | Brightness before, white frame, after |
|---|---|
| The location reveal hands over to hero select | 66 / **255** / 66 |
| The hero's frame finishes opening onto the board | 48 / **255** / 47 |
| Good Luck ends, into the first shop | 117 / **255** / 117 |

Each lines up with a WebGL canvas being freed at the end of its moment: `RevealGl`, `HeroRipple` and `LuckStar` force their
context lost (`WEBGL_lose_context`) in the same frame the canvas leaves the page. Proof: with `loseContext` made a no-op in the
page, all three were gone; with the real loss held back 300 ms (the canvas already off the page), all three were gone too. Same
result first run and second, 16:9 and 21:9, The Outskirts and the Cascades. The dims of #2908 held (no lit board between them).

**Fix.** `locationReveal/glRelease.ts` `loseContextSoon(gl)`: the canvas leaves the page first, its context is lost 300 ms later.
Used by `revealGl.ts`, `heroRipple.ts`, `atmosphereGl.ts` (hero select's ground, same pattern) and `goodLuck/luckStar.ts`. The GPU
memory still goes; a beat later. No per-frame work, no look changed. A tripwire (`glRelease.test.ts`) fails if any on-screen canvas
loses its context directly again.

**Left alone (authored, for the owner):** the gate's seam flash as the doors slam (centre 100 to 127), the crystal breaking (mean
to about 158, centre about 206, under 10% near-white, ramped over about 150 ms), the landing flare (mean to 172 on The Outskirts,
177 on the Cascades, where the rune wave goes out from it), and the ring's own light as the frame opens (centre to about 122).
None is a white frame. Stills in `.local/start-flash/` in the main checkout.

Rule R-START-FLASH-01 (updated).
