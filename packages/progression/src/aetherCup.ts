/**
 * THE AETHER CUP: a weekly standings race over every Ranked and Unranked lobby game (owner decisions 2026-12-02,
 * R-CUP-01..05). Solo and Duos count; Versus, Gauntlet, Learn and Practice never do.
 *
 *  - POINTS: a lobby 1st is 3, 2nd to 4th is 1, 5th to 8th is 0 (a 1st is 3, not 3 + 1). A Duos game scores the
 *    placement the player receives from the lobby (the team's 1st to 4th) on its own short table.
 *  - THE WEEK: starts Tuesday 10:00 and runs until Monday 23:59, in the game's clock zone (`zone`, the same Eastern
 *    zone the pack shop refreshes on). Between Monday's close and Tuesday 10:00 there is no live Cup: a game settled
 *    then counts for no week.
 *  - QUALIFYING: one game. A player with 0 points is still in the standings and still wins the last band's prize.
 *  - TIES TIE UP: standard competition ranking (1, 2, 2, 4). No other tiebreak.
 *  - PRIZES: by percentile band of the standings (top 1%, 10%, 25%, 50%, 100%). A band's cutoff rank is
 *    ceil(players x percent / 100), at least 1, and at least one rank past the band above (no band is ever empty;
 *    R-CUP-BANDS-CASCADE-01). Paid in Aether through the ledger
 *    when the week closes, once.
 *
 * THE SERVER IS THE TRUTH. This file mirrors `aether_cup_config` and the week / band arithmetic in
 * supabase/migrations/2026-12-12-aether-cup.sql so the client can show the same numbers between reads (the countdown,
 * the band a rank lands in). `aetherCup.db.test.ts` runs that SQL in PGlite and checks it against these functions.
 * Pure and dependency-free.
 */

export interface AetherCupBand {
  /** Stable id ('top1', 'top10', ...): the payout row and the UI key on it. */
  id: string;
  /** The band holds ranks up to ceil(players x topPercent / 100). The last band is 100 (everyone who played). */
  topPercent: number;
  /** The prize, in Aether. Set by the owner 2026-12-03: 15000 / 7500 / 4000 / 2500 / 500 (was 2000 / 1750 / 1250 / 750 / 500). */
  aether: number;
}

export interface AetherCupConfig {
  version: number;
  /** The IANA zone the week is read in. */
  zone: string;
  /** ISO weekday the week starts on (1 = Monday ... 7 = Sunday). Tuesday = 2. */
  startDow: number;
  /** The local hour it starts at (0..23). It ends at the midnight that begins the next start day. */
  startHour: number;
  /** THE LAUNCH (ISO instant). Before it there is no live Cup; the first week starts AT it and closes with its regular
   *  week (a short first week). Absent = every week is a full week. */
  opensAt?: string;
  /** Points by solo placement, index 0 = 1st. Length 8. */
  points: readonly number[];
  /** Points by Duos placement (the team's 1st to 4th), index 0 = 1st. Length 4. */
  duosPoints: readonly number[];
  /** Prize bands, narrowest first. */
  bands: readonly AetherCupBand[];
}

export const DEFAULT_AETHER_CUP: AetherCupConfig = Object.freeze({
  version: 1,
  zone: 'America/New_York',
  startDow: 2,
  startHour: 10,
  opensAt: '2026-12-03T10:00:00-05:00',
  points: Object.freeze([3, 1, 1, 1, 0, 0, 0, 0]),
  duosPoints: Object.freeze([3, 1, 1, 1]),
  bands: Object.freeze([
    Object.freeze({ id: 'top1', topPercent: 1, aether: 15000 }),
    Object.freeze({ id: 'top10', topPercent: 10, aether: 7500 }),
    Object.freeze({ id: 'top25', topPercent: 25, aether: 4000 }),
    Object.freeze({ id: 'top50', topPercent: 50, aether: 2500 }),
    Object.freeze({ id: 'all', topPercent: 100, aether: 500 }),
  ]),
});

export type CupQueue = 'ranked' | 'unranked';
export type CupFormat = 'solo' | 'duos';

/** The Cup points one placement earns. An invalid placement earns 0. */
export function cupPointsFor(format: CupFormat, placement: number, cfg: AetherCupConfig = DEFAULT_AETHER_CUP): number {
  const table = format === 'duos' ? cfg.duosPoints : cfg.points;
  if (!Number.isInteger(placement) || placement < 1 || placement > table.length) return 0;
  return table[placement - 1] ?? 0;
}

// ── The week ────────────────────────────────────────────────────────────────────────────────────────────────

