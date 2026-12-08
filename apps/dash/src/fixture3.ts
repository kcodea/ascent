// MADE-UP data for round three (live players, the players table, one player, the fun stats), for local work only: the
// dev / preview server answers /api/live, /api/roster, /api/player and /api/fun with these (vite.config.ts). Every name
// and number is invented (no real player appears); the shapes are the real contract (src/types.ts,
// supabase/migrations/2026-12-01-analytics-players-fun.sql). Hero, tribe and minion ids come from the synced game data.
import { fixtureOverview } from './fixture';
import { FUN_STATS } from './fun';
import type { FunData, FunStat, GameMode, LiveData, LivePlayer, ModeCell, PlayerData, RosterData, RosterRow } from './types';

function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const hash = (s: string): number => [...s].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);

export interface Fixture3Ids { heroes: string[]; tribes: string[]; minions: string[] }
const FALLBACK: Fixture3Ids = {
  heroes: ['warden', 'indy', 'myra', 'soren', 'nadja', 'keshi'], tribes: ['kobold', 'dragon', 'beast', 'demon', 'dwarf'], minions: ['m1', 'm2', 'm3'],
};
type Range = { from?: string | null; to?: string | null };

// Invented handles (never a real player's).
const NAMES = ['Brightforge', 'Mossbeard', 'Quillfire', 'Tavernmouse', 'Gemcutter', 'Ashwhisker', 'Copperkettle', 'Duskpaw', 'Emberlily', 'Frostnib',
  'Gravelgrin', 'Hollowhorn', 'Inkwick', 'Jadestep', 'Kettledrum', 'Lanternjaw', 'Marrowbell', 'Nettlecap', 'Oakmantle', 'Pebblewise',
  'Quartzpip', 'Rustbucket', 'Saltglass', 'Thimblewit', 'Umberfang', 'Velvetclaw', 'Wickerbloom', 'Yarrowhand', 'Zestwyrm', 'Barleycorn',
  'Cinderspoon', 'Driftmoss', 'Flintlock', 'Glimmerjaw', 'Hearthbrook', 'Ironpetal', 'Juniperflask', 'Knotwood', 'Lumenfox', 'Mudlark'];
const idOf = (i: number): string => {
  const h = hash(`player${i}`).toString(16).padStart(8, '0');
  return `${h}-${h.slice(0, 4)}-4${h.slice(1, 4)}-8${h.slice(2, 5)}-${h}${h.slice(0, 4)}`;
};
const tagOf = (i: number): string => String(1000 + (hash(`tag${i}`) % 9000));
const pick = <T>(xs: T[], r: () => number): T => xs[Math.floor(r() * xs.length)]!;
const ids = (x?: Partial<Fixture3Ids>): Fixture3Ids => ({
  heroes: x?.heroes?.length ? x.heroes : FALLBACK.heroes, tribes: x?.tribes?.length ? x.tribes : FALLBACK.tribes,
  minions: x?.minions?.length ? x.minions : FALLBACK.minions,
});
const PRESENCE_MODES = ['ranked', 'ranked', 'ranked', 'practice', 'versus_duos', 'ranked_duos', 'versus_1v1'];
const ACTS = ['menu', 'career', 'leaderboard', 'collection', 'hero_select', 'versus_room', 'recent', 'live'];

export function fixtureLive(now = new Date(), x?: Partial<Fixture3Ids>): LiveData {
  const I = ids(x);
  const r = rng(Math.floor(now.getTime() / 60_000)); // changes each minute, like the real thing
  const players: LivePlayer[] = [];
  const n = 13 + Math.floor(r() * 4);
  for (let k = 0; k < n; k++) {
    const i = (k * 7 + Math.floor(now.getTime() / 3_600_000)) % NAMES.length;
    const inGame = k < 9;
    const mode = pick(PRESENCE_MODES, r);
    const round = 1 + Math.floor(r() * 13);
    const left = Math.max(2, 8 - Math.floor(round / 2));
    players.push({
      id: idOf(i), name: NAMES[i]!, tag: tagOf(i), status: inGame ? 'in_game' : 'online', mode: inGame ? mode : null,
      game: inGame
        ? { v: 1, mode, hero: pick(I.heroes, r), round, phase: r() < 0.65 ? 'shop' : 'combat', step: r() < 0.1 ? 'ending' : undefined,
            health: 10 + Math.floor(r() * 30), armor: r() < 0.5 ? Math.floor(r() * 8) : 0, tier: Math.min(6, 1 + Math.floor(round / 2.5)),
            place: mode.includes('versus') ? null : { rank: 1 + Math.floor(r() * left), left }, foe: r() < 0.5 ? NAMES[(i + 3) % NAMES.length]! : null }
        : { v: 1, act: pick(ACTS, r) },
      seen: new Date(now.getTime() - Math.floor(r() * 240_000)).toISOString(), watching: !inGame && r() < 0.25,
      level: 1 + Math.floor(r() * 40), division: r() < 0.8 ? Math.floor(r() * 18) : null,
    });
  }
  players.sort((a, b) => Number(b.status === 'in_game') - Number(a.status === 'in_game') || (a.name ?? '').localeCompare(b.name ?? ''));
  const watchers = players.filter((p) => p.watching).map((p) => ({ id: p.id, name: p.name, tag: p.tag, at: p.seen }));
  return { tz: 'UTC', at: now.toISOString(), counts: { online: players.length, inGame: players.filter((p) => p.status === 'in_game').length, watching: watchers.length }, players, watchers };
}

