# The Discover opens with lights from its source

Kevin, on the Discover: the title is "very close to the minions", "the way the options pop in looks weird", then "Improve the discover animation in general". Four concepts; he picked "The lights from the source", and for sound "Use today's sound and just add tiny swooshes for the 3 options" (R-DISCOVER-ENTER-01).

- **The lights** are two looks of the move kit (`moveFx/discoverLook.ts`), on the canvas above the dialog. One play covers every option (`LookCall.gap`), since one thing shows at most two plays of a look.
- **The options** open with one-shot Web Animations on the slot: `clip-path`, `filter` and a small `scale`. The gold and white burst is gone.
- **Where they start** (`discoverEntrance/lightSource.ts`): the run does not record what gave a Discover, so this only uses what the player just saw, a minion landing or their own press in the same Shop, at most 2.5 s old. Otherwise the lights leave the title. Stamping the source on `DiscoverSpec` in the sim would let runes and Start of Turn Discovers have a true source too.
- **Return from Peek** fades every option back in with the Discover, with no lights and one gentle whoosh. Playing the lights again was tried and turned down.
- **Sound:** six composed mixes were turned down. What shipped is the old cues, untouched, and a short, muffled cut of the swish already in use (nothing much above 1.5 kHz). The whoosh on Return is the same swish, slower.
- **Left behind:** `discoverFx`, the second full-screen canvas made for the burst, is still built at boot and now draws nothing. Removing it is its own change.
- Spacing is two values on `.disc-look`: `--disc-gap` and `--title-lift`. Phones, the Ancients and the story scrolls keep the old numbers.
