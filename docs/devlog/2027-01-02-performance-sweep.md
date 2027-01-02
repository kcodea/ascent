# Performance sweep: five reviews, and the first fixes

Michael asked for a sweeping performance review. Five reviews (engine, React, Pixi, CSS, loading) ran over the code; this is what was
fixed first because it changes nothing a player can see. See also `2027-01-01-css-fx-perf-pass.md` and
`2027-01-02-combat-screen-renders.md`.

- **`questCombatMods` was 0.5 ms a call because of its shape.** It returned one object literal of 263 properties, nearly all
  `undefined`. An object that size leaves V8's fast form, so building, spreading and rest-copying it were all slow. Dropping the
  `undefined`s AFTER building the literal saves nothing: the literal itself is the cost. Writing it in three parts does (0.5 to 0.02 ms).
  Fourteen bot games went from 11 to 6 s with the same hash. Keep each part under 200 properties (R-PERF-SPARSE-MODS-01).
- **100 location pictures were in the boot gate by accident** (R-PERF-PRELOAD-SCOPE-01): `layer0.webp` matched the CSS class
  `hsc-layer${...}`. They are 14.5 MB on disk, about 785 MB decoded.

Left for an owner decision or a real graphics card: gating only owned skins and the chosen board background (today the gate holds
about 3,160 pictures), `codeCache: true` on the desktop app's scheme, a layer per combat unit, the Freeze and Awakening fill cost at 4K,
and settling the other seats' fights during the replay instead of on the End Combat press.
