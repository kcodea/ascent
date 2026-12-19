# Career Trends dashboard (2026-12-01)

Owner: "branch off and make this trends screen a AAA experience. it is very weak right now". The party home's Career
Trends tab (`TrendsBody allBig`) was five equal hover charts: an overplotted placement dot chart, a noisy Top 4 line,
an APM scatter, a hole in the grid, and the player's own medal unlabelled on the MMR chart (a thin band).

Now `careerTrendsDash.tsx` (`TrendsDashboard`), top to bottom:
- **Headline numbers** (Rating change in the window, Average place, Top 4, 1st place, Games, APM), each with its change
  vs the window before (green better, red worse; "Nothing to compare yet" when that window had no games). They count up once.
- **Rating** as the hero chart (`mmrGeo` at `HERO_D`): rank zones, the medal it ends in always named, a flag where
  the line first reached each new medal (large chart only), the peak. Beside it the **placement distribution** 1st to 8th.
- **Highlights**: best hero and best tribe by average place (3 games in a busy window, 2 in a quiet one), the current Top 4
  streak (from the newest game, any window) and the best in the window, the most played hero.
- **Recent games** (10, newest first): hero portrait (the page owner's skins), place badge, MMR change; click opens it in
  Match History (`onOpenRun` → `setPickedRun` + Match History tab).
- **Form** (Top 4 rate, rolling over max(10, games/7)) and **Activity** (games per day).
- An empty account and an empty window get designed states ("Show all time" from an empty window).

The charts are the existing hover engine (crosshair, styled tip, click to pin board + runes); the builders now take their
own `Dims` so a large chart keeps its designed text size. The old Career page's focus layout is unchanged.

Layout folds on CONTAINER queries, never viewport ones: the shell lays the page out at its stage width and scales it, so a
phone held upright still lays out at desktop width (a viewport query folded it while the text stayed tiny). A landscape
phone (compact) gets the full grid.

DEV: `?trendslab=1` (or `empty` / `few`) opens the page on a seeded sample career (`careerTrendsLab.tsx`).
Data used: placement, ratingAfter / ratingDelta, heroId, dominantTribe, atMs, apt/wave/duration (APM). Wished for, not
stored per run in the light rows: the Ancient picked and board strength trend (follow-ups).
