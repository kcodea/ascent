/**
 * DEV ONLY: A SIMULATED ENDING (owner 2026-11-27: "add a scene builder option for me to end game as x place. make sure it doesnt grant
 * mmr and it is just a simulated experience so i can see the full workflow").
 *
 * The Scene Builder's "Play ending" runs the REAL presentation, start to finish, on a copy of the table: the gate shuts, the crystal
 * forms, the journey to Terys Gate in the place's colour, the result, a rank change of the chosen kind (its bar animating, and for
 * a rank up / down the bar crossing the line and the crest changing), an Account XP gain, then the lobby rows. It goes nowhere near the reducer's run end: no rating is submitted,
 * no match, career, replay or ledger record is written, nothing is uploaded (the Scene Builder run is `sandbox` besides). The rank and
 * the XP shown are made up here and live only in this module and the progression store's on-screen slot until the screen is left.
 */
import { create } from 'zustand';
import { ANCIENT_IDS, buildMatchDetails, poolOf, type RunState } from '@game/sim';
import { RUNE_INDEX, runeOfferedIn } from '@game/content';
import { announceEndLine } from '../announcer';
import { onPostGameRelease } from '../locationReveal/postGameHold';
import { aetherForSettlement, type ProgressionResult } from '@game/progression';
import { useGame } from '../store';
import { useProgression } from '../progression/progressionStore';
import { requestRankedGate } from '../rankedGate/rankedGateController';
import { holdPostGame, postGameJourney } from '../locationReveal/postGame';
import { currentRankOf } from '../rank/rankSource';
import { placementAwardsAt } from '@game/sim';
import { POINTS_PER_DIVISION, RANK_RULES, TOP_DIVISION, positionFromMmr, rankScalar, type RankPosition, type RankResult } from '../rank/types';
import { playPlacementTone } from '../placementTone';
import { closeSceneBuilderPanel } from '../sceneBuilderPanel';

export type SimRank = 'none' | 'gain' | 'loss' | 'promotion' | 'demotion';
export const SIM_RANKS: readonly { id: SimRank; label: string }[] = [
  { id: 'none', label: 'Unrated' }, { id: 'gain', label: 'Gain' }, { id: 'loss', label: 'Loss' },
  { id: 'promotion', label: 'Rank up' }, { id: 'demotion', label: 'Rank down' },
];

/** The simulated ending on screen, if any: the end screen reads its rank from here instead of the store's real one. */
export const useSimEnding = create<{ active: boolean; rank: RankResult | null; capability?: string; crates?: string; aether?: string }>(() => ({ active: false, rank: null }));

/**
 * A made-up rank result of the chosen kind on the MMR ladder (2026-11-28), from `pos` (the player's real standing, or
 * Gold II 120). The award is the real table's for `place` in the player's medal when its sign matches the kind, else
 * that medal's 1st (a gain / rank up) or 8th (a loss / rank down). A gain / loss stays inside the division; a rank up
 * starts just under the next line and crosses it, a rank down starts just over its own line and drops through it (never
 * from Bronze I, never up out of Ascendant IV).
 */
export function simRankResult(kind: SimRank, place: number, pos: RankPosition): RankResult | null {
  if (kind === 'none') return null;
  const up = kind === 'gain' || kind === 'promotion';
  const division = kind === 'promotion' ? Math.min(TOP_DIVISION - 1, pos.divisionIndex)
    : kind === 'demotion' ? Math.max(1, pos.divisionIndex)
    : pos.divisionIndex;
  const table = placementAwardsAt(division);
  const own = table[Math.max(0, Math.min(table.length - 1, Math.round(place) - 1))]!;
  const baseDelta = up === (own > 0) ? own : up ? table[0]! : table[table.length - 1]!;
  const size = Math.abs(baseDelta);
  const points = kind === 'promotion' ? POINTS_PER_DIVISION - Math.ceil(size / 2)
    : kind === 'demotion' ? Math.floor(size / 2)
    : Math.max(size, Math.min(POINTS_PER_DIVISION - 1 - size, pos.points));
  const before: RankPosition = { divisionIndex: division, points };
  const after = positionFromMmr(rankScalar(before) + baseDelta);
  const appliedDelta = rankScalar(after) - rankScalar(before);
  return {
    runId: `sim-${Date.now()}`, seasonId: 0, rulesVersion: RANK_RULES.rulesVersion, revisionBefore: 0, revisionAfter: 0, placement: place,
    before, after, baseDelta, appliedDelta, cappedPoints: Math.max(0, size - Math.abs(appliedDelta)),
    wasPromotionGame: false, promotionKind: null, requiredFinish: null, promotionUnlocked: false,
    promoted: after.divisionIndex > before.divisionIndex, demoted: after.divisionIndex < before.divisionIndex,
    wasDemotionGame: false, demotionUnlocked: false, strengthBonus: 0, lobbyStrength: null,
    highestAfter: { ...(appliedDelta >= 0 ? after : before) },
  };
}

