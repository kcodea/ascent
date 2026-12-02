# 2026-12-02: card frames, side gems and numbered tier shields

Spec: [`docs/superpowers/specs/2026-12-01-card-frames-tier-shields-design.md`](../superpowers/specs/2026-12-01-card-frames-tier-shields-design.md).
Plan: [`docs/superpowers/plans/2026-12-01-card-frames-tier-shields.md`](../superpowers/plans/2026-12-01-card-frames-tier-shields.md).

## What shipped

All three card frames (the minion oval, the Taunt shield, the spell arch) are now BUILT by `npm run frames:build`
(`scripts/build-minion-frames.mjs` + `scripts/frames/`) from layered source art in `assets-src/card-frames/`. The build
is byte-repeatable and writes the measured numbers the stylesheet reads to `minionFrame.measured.json`;
`minionFrame.test.ts` fails until `styles.css` matches them.

- **No top gem.** The tribe gems sit on the sides of the frame. A printed two-tribe minion shows a pair on each side.
- **Numbered tier shields** (`frames/tier/<metal>-<n>.webp`, Cinzel Decorative numerals; silver, gold when Gilded)
  replace the tier plaque, the stars and the Tier 7 halo. The badge is nudged 0.03 card widths down on the Taunt
  shield.
- **No tier badge on a board** (shop board and combat, R-TIER-BADGE-BOARD-01). An unpainted seat of the same size
  stays, so the damage formation, the quest emblem and the `tier` FX anchor do not move.
- **Spell arch:** a bare silver arch for every spell, Ruby and Gift (`frames/spell/`). The gold arch is stored and not
  built. The Set 4 Whisper arch keeps its older painted art and geometry (`.whisperframe`).
- **Taunt shield:** a heater shield per tribe look and metal (`frames/taunt/`) with the oval's tribe gems at the oval's
  size on its side blocks. The build repaints the shield's soft edge from its own metal (`defringe`), centres the
  opening on a 1120 x 1536 canvas and traces the art window into the `--heater` clip (`outlinePolygon`). The frozen-shop
  ice moved onto the new box (R-FREEZE-TAUNT-01).
- **Inner shadow:** traced from each frame's own inner edge at the "darker" setting, on all three frames (`.cinner`).

## Hand-framed cards (auto-fixed, for review)

`cardArtCover.ts` models whether a card's art covers its frame's opening, and `scripts/fix-card-art-cover.mjs` moves the
fewest cards needed (minions against the oval AND the shield, since any minion can gain Taunt; spells and Rubies against
the arch). Changed:

- **Oval (50):** anubis, b2_dawnclaw, b2_echohorn, b2_packstrider, b2_trex, beetle, d2_embermouth, d2_matriarch,
  d2_recaller, d2_scalechanter, d2_skald, d2_spellvault, d2_transcendence, d2_voicekeeper, dm_clerk, dm_gourmand,
  dm_grobbus, dm_leech, dm_tallymonger, dm_wrangler, dw3_tromboneer, dw_bladethrower, dw_brakka, dw_oaf, dw_orin,
  dw_pimm, dw_wardkeeper, forsakenweaver, k3_prismpick, k_boulderdash, k_candleback, k_gemline, k_pouchpincher,
  k_prismcaster, manasaber, mumi, n2_spellsword, u3_robinson, u3_rodrick, u3_bicyclebob, u3_revenant, sylus,
  k3_frackattack, plus the seven below.
- **Taunt (7, after the oval pass):** b2_sunmane, d2_chorus, dm_avarice, nimbus, b2_beev, b2_raven, d2_humphry
  (y 0.42 -> 0.17).
- **Spell (2):** apples, bloodlust.

## Dead end

A crown of pips welded to the top of each frame, one image per tier, was explored at length. It never sat well on the
Taunt shield's steep point and six versus seven pips was hard to count at board size, so none of that art ships.

## Owner follow-ups, same day

