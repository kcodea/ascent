# Refresh and the hero powers became glass pieces (R-GLASS-TACTILE-01)

- Michael picked the glass and locked the numbers on a playable page ("Glass button feel lab"): a thick puck for Refresh, a dome for hero powers. They live in `gemFeel/glassSpring.ts`.
- Same springs and wiring as the gems (`GemSpring`, now with its numbers as a parameter, and the shared `wirePiece.ts`). The drawing is its own file: pills and discs, baked per pixel.
- The bake is about 60 ms of work in the cloud for one piece, so it is a generator that runs one picture (about 10 ms or less) between frames. The plain art stands until it is ready, and the
  previous glass stands in while a new size or an Ancient's half is being made.
- The real `<img>` stays in the page, hidden: the press effects build their light from it. Hide it by `visibility` (the lights copy its size and place).
- An Ancient's half is DOM with its own reveal, so it is not baked in. It rides on the piece, with a second canvas of bare glass light over it.
- A power's ready light took the page's look (softer halo, two slow arcs). The bursting ring and its beat stayed. The Equipment slot shares the button class but not the glass.
- Gone: the lavender Refresh hover halo, the faint glare loop across it, and their tuner sliders. The bar's words and its arrows are now two pictures (`refresh_bar`, `refresh_arrows`).
- On the second power's seat there is no bronze socket in the board art, so its press shows a plain dark well.
