# 2026-12-06: Lodestone, a new Epic hero attack (dev only, no cosmetic yet)

The owner rebuilt and approved a motion sketch of it (`LODE` in the attack sketch board). The two heroes become the
poles of a magnet. The striker is blue, the target is red. About two thousand fine steel filings on the board swing
into the field lines of that magnet, in a wave from the striker to the target.

**Nothing changes for players.** The style is `lode`, it has no cosmetic, and it plays only through the dev "Attack
style" override and its tuner ("Hero Attack: Lodestone (Epic)").

## The field

The field is the real one. Each hero is a pole of a 3D dipole placed on the portrait's centre, softened near the
poles, so the lines bend the same way however the two portraits sit. It works in both directions and on any screen
size, because everything is read from the two real portrait positions and sized from the struck portrait's radius.

- **Chains.** Most filings (80%) sit end to end ON field lines traced off both poles, 13 degrees apart. In play the
  poles sit in opposite corners, far apart, so a scatter of dashes could not show the arcs: it read like rain. The
  chains make the curved dipole arcs readable at a glance.
- **Scatter.** The rest are a thin, dim scatter between the chains, kept more often where the field is strong.
- **Light.** Before the wave a filing is dim steel. The wave lights it white as it swings into line, and then it keeps
  a steel-blue additive sheen, brightest on the chains and by the poles. That change of state is the Tier 2 moment.
- **Dark underlay.** The board is light parchment. A thin dark line sits under the light only, so it lifts the
  filings off the board without making it look dirty.
- **Field lines** for the pulses and the stream are integrated once per attack from the striker's rim. Only lines
  that reach the target are kept.

The field is computed once per attack and built over the lead-in frames (about 2 ms a frame), so the first frame stays
cheap. It is always whole before the charge. Nothing reads the layout per frame.

## The looks

An Epic has four looks, one per shared damage tier. A knockout plays Tier 4.

- **Tier 1 (about 0.8 s to the hit).** The pole rings light. Only a band of filings either side of the two heroes
  swings into line. One pulse of force runs down the central field line and lands as the hit.
- **Tier 2 (about 1.0 s).** The whole board swings into line in a wave. Three pulses run down three field lines.
- **Tier 3 (about 1.3 s).** The board aligns. Then the filings near the heroes lift off in a wave and stream along the
  curved lines into the target. They are drawn as motion-blurred streaks of light with soft ribbons along the lines,
  not as beads. Each one dims as it reaches the portrait, so the face does not white out. Needles bristle up round the
  struck portrait on the hit, then lie down.
- **Tier 4 (about 2.1 s).** The field charges and every filing trembles harder and harder. The polarity flips: the
  poles swap colour and the filings swing a half turn in a wave from striker to target. Then the whole board pours
  into the target behind a wave front. The hit lands with a flash, shock rings across the board and a ring of needles.

The blow lands once, on the impact, through the shared `Sequence`. The flip and the pour never land it.

## Code layout

All in `packages/ui/src/heroLode/`, on the shared `heroAttack/` core like the other new attacks.

- `heroLodeField.ts`: the pure field (`fieldGeo`, `fieldAt`, `buildFilings`, `buildLines`, `lineAt`, `fieldBox`).
- `heroLodeConfig.ts`: the four tiers' dials, globals, colours, clips, caps, `lodePlan`, `lodeCues`, camera.
- `heroLodeTextures.ts`: the filing, needle and pole ring textures, merged with the shared arcana set.
- `heroLodeScene.ts`: the Pixi scene. The filings are two `ParticleContainer`s (the light one additive, the dark one
  normal), so two batched draws, never a Graphics each. Pulse and stream streaks are short `MeshSimple` strips under
  the 100 vertex batch limit.
- `heroLode.ts`: the runner (cues, sound, camera, portraits, cleanup).
- `HeroLodeTuner.tsx`: the dev tuner, four per-tier groups.
- `heroLode.test.ts`: 34 tests.

## Sounds

Made with ElevenLabs, trimmed, mono 44.1 kHz, 128 kb/s, levelled to about -20 LUFS.

| Clip | Length | Use |
| --- | --- | --- |
| `fx/lode-hum` | 1.49 s | the magnetic hum that swells as the field charges (a riser to the flip or the hit) |
| `fx/lode-sweep` | 0.63 s | the hiss of filings swinging into line, lifting and pouring |
| `fx/lode-flip` | 0.73 s | Tier 4: the polarity flip |
| `fx/lode-clang` | 0.89 s | the magnetic clang on the hit |

The soft punch under the hit and the tick as each pulse leaves reuse `fx/blue-impact-hit`. Nobody has listened to
the new clips yet. They were picked by their loudness shape only.

## What I looked at

Headless Chromium frames on the scene builder at 1600x900 and 844x390, all four tiers, both directions. Fixes from
those looks: the dark underlay (filings were invisible on the parchment), a steeper falloff and chains (the middle
read like rain), thinner softer stream ribbons (they read as solid white rods), and filings dimming as they reach the
target (Tier 3 and Tier 4 piled into a white blob). Cleanup was checked after every play.

## What I measured

Tier 4, 1920x1080, headless Chromium with the frame cap off:

- The attack's own work per 8 ms step: median 0.1 to 0.2 ms, p95 1.3 ms, worst 3.8 ms.
- Real frames during the attack: median 1.4 to 1.6 ms, p95 2.3 to 3.4 ms.
- The start: the build is spread over the lead-in frames. The whole `demo()` call fell from about 10 ms to about 6 to
  7 ms, and most of what is left is the shared formation.
- About 20 ms at the moment of the hit. It is still there with the scene's impact switched off, so it comes from the
  shared hit (numbers and DOM), not this attack.
- Some single frames of 100 ms and more came and went between runs. The machine was busy with other sessions, so those
  are noise, but a calm rerun would be good.

## Not done

- No cosmetic, no shop entry. `codeClips.ts` still lists placeholder clips under `lode` and needs the four new ones.
- The new sounds have not been heard by a person.
