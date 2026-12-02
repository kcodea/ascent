# 2026-12-02 — Ties go up (R-LOBBY-TIE-UP-01)

Owner: "we need to fix ties - they currently tie-down and we want it to tie-up" and "this rule changes everywhere."

**Before:** seats knocked out in the same round shared the WORST place their tie covered (`remaining + out`): two out
from eight were both 8th and nobody was 7th.

**Now:** they share the BEST place (`remaining + 1`, `tiedKnockoutPlacement` in `packages/sim/src/lobby/placement.ts`):
two out from eight are both 7th and nobody is 8th. A lone knockout is unchanged, and the wipeout guard still runs first.

Where the rule lives (all call the one helper):
- solo lobby: `lobby.ts` `resolveRound`, `runLobby.ts` `closeRunLobbyRound` (Ranked, Practice, the self-play balance lobby);
- Ranked Duos: `versus/rankedDuosRound.ts` (by team);
- Versus group room: `workers/versus/src/core/groupMatch.ts` (imports it through `@game/sim/versus/server`).

Not changed: 1v1 Versus and Versus Duos (only one side can go out per round, so no ties), the legacy
`versus_group_commit_round` SQL (the room moved to the Cloudflare worker), and the synthetic balance fixture (it orders
ties by Health on purpose).

**Deploys:** the solo lobby ships with the client. Ranked Duos and the Versus group room take it when the Versus worker and
`versus-resolve` are next deployed.

**Side effect:** a table's placement sum is now ≤ 36 when ties happen (it was ≥ 36), so Rating hands out slightly more
per tie, and a tie on the 5th/4th line now counts as top 4 (uncapped damage, top-4 achievements, and the planned Aether Cup points).
