# 2026-12-21: Overflow, "Into Wraiths": Squatimus, Bicycle Bob, Flowing Monk (R-SQUATIMUS-WRAITHS-01, R-OVERFLOW-PICKS-01)

Owner, on the concept page: "we can start building the Squadamus version into the game with Grave Magic sound effect."

## What shipped

A minion summoned with no space on your board used to leave no trace: Squatimus threw a stock ribbon at everyone. Now the bodies that
had no room leap over the row, are seen for a blink, come apart into teal motes and strands, and Squatimus pulls the magic in, rears up
and slams (620 ms). A wave of light rolls out each way along the row, and every number goes up as the wave passes under that minion.

- **The signal.** `simulate` logs one display-only `overflow` event per body with no room, through one helper (`overflowed`), right
  before the watchers act. The replay strips it (it is never a beat) and pins the body to the buffs that answer it
  (`choreo/overflowBodies.ts`), the way `epicFire` works. Fights logged before it have no pins and show the old ribbons.
- **Outside a fight** the buff records carry `overflow` (`fireSummonOverflow`), and an End of Turn gain carries `overflows`.
- `overflow/overflowTiming.ts` is the one clock (slams, waves, the two-ripple limit), `wraithDraw.ts` the opening, `squatDraw.ts` his
  payoff, `overflowFx.ts` the pooled play, `overflowPlan.ts` / `shopWraiths.ts` which gifts belong together, `overflowMix.ts` the sound.
- **For the next Overflow card**: the opening (`wraithDraw.ts`, `bodyCards.tsx`) knows nothing about any card, and every Overflow buff is
  already pinned to its body. One line in `overflowKind.ts` gives a card one of the payoffs; a new effect that reaches other minions
  also goes in `REACHES_OTHERS` there (a test walks every card).

## Bicycle Bob, Flowing Monk, and a card that buffs only itself

Same opening, same sound without the slam. `pickDraw.ts` draws a ribbon of light over the open table to each minion they picked; its
numbers go up as it lands. "Itself only" (the owner: "Add it") is chosen by what the Overflow did, not by name. **No live card does that
yet**, so players cannot see it; it is covered by a made-up card in the tests and was filmed the same way.

`payoff.ts` (`settle`) works out a whole Echo once: who pays, when, and how many rings each minion shows. Several Overflow cards on one
board share one opening and pay 80 ms apart, never more than two rings a minion between them. **The owner has not signed that look off
yet**: its three numbers are `TOGETHER`, and nothing else depends on them.

- **Flowing Monk's count cut one Overflow into pieces.** He logs an `improve` after each body, between his gifts, so one Echo was four
  beats: a number went up before its ribbon and the stock gold glow covered his card. An `improve` that answers an Overflow is now a
  silent rider (`isOverflowTally`), as banked Gold is: his counter still moves, the glow no longer plays with it.
- **A self-buff leaves no Shop record** (`captureBuffFx`), so `fireSummonOverflow` writes one for a card that buffed only itself.
- An End of Turn gain now carries everything the beat's Overflow gave, not only that minion's share, so any one gain can draw all of it.

## The non-obvious parts

- **Two ripples a minion, always.** One body: one slam, two rings. More: two slams 90 ms apart, one ring each, and the rest of the stats
  join the second. Two Squatimuses slam once each. `slamsFor` is the only place that decides.
- **The fight's clock runs before the effect exists**, so when the last number lands is worked out from the log alone (`payoutLast`).
  The next swing may wind up under the last wave, but its hit comes after the last number; Sylus stirs as the last number goes up.
- **`captureBuffFx` leaves out a self-buff**, so whatever set the Echo off claimed his own gain as its gift (a ribbon from the wolf, and
  his number held back twice: it read 0/48). His own share is now taken out of the outer record.
- **In the Shop the bodies leap as the Echo's skull bursts**, from the minion whose Echo it was (`overflow.from`), even when it still
  stands there (Ossuary Rite).
- **The gains of one End of Turn beat arrive one by one.** They join one effect by what they are, not by how fast they come: a slow
  machine drew it four times over.

## Measured

Bicycle Bob, Flowing Monk, and all three with a Sylus: see the numbers in the PR; the same boards with and without.

Two seeded fights at 1x (dev build, headless Chrome on the GPU, one run each): 20.8 s with the effect and 21.0 s with the old look; with two
Squatimuses and a Sylus 15.7 s and 15.8 s. Both ways end on the same board, and so does a Skip pressed while the wolves are in the air.
Frames over 17 ms per fight: 20 to 23 with it, 31 to 35 without.

The sound measures about -31 to -32 LUFS integrated (Rachel's lightning -33, Drakko's heartbeat -30). It could not be heard here.

## Verified

`overflow/overflow.test.ts` and `sim/src/overflowSignal.test.ts`. Filmed in the real game in headless Chrome beside the approved concept's
own frames: him in the middle and at both ends, 1, 2 and 5 with no room, both sides, two of him, with Sylus, in the Shop and at End of Turn.
