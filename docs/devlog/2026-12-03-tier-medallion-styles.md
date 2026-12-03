# Tier medallion styles (2026-12-03)

Owner ask: "we are going to create medallion options for players to select from in the settings menu". Settings now has a
**Tier medallions** picker (main Settings > Video > Board, and the in-game menu's Board section) with four styles:

| Style | Art | Notes |
|---|---|---|
| Numbered shield | `frames/tier/` | the default, unchanged |
| Metal Numbers | `frames/tier-metal/` | stamped-metal numbered shields; the numbered shield's exact size, seat and aura (no CSS of its own) |
| Orb | `frames/tier-orb/` | one pip per tier, winged from Tier 5 |
| Plate | `frames/tier-plate/` | horizontal, one gem per tier |
| Pip shield | `frames/tier-pip/` | the shield shape with pips instead of a number |

Rule: R-TIER-BADGE-STYLE-01.

How it fits together:
- `packages/ui/src/tierBadgeStyle.ts` holds the pick (localStorage `ascent.tierBadgeStyle`, `useSyncExternalStore`).
  Choosing a non-default style warms its 14 files once, since the boot preload warms only the shields.
- `tierBadgeFile(tier, golden, style)` writes each folder out in full so `apps/web/publicArt.ts` sees it referenced.
- The art came in at 1536 px (orbs), 2172 x 724 (plates) and 1278 x 1230 (pips). Each set was cropped to ONE box (the
  union of its 14 trims, centred on the canvas centre for orbs and plates), so every tier shares a centre and the higher
  tiers' wings grow out of the same box. Output widths are 400 / 600 / 320, about 20 to 25 KB each.
- `Card.tsx` puts `data-tstyle` on the medallion img; `styles.css` sizes each style by width in card widths
  (`--tier-orb-w` 0.43, `--tier-plate-w` 0.76, lowered by `--tier-plate-y` 0.07, `--tier-pip-w` 0.26). These are first guesses, to tune by eye.
- `frames/tier-preview/<style>.webp` is a 16:9 sheet (Tiers 1, 4 and 7, silver over gilded) for the picker thumbnails.
- Plate follow-up (owner: "too small", "the tier 5 6 and 7 glows are not the right shape to support them", "lower the
  plates a bit"): width 0.56 -> 0.76, lowered by `--tier-plate-y` (0.07 card widths, via `translate` so the seat's
  transform still applies), and its Tier 5+ aura is the plate's own box with a wide elliptical glow (per-axis reach
  `--ta-reach-v` / `--ta-reach-h`); the Tier 7 prism ring breathes instead of spinning on the plate.
