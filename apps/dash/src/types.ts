// The JSON the two analytics RPCs return (supabase/migrations/2026-11-27-analytics-dashboard.sql). The Pages Function
// passes it through unchanged, so this file is the page's contract with that SQL. Numbers that Postgres returns as
// `numeric` arrive as JSON numbers; averages and rates are null when nothing had a placement.

export type GameMode =
  | 'ranked'
  | 'unrated_lobby'
  | 'practice'
  | 'versus_duel'
  | 'versus_group'
  | 'versus_duos'
  | 'ranked_duos'
  | 'tutorial'
  | 'other';

export type Bucket = 'hour' | 'day' | 'week' | 'month';

/** One bucket of the series. `t` is its start in the viewer's time zone, `yyyy-mm-ddTHH:MM`. */
export interface SeriesPoint {
  t: string;
  games: number;
  accounts: number;
  newEmail: number;
  newGuest: number;
  firstGame: number;
  byMode: Partial<Record<GameMode, number>>;
}

export interface Overview {
  tz: string;
  today: string;
  from: string; // the range actually used (all time starts at the first finished game)
  to: string;
  bucket: Bucket; // hour for one day, day up to 92 days, week up to two years, then month
  series: SeriesPoint[];
  totals: { games: number; accounts: number; newEmail: number; newGuest: number; firstGame: number };
  previous: { games: number; accounts: number } | null; // the same length just before; null for all time
}

export interface PatchRow { patch: string; games: number; firstSeen: string; lastSeen: string }
export interface ModeRow { mode: GameMode; games: number; accounts: number; seats: number; avgPlacement: number | null }
export interface HeroRow {
  mode: GameMode;
  band: string; // 'all', or a medal name for ranked
  heroId: string;
  games: number;
  pickRate: number | null;
  avgPlacement: number | null;
  topHalfRate: number | null;
  firstRate: number | null;
}
export interface HeroOfferRow { heroId: string; offered: number; picked: number; offerPickRate: number | null }
export interface MedalRow { medal: string; games: number; avgPlacement: number | null }
export interface TribeRow {
  mode: GameMode;
  tribe: string;
  games: number;
  rate: number | null;
  avgPlacement: number | null;
  top4Rate: number | null;
  firstRate: number | null;
}

/** public/game-data.json, written at build time by scripts/sync-game.mts from the game's own data and art. */
export interface GameData {
  /** What is live: a set's id, or a season's places joined ("set7,set8,set9"). */
  setId: string;
  /** The live set or season by name. */
  setName?: string;
  activeTribes: string[];
  activeHeroes: string[];
  heroes: Record<string, { name: string; art: string | null; archived: boolean }>;
  tribes: Record<string, { name: string; color: string | null; icon: string }>;
  medals: Record<string, string>;
  modes: Record<string, string>;
  chrome: Record<string, string>;
  medallions?: Record<string, string>;
  divisions?: string[]; // index -> "Gold 2" (divisionName in @game/progression)
  /** Round three: the fun stats' tokens and the nav's icons (the game's gold menu icons, medallions, spell art). */
  fun?: Record<string, string>;
}

/** public/game-names.json: the long name lists only the round-two sections print (fetched on first use). */
export interface GameNames {
  runes: Record<string, { name: string; art: string | null }>;
  ancients: Record<string, { name: string; art: string | null }>;
  achievements: Record<string, string>;
  cosmetics: Record<string, { name: string; category: string }>;
  titles: Record<string, string>;
  cards?: Record<string, { name: string; tier: number; tribe: string; tribe2?: string; spell: boolean; art: string | null }>;
  setCards?: Record<string, string[]>;
  sets?: Record<string, { name: string; enabled: boolean }>;
  /** Round three: every minion (tokens too) with its art at share-card size (256 px). */
  minions?: Record<string, { name: string; art: string | null }>;
  /** The Balance tab's rosters (owner 2026-11-30): each set's playable heroes and tribes, and every lobby hero for
   *  "All sets", so a hero with no game in the range still gets a (dimmed) row. */
  setHeroes?: Record<string, string[]>;
  setTribes?: Record<string, string[]>;
  allHeroes?: string[];
}

