# 2026-12-06: Sound Barrier, a new Rare hero attack (dev only, no cosmetic yet)

The owner approved a motion sketch of it (`SOUND` in the attack sketch board): the strike is visible sound. Pressure
rings travel from the hero to the target and the air ripples where they hit. The big look is a sonic boom: the hero
draws a breath, a cone of white vapour bursts off the hero, the light lands first and the thump hits a beat later.

**Nothing changes for players.** The style is `sonic`, it has no cosmetic, and it plays only through the dev "Attack
style" override and its tuner ("Hero Attack: Sound Barrier (Rare)", 🔊 in the dev menu).

## The looks

A Rare has two looks. Shared Tiers 1-2 play Look 1, Tiers 3-4 play Look 2, and a knockout (always Tier 4) plays Look 2.

- **Look 1 (the sketch's tier II), about 1.5 s after the formation.** The hero draws a short breath: thin rings of air
  contract onto the portrait, fine motes stream in, the portrait swells, and the last ring clings to the rim until the
  release. Two pressure rings leave 120 ms apart, each on a whoomp, and the hero is kicked back. Each ring is an arc
  wavefront centred on the striker that widens as it travels: a thin white edge, a blue halo, a dark band of bent air
  just behind it and three fainter echo fronts. The first ring is a tick: the air ripples off the struck portrait and
  it wobbles. The second is THE impact.
- **Look 2 (the sketch's tier IV), about 2.1 s.** A deeper breath (three rings, a bigger swell). The sonic boom goes off
  AT the hero: a vapour cone (a shock shell: a faint striated feather of vapour behind a crisp bright edge, a dark band
  just ahead of it, fine radial streaks) bursts toward the target, with a white flash on the hero and a hard camera
  kick back. One thick shock ring crosses the board. Its LIGHT lands first: a white flash on the face, a hard ring, a
  small zoom tick, and no sound of its own. 300 ms later the THUMP lands (THE impact): a heavy pressure front off the
  portrait, refraction ripples, sparks, the portrait knocked along the blow, squashed and wobbling, and the camera
  shudders along the blow.

The air ripples: the board is DOM under the Pixi canvas, so its pixels cannot be warped. They are sold three ways:
refraction doublets on the Pixi overlay (a bright thin ring with a dark ring hugging its inside, expanding off the
portrait), a transform-only jelly wobble of the struck portrait (`skewX` plus a squash, ringing at 9 Hz and dying over
520 ms), and the shared stage camera's shudder, which is a damped sine along the blow, not a random shake. No filter is
used anywhere.

## Code layout

The copy from `void` was replaced entirely. The style now runs on the Rare kit the Coin uses (`fxPool`, `configStore`,
`rareTuner`), so it is about 1,700 lines with its tests against the Void's 2,850.

- `heroSonic/heroSonicConfig.ts`: the dials (`small*` / `big*` per look, plus globals), the pure plan and cues, the pure
  wavefront (`waveAt`), the pure camera, and the portrait wobble (`wobbleAt`).
- `heroSonic/heroSonicScene.ts`: the Pixi scene on `FxPool`. The new primitive is `ArcBand`: an annular sector drawn as
  one `MeshSimple` strip of 58 vertices (under the 100-vertex batch limit), its vertex array rewritten in place, its UVs
  and indices built once. Rings, ripples, the breath and the cone are all bands. Bands are pooled (cap 56) and so are
  sprites (cap 200).
- `heroSonic/heroSonicTextures.ts`: four white strips painted once per session (glow, core, shade, and the cone's
  shell). `u` runs along the arc and tapers at both tips; a full ring samples the middle column, so it never tapers.
- `heroSonic/heroSonic.ts`: the runner on the shared core (one clock, formation, `StageCamera` applied once, portraits
  restored on every exit). The consequence lands once, on the impact cue; ticks and the light are FX only.
- `HeroSonicTuner.tsx`: the shared Rare tuner (Copy JSON / Reset / Play on top, two dial groups).

## Sounds

Four new clips in `packages/ui/src/audio/fx/`, generated with ElevenLabs (two takes each, the better one kept), trimmed,
faded, mono 44.1 kHz 128 kb/s, levelled toward -20 LUFS with a -1 dB peak ceiling. 47 KB in all.

| clip | length | level | use |
| --- | --- | --- | --- |
| `sonic-breath` | 0.65 s | -20.5 LUFS | the breath, played as a riser whose last instant is the release |
| `sonic-whoomp` | 0.63 s | -20.4 LUFS | each ring leaving (Look 2 pitched down), a tick ring landing (pitched up), and under every impact |
| `sonic-boom` | 0.78 s | -20.9 LUFS | Look 2: the crack as the cone bursts, at the hero |
| `sonic-thump` | 0.84 s | -20.4 LUFS | the impact: Look 2 at full weight, Look 1 lighter and higher. The take was mostly sub bass, so it was given soft-clip harmonics to be heard on a phone |

The shared `smack2` sits softly under each impact. The design point of Look 2 is the gap: the boom cracks at the hero,
the light lands in near silence, and the thump arrives 300 ms later with the blow. An offline mixdown of each look at
the plan's cue times was rendered to check that shape (`mix-small.wav`, `mix-big.wav` in the build scratch folder).
Nobody has heard it in the game yet.

## What I looked at

Headless Chromium against the dev server, the tuner's demo on a manual clock (a keep-alive Pixi updater so the overlay
renders), 12 stills per play across the timeline, both directions, Look 1 and Look 2, at 1600 x 900 and 844 x 390.
First pass: the rings were thin white lines that vanished on the light parchment board, and the cone was nearly
invisible. Fixed by a stronger dark refraction band behind every ring and inside every ripple (the contrast that reads
on a light board), a wider halo and edge, a bigger cone with a dark band ahead of its edge, and a held breath ring. No
portrait or camera transform was left behind in any run.

## What I measured

DEV build (Vite dev, headless Chromium, 1920 x 1080, vsync and frame cap off, sound off), Look 2, two plays each way:
frame median 1.3 to 1.4 ms, p95 1.7 to 2.0 ms, p99 2.3 to 3.8 ms, worst 17 to 22 ms (3 to 23 frames over 6.25 ms per
play). The attack's own work per 8 ms step (scene update and DOM writes): median 0.0, p99 0.1 to 0.4 ms, worst 2.4 to
7.4 ms (the first step of a session). Peak 28 sprites and 18 band meshes. Not measured on a production build.

## Not done

- No cosmetic, catalog entry, Collection preview check, patch note or `GAME-RULES.md` line: those belong to the PR that
  ships it.
- `audio/codeClips.ts` still lists the Void's clips under `sonic`. It should be `fx/sonic-boom`, `fx/sonic-breath`,
  `fx/sonic-thump`, `fx/sonic-whoomp` (the lead regenerates the snapshot).
- The sounds were placed by measurement and an offline mix only.
- Not profiled on a production build or a real phone.