- **A gained tribe shows on the side gems** (R-FRAME-GEMS-GAINED-01, owner: "Yes a tribe gained should be reflected in
  the gems on the side"). The card view already folded gained tribes into `tribe` / `tribe2`; the frames only had images
  for printed pairings. The build now makes every pairing (`LOOK_PAIRS` / `builtPairs`: printed orders, plus one order
  of each unprinted pairing), 47 looks per metal per frame, about 9 MB more. A neutral minion that gains a tribe wears it.
- **Ward, Resilient Ward and Immune fit the new shield.** They are seated on the built shield's measured body, gems
  included (`taunt.bodyW/H/Cx/Cy`), with the old shells' margins. The Rebirth flame crown on a Taunt card walks the new
  traced window (`rebirthCrown.ts` `HEATER_WALK`), and its baked picture (`kwfx/rebirth-shield.*`) was re-captured.
- **Layering** (R-TIER-BADGE-LAYER-01): the tier medallion is in front of the Ward shell, the Immune shield and the shop
  ice; the gems (part of the frame) are behind them. The attack / health medallions and the cost coin stay in front of the
  ice, as ruled on 2026-10-27.
- **Spell card 5% smaller and a touch lower** (owner: "shrink the size of the spell by 5% and shift it down
  slightly"): spell `--sh` 0.83 -> 0.7885 (also `minionFrames.json` `sh.spell`), `--dy` -0.045 -> -0.025. The Whisper
  arch shares `--sh`, so it shrank with it. apples and bloodlust re-fixed by the cover script (y 0.19 -> 0.14).
- **Spell inner shadow 20% lighter** (owner: "reduce the inner shadow on spells by 20%"): `.spellframe .cinner` at
  `opacity: 0.8`; the oval and shield keep full strength.
- **Tamer metal highlights, same gems** (owner: "the difference between the highlights on the metal is a bit too high",
  "i dont want it to dull gems", then "instead of reducing contrast ... just reduce the highlight levels a bit"): a
  highlights curve, `minionFrames.json` `metalHighlights: { knee: 0.6, amount: 0.3 }` (`tameHighlights`,
  scripts/frames/lib.mjs). The build pulls every metal pixel brighter than 60% luminance 30% of the way back toward 60%,
  hue kept, on each frame's BARE metal (ring, arch, shield) before any gem is composed; darks and mids are untouched. It
  replaced a first try that cut the whole metal's contrast. Geometry and measured numbers are unchanged.
- **Shop row 12px higher** (owner: "can we move the shop row up slightly?"): `shopY` default 52 -> 40px
  (layoutConfig.ts + the styles.css fallback). The opponent's combat board shares that zone, so it moved with it. Then 44px (owner: "lower shop row by a tiny bit").

- **Tier aura** (R-TIER-AURA-01, owner: "a faint glow behind the level medallion at level 5 ... more prismatic (our
  ancient rarity colors) at tier 7"): `TierAura` in Card.tsx + styles.css "TIER AURA", after the pack-opening rip spill
  (exp falloff around a white core), the sealed pack's breath and the rip flecks (fade in, twinkle, drift, shrink to 45%).
  Silver / gold colours from the pack's common / legendary aura, Tier 7 from the Ancient palette with an 11 s turning conic
  ring. Static gradients; loops move opacity / transform only; 5 motes at Tier 6, 9 at Tier 7. Then x2 (owner: "amplify
  the glow effects by 100% on tiers 5 6 7"): a second, additive (plus-lighter) copy of the glow, `.ta-boost`, and the
  Tier 7 prism at full opacity (was 0.55). Then (owner: "i want the motes from t6 to be constantly streaming", "more motes
  and SLIGHTLY increase their size", "this is too bright, lets reduce the size a bit and have it fade earlier. we need
  more motion with the motes"): `streamMotes` gives 12 (Tier 6) / 16 (Tier 7) motes with negative delays spread evenly
  through the cycle, so the stream is already running when a card appears; motes 0.032 -> 0.037 card widths, rising
  0.58 (was 0.36) with a wider sway over ~3 s (was ~4); the glow's gradient ends at 68% (was 100%) and its reach is
  -32/-44/-54% (was -55/-75/-95%); the prism is smaller (inset -44%) at 0.7. That hid the glow behind the shield (owner:
  "now i cant see the glow around the shield"), so the reach is -40/-50/-60% with a steeper gradient: the shield covers
  the inner ~55% of its radius and the visible band is bright at the shield's edge and gone a little past it.
  Motes then BILLOW (owner: "billow out to the left and right of the shield and then travel upwards", "increase the size
  of the motes a bit"): each starts behind the shield's middle, pushes out to its side (`--s` -1/+1 alternating, `--o`
  0.10-0.17 card widths) over the first ~20% of its trip, then rises beside the shield; 0.044 card widths. Tier 7 only
  (owner: "still too bright and lets get more white and pink involved in the glow", "only for tier 7"): a white core
  with a pink body (was teal), breathing 0.42-0.62 (was 0.72-1), and a ring weighted to white and pink at 0.5. Plus a
  TOP stream (owner: "now include motes that stream from the top like before"): `.ta-mote.up`, 6 (Tier 6) / 8 (Tier 7)
  more motes rising straight from the shield's crest with a sway (`tieraura-rise-up`), alongside the side billow.

- **Wider card spacing** (owner: "slightly widen both the shop / opponent and player warband spacing"): `shopGap` and
  `wbGap` defaults 18 -> 20px (layoutConfig.ts + the styles.css fallbacks).

- **Recaller art re-cropped** (owner: "can we shrink the recaller art a little?" then "Re-crop the art"): its zoom was
  already at the oval's cover floor and the Game Assets master has the same framing, so the 512px art was extended 23px
  a side (mirrored, blurred and darkened toward the new edge) and scaled back to 512. Same zoom and shift, so the dragon
  reads ~8% smaller and still covers the frame. Its skins are untouched.

- **Flat crown on Gilded cards** (owner: "can we try replacing the gilded crown on units with this instead?",
  Reference Art/flatcrown.png): `frames/gilded-flat.webp`, drawn on the same template as `frames/gilded.webp` but with
  a flat base ending 13px higher, so it is moved down 13px to rest where the old band did. Only the card badge (Card.tsx
  and its tuner) uses it; the Compendium toggle and the 1st-place menu icon keep the old crown. Owner: "shift slightly
  right to be centered with the tier plate": the Gilded Badge `dx` default 78 -> 80, then 79 ("move crown 1px left") ref px (78 put its centre 0.0063
  card widths left of the card's centre line, where the tier shield sits).

- **Tier 5 glow up** (owner: "increase the glow on five"): breathing 0.5-0.78 (was 0.3-0.5), reach -45% (was -40%).
  Tier 6 (owner: "incrase the glow on 6 a bit"): 0.64-0.92 (was 0.5-0.78), reach -54% (was -50%), so it stays above Tier 5. Then tightened (owner: "lets tighten the glow on tier 5 and 6 medallions a bit"): reach -40% (Tier 5, was -45%) and -47% (Tier 6, was -54%), brightness unchanged.

- **Ward hole** (owner: "for ward dome, i want to clear the center so the hex pattern fades to literally zero opacity
  around where the circle i drew is", "theres no current option in the def tuner to do so"): the `.wg-hex` mask is zero
  out to `--wg-hex-hole` (40% of the shell's half-size), centred at `--wg-hex-cy` (55%, a little below the middle),
  fading in to the old 35% by `--wg-hex-edge` (now 60, was 47). New Ward tuner dials: Clear hole, Hole fade end, Hole
  height (wardConfig.ts `facetHole` / `facetEdge` / `facetHoleY`). Resilient Ward shares it. Then the owner's tuned Ward
  was baked as the defaults (tuner + CSS fallbacks): hole 35 at 46, fade end 59, rim inner glow 1 (was 0.84), rim outer
  glow 6 (was 4), fill edge 0.84 (was 0.86), fill stop 67 (was 74), then fill edge 0.72 and fill stop 74 (owner tuner paste); vertical nudge 8px (was 3; owner: "change vertical nudge to 8px").

- **Taunt Ward = the minion Ward** (owner: "i dont care that the bubble doesnt fit the shield. di just want it identical
  in shape to the ward bubble for non taunt"): the Taunt shell no longer sits on the shield's measured body. It re-declares
  the oval's frame numbers (`--sh` 0.73, `--dy` 0, `--frameY` 0.03) on itself and uses the oval rule's size, aspect and
  seat, so it is the same bubble at the same place on the card (Resilient Ward too). The Immune shield still fits the
  shield. Still Taunt-only: the frame's blue edge glow (`.taunt.dscard .tframe` drop-shadow), which is the frame, not the bubble.

- **Execute aura a touch lower** (owner: "can we nudge it down slightly?"): executeConfig `y` 46 -> 48, then 52 (owner: "i need it nudged down more"), then 50 (owner: "up to 50"), then 51 (owner: "51 and lock it in") (% of the card). The
  baked picture is cropped about the aura's own centre and seated from the same `y`, so the look is unchanged and the
  manifest was re-stamped (`capture.mjs --stamp`), not re-captured. Then 15% more opaque (owner: "can we increase its opacity by 15%"): the arcs were already at 1, so the
  flicker floor `pulseMin` 0.81 -> 0.93 and `shardAlpha` 0.52 -> 0.6; that changes the look, so execute.avif and its still
  were re-captured (`VITE_PERF_BENCH=1 npm run build:web` with an 8 GB heap, then `capture.mjs --only execute`).

- **Smaller tribe gems, bigger minions** (owner: "i want to adjust them so they arent peaking out the sides as much, so i can
  increase the size of the entire minion across the board"): gem `scale` 1 -> 0.8 (`minionFrames.json`, side and Taunt
  gems, silver and gilded), which makes the drawn oval 3.8% narrower and the shield 3.9%. The global Card size
  (`--card-scale`, layoutConfig.ts + every CSS fallback) goes 0.75 -> 0.78 (+4%), so a framed minion is as wide as
  before with a bigger frame and art inside. Every card grows, spells included. The Taunt shield body shrank with its
  gems (bodyW 1.5393 -> 1.4807), so the Immune shield follows it. Then Card size 0.82 (owner: "increase global card dize from .78 to .82"). Then 0.81, with the shop and warband card gap 20 -> 16px, then 14px (owner: "lets reduce the spacing between units to 14") (owner: "lets reduce the spaceing between
  cards a little. make global card size .81").

- **Taunt ice = the minion ice; spell ice higher** (owner: "why is freeze so much larger on taunt?", "can we nudge up the
  freeze on spells"): the Taunt ice sat on the shield image's whole canvas (1.682 wide) with its own slightly larger dials,
  so it was much bigger than a minion's. It is now the oval ice box at the oval's frame numbers with the Minion dials as the
  Taunt dial defaults (R-FREEZE-TAUNT-01). Spell ice vertical shift 6.75% -> 4.75% (`iceSpellY` + the CSS fallback).

- **Shop cards over the Freeze button** (R-FREEZE-BTN-UNDER-SHOP-01, owner: "have cards show over the freeze button not
  under"): the shop row gets z 40 and the button drops 41 -> 39 (siblings in Recruit.tsx); the sell tint (z 40, later)
  still paints over both. Side effect: the shop row now also sits over the hand-grant fly (z 33) and DOM projectiles (z 14)
  where they cross it; Pixi FX (z 110) are unaffected.
- **Spell cost coin a touch right** (owner: "move the gold node slightly to the right for shop spells"): Card Pills
  `costX` -9 -> -6, then -3 (owner: "move the shop spell gold pip over to the right a little more") design px. The xN badge that mirrors it (`multX: 9`) was left alone.

- **Cards over the hero cluster in the Shop** (R-HUD-BOARD-OVER-BAR-01, owner: "make sure the medallions are over the hero
  power and ancient counter and all that"): the Shop now uses the combat order. `.app` no longer caps the board at z1
  (now `auto`), `.statusbar` sits at z0 (was 40) and lifts to z41 while a popover is hovered or open, the warband row is
  z1 and the shop row z40, both Shop-only (`.app:not(.combat)`). That also fixes the shop row's z40 from the Freeze change,
  which would have trapped the foe's units in combat. Side effect: `.app`'s stacking context no longer switches at the
  End Turn press, so that repaint is gone too. Not measured in DevTools.

- **Shop, warband and Freeze 10px right** (owner: "how possible is it to move the entire shop and the freeze button over the
  same amount?", "Right 10px"): `shopX` 8 -> 18, `wbX` 9 -> 19 (layoutConfig.ts), Freeze `x` 8 -> 18 (freezeConfig.ts), and
  their styles.css fallbacks. The board art and the End Turn diamond stay put. That uncovered the diamond painted into the top rail
  under the Freeze button, so (owner: "can you take a part of the game board and clone it over that spot?") the shop board
  art `playingboard.webp` and its `playingboard-shadow.webp` had plain rail and felt cloned over it (a 240 x 260 px patch
  at 3840 wide, blended from the rail 250 px either side). Then the combat board too (owner: "do the same on the combat board"): `playingboard-combat.webp` and its shadow, same patch. The painted diamond carried its own cast shadow, so the Freeze button's base
  image gets a static drop-shadow in its place (owner: "we will need a shadow under it").
- **The shop board patch, re-done** (owner: "theres a dark grey square that is noticeable"): the felt 250 px either side is
  darker than the middle of the board's lighting, so the copied patch read as a darker square. Re-patched from the original
  art (`9e721ae66^`) with a per-row correction: each row adds back the original-minus-copy difference measured on the
  patch's left and right edge columns, interpolated across the row, so it meets the original at both sides.
- **The combat gem is back, as the Summary button** (R-SUMMARY-GEM-01, owner: "actually no, i do want the gem. i want it to
  glow yellow just like the skip glow and become the buttom for the Summary. then we remove the summary button and make it a
  tooltip just like the end combat and go back to shop. and it only glows yellow after the combat ends"):
  `playingboard-combat.webp` and its shadow are back to the original art (the diamond painted on the top rail). A new
  `SummaryGem` button covers that painted housing, placed from the board art's own on-screen size (the `.boardbg`
  `--_board-w` formula, so it follows any window size and `--board-grow`), with a diamond hit layer (hitShapes.css).
  The glow is a cut-out of the painted gem (`frames/summary_gem.webp`, 116 x 120 from the 3840 board) carrying the Skip
  diamond's exact static tint and halo; only its opacity moves. Inert during the replay; once it is done the gem glows,
  a standing "Summary" label (the End Combat label's look and `--cc-end-*` dials, registered in tooltipRegistry.ts)
  shows under it, and a press opens the recap. The old `.combatsummary` pill is gone, with its phone / touch / Gem-look
  rules; its Combat Controls tuner dials are no longer listed. A spectator can still open the Summary (the hit layer stays
  live on `.app.viewing.spectating`). Not checked on the phone layout: the gem follows the board art there, and the
  label's place under the gem was not eyeballed against the foe's row.
- **Duos teammate view keeps its frame under the hero cluster** (R-DUOS-VIEW-04, caught by teammateFrame.test.tsx): the
  Shop's new order (board over a z0 bar) let the teal team frame (z39) wash over the hero cluster and split the board (over
  the warband, under the shop row). While the frame is up and no fight is staged, versus.css restores the old order (`.app`
  z1, `.statusbar` z40), keyed on the frame element so it only switches when the view opens or closes.

## Still open

- Nudge pass for the owner: the spell `--dy` / `--frameY`, the frozen-spell ice fit (it keeps ice art painted for the
  old arch), and the cards whose art y flipped sign (their own zoom left no upward room):
  dm_clerk (2.99 -> -1.3), n2_spellsword (2.66 -> -0.93), u3_bicyclebob (9.14 -> -0.93).
- Not measured: no DevTools recording of a driven shop or combat was made. Only static images were added and the
  per-card layers went down (a shop card paints frame + shadow + one badge; a board card paints no badge).
