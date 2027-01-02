# The Discover's options rise into place

Kevin, on the clips of the new Return button: the title is "very close to the minions", "add a bit of padding between the discover options too", and "the way the options pop in looks weird. Have them animate in nicely" (R-DISCOVER-ENTER-01).

- The entrance's machinery was already there (`discoverEntrance/`), set to a plain 230 ms fade since the blue outline went. New defaults: 46 px up, from 0.93 scale, 440 ms, 80 ms apart, starting once the scrim has dimmed the board.
- The old two-part curve did most of its travel in the first few frames. With no settle the flight is now one curve from start to rest, and the card is solid before half way.
- Coming back from Peek used to show the cards at once. It now plays the same motion, 1.35 times as fast and silent. The occasion memory in `useOfferEntrance` decides which of the two plays.
- Spacing is two values on `.disc-look`: `--disc-gap` and `--title-lift`. Phones, the Ancients and the story scrolls keep the old numbers.
