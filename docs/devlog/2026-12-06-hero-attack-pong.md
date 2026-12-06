# Hero attack: Ping Pong (`pong`)

## The idea

Ping Pong is a meme attack. The striking hero grabs a paddle and plays table tennis against the target.
Between shots the hero shuffles round the board to a new spot, the way a real player chases the ball. The
target stays where it is. Every tier ends with the ball landing on the target's face, and the blow lands on
that impact beat.

Rarity is not decided yet, so it ships with four tiers in the Legendary style.

## The four tiers

1. **Serve.** The hero tosses the ball and serves it with a POK. It bounces once on the board (tik) and hits
   the target's face with a BONK.
2. **Drop shot.** A net pops up and the target gets a paddle. The target returns the ball once. The hero taps
   a soft floater just over the net ("drop shot...") and it lands with a plink. The target lunges and misses.
   The ball dribbles in shrinking bounces (plink, plink, plk) into the face: "boop." There is a small shake
   and a small hit ring.
3. **Smash.** A fast rally (POK, PIK, TOK) with ball trails that speeds up. Then a SMASH sticks the ball in
   the target's portrait for a beat, and it pops back out.
4. **Match point.** A scoreboard shows 10 : 10. A long rally speeds up. The target sends up a slow lob while
   the board dims, and the hero's paddle grows huge. A flaming MEGA SMASH snaps the target's paddle in half.
   The score flips to 11 : 10 and a red GAME! stamp slams down. The stamp waits until the shock rings are gone
   and sits away from them, so the two never overlap.

The hero moves to a new spot before each of its hits. It hops, tilts, and has a shadow under it, and it
arrives just as the return reaches it. Every ball path is aimed at where the hero will be. At the end the hero
comes home. The spot the hero leaves shows the same empty socket as Golazo (soccer).

## Code layout

All of it is in `packages/ui/src/heroPong/`, built on the shared `heroAttack` core. The portrait movement and
restore work the same way as Golazo.

- `heroPongConfig.ts` holds the tuner values, the plan (cue times for each tier), the board geometry, the
  hero's moves, the ball path, the paddle swings, and the camera. These are all pure functions of time, so a
  replay is identical and the tests can check any moment.
- `heroPongTextures.ts` paints every texture once on a canvas and caches it: ball, shadow, the two paddles,
  the two halves of the snapped paddle, the net, the comic words, the scoreboard plate and digits, and the GAME!
  stamp.
- `heroPongScene.ts` is the Pixi layer. It pools every sprite (at most 260, at most 14 words) and gives
  fire-and-forget effects for trails, paddle hits, bounces, the snap, and the impact.
- `heroPong.ts` runs it. One clock (`Sequence`), cues fire sounds and words, and each frame paints the stage.
  It writes only transform and opacity, and it measures the portraits once.
- `HeroPongTuner.tsx` is the dev tuner page.
- `heroPong.test.ts` has 23 tests. They cover the plan for each tier, the impact timing, the ball meeting the
  paddle at every hit, the hero being at a new, still spot for each hit, the geometry staying in frame, cleanup
  on end, cancel, finish, unmount and the safety timer, reduced motion, both directions, the caps, and replay
  matching.

## Sounds

Three new clips. All are mono, 44.1 kHz, 128 kb/s, trimmed, and peak-levelled to -1 dBFS. They come to about
13 KB in total.

| Clip | Length | Use |
| --- | --- | --- |
| `fx/pong-paddle.mp3` | 0.16 s | every paddle hit |
| `fx/pong-table.mp3` | 0.16 s | table bounce and the plinks (played softer and higher for the dribble) |
| `fx/pong-smash.mp3` | 0.42 s | the Tier 3 smash and the Tier 4 mega smash |

It also reuses shared clips: the swoosh for the lob and smash, the ground impact for the Tier 4 boom, the whip
snap for the paddle breaking, the basketball crowd "ooh" for the lob, and the soccer goal roar for GAME!.

## What I looked at

I captured frames in a headless browser and checked contact sheets:

- every tier from the player's side at desktop size;
- every tier from the opponent's side at desktop size;
- Tier 4 and Tier 2 at phone size (844 x 390).

Fixes from those looks:

- the fire trail showed as dots, so it now fills in between frames;
- the ball was too small, so it is bigger;
- MEGA SMASH ran into the damage number, so it moved;
- the GAME! stamp was too small and too close to the rings, so it is bigger and further out;
- the giant paddle and the lob went off the top of the screen when the striker sits at the top, so they are
  now kept on screen.

## What I measured

- The ball and paddle heads match at every hit, in tests.
- The clock never slows. The slow-motion lob is just a slow ball, so the frame count matches the time played.
- Sprites stay under their caps in both directions.

I did not run a frame-time bench. The brief limited machine load, so no perf run or full build was done.

## Not done

- No frame-time measurement for Tier 4 yet.
- The empty socket the hero leaves is black, the same as Golazo.
- On the diagonal board the net is drawn as a slanted fence.
- The Tier 4 fire streak looks a little like a beam.
- During the Tier 4 wind-up the giant paddle can poke past the top edge for a moment when the striker sits at
  the top. The impact frames stay on screen.
- The shared `codeClips` snapshot needs regenerating for the `pong` clip list.
