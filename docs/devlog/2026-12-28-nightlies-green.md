# 2026-12-28: the red nightly and weekly runs (R-CI-NIGHTLY-01)

Three scheduled runs were red, each for its own reason. None was a game bug.

- **Docbot Nightly** (red since 2026-12-23): the `echo-x-rise` sweep expected every Echo to summon a flat count per
  death. Mort's grows with his deaths (R-S6-MORT-01), so two deaths owe 2 + 3 Skeletons. The sweep now works the
  count out from the card's `deathTally` / `deathsPer`. The PR gate samples 3 cards per family and never reached him,
  so he has his own gate test.
- **Docbot Retro** (weekly, measured nothing since 2026-09-24): `vitest.config.ts` became a function that day, and the
  generated throwaway config passed it to `mergeConfig`, which throws on a function. The config is resolved first, a
  test loads the generated file for real, and the runner prints the top of the error instead of its stack.
- **Nightly Slow Tests** (cancelled at 45 min): the strategist benchmark plays six lobbies, and a lobby has gone from
  1 to 4 minutes in October to 6 or more. Seeds, budget and assertions are unchanged; the lobbies now play one
  per process (`strategistBenchPool.ts`), and the test moved to `packages/tools`, where Node workers live.

The first retro run that measured found one regression, 9852e16f (targeted Gifts that do nothing): the entry-path lane
compares the run before and after a cast, and `spellIdsThisTurn`, a newer counter, ticks on every cast, so a cast that did
nothing looked effectful. The four lanes that keep such a list now name it, and a test fails when a field moves on every
cast.

Follow-up: the per-lobby cost keeps climbing. In a profile of seven rounds, `questCombatMods` (one very large object
literal built for every position the bots weigh) was 23% of the time and garbage collection another 20%.
