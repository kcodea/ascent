/**
 * RANK AT GAME START (owner 2026-10-06, R-TELEMETRY-RANK-01): the player's medal, division and rating when a RATED
 * lobby started, pinned on the run and stamped into its `run_telemetry.derived` at upload.
 *
 * Why: the owner's target is that newcomers (Bronze) place top 4 about 40% of the time, and nothing readable for
 * analysis recorded the rank a game was played at (`run_history.entry.rank` holds it, but that table is
 * authenticated-read only). With this, `npm run newcomer:rate` reads the real Bronze top-4 rate straight off the
 * public telemetry.
 *
 * Pinned by the UI where a rated lobby is minted (`goldClock.ts pinMedalAtStart`, beside `RunState.medalAtStart`),
 * so it survives Save & Quit and cloud resume (it is plain JSON on the run) and never moves with a rank change
 * mid-game. Absent on Practice, the tutorial, a Gauntlet stage, a sandbox and an unrated all-generated table.
 * Presentation / telemetry only: nothing in the sim or matchmaking reads it.
 */
import type { RunState } from './state';
import { RANK_MEDALS, RANK_RULES_V1, convertV1Position, isRankPosition, medalOf, rankLabel, rankScalar, type RankMedal, type RankedProfile } from './rank';
import { lobbyIsUnrated } from './lobby/runLobby';

/** The rank a rated game started at. Only `medal` is guaranteed: a run resumed from a save that predates this
 *  field but carries `medalAtStart` stamps the medal alone (see `rankAtStartForTelemetry`).
 *
 *  `v` NAMES THE LADDER (R-GAME-RANK-02): `2` = the MMR ladder (24 divisions of 250, stamped from 2026-11-28);
 *  `1` or absent = the old 18-division ladder (3 divisions a medal, 100 points each). `parseRankAtStart` converts an
 *  old stamp onto the MMR ladder, so every reader sees one ladder. */
export interface RankAtStart {
  v: 1 | 2;
  /** The medal the game was played in, as stamped (never converted). */
  medal: RankMedal;
  /** 0 (Bronze I) … 23 (Ascendant IV) on `v: 2`; 0 … 17 (Ascendant III) on an old `v: 1` stamp. */
  divisionIndex?: number;
  /** "Bronze II" (`rankLabel`). */
  division?: string;
  /** MMR inside the division (0 … 249, uncapped only at the top); 0 … 100 on an old `v: 1` stamp. */
  points?: number;
  /** The MMR `250 × divisionIndex + points` (`rankScalar`, the same number `profile.rating` holds); 100 × on `v: 1`. */
  rating?: number;
  /** The ladder season the position belongs to. */
  seasonId?: number;
}

/** The snapshot of a ranked profile, as pinned on a run (always on the MMR ladder: `v: 2`). */
export function rankAtStartOf(rank: Pick<RankedProfile, 'position'> & Partial<Pick<RankedProfile, 'seasonId'>>): RankAtStart {
  const { position } = rank;
  return {
    v: 2,
    medal: medalOf(position.divisionIndex),
    divisionIndex: position.divisionIndex,
    division: rankLabel(position),
    points: position.points,
    rating: rankScalar(position),
    ...(typeof rank.seasonId === 'number' ? { seasonId: rank.seasonId } : {}),
  };
}

const isMedal = (v: unknown): v is RankMedal => typeof v === 'string' && (RANK_MEDALS as readonly string[]).includes(v);
const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);

/** Read a stored `rankAtStart` back (a telemetry row's `derived->rankAtStart`). Null for an old row without it or a
 *  malformed value: the reader then treats the rank as UNKNOWN, never as any particular medal.
 *
 *  An OLD-LADDER stamp (`v` other than 2, uploads before 2026-11-28) is converted onto the MMR ladder with
 *  `convertV1Position`, the same formula the migration applies to the game's Career row, so a game reads the same
 *  division in Recent Games and in the Career (R-GAME-RANK-02). An old stamp whose division does not fit the old ladder
 *  keeps its medal alone (unknown division, never guessed). The stamped `medal` is never converted. */
export function parseRankAtStart(v: unknown): RankAtStart | null {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return null;
  const o = v as Record<string, unknown>;
  if (!isMedal(o.medal)) return null;
  const seasonId = num(o.seasonId);
  if (o.v !== 2) {
    const oldIndex = num(o.divisionIndex);
    const old = { divisionIndex: oldIndex, points: num(o.points) ?? 0 };
    const position = oldIndex !== undefined && isRankPosition(old, RANK_RULES_V1) ? convertV1Position(old) : null;
    return {
      v: 2,
      medal: o.medal,
      ...(position ? { divisionIndex: position.divisionIndex, division: rankLabel(position), points: position.points, rating: rankScalar(position) } : {}),
      ...(seasonId !== undefined ? { seasonId } : {}),
    };
  }
  const divisionIndex = num(o.divisionIndex);
  const points = num(o.points);
  const rating = num(o.rating);
  return {
    v: 2,
    medal: o.medal,
    ...(divisionIndex !== undefined ? { divisionIndex } : {}),
    ...(typeof o.division === 'string' ? { division: o.division } : {}),
    ...(points !== undefined ? { points } : {}),
    ...(rating !== undefined ? { rating } : {}),
    ...(seasonId !== undefined ? { seasonId } : {}),
  };
}

/** The rank to stamp on a finished run's telemetry: the pinned snapshot, or (a run resumed from a save written
 *  before the snapshot existed) the pinned medal alone. Undefined for anything that is not a RATED lobby, so the
 *  stamp can never appear on a Practice, tutorial, Gauntlet, sandbox or unrated row even if a pin leaked. */
export function rankAtStartForTelemetry(run: Pick<RunState, 'mode' | 'sandbox' | 'lobby' | 'medalAtStart' | 'rankAtStart'>): RankAtStart | undefined {
  if (run.mode !== 'lobby' || run.sandbox || !run.lobby || lobbyIsUnrated(run.lobby)) return undefined;
  if (run.rankAtStart) return run.rankAtStart;
  return run.medalAtStart ? { v: 1, medal: run.medalAtStart } : undefined;
}
