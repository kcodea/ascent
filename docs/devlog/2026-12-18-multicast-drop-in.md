# 2026-12-18: Multicast Drop In, a spell cast again shows a copy of itself come down

Owner locked the "Drop in, light" concept (Mostly solid, sound E Reveal, Mirror blue) after Mike's note that the copy
must not wear the minion frame: *"lock this in and build it"*. Rule: **R-FX-MULTICAST-DROP-01**.

**What the player sees.** A Shop spell that casts again where it just landed brings a frameless, soft-edged oval of
that spell's art down onto the minion for each extra cast: 1.4x, 12 px toward the caster's side and lightly blurred
(seven faint paler copies) at first, minion sized and sharp as it touches, then in its last 30 ms it shrinks a fifth and
fades by half, gone at the hit. Then a soft halo (two faint under-glows, one wide soft ring, the landing ring, a small
glow), the minion flinches and flashes, and both numbers ring. No spikes. The first extra cast lands at 440 ms, each
further one 300 ms later. Sound: `fx/reveal-shimmer` (0.5, rate 1.2) as each copy starts down, `fx/glass-pop` (0.45,
rate 1.3 + 0.08 per extra cast) at each landing. Mirrorwing and Crash Course (the body that casts it again) ring as the
copy starts down. A spell with no target drops its copy in the middle of the row, rolls a wide ring out, and lands
again on each board minion whose numbers it moved, the far ones up to 120 ms later (the concept's "X" case).

**The signal (sim).** `RunState.recastFx` + `recastFxSeq`, one record per EXTRA cast, written before it resolves:

- `castWithRuneRepeats` takes an `again` callback, called for each resolution of the PLAYER's share after the first
  (the four hand-cast sites in `reducer.ts`: board target, Shop offer, no target, Choose One).
- `recastOn` (Mirrorwing, Crash Course) records each re-cast on the body or the Shop offer, with `self: true`.

Not recorded, on purpose: a repeat RUNE's share (owner ruling 2026-09-24, it plays the rune-cast visual), a cross-target
spread (the bounce ribbon), Rubies and Gifts (their own cast sites). The channel is cleared per action only when it
holds something, so a run with no multicast never carries the field and old saves and replays are untouched.

**The picture (ui).** `multicast/dropDraw.ts` is a 1:1 port of the concept (`fx.locked.js` `cardAt` drop2, `ghost`,
`aura`, `land2`) as a pure function of time in CONCEPT PIXELS (a 190 px minion frame). `multicast/dropFx.ts` plays it
with plain Pixi sprites, scaled from the real frame (`.cinner`) with the numbers' rings placed on the real badges. Ports
that matter:

- The copy texture is the concept's own 390 x 465 canvas (`oval` + the `body(art, 'none')` radial fade), mirrored.
- The concept's part-additive blend (`o = vec4(c*a, a*(1-add))`) is split exactly into a laid-over sprite at
  `alpha * (1 - add)` and an added one at `alpha * add`.
- The copy's wash toward pale blue (`flash`) is a white silhouette tinted `#d6ecff` over it.
- The four ring settings are painted once in Mirror blue with their noise frozen.
- The concept draws the halo and the copy BENEATH the numbers; the Pixi layer is over the whole card, so those two are
  cut round the Attack and Health badges with an inverse mask. The numbers stay readable through the drop.

It does NOT use `felFire/fireMesh.ts` (fel palette baked in, four open PRs rewrite it). Plays are pooled, the warm-up
dry-runs a big play so no sprite is grown mid-flight, layout is read once, nothing is allocated per frame. Boot also
draws one landing and one falling frame into a tiny texture on each GL context (over and under the cards), so the blends,
the mask and every texture are compiled and uploaded before the first play. A spell's copy is decoded, cut and uploaded
off the frame, in idle time, as soon as a spell that will cast again is in hand. Measured on the bench build (headless,
uncapped): a warm play runs at p50 0.7 ms, p95 0.9 ms, worst about 2.4 ms. The first-ever use of a spell's art that was
NOT primed from hand still costs one ~5 ms frame.

**Timing change to existing effects.** A Shop spell's own cast effect used to repeat every 200 ms for a multicast
(`castSparks`, `runSpellCastFire`, `runBuffedOnFire`). Those repeats now wait for the copy to land (440 ms, then every
300 ms) so "the spell lands again" is one moment. Rubies and Gifts keep the 200 ms stagger (`recastLandMs`).

**Not done.** End of Turn records are stamped `endOfTurn` but nothing plays them: the default End-of-Turn player
(`CHOREO_EOT`, authoritative) reads `spellResolved` consequences, which carry no target and no "again" flag, so closing
it means a new consequence field or type (core presentation vocabulary), not a contained change. Only Mirrorwing /
Crash Course re-casting a spell an End-of-Turn effect cast on them would hit it. Combat has no cast-again signal (a
repeated combat cast is just two `spellcast` counter events). The copy timing is the concept's "self" case (fall 360 ms)
for every caster; the Yazzus "aim" case had a 440 ms fall. At most 6 copies show per spot.