// ── Round two (supabase/migrations/2026-11-29-analytics-v2.sql) ─────────────────────────────────────────────
export interface Ratio { eligible: number; returned: number }
export interface PlayersData {
  tz: string; from: string; to: string;
  retention: { cohort: number; d1: Ratio; d7: Ratio; d30: Ratio };
  cohorts: Array<{ week: string; players: number; d1: number; d1Eligible: number; d7: number; d7Eligible: number; d30: number; d30Eligible: number }>;
  active: { dau: number; wau: number; mau: number; dauAvg30: number | null; stickiness: number | null };
  gamesPerPlayer: { players: number; mean: number | null; median: number | null; buckets: Array<{ label: string; players: number }> };
  playTime: { hours: number; timedGames: number; games: number; avgMinutes: number | null };
  heatmap: Array<{ dow: number; hour: number; games: number }>; // dow 1 = Monday .. 7 = Sunday
}

export type SocialKind = 'versus_duel' | 'versus_group' | 'versus_duos' | 'ranked_duos' | 'duos_team' | 'friend_request' | 'friend_accept' | 'invite_versus' | 'invite_duos' | 'dm';
export interface SocialData {
  tz: string; from: string; to: string; bucket: Bucket;
  now: { online: number; inGame: number; byMode: Record<string, number>; watching: number; at: string };
  series: Array<{ t: string; counts: Partial<Record<SocialKind, number>> }>;
  totals: Partial<Record<SocialKind, number>>;
  invites: { sent: number; accepted: number };
  friendships: { accepted: number; pending: number };
  dmOldest: string | null;
}

export interface ProgressionData {
  tz: string; from: string; to: string; bucket: Bucket; season: number | null;
  divisions: Array<{ division: number; medal: string; players: number }>;
  movement: {
    games: number; players: number; netPoints: number; avgDelta: number | null; promotions: number; demotions: number;
    byMedal: Array<{ medal: string; games: number; avgDelta: number }>;
    series: Array<{ t: string; games: number; net: number; promotions: number; demotions: number }>;
  };
  levels: { players: number; max: number | null; median: number | null; buckets: Array<{ label: string; players: number }> };
  achievements: { inRange: number; players: number; series: Array<{ t: string; n: number }>; most: Array<{ id: string; players: number }>; least: Array<{ id: string; players: number }> };
  equipped: Array<{ id: string; category: string | null; players: number }>;
  titles: Array<{ id: string; players: number }>;
}

export interface TrendItem { id: string; games: number; avgPlacement: number; top4Rate: number; series: Array<{ t: string; games: number; avgPlacement: number; top4Rate: number }> }
export interface HealthData {
  tz: string; from: string; to: string; bucket: Bucket;
  crashes: { total: number; series: Array<{ t: string; crashes: number; bugs: number }>; byBuild: Array<{ build: string; n: number }>; byStep: Array<{ step: string; n: number }> };
  bugs: { total: number; byStatus: Record<string, number>; bySeverity: Record<string, number> };
  ops: {
    status: { last_cron_at?: string | null; cron_overdue?: boolean; cron_failing?: boolean; failing_checks?: string[] | string | null; last_cli_at?: string | null } | null;
    latest: Array<{ check: string; status: string; source: string; ts: string; detail: string }>;
    retentionRules: Array<{ rule: string; enabled: boolean; keepDays: number; lastCheckedAt: string | null; lastDryRun: boolean | null; lastCandidates: number | null; lastDeleted: number | null; lastError: string | null; totalDeleted: number }> | null;
    retentionRuns: Array<{ at: string; kind: string; deleted: number | null; failed: number | null }> | null;
  };
  database: { bytes: number; limitBytes: number; tables: Array<{ table: string; bytes: number }> };
}

/** One card or rune, compact (see analytics.balance): [id, seen, taken, takenPlayers, takenAvg, takenVar, takenTop4,
 *  passed, passedPlayers, passedAvg, passedVar, finalN, finalAvg, finalGolden, series [[bucket, n, avg]] | null]. */
export type BalanceRow = [string, number, number, number, number | null, number | null, number | null, number, number, number | null, number | null, number, number | null, number, Array<[string, number, number]> | null];

