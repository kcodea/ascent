# Keyword auras: a moving picture that does not draw gives way to its still (2026-12-28)

A player reported no Flurry on their board, and later no Rise. Rule: R-FX-AURA-SEEN-01.

**Likely cause, not confirmed.** The auras are animated AVIF pictures shown as CSS backgrounds (R-PERF-KEYWORD-AURA-01). `loadKwfx`
called them ready when `onload` fired. That proves the file came, not that its frames decode. A picture that loads and then draws
nothing leaves an empty box, with no error anywhere. We have not seen it happen on the player's machine.

In isolated Chrome a file with damaged frames does exactly this: `onload` fires, `decode()` resolves, and nothing is drawn. So the pixel
check is what matters; `decode()` alone would have passed it.

**Ruled out by reading the code.** A file that fails to load (the authored aura stayed, but one failure kept every aura on it, was never
tried again and was never reported). Reduced motion (it shows the still). The Rise and Flurry holds (each ends by itself within 3 s).

**Also found.** The desktop shell had no type for `.avif` and served it as `application/octet-stream`. It now says `image/avif`.

**Now.** `kwfx/auraPictures.ts` decodes each picture and draws it into a 32 px canvas. If that fails or is empty it asks once more, then
shows the still through `data-aura-still` on the root, so no card renders again. It looks again after 30 s while something is wrong
(then 1, 2, 4 and 5 minutes) and every 5 minutes otherwise, in idle time, one picture a turn. The first fault of a session goes to `client_crash_reports` as kind
`aura_still` with the aura, the reason and when. To find them: `payload->>'kind' = 'aura_still'`.

**A new try needs a new address.** Chrome keeps a bad picture under its address, for `Image` and for the stylesheet, so asking for the same
one again never healed. A retry asks for `<id>.avif?again=N`, and the card shows that one through `--kwfx-<id>`.

**What it cannot see.** It checks the first frame, drawn to a canvas. A fault only in the way the graphics card shows a moving
background would pass the check.
