# 2026-12-19: Broad-Axe Brakka's Clean Cut (R-BRAKKA-CUT-01, R-FX-NO-DARKEN-01)

Owner, approving it from the concept page: "For Braca, let's remove all darkening, and let's make that something we do in general unless explicitly asked for other effects. Once we do that, let's open up a new session and build it in game." ("Braca" is voice typing.)

## What shipped

Brakka's whole attack is now its own. Brakka winds up, pauses, and lunges at the middle minion while one thin gold line is drawn
across everyone the blow reaches. All holds still for a breath. Then every one of them slides apart along the line, all the
numbers land, and the survivors snap back together.

- `cleanCut/cutPlan.ts`: its times, and who is cut, read from the fight's own events.
- `cleanCut/cutDraw.ts`: the picture, a pure function of `t` in concept pixels.
- `cleanCut/cutMesh.ts`: a real card's picture as its two halves, or as fading gold copies of itself. One draw a card.
- `cleanCut/cutFx.ts`: the pooled play and its one GSAP timeline. `cutCues.ts` gives it the same context a lunge gets.
- `sfx.cleanCut*`: the "Sword song" mix.
- `fireMesh.ts`: a fuel can bring its own shapes (`own`), compiled only into its own program.

It also sets the look rule that no effect darkens the board unless the owner asks for it on that effect.

## The non-obvious parts

- **The halves are drawn UNDER the board** and the real card is hidden except for its two numbers (`data-cut`, styles.css). So
  nothing ever covers a number, and giving the card back is removing one attribute.
- **Two clocks.** Up to the cut the picture reads the timeline (so a Rally's pause, a parked swing or a Skip needs no special
  case); from the cut on it runs on the FX clock, because a Brakka that dies of the counterblow has its tweens killed to be
  pulled home.
- **A Ward can split one blow into two moments.** The log gives a Ward broken before the first wound a moment of its own, which
  put the next number half a second late. `cutBlow` joins them and the clock shows the second part at once, for Brakka only.
- **A dying card's own CSS animation is the clock for its halves**, so every kind of death (plain, Echo, Rise) keeps its timing.
- **The lunge took three tries.** All owner, 2026-12-19, testing it in the game.
  1. "the lunge for brakka's cleave is not showing correctly. it looks like he is warping at the opponent": Brakka jerked about
     100 px away at the kick, then crossed the board in about 110 ms, 3 or 4 frames.
  2. "the brakka lunge now feels a bit slow, can we have him wind up, pause briefly and then attack with a faster lunge?": that
     was 250 ms with no pause.
  3. Now a wind-up, 120 ms of standing still, then 170 ms. The pause is what makes it read as fast without being a warp.
- **The swing is aimed.** "lets make sure the lunge looks like its accurately headed for the center target of the swipe as well".
  The wind-up is straight back from the middle minion and the lunge sets off along that same line, bending only as it arrives.
  From the side Brakka stops 62 px short of its centre, at the near shoulder, so the card beside it stays clear. The knock, dust,
  kick ring and streaks follow the line too. The test fails on a frame that is off the line, jumps, slows or goes backwards.
- The blow lands at 650 ms. A normal lunge lands at about 700 to 890, so nothing else on the board waits longer than before.

- **It was too loud.** Owner, 2026-12-19: "all of these new effects that we've added so far feel a bit loud". The mix measured
  -15.9 dB where the game's special effects sit at about -20 to -27. Every level is now 0.40 of what it was, about -24, with the
  same balance and timing.
- **Its sounds are Brakka's own** (`CARD_FX_CLIPS`, `cleanCut/cutSound.ts`): a phone decodes them ahead only while Brakka is in play.
  Listed as shared clips they put the phone sound budget 0.4 MB over. The budget test also counted the always-held `common` clips
  as part of the on-demand cache, which holds them outside it; that is corrected.

## Not covered

- The mix has not been listened to again since it was turned down. "Silence, then boom" and "Glass" are the alternatives on the concept page.
- Effects from before the ruling that still darken are listed in R-FX-NO-DARKEN-01 and were left alone.
