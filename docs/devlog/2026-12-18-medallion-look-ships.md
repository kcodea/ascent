# The stat medallions' tuned look ships again

In v0.2.38 the Attack / Health numbers were 33px instead of 26px, and every milestone wore the basic orange / red disc.

- **Cause:** `milestoneFrameConfig.ts` applies the tuned look when it loads. The game loaded it only through
  `statMilestone.ts` -> `milestonePalette.ts`. Lock In (#3241) dropped that import, so player builds fell back to the
  stylesheet values. DEV still loads it through the tuner panels, so it looked right there.
- **Fix:** it is listed in `tunedDefaults.ts`, the file made for this on 2026-10-19. So is `cardTextConfig.ts`, which was
  also tuner-only (no visible change: its fallbacks match its defaults).
- **Why the guard missed it:** `tunedDefaults.test.ts` accepted any importer that was not a tuner, and the orphaned
  `milestonePalette.ts` still counted. It now follows imports from `packages/ui/src/index.ts`. Rule: R-PRESENT-TUNED-01.