const MODE_W: Array<[GameMode, number]> = [['ranked', 0.55], ['practice', 0.2], ['unrated_lobby', 0.04], ['versus_duel', 0.07], ['versus_duos', 0.05], ['ranked_duos', 0.06], ['tutorial', 0.03]];
const CLOCKED = new Set<GameMode>(['ranked', 'unrated_lobby', 'practice']);

export function fixtureRoster(p: Range = {}, now = new Date()): RosterData {
  const o = fixtureOverview(p, now);
  const days = Math.max(1, o.series.length * (o.bucket === 'hour' ? 1 / 24 : o.bucket === 'week' ? 7 : o.bucket === 'month' ? 30 : 1));
  const players: RosterRow[] = [];
  for (let i = 0; i < NAMES.length; i++) {
    const r = rng(hash(`roster${i}`));
    const keen = 0.15 + r() * 1.4; // games a day
    const games = Math.max(0, Math.round(keen * Math.min(days, 120) * (0.6 + r() * 0.8)));
    if (games === 0) continue;
    const modes: Partial<Record<GameMode, ModeCell>> = {};
    let left = games;
    for (const [m, w] of MODE_W) {
      const g = m === 'ranked' ? 0 : Math.round(games * w * (0.4 + r() * 1.2));
      const n = Math.min(left, g);
      if (n <= 0) continue;
      left -= n;
      const timed = CLOCKED.has(m) ? Math.round(n * 0.94) : 0;
      const seats = m === 'versus_duel' ? 2 : m.includes('duos') ? 4 : 8;
      const pn = seats === 8 ? n : 0;
      modes[m] = [n, timed, Math.round(timed * (14 + r() * 14) * 60_000), 1 + Math.floor(r() * (seats === 8 ? 3 : 2)), Math.round(pn * (3 + r() * 2.5)), pn];
    }
    if (left > 0) modes.ranked = [left, Math.round(left * 0.95), Math.round(left * 0.95 * (16 + r() * 12) * 60_000), 1 + Math.floor(r() * 3), Math.round(left * (3 + r() * 2.5)), left];
    const cells = Object.values(modes) as ModeCell[];
    const sum = (k: number) => cells.reduce((a, c) => a + Number(c[k]), 0);
    const pn = sum(5);
    players.push({
      id: idOf(i), name: NAMES[i]!, tag: tagOf(i), games, timed: sum(1), ms: sum(2), best: Math.min(...cells.filter((c) => c[5] > 0).map((c) => c[3] ?? 8), 8),
      avgPlace: pn ? Math.round((sum(4) / pn) * 100) / 100 : null,
      firstAt: new Date(now.getTime() - (20 + r() * 380) * 86_400_000).toISOString(),
      lastGameAt: new Date(now.getTime() - r() * 3 * 86_400_000).toISOString(),
      lastSeenAt: new Date(now.getTime() - r() * 2 * 86_400_000).toISOString(),
      online: r() < 0.3, division: r() < 0.85 ? Math.floor(r() * 18) : null, level: 1 + Math.floor(r() * 45), modes,
    });
  }
  players.sort((a, b) => b.games - a.games || b.ms - a.ms);
  return {
    tz: 'UTC', from: o.from, to: o.to,
    totals: { players: players.length, games: players.reduce((a, x) => a + x.games, 0), timedGames: players.reduce((a, x) => a + x.timed, 0), activeMs: players.reduce((a, x) => a + x.ms, 0) },
    players,
  };
}