/** analytics_balance: the dev balance view, its own call so Health never pays for these scans. */
export interface BalanceData {
  tz: string; from: string; to: string; trendBucket: 'week' | 'month'; mode: 'ranked' | 'unrated' | 'all'; set: string | null;
  games: number; // Career rows (heroes, tribes, Ancients, final boards)
  rolledThrough?: string | null; // cards + runes: the last UTC day rolled up (null = none yet; today is always live)
  rolledFrom?: string | null; // the first UTC day rolled up
  runs: number; // telemetry runs (cards, runes)
  field: { n: number; avg: number | null; var: number | null; top4: number | null };
  trends: Partial<Record<'hero' | 'tribe' | 'ancient', TrendItem[]>>;
  items: Partial<Record<'card' | 'rune', BalanceRow[]>>;
}

/** analytics_ancients: the Balance tab's Ancient selections PER HERO (owner 2026-12-01). Lobby runs that reached the
 *  awakening, from run telemetry. A pair row: [hero, ancient, offered, takenWhenOffered, pickedRuns, pickedPlayers,
 *  pickedAvg, pickedTop4]. "Offered" is recorded since 2026-11-19 (`derived.ancientOffer`); picks are read further back. */
export type AncientPairRow = [string, string, number, number, number, number, number | null, number | null];
export interface AncientsData {
  tz: string; from: string; to: string; mode: 'ranked' | 'unrated' | 'all'; set: string | null;
  runs: number; withOffer: number; withPick: number;
  heroes: Array<{ id: string; runs: number; offers: number; players: number; picked: number; avg: number | null; top4: number | null }>;
  pairs: AncientPairRow[];
}

/** analytics_tiers: the Balance tab's SHOP TIER BY ROUND (owner 2026-12-10). Lobby runs from run telemetry, on the
 *  Balance field's filters. A round row: [round, runs, avgTier, winRuns, winAvg, top4Runs, top4Avg, bottom4Runs,
 *  bottom4Avg]. A run counts only in the rounds it played. */
export type TierRoundRow = [number, number, number | null, number, number | null, number, number | null, number, number | null];
export interface TierCurveData {
  tz: string; from: string; to: string; mode: 'ranked' | 'unrated' | 'all'; set: string | null;
  runs: number; wins: number; top4: number; bottom4: number;
  rounds: TierRoundRow[];
}

export interface Breakdown {
  from: string;
  to: string;
  tz: string;
  patch: string | null;
  patches: PatchRow[];
  modes: ModeRow[];
  heroes: HeroRow[];
  heroOffers: HeroOfferRow[];
  medals: MedalRow[];
  tribesInRun: TribeRow[];
  tribesFinal: TribeRow[];
}

// ── Round three (supabase/migrations/2026-12-01-analytics-players-fun.sql) ──────────────────────────────────────
/** A player's public handle. `name` null = the account never picked one. */
export interface Who { id: string; name: string | null; tag: string | null }

/** player_presence.game: the client's FriendGameStatus (in a game) or FriendActivity (online, `act`). Unvalidated. */
export interface PresenceGame {
  v?: number; mode?: string; hero?: string | null; round?: number; phase?: string; step?: string;
  health?: number | null; armor?: number | null; tier?: number | null; place?: { rank: number; left: number } | null;
  vs?: string | null; foe?: string | null; mate?: string | null; final?: number | null;
  act?: string; who?: string | null; players?: number; max?: number;
}
export interface LivePlayer extends Who {
  status: 'online' | 'in_game';
  mode: string | null;
  game: PresenceGame | null;
  seen: string;
  watching: boolean;
  level: number | null;
  division: number | null;
}
export interface LiveData {
  tz: string; at: string;
  counts: { online: number; inGame: number; watching: number };
  players: LivePlayer[];
  watchers: Array<Who & { at: string }>;
}

/** Per mode: [games, timed games, active ms, best place, placement sum (8 seats), placed games (8 seats)]. */
export type ModeCell = [number, number, number, number | null, number, number];
export interface RosterRow extends Who {
  games: number; timed: number; ms: number; best: number | null; avgPlace: number | null;
  firstAt: string | null; lastGameAt: string | null; lastSeenAt: string | null; online: boolean;
  division: number | null; level: number | null;
  modes: Partial<Record<GameMode, ModeCell>>;
}
export interface RosterData {
  tz: string; from: string; to: string;
  totals: { players: number; games: number; timedGames: number; activeMs: number };
  players: RosterRow[];
}