/** The table as it would stand if the game had just ended with the player at `place`: every other seat given a place around it. */
export function endedRun(run: RunState, place: number): RunState {
  const lobby = run.lobby!;
  const n = lobby.seats.length;
  const p = Math.max(1, Math.min(n, Math.round(place)));
  const others = lobby.seats.slice(1).map((s) => ({ ...s })).sort((a, b) => (b.resolve + b.armor) - (a.resolve + a.armor));
  const places = Array.from({ length: n }, (_, i) => i + 1).filter((k) => k !== p);
  others.forEach((s, i) => {
    const k = places[i]!;
    s.placement = k;
    s.alive = k === 1;
    if (k !== 1) { s.resolve = 0; s.armor = 0; s.eliminatedRound = Math.max(1, lobby.round - (k - 1)); }
  });
  const me = { ...lobby.seats[0]!, placement: p, alive: p === 1, ...(p === 1 ? {} : { resolve: 0, armor: 0, eliminatedRound: lobby.round }) };
  return { ...run, phase: 'gameover', ...(p === 1 ? {} : { resolve: 0, armor: 0 }), lobby: { ...lobby, finished: true, seats: [me, ...others] } } as RunState;
}

/** The run's own board as the match record shows it. */
const selfBoardOf = (run: RunState) => ({
  minions: run.board.map((m) => ({ cardId: m.cardId, attack: m.attack, health: m.health, keywords: m.keywords ?? [], golden: !!m.golden })),
  tier: run.tier, runes: [...(run.ownedRunes ?? [])],
}) as Parameters<typeof buildMatchDetails>[1]['selfBoard'];

/** Play the whole ending as `place`, with a rank change of `rank`. Returns a reason it cannot, or null. */
export function playSimulatedEnding(place: number, rank: SimRank): string | null {
  const st = useGame.getState();
  const run = st.run as RunState;
  if (!run.lobby) return 'Start a Scene Builder game (it needs a table).';
  if (run.phase === 'gameover' || run.phase === 'victory') return 'This game has already ended.';
  const ended = endedRun(run, place);
  const p = ended.lobby!.seats[0]!.placement!;
  let details = null;
  try { details = dressTable(buildMatchDetails(ended.lobby!, { name: 'You', placement: p, selfBoard: selfBoardOf(run) }), run); } catch (e) { console.warn('[simEnding] no match details', e); }
  // Its end line, as the results come in (a sandbox run's own announcer queue stays off).
  const seatsN = ended.lobby!.seats.length;
  const off = onPostGameRelease(() => { off(); announceEndLine(p, seatsN); });
  const result = simRankResult(rank, p, currentRankOf(st) ?? { divisionIndex: 9, points: 120 });
  const xp = simXp(p, String(ended.seed), rank !== 'none');
  const journey = postGameJourney(ended, () => { playPlacementTone(useGame.getState().run, 260); });
  if (!journey) return 'No journey to play.';
  closeSceneBuilderPanel(); // out of the way of the results (the dev menu brings it back)
  void requestRankedGate(() => {
    holdPostGame(true);
    const prog = useProgression.getState();
    useSimEnding.setState({ active: true, rank: result, capability: prog.capability, crates: prog.cratesCapability, aether: prog.aetherCapability });
    // Aether shown as a rated game pays it (the post-game screen's third column), whatever this account's switches say.
    useProgression.setState({ capability: 'on', cratesCapability: 'on', aetherCapability: 'on', current: xp });
    useGame.setState({ run: ended, lastMatch: details ? { seed: ended.seed, details } : null });
  }, 'entry', { reveal: journey, word: false }).finally(() => holdPostGame(false));
  return null;
}

