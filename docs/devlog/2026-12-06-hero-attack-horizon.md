# Event Horizon hero attack (style `horizon`, Legendary)

## The idea

A tiny black hole opens over the struck hero and bends light. That is the whole attack: gravitational lensing.
The owner asked for it to stand apart from Void, so there are no lobbed orbs, no portraits dragged in, and no
swirl of orbs round the hole. The board is DOM under Pixi and is never warped. The bending is sold with light drawn
on our own layer:

- a near-black disc with a photon glow hugging its edge;
- the Einstein ring, a thin bright line of bent light just outside it;
- a lensed starfield: each star is drawn where a point lens puts it (pushed out past the ring and smeared along it
  into an arc, with a faint second image on the far side), so the arcs slide round the ring as the stars drift;
- streaks of light on paths bent by the hole (some fall in, some whip round, the rest only bend);
- thin lensing rings that shimmer outward from the Einstein ring.

The struck portrait gets a short transform-only stretch toward the hole, then a knock away from it on the impact.

## The four looks

- **Tier 1.** A pinpoint hole, a few streaks curving in, a faint Einstein ring, one lensing ring. It collapses and
  a small ring of light blows out.
- **Tier 2.** Holds longer. The ring is brighter, more streaks and stars, three lensing rings. The struck portrait
  stretches toward the hole.
- **Tier 3.** Adds a thin disc of light spinning up edge-on round the hole (the far half behind it, the near half in
  front, the far side bent up over the top as a halo). Sparks are torn off the board and pulled along curved paths
  into the disc. It implodes, then flares.
- **Tier 4.** The whole view sinks as its light bends in: streaks come from every edge, and a big ring closes from
  across the view onto the hole. It collapses to a trembling dot and the screen goes near-black for a beat. Then the
  light blows outward in one clean ring across the whole view, with freed starlight and straight rays.

## Code layout

`packages/ui/src/heroHorizon/`:

- `heroHorizonConfig.ts`: the tuner values (per tier and global), caps, the plan (`horizonPlan`, seeded), the cue
  list, the curves, and the lensing maths (`lensImages` for a point lens, `bendPath` for a bent streak).
- `heroHorizonScene.ts`: the Pixi scene on the shared `FxPool`. Pooled sprites, pooled streak trails, pooled light rings.
- `heroHorizonRing.ts`: `LightRing`, a clean ring of exact pixel width at any radius (two annulus meshes of 98
  vertices, so they batch). A scaled ring texture went fat or sub-pixel, so every ring uses this.
- `heroHorizonTextures.ts`: textures painted once per session (hole, photon glow, star arc, disc band, halo, shade).
- `heroHorizon.ts`: the runner on the shared `Sequence`. Cues, sound, camera, the portrait stretch and knock.
- `heroHorizon.test.ts`: 27 tests.

`packages/ui/src/HeroHorizonTuner.tsx` is the dev tuner (buttons for each tier, both directions).

## Sounds

Three new clips, made with ElevenLabs sound generation, trimmed, mono 44.1 kHz, 128 kb/s, loudness levelled:

| clip | length | size | use |
| --- | --- | --- | --- |
| `fx/horizon-open` | 0.99 s | 16 KB | the hole snaps open (a deep whump with a glassy hum) |
| `fx/horizon-collapse` | 0.60 s | 10 KB | light rushes in, cut off at the end |
| `fx/horizon-blowout` | 1.49 s | 24 KB | the blow-out (a bright boom with a shimmering tail) |

Reused: `fx/oona-powerup` (the charge), `prismaticpick` (each lensing ring), `smack2` (the thump),
`fx/blue-impact-hit` (Tier 3 and up), and a synthesized drone under the hold from Tier 2.

## What I looked at

Headless captures in the Scene Builder shop at 1920 x 1080, each tier as the player, Tiers 3 and 4 as the foe,
contact sheets per run. First pass: the rings were too faint (a scaled texture line goes sub-pixel), the stars did
not read, and the streaks were long straight scratches over the UI. Fixed with the mesh rings, bigger stars packed
toward the ring, a darker shade round the hole, and streaks that start closer so what shows is the bent part.

## Measured

Dev server (not the prod bench build: the brief's load rule rules out a build), headless Chrome (ANGLE d3d11),
1920 x 1080, vsync and frame cap off, sound off. Tier 4 (40 damage, 7 parts), six plays per round (first dropped),
both sides, two rounds each, against the shipped soccer control in the same page. Frame times in ms.

| style | round | frames | median | p99 | frames > 6.25 ms |
| --- | --- | --- | --- | --- | --- |
| horizon | 1 | 26397 | 1.1 | 3.6 | 137 |
| soccer (control) | 1 | 26052 | 1.2 | 3.8 | 126 |
| horizon | 2 | 26063 | 1.1 | 3.6 | 146 |
| soccer (control) | 2 | 27509 | 1.1 | 3.5 | 95 |

Horizon sits with the control. Worst single frames (130 to 380 ms, both styles) are dev-server hitches, not the attack.
Caps: 520 sprites, 36 streaks, 18 light rings; Tier 4 peaks near 300 sprites.

## Not done

- Phone sizes: the Scene Builder does not lay out at 390 x 844 or 844 x 390 in the headless rig (blank or tiny
  board), so phone frames were not judged.
- The lensed stars are subtle on busy portrait art. They read best on Tier 3 and 4 where the shade is darker.
- `ATTACK_FX_CLIPS.horizon` in `audio/codeClips.ts` still lists Void's clips. It must become: `fx/blue-impact-hit`,
  `fx/horizon-blowout`, `fx/horizon-collapse`, `fx/horizon-open`, `fx/oona-powerup`.
- The sounds were judged by their loudness shape only, not by ear.
