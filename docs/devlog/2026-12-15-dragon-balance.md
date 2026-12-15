# 2026-12-15: Dragon balance list

Owner balance list, first of the day.

- **Growth** gives +1/+1 (was +2/+2), including the Taragosa mirror. Every card that casts Growth follows.
- **Sparkscale** 1/2 (was 2/3). **Picky Dragon** Tier 4, 4/5 (was Tier 3, 3/4). **Recaller** Tier 3, 3/3 (was Tier 4, 3/4).
  **Keeper Crumb** Tier 4, 5/5 (was Tier 5, 5/6).
- **Vaultkeeper** gains +1/+1 per Dragon played and improves by +1/+1 every 4 spells (was +2/+2 and +2/+2).

55 pinned tests carried the old numbers, most of them Growth's +2/+2 inside other cards' tests. They were updated to
the new values, not loosened.

Process note: the test updates were handed to a background agent. It stalled for an hour waiting on a test run that
had already died. A full local run afterwards showed one failure, `launcherArt.test.ts`, which is a Windows path issue
(a space in the checkout path) and not part of this change.
