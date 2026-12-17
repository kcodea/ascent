# The Tier badge glow is static

Mike suggested it, and the owner chose it after a before/after test ("Go to static"). The light behind the Tier 5, 6 and 7
medallions pulsed, turned a ring (Tier 7) and sent up 18 to 24 motes per card, each mote with two animations and its own
layer. Every animation moved only opacity and transform, and it was still the biggest single cost in the Shop.

Late frames (over the 240 fps budget) in a late-game Shop at 8 actions a second, median of three runs: 18.9% moving, 13.1%
pulsing without motes, 12.4% static, 12.2% with no glow, 7.6% on the Nov 20 build. A pre-recorded loop was estimated at 12.6%
with another effect's recording, so it would cost about the same and take more work.

The light is held at the middle of its old pulse, so its strength is the same on average. The Summary gem shares the look and
keeps its motion: it is one element on a finished fight. The motes now live in `SummaryGem.tsx`. Rule R-TIER-AURA-01.

The Shop is still behind Nov 20 without the glow; that remainder is other work.

The finished build, checked against the game before it: 18.6% and 18.1% late frames before; 12.6%, 13.4% and 14.8% after (the
last two on a busier PC).
