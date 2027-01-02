# Simple Glass: clear glass, stronger bend (2026-12-15)

Owner, on the installed 0.2.33: "why dont i have the new refraction effect on my card plate?" It was on (the filter was
attached, and raising its strength in the console showed the bend). The shipped look hid it: a 7px frost over a small
bend (0.12) at the rim.

New shipped values, off the Glass Edge tuner: refraction 0.245, splay (reach) 0.67, depth curve 2.5, dispersion 0,
frost 0. R-PLATE-02 is amended: on desktop the glass is bent and clear; the blur stays only where the page cannot be bent.

- With frost 0 the rule carries no `blur()` at all.
- The plain plate keeps its 7px, so the first Simple Glass card of a session is blurred until the bend map is built.