const END_ROUND = 14;

/** A late-game table for the preview: every seat a full board of the run's own pool, stronger the better it placed, a hand of runes
 *  and an Ancient. Made up, like the rank; nothing reads it but this screen. */
function dressTable(d: NonNullable<ReturnType<typeof buildMatchDetails>>, run: RunState): typeof d {
  const minions = poolOf(run).buyable.filter((c) => !c.spell && !c.token && !c.ruby && c.tier >= 3);
  const runes = Object.keys(RUNE_INDEX).filter((id) => { const r = RUNE_INDEX[id]!; return run.setId ? runeOfferedIn(r, run.setId) : true; });
  let k = 7;
  const pick = <T,>(xs: readonly T[]): T => { k = (k * 1103515245 + 12345) & 0x7fffffff; return xs[k % xs.length]!; };
  const n = d.seats.length;
  const seats = d.seats.map((s, i) => {
    const place = s.self ? d.placement : s.placement ?? i + 1;
    const power = Math.max(1, n + 1 - place);
    const keepSelf = s.self && (s.board?.minions.length ?? 0) > 0;
    const board = keepSelf ? s.board! : {
      round: d.endRound, tier: Math.min(6, 2 + Math.ceil(power / 2)),
      minions: Array.from({ length: 7 }, () => { const c = pick(minions); return { cardId: c.id, attack: c.attack + power * 4 + pick([0, 3, 7]), health: c.health + power * 5 + pick([0, 4, 9]), keywords: [...c.keywords], golden: pick([false, false, false, true]) }; }),
      runes: Array.from({ length: 2 + (power % 4) }, () => pick(runes)),
    };
    // A late game: out a round apart from the bottom up, the winner standing at the end (round 14).
    const out = place === 1 ? undefined : END_ROUND - (place - 2);
    return { ...s, board: { ...board, round: out ?? END_ROUND }, ancient: s.ancient ?? { id: pick(ANCIENT_IDS), heroId: s.heroId }, ...(out ? { eliminatedRound: out } : { eliminatedRound: undefined }) };
  });
  return { ...d, endRound: d.placement === 1 ? END_ROUND : END_ROUND - (d.placement - 2), seats };
}

/** The made-up Account XP of the ending (the post-game panel reads the progression store's current slot), and for a rated
 *  ending the Aether a real ranked game pays for that place (the live table's default), on a made-up balance. */
const SIM_AETHER_BEFORE = 12000;
function simXp(place: number, localKey: string, rated: boolean) {
  const paid = rated ? aetherForSettlement({ mode: 'ranked', placement: place }) : null;
  const base = 100;
  const topFour = place <= 4 ? 50 : 0;
  const firstPlace = place === 1 ? 50 : 0;
  const total = base + topFour + firstPlace;
  const before = 1180;
  const result: ProgressionResult = {
    runId: `sim-${Date.now()}`, mode: 'practice', rulesVersion: 1, placement: place, comeback: false,
    xp: { base, topFour, firstPlace, comeback: 0, total },
    before: { lifetimeXp: before, level: 0 }, after: { lifetimeXp: before + total, level: 0 },
    unlockedTitles: [], cratesAwarded: 0, crateIds: [], achievements: [], achievementXp: 0, aether: paid, aetherBalance: paid ? SIM_AETHER_BEFORE + paid.total : null,
    revisionAfter: 0, settledAt: null, accountXp: before + total, accountLevel: 0, revision: 0, equippedTitleId: null, titles: [],
  } as unknown as ProgressionResult; // no achievements, crates or titles: nothing to toast, open or grant
  return { localKey, mode: 'practice' as const, runId: result.runId, state: 'confirmed' as const, result, deduped: false, error: null };
}

/** Leave the simulated ending: its rank and XP go with it. */
export function clearSimEnding(): void {
  const s = useSimEnding.getState();
  if (!s.active) return;
  useSimEnding.setState({ active: false, rank: null });
  useProgression.setState({ current: null, ...(s.capability ? { capability: s.capability as never } : {}), ...(s.crates ? { cratesCapability: s.crates as never } : {}), ...(s.aether ? { aetherCapability: s.aether as never } : {}) });
}
