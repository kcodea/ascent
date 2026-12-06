# 2026-12-06: Prism, a new hero attack (an Epic with four looks; dev only, no cosmetic yet)

**Nothing changes for players.** Prism has no cosmetic, so nobody can equip it. It plays only through the dev
"Attack style" override and its own tuner ("Hero Attack: Prism (Epic)", in the dev menu).

## The idea

Dispersion: white light in, a spectrum out, the spectrum recombined. A crystal made of light forms between the two
heroes. The striker fires a white beam into it and the crystal splits the light into coloured beams that meet on the
struck portrait. It is about beams and refraction only: no glass shards (Fourth Wall owns those) and no ribbons
(Arcana owns those). The approved sketch is `PRISM` in the attack concepts page (`fx.js`).

## The looks

- **Tier 1.** One crystal. The white beam splits into red, green and blue, which land side by side on the portrait.
- **Tier 2.** Two crystals, one either side of the line, the second firing a beat after the first. Each splits three
  colours and aims them across the line, so the two fans criss-cross at the portrait.
- **Tier 3.** One crystal, six colours. Once they land they sweep across the target like stage lights, each on its own
  loop with a pool of coloured light under it, then lock onto the centre (the six overlap into white). The lock is the
  impact.
- **Tier 4.** Six colours land and hold, then fold in: they pinch together and lie along the edges of one wide white
  lance that swells between them while the struck portrait trembles. On the impact, a blinding flash and six rainbow
  rings, spaced apart, follow one another off the portrait.

Every tier: the striker gathers white light and is kicked back along its own beam as it fires. Each colour that lands
is a tick (a glint, a few sparks, and a note: the notes climb a major scale from red to violet). The consequence lands
once, on the impact beat: a flash, a lens flare across the portrait, a ring, a ring split into the beams' colours,
spectral sparks thrown along the light, and the portrait knocked back along the light.

The crystal is built from light, not drawn: a hexagonal bipyramid turning in 3D, each of its 18 edges a thin line of
light (dimmer at the back), a glint on each vertex as it faces you, a pale glow inside and, once it has split the
light, the six colours swimming inside it. A faint dark backing under it keeps it readable on the bright board.

## Code

`packages/ui/src/heroPrism/`, replacing the Void copy the scaffold made:

- `heroPrismConfig.ts`: the tuned values (per tier: crystals, colours, travel times, hold, sweep, fold, widths,
  camera), the pure plan and cues, the pure geometry (`prismGeometry`, `beamTip`, `beamSource`, `whiteReach`,
  `lanceWidth`) and the pure camera.
- `heroPrismScene.ts`: built on the shared pooled scene (`heroAttack/fxPool.ts`). The crystals, beams and lance are
  persistent pooled sprites taken once and moved every frame from the scene clock and the pure geometry; the bursts are
  FxPool one-shots. Cap 640 sprites; a Tier 4 peaks well under it.
- `heroPrismTextures.ts`: two new tiny textures (a bar of light, a tapered flare) on top of the shared basics.
- `heroPrism.ts`: the runner on the shared core (formation, Sequence clock, StageCamera, PortraitMover, voices, reduced
  motion, safety timer, knockout dip and sting). The Knockout variant is not designed for Prism; a lethal blow plays
  Tier 4.
- `HeroPrismTuner.tsx`: the tuner, with Play buttons for every tier in both directions.

## Sounds

Three new clips (ElevenLabs, trimmed, mono 44.1 kHz, 128 kb/s, levelled to about -20.5 LUFS; 44 KB in all):

| clip | length | use |
| --- | --- | --- |
| `fx/prism-form` | 0.94 s | the crystal forming (a glassy shimmer swelling) |
| `fx/prism-beam` | 0.63 s | each white beam firing |
| `fx/prism-lance` | 1.15 s | Tier 4's lance discharging on the impact (softer under the Tier 3 lock) |

Reused: `fx/oona-powerup` (riser), `prismaticpick` (the split, the lock, the rising landing notes, the impact chime),
`equipmentsheen` (the Tier 3 sweep), `fx/blue-impact-hit`, `smack2`, `crit`, and the synth swell tone through the
Tier 4 fold. The clips were picked by their loudness envelopes; nobody has listened to them yet.

## What was looked at

Headless captures from the tuner demo on a manual clock, contact sheets for every tier as you strike, Tiers 2 and 4 as
the foe strikes, and Tier 3 at a 844 x 390 phone size. Changes made after looking: the crystal grew 1.4x and its white
heart was toned down so the edges read through the split flash; a dark backing under the crystal; stronger beam halos
for the bright board; the impact colour ring takes colours from across the spectrum (it was all warm); the Tier 4
rainbow rings were spaced apart (they summed to one white band).

## Measured

Dev build, headless Chromium, 1920 x 1080: the attack's own per-frame JS (the sequence step plus the scene update,
not the Pixi render) over three plays each: Tier 4 as you median 0.2 ms, p99 0.9 ms; Tier 4 as the foe median 0.1, p99
0.6; Tier 3 median 0.1, p99 0.4; Tier 1 median 0.1, p99 1.0. No paint-property loops; DOM moves are transforms only.

## Not done

- **No prod-build frame capture** (the table in `2026-11-13-hero-attacks-batch-of-eight-cosmetics.md`). Do that before
  it ships.
- **No cosmetic**, catalog entry, patch note or rules doc change; those belong to the PR that makes it a cosmetic.
- **No Knockout variant.**
- The sounds have not been heard by a person.
- `codeClips.test.ts`'s snapshot needs the three new clips added.