export interface FunCell { agg: 'sum' | 'max'; total: number; best: number | null; since: string | null; bestAt?: string | null }
export interface MinionRecord { cardId: string; attack: number | null; health: number | null; golden: boolean; at: string; heroId: string | null; mode?: string; wave?: number | null }
export interface PlayerDetail extends Who {
  found: true;
  tz: string; from: string; to: string; bucket: Bucket;
  level: number | null; division: number | null; firstAt: string | null;
  presence: { status: string; mode: string | null; seen: string; game: PresenceGame | null } | null;
  totals: { games: number; timed: number; ms: number; best: number | null; avgPlace: number | null; firsts: number; top4: number; lastAt: string | null };
  series: Array<{ t: string; games: number; ms: number }>;
  modes: Array<{ mode: GameMode; games: number; timed: number; ms: number; best: number | null; avgPlace: number | null }>;
  heroes: Array<{ heroId: string; games: number; avgPlace: number | null; firsts: number }>;
  tribes: Array<{ tribe: string; games: number; avgPlace: number | null }>;
  fun: Record<string, FunCell>;
  records: {
    biggest: MinionRecord | null;
    peak: MinionRecord | null;
    longest: { ms: number; at: string; heroId: string | null; mode: string } | null;
    rounds: { wave: number; at: string; heroId: string | null; mode: string } | null;
    mvp: { name: string; damage: number; at: string; heroId: string | null } | null;
  };
  recent: Array<{ at: string; mode: GameMode; heroId: string | null; placement: number | null; seats: number; ms: number | null }>;
  /** Every 8-seat game in the range, oldest first (at most the 400 most recent). Absent from a server older than 2026-12-03. */
  games?: Array<{ at: string; mode: GameMode; placement: number }>;
  /** Settled solo Ranked games in the range and their summed MMR change. Absent from a server older than 2026-12-03. */
  mmr?: { games: number; net: number };
  /** Packs in the range: opened (ripped), received (made), bought with Aether and the Aether spent. Absent from a server older than 2026-12-07. */
  packs?: { opened: number; made: number; bought: number; spent: number };
}
export type PlayerData = PlayerDetail | { found: false };

export interface FunStat {
  agg: 'sum' | 'max'; total: number; players: number; since: string | null;
  top: Array<Who & { total: number; best: number }>;
  best: (Who & { value: number; at: string | null }) | null;
}
export interface FunData {
  tz: string; from: string; to: string;
  stats: Record<string, FunStat>;
  games: number; timedGames: number; activeMs: number; players: number;
  records: {
    biggest: Array<Who & MinionRecord>;
    peak: Array<Who & MinionRecord>;
    peakGames: number;
    longest: Array<Who & { ms: number; at: string; heroId: string | null; mode: string }>;
    rounds: Array<Who & { wave: number; at: string; heroId: string | null; mode: string }>;
    mvp: Array<Who & { card: string; damage: number; at: string; heroId: string | null }>;
    playtime: Array<Who & { ms: number; games: number }>;
  };
}

/** /api/cosmetics (public.analytics_cosmetics, 2026-12-06): pack opens in the range, every catalog item's owners and
 *  equips NOW. Test and guest accounts are left out, like every analytics read. */
export interface CosmeticItem { id: string; category: string; rarity: string; owners: number; equipped: number }
export interface CosmeticsData {
  bucket: Bucket;
  packs: {
    opened: number; openers: number; made: number; bought: number; spent: number; sealedNow: number;
    cards: number; duplicates: number;
    series: Array<{ t: string; opened: number; bought: number }>;
    byLook: Array<{ kind: string; id: string; opened: number; bought: number; spent: number }>;
    bySource: Array<{ source: string; made: number }>;
    byRarity: Array<{ rarity: string; cards: number; duplicates: number }>;
  };
  players: { owners: number; equippers: number };
  items: CosmeticItem[];
}