const zoneFormats = new Map<string, Intl.DateTimeFormat>();
function zoneParts(ms: number, zone: string): { y: number; mo: number; d: number; h: number; mi: number; s: number } {
  let f = zoneFormats.get(zone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
    zoneFormats.set(zone, f);
  }
  const p: Record<string, number> = {};
  for (const part of f.formatToParts(new Date(ms))) if (part.type !== 'literal') p[part.type] = Number(part.value);
  return { y: p.year!, mo: p.month!, d: p.day!, h: p.hour! % 24, mi: p.minute!, s: p.second! };
}
/** The wall clock in `zone` at instant `ms`, written as if that zone were UTC. */
function wallOf(ms: number, zone: string): number {
  const z = zoneParts(ms, zone);
  return Date.UTC(z.y, z.mo - 1, z.d, z.h, z.mi, z.s) + (ms - Math.floor(ms / 1000) * 1000);
}
/** The instant a wall-clock time in `zone` happens (the offset re-read at the target, so a DST change in between holds). */
function instantOf(wall: number, zone: string): number {
  const guess = wall - (wallOf(wall, zone) - wall);
  return wall - (wallOf(guess, zone) - guess);
}
const DAY = 86_400_000;
const isoDow = (wall: number): number => { const d = new Date(wall).getUTCDay(); return d === 0 ? 7 : d; };
const dateId = (wall: number): string => new Date(wall).toISOString().slice(0, 10);

export interface CupWeek {
  /** The local date the week started on ("2026-12-01"): the week's id, here and in SQL. */
  weekId: string;
  startsAt: number;
  /** The close: the midnight that begins the next start day (Monday 23:59 is the last minute in). */
  endsAt: number;
  /** When the next week opens. */
  nextStartsAt: number;
  /** Inside the window. False in the gap between the close and the next start. */
  live: boolean;
}

/** The Cup week at instant `ms`: the one running, or (in the gap after a close) the one that just closed. */
export function cupWeekAt(ms: number, cfg: AetherCupConfig = DEFAULT_AETHER_CUP): CupWeek {
  const opens = cfg.opensAt ? wallOf(Date.parse(cfg.opensAt), cfg.zone) : null;
  const at = wallOf(ms, cfg.zone);
  const w = opens !== null ? Math.max(at, opens) : at;
  const day0 = Math.floor(w / DAY) * DAY;
  let start = day0 - ((isoDow(w) - cfg.startDow + 7) % 7) * DAY + cfg.startHour * 3_600_000;
  if (start > w) start -= 7 * DAY;
  const startDay = Math.floor(start / DAY) * DAY;
  const end = startDay + 7 * DAY;
  if (opens !== null && start < opens) start = opens;
  if (opens !== null && at < opens) {
    return { weekId: dateId(start), startsAt: instantOf(start, cfg.zone), endsAt: instantOf(end, cfg.zone), nextStartsAt: instantOf(opens, cfg.zone), live: false };
  }
  return {
    weekId: dateId(start),
    startsAt: instantOf(start, cfg.zone),
    endsAt: instantOf(end, cfg.zone),
    nextStartsAt: instantOf(end + cfg.startHour * 3_600_000, cfg.zone),
    live: w < end,
  };
}

// ── Ranking and bands ───────────────────────────────────────────────────────────────────────────────────────

/** Standard competition ranks for a list of point totals, in input order (ties tie up: 5, 3, 3, 1 -> 1, 2, 2, 4). */
export function competitionRanks(points: readonly number[]): number[] {
  const sorted = [...points].sort((a, b) => b - a);
  const first = new Map<number, number>();
  sorted.forEach((p, i) => { if (!first.has(p)) first.set(p, i + 1); });
  return points.map((p) => first.get(p)!);
}

/** The last rank inside a band for a field of `players`, on its own: ceil(players x percent / 100), at least 1. The
 *  payout reads `bandCutoffs`, which also makes each band reach past the one above it. */
export function bandCutoff(band: Pick<AetherCupBand, 'topPercent'>, players: number): number {
  return Math.max(1, Math.ceil((players * band.topPercent) / 100));
}

/** NO EMPTY PRIZE BAND (owner ruling 2026-12-05, R-CUP-BANDS-CASCADE-01): every band's cutoff, narrowest first, each at
 *  least one rank past the band above it, so a small field never skips a band (7 players: Top 1% and Top 10% both cut at
 *  rank 1, which left Top 10% empty). Big fields are unchanged. Mirrors `aether_cup_band_cutoffs` in
 *  supabase/migrations/2026-12-24-aether-cup-bands-never-empty.sql. */
export function bandCutoffs(players: number, cfg: Pick<AetherCupConfig, 'bands'> = DEFAULT_AETHER_CUP): number[] {
  const out: number[] = [];
  let prev = 0;
  for (const b of cfg.bands) {
    const c = Math.max(prev + 1, Math.ceil((Math.max(0, players) * b.topPercent) / 100));
    out.push(c);
    prev = c;
  }
  return out;
}

