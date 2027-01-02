# The Freeze and End Turn gems became solid pieces (R-GEM-TACTILE-01)

- Michael tuned this on a playable page ("Gem button feel lab") and locked one set of numbers for both gems. They live in `gemFeel/gemSpring.ts`.
- New art: the two bronze diamonds have an EMPTY socket, and the gem is its own picture (blue, unlit, yellow, grey, vivid blue, green). The old
  gem cut-outs had the frame's gold and shadow baked into their edge, which showed as soon as the gem moved. The gem's outline is warped to the socket's corners: a
  rounder one looked sharp at rest, trimmed by the rim, and then visibly changed shape as it rose.
- The gem is a small 2D canvas, because its sides, the rim's shadow and the cast shadow all depend on its height. It draws only while it moves. What lies
  on its face (glare, fast forward arrows) is DOM in `.gemride`, which follows the gem.
- The fight looks are PR 3490's (R-GEM-STATES-01), redrawn on the new gems: raised and lit can be pressed, sunk and grey cannot. The light round the gem moved behind the
  bronze, so it no longer washes out the frame.
- Gone: the cracked gem, the hover drop-shadow stacks and their tuner sliders, the End Turn look's own dip (the gem really sinks now).
- `end_button_gem.webp` stays: the crate opener uses it.
