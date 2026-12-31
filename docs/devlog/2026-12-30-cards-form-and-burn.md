# Cards form and burn away with one effect (R-FX-COALESCE-01, R-FX-TRIPLE-FIRST-01)

Michael built a look for each of eight moments on the page "Card in, card out" and sent the list ("very happy with this"). `packages/ui/src/cardForm/`
plays them, and replaces four effects that did the same job: `plateCoalesce`, `coalesceDrift`, `plateDissolve` and the light on a spell's card.

- The list is `formConfig.ts`, in the page's own units. The light is one draw on the Pixi canvas for every card at once (`formDraw.ts`).
- The burn is on the real card, as a mask stepped through a painted sheet (`formMask.ts`). Three traps, all found on film:
  - A plain `mask-image` covers only the element's own box when something inside the card has its own layer (`.card-ssl` does). The plate stayed
    whole round a hole. `-webkit-mask-box-image` with an `outset` reaches past the box.
  - Chrome does not work out the card's reach again when the `outset` is set, so the plate still stood there whole round a hole. An unseen
    `outline` put on with the first picture does the trick.
  - A picture of 512 KB or more unpacked is drawn late, a part at a time. Each burn is on four small sheets instead of one, and one unseen
    element wears each, so it is loaded when a card puts it on.
- A spell cast on a target now has an ending: its card burns where it stood in the hand. Rubies do not.
- One action that finishes a triple and gives a Triple Reward (Keshi): the reward waits for the gold, 660 ms, his pick from a timing page.
- Not changed: buying, selling, Refresh, summons, deaths, Rise, Rebirth.
- The Dissolve and Coalesce DEV panels went with their effects.
- Measured on Mike's PC (CPU slowed 6x), four cards at once ran 30% below `main`. Two causes, both fixed with the look unchanged: the windy smoke
  walked every puff from its birth again on every frame (now each step is walked once and kept with the card's spot, 5 to 7 times less script for a
  card that arrives or drops), and each card was looked at and then changed in turn, so the page worked its styles out once per card per frame.
- DEV "Card Effects" panel (`CardFormTuner.tsx`, `cardForm/formTune.ts`): the page's builder inside the game, one build per moment, live on the
  next card. "Play it again" repeats the last drop or plays the moment on a hand card, Slow motion slows the effects and the drop together, and
  "Copy my builds" copies the same list the page does. Players always get `BUILDS`.
- 2026-12-30, 10:57 PM ET: the drop was retuned after he played with it. The plate now goes at once (art 0 / 10 ms) and thicker smoke, starting 90 ms early, is what is left.
- 2026-12-30, 11:48 PM ET: retuned in the game with the Card Effects panel ("these look decent"). The drop now burns edges inward over 65 ms; both kinds of spell start to go at once (205 ms and 150 ms). The third burn pattern (detail 2.5) is gone: nothing uses it, and the panel had silently drawn 1.95 for it.
- 2026-12-31: a minion grabbed right after its drop cut the smoke off. It was deliberate (the light keeps clear of the minion, which had left); now the light finishes and closes over that gap in 140 ms. The same for a new card picked up from the hand: only the light lying on the card goes with it. The drop is also 20% softer, and its glow, smoke and specks come off a card 20% smaller (`Build.body`, "Effect size" in the panel).

## The landing dust goes behind the minions (2026-12-31)

- Owner: the dust "leaves an imprint of the shape of the card that is empty when you sell quickly enough", then "just do it behind the
  minion regardless". The `landing-dust` def drew in front of the cards with a card-shaped hole masked out of it, so a card that left
  early uncovered the hole. It is now `slot: 'under'` (the canvas behind the cards) with no mask.
- The def's grit burst is gone too: it was born under the card and faded before it reached the edge, so the hole hid all of it. Without
  the hole a quick sell uncovered a clump of brown dots.
- Everything that plays the def follows: shop rearranges, Refresh, combat summons, hits, Duos tag-ins. Dust that used to pass over the
  neighbouring minions now passes behind them.
- A card taking a Versus room seat has no canvas behind it, so it keeps the old look in its own def, `landing-dust-room`.

## The final drop (2026-12-31, 10:02 AM ET)

- The owner re-tuned the drop in the panel: sparks are back (170%), more slow motes, and a softer, faster smoke. The other seven builds are
  unchanged from the night before. "pr and merge all this".