/** The band a rank lands in, narrowest first; null when no band reaches it (a config with no 100% band). */
export function bandOfRank(rank: number, players: number, cfg: AetherCupConfig = DEFAULT_AETHER_CUP): AetherCupBand | null {
  if (!(rank >= 1) || !(players >= 1)) return null;
  const cut = bandCutoffs(players, cfg);
  for (let i = 0; i < cfg.bands.length; i++) if (rank <= cut[i]!) return cfg.bands[i]!;
  return null;
}

/** "Top 1%" ... "Top 50%"; the 100% band reads "Every player". */
export function bandLabel(band: Pick<AetherCupBand, 'topPercent'>): string {
  return band.topPercent >= 100 ? 'Every player' : `Top ${band.topPercent}%`;
}

// ── The wire shape (the `aether_cup_standings` RPC) ────────────────────────────────────────────────────────

export interface CupStandingRow {
  rank: number;
  userId: string;
  author: string;
  discriminator: string | null;
  avatar: string | null;
  favoriteHero: string | null;
  titleId: string | null;
  points: number;
  games: number;
  bandId: string | null;
}
export interface CupMe { rank: number; points: number; games: number; bandId: string | null }
export interface CupLastWeek { weekId: string; rank: number; points: number; players: number; bandId: string | null; aether: number }
export interface CupBandView extends AetherCupBand { cutoff: number }
export interface CupStandings {
  week: CupWeek;
  /** Set when the week has been paid out. */
  settled: boolean;
  players: number;
  bands: CupBandView[];
  rows: CupStandingRow[];
  me: CupMe | null;
  lastWeek: CupLastWeek | null;
}

const str = (v: unknown): string | null => (typeof v === 'string' && v.length > 0 ? v : null);
const int = (v: unknown): number | null => (typeof v === 'number' && Number.isInteger(v) ? v : typeof v === 'string' && /^-?\d+$/.test(v) ? Number(v) : null);
const time = (v: unknown): number | null => { if (typeof v !== 'string') return null; const t = Date.parse(v); return Number.isFinite(t) ? t : null; };

/** Parse the standings RPC's answer. Null for anything malformed (the panel then shows its offline state, never junk). */
export function parseCupStandings(v: unknown): CupStandings | null {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  const o = v as Record<string, unknown>;
  const wk = o.week as Record<string, unknown> | undefined;
  if (!wk || typeof wk !== 'object') return null;
  const weekId = str(wk.weekId), startsAt = time(wk.startsAt), endsAt = time(wk.endsAt), nextStartsAt = time(wk.nextStartsAt);
  const players = int(o.players);
  if (!weekId || startsAt === null || endsAt === null || nextStartsAt === null || players === null || typeof wk.live !== 'boolean') return null;
  const bands: CupBandView[] = [];
  for (const b of Array.isArray(o.bands) ? o.bands : []) {
    const r = b as Record<string, unknown>;
    const id = str(r.id), topPercent = typeof r.topPercent === 'number' ? r.topPercent : null, aether = int(r.aether), cutoff = int(r.cutoff);
    if (!id || topPercent === null || aether === null || cutoff === null) return null;
    bands.push({ id, topPercent, aether, cutoff });
  }
  const rows: CupStandingRow[] = [];
  for (const x of Array.isArray(o.rows) ? o.rows : []) {
    const r = x as Record<string, unknown>;
    const rank = int(r.rank), points = int(r.points), games = int(r.games), userId = str(r.userId);
    if (rank === null || points === null || games === null || !userId) continue;
    rows.push({ rank, userId, author: str(r.author) ?? 'Player', discriminator: str(r.discriminator), avatar: str(r.avatar), favoriteHero: str(r.favoriteHero), titleId: str(r.titleId), points, games, bandId: str(r.bandId) });
  }
  const m = o.me as Record<string, unknown> | null | undefined;
  const meRank = m ? int(m.rank) : null;
  const me: CupMe | null = m && meRank !== null ? { rank: meRank, points: int(m.points) ?? 0, games: int(m.games) ?? 0, bandId: str(m.bandId) } : null;
  const l = o.lastWeek as Record<string, unknown> | null | undefined;
  const lw = l ? str(l.weekId) : null;
  const lastWeek: CupLastWeek | null = l && lw && int(l.rank) !== null
    ? { weekId: lw, rank: int(l.rank)!, points: int(l.points) ?? 0, players: int(l.players) ?? 0, bandId: str(l.bandId), aether: int(l.aether) ?? 0 }
    : null;
  return {
    week: { weekId, startsAt, endsAt, nextStartsAt, live: wk.live },
    settled: o.settled === true, players, bands, rows, me, lastWeek,
  };
}