export function fixturePlayer(user: string, p: Range = {}, now = new Date(), x?: Partial<Fixture3Ids>): PlayerData {
  const I = ids(x);
  const roster = fixtureRoster(p, now);
  const row = roster.players.find((r) => r.id === user);
  if (!row) return { found: false };
  const o = fixtureOverview(p, now);
  const r = rng(hash(user));
  const share = row.games / Math.max(1, roster.totals.games);
  const avgMs = row.timed ? row.ms / row.timed : 0;
  const series = o.series.map((s) => { const g = Math.round(s.games * share * (0.5 + r())); return { t: s.t, games: g, ms: Math.round(g * avgMs) }; });
  const heroes = [...I.heroes].sort(() => r() - 0.5).slice(0, 5).map((h, k) => ({ heroId: h, games: Math.max(1, Math.round(row.games / (2 + k * 1.6))), avgPlace: Math.round((2.6 + r() * 2.4) * 100) / 100, firsts: Math.floor(r() * 4) }));
  const fun: Record<string, { agg: 'sum' | 'max'; total: number; best: number; since: string }> = {};
  for (const d of FUN_STATS) {
    const base = BASE[d.key] ?? 5;
    const best = Math.max(1, Math.round(base * (0.6 + r())));
    fun[d.key] = { agg: d.agg, total: d.agg === 'sum' ? Math.round(best * row.games * (0.35 + r() * 0.3)) : best, best, since: row.firstAt ?? now.toISOString() };
  }
  const minion = pick(I.minions, r);
  return {
    found: true, tz: 'UTC', from: o.from, to: o.to, bucket: o.bucket,
    id: row.id, name: row.name, tag: row.tag, level: row.level, division: row.division, firstAt: row.firstAt,
    presence: row.online ? { status: 'in_game', mode: 'ranked', seen: now.toISOString(), game: { v: 1, mode: 'ranked', hero: heroes[0]!.heroId, round: 6, phase: 'shop', place: { rank: 2, left: 6 } } }
      : { status: 'offline', mode: null, seen: row.lastSeenAt ?? now.toISOString(), game: null },
    totals: { games: row.games, timed: row.timed, ms: row.ms, best: row.best, avgPlace: row.avgPlace, firsts: Math.round(row.games * 0.14), top4: Math.round(row.games * 0.52), lastAt: row.lastGameAt },
    series,
    modes: (Object.entries(row.modes) as Array<[GameMode, ModeCell]>).map(([mode, c]) => ({ mode, games: c[0], timed: c[1], ms: c[2], best: c[3], avgPlace: c[5] ? Math.round((c[4] / c[5]) * 100) / 100 : null })).sort((a, b) => b.games - a.games),
    heroes,
    tribes: I.tribes.slice(0, 4).map((t, k) => ({ tribe: t, games: Math.max(1, Math.round(row.games / (2.5 + k))), avgPlace: Math.round((3 + r() * 2) * 100) / 100 })),
    fun,
    records: {
      biggest: { cardId: minion, attack: 120 + Math.floor(r() * 400), health: 110 + Math.floor(r() * 400), golden: r() < 0.4, at: new Date(now.getTime() - r() * 6 * 86_400_000).toISOString(), heroId: heroes[0]!.heroId, mode: 'ranked' },
      peak: null,
      longest: { ms: Math.round(avgMs * 1.9), at: new Date(now.getTime() - r() * 6 * 86_400_000).toISOString(), heroId: heroes[1]?.heroId ?? null, mode: 'ranked' },
      rounds: { wave: 14 + Math.floor(r() * 5), at: new Date(now.getTime() - r() * 6 * 86_400_000).toISOString(), heroId: heroes[0]!.heroId, mode: 'ranked' },
      mvp: { name: 'Gemheart Golem', damage: 300 + Math.floor(r() * 900), at: new Date(now.getTime() - r() * 6 * 86_400_000).toISOString(), heroId: heroes[0]!.heroId },
    },
    games: Array.from({ length: Math.min(60, row.games) }, (_, k) => ({ at: new Date(now.getTime() - (Math.min(60, row.games) - k + r()) * 6 * 3_600_000).toISOString(), mode: (k % 5 === 3 ? 'practice' : 'ranked') as GameMode, placement: 1 + Math.floor(r() * 8) })),
    mmr: { games: Math.round(Math.min(60, row.games) * 0.8), net: Math.round((r() - 0.4) * 400) },
    packs: (() => { const bought = Math.floor(r() * 12); return { opened: bought + Math.floor(r() * 4), made: bought + 2, bought, spent: bought * (100 + Math.floor(r() * 3) * 100) }; })(),
    recent: Array.from({ length: Math.min(12, row.games) }, (_, k) => {
      const mode = (k % 5 === 3 ? 'practice' : k % 7 === 4 ? 'versus_duos' : 'ranked') as GameMode;
      const seats = mode === 'versus_duos' ? 4 : 8;
      return { at: new Date(now.getTime() - (k + r()) * 5 * 3_600_000).toISOString(), mode, heroId: pick(heroes, r).heroId, placement: 1 + Math.floor(r() * seats), seats, ms: mode === 'versus_duos' ? null : Math.round(avgMs * (0.7 + r() * 0.6)) };
    }),
  };
}

