/**
 * THE TIE RULE (owner 2026-12-02, R-LOBBY-TIE-UP-01): seats or teams knocked out in the same round SHARE the BEST
 * place their tie covers ("tie-up"). `stillIn` is how many are still in AFTER the knockouts, so the tied seats are
 * placed right below them: two out at once with six still in are both 7th, three out with five in are all 6th, and
 * the places below the tie (8th here) go to nobody. Before 2026-12-02 the tie took the WORST place it covered.
 *
 * One rule for every mode: the solo lobby (`resolveRound`, `closeRunLobbyRound`), Ranked Duos (`resolveRankedDuosRound`)
 * and the Versus group room (`workers/versus/src/core/groupMatch.ts`, which mirrors this function: the worker carries
 * no engine import there).
 */
export const tiedKnockoutPlacement = (stillIn: number): number => stillIn + 1;
