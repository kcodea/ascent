# Simple Glass refraction is on for players (2026-12-11)

Owner: "turn on the simple glass refraction for players".

- `glassPlate.ts` is no longer DEV-only. `GLASS_PLATE_DEFAULTS.on` is true; the shipped values are refraction 0.12,
  reach 0.3, curve 1.6, no colour fringe, frost 7px.
- It starts lazily: `Card.tsx` calls `startGlassPlate()` when a card's plate look is `frosted`, so a player who never
  sees a Simple Glass card builds nothing.
- Plain frost stays where the browser cannot bend (Chromium only) and on the touch layout
  (`html:not([data-touch-ui])` in the rule). The touch gate is a judgement call: the cost on a phone GPU is unmeasured.
- The Glass Edge tuner still changes the values in DEV (stored per browser); to change what players get, edit
  `GLASS_PLATE_DEFAULTS`.

Checked in real Chrome with a real `InlinePlateCard`: no style before the first glass card, `backdrop-filter:
url(#glass-plate) blur(7px)` after it, plain `blur(7px)` with `data-touch-ui` set. Measured cost (RTX 4090, bare page):
about 0.1 ms per glass card per frame. No weak-GPU number.