/** A typical best game per counter (so the made-up numbers look like the game's). */
const BASE: Record<string, number> = {
  alesCast: 14, rubyPlays: 22, consumes: 9, shouts: 30, spellsCast: 18, gildsMade: 3, goldSpent: 140, refreshes: 34, sells: 21, enemyKills: 60,
  knockouts: 1, heroDamageDealt: 55, echoTriggers: 40, rallies: 24, impSummons: 18, beastSummons: 26, discovers: 6, heroPowerUses: 12, flawlessWins: 2,
  basicRunesForged: 2, epicRunesForged: 1, goldSpentTurnMax: 38, alesTurnMax: 6, rubyPlaysTurnMax: 9, shoutsTurnMax: 12, spellsTurnMax: 8,
  hitDamageMax: 260, boardStatsCombatMax: 2400, consumedStatsMax: 140, combatWinStreakMax: 7, heroDamageCombatMax: 21, enemyKillsCombatMax: 9,
};

export function fixtureFun(p: Range = {}, now = new Date(), x?: Partial<Fixture3Ids>): FunData {
  const I = ids(x);
  const roster = fixtureRoster(p, now);
  const lobbyGames = roster.players.reduce((a, row) => a + (row.modes.ranked?.[0] ?? 0) + (row.modes.practice?.[0] ?? 0) + (row.modes.unrated_lobby?.[0] ?? 0), 0);
  const top = roster.players.slice(0, 12);
  const stats: Record<string, FunStat> = {};
  for (const d of FUN_STATS) {
    const r = rng(hash(`fun${d.key}`));
    const base = BASE[d.key] ?? 5;
    const per = top.map((row) => {
      const best = Math.max(1, Math.round(base * (0.7 + r() * 1.1)));
      return { id: row.id, name: row.name, tag: row.tag, best, total: d.agg === 'sum' ? Math.round(best * row.games * (0.3 + r() * 0.35)) : best };
    }).sort((a, b) => (d.agg === 'sum' ? b.total - a.total : b.best - a.best));
    const bestOf = [...per].sort((a, b) => b.best - a.best)[0]!;
    const total = d.agg === 'sum' ? Math.round(per.reduce((a, q) => a + q.total, 0) * (roster.totals.games / Math.max(1, top.reduce((a, q) => a + q.games, 0)))) : 0;
    stats[d.key] = {
      agg: d.agg, total, players: roster.players.length,
      since: ['shouts', 'rallies', 'echoTriggers', 'refreshes', 'sells', 'discovers'].includes(d.key) ? '2026-11-20T10:00:00Z' : roster.from + 'T00:00:00Z',
      top: per.slice(0, 5), best: { id: bestOf.id, name: bestOf.name, tag: bestOf.tag, value: bestOf.best, at: new Date(now.getTime() - r() * 5 * 86_400_000).toISOString() },
    };
  }
  const r = rng(hash(`records${roster.from}`));
  const who = (k: number) => { const row = top[k % top.length]!; return { id: row.id, name: row.name, tag: row.tag }; };
  const at = () => new Date(now.getTime() - r() * 6 * 86_400_000).toISOString();
  const biggest = Array.from({ length: 5 }, (_, k) => ({ ...who(k * 3 + 1), cardId: pick(I.minions, r), attack: 600 - k * 70 + Math.floor(r() * 40), health: 560 - k * 66 + Math.floor(r() * 40), golden: r() < 0.4, at: at(), heroId: pick(I.heroes, r), mode: k === 3 ? 'practice' : 'ranked' }));
  const longest = Array.from({ length: 5 }, (_, k) => ({ ...who(k * 5 + 2), ms: Math.round((52 - k * 3.5 + r()) * 60_000), at: at(), heroId: pick(I.heroes, r), mode: k === 2 ? 'practice' : 'ranked' }));
  return {
    tz: 'UTC', from: roster.from, to: roster.to, stats,
    games: lobbyGames, timedGames: roster.totals.timedGames, activeMs: roster.totals.activeMs, players: roster.players.length,
    records: {
      biggest, peak: [], peakGames: 0, longest,
      rounds: Array.from({ length: 3 }, (_, k) => ({ ...who(k + 4), wave: 19 - k, at: at(), heroId: pick(I.heroes, r), mode: 'ranked' })),
      mvp: Array.from({ length: 3 }, (_, k) => ({ ...who(k + 7), card: ['Gemheart Golem', 'Forgefather', 'Skyfire Drake'][k]!, damage: 1800 - k * 260, at: at(), heroId: pick(I.heroes, r) })),
      playtime: roster.players.slice().sort((a, b) => b.ms - a.ms).slice(0, 5).map((row) => ({ id: row.id, name: row.name, tag: row.tag, ms: row.ms, games: row.timed })),
    },
  };
}
