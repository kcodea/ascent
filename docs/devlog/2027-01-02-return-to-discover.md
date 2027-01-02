# Return to Discover, breathing gold

- A player (Lemon): "this button can be improved / made more obvious with like glow and pulses". Kevin picked Breathing gold from five playable concepts, after asking for
  the "3 options" chip to go and for the button to match the rest of the interface (R-DISCOVER-RETURN-01).
- The socket is the board art's own, the one round Refresh: its clean right half, cut from `playingboard.webp` and mirrored (`frames/button-socket.webp`), drawn with
  `border-image` so the ends keep their shape and the middle stretches. Inside is the shared pill look (`--pill-*`). A new HUD button can reuse both.
- It is the one shared toggle, so a hero offer, the Ancients and the story scrolls get it too. The Runeforge keeps its own. The inspect sheets' Buy and Pick still wear the
  older black and gold `.disc-peek` rules.
- While an offer waits the reducer refuses every Shop action by returning the same run, and nothing on screen said so. The store now reports a refused player action
  (`offerNudge.ts`) and the button shakes and flares with the `pulse` sound. End Turn commits by its own path (`commitPresentationAction`), so it reports there as well.
- Four small loops, opacity and transform only, and only while an offer is hidden.
- Phones draw the button smaller (`--pr` in `touchUi.css`), and where it wraps beside whole cards the socket grows with the words.
- The Refresh socket is the board's redder, shaded end, so next to the rails it read as copper (Lemon). Its metal is toned to the top rail's own colors.
- A hero offer or quest greys out Refresh, Freeze, the upgrade and End Turn, and those send no action. `onGreyedShopPress` listens for the press itself.
- The four Shop buttons play their effect on the click, before the run answers, so a refused Freeze burst into ice. They now ask `shopWaits()` first (R-SHOP-REFUSED-FX-01).
