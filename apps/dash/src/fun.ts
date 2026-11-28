// The fun stats (owner 2026-11-28: "fun insights that are shareable ... ales cast, minions consumed, biggest minion by
// stats"): the catalog of counters the page shows, the plain sentences each one makes, and the insights (the shareable
// cards and the Highlights strip) built from an answer. Pure (no DOM), so it is unit tested. Keys are the run counters
// in progression_results.facts.metrics (RUN_METRICS in packages/progression/src/achievements.ts); the SQL list is
// analytics.fun_metrics() in supabase/migrations/2026-12-01-analytics-players-fun.sql and must stay in step.
import { int } from './format';
import type { FunData, FunStat, MinionRecord, PlayerDetail, Who } from './types';

export type FunGroup = 'tribes' | 'shop' | 'combat';
export interface FunDef {
  key: string;
  agg: 'sum' | 'max';
  /** The card's title: what is counted. */
  title: string;
  /** The art token (public/art/fun/<art>.webp, synced from the game). */
  art: string;
  group: FunGroup;
  /** The predicate, past tense: "cast 412 Dwarven Ales". `n` is already formatted. */
  act: (n: string, one: boolean) => string;
}
const s = (one: boolean, word: string, plural = `${word}s`) => (one ? word : plural);

export const FUN_STATS: readonly FunDef[] = [
  { key: 'alesCast', agg: 'sum', title: 'Dwarven Ales cast', art: 'ale', group: 'tribes', act: (n, o) => `cast ${n} Dwarven ${s(o, 'Ale')}` },
  { key: 'rubyPlays', agg: 'sum', title: 'Rubies played', art: 'ruby', group: 'tribes', act: (n, o) => `played ${n} ${s(o, 'Ruby', 'Rubies')}` },
  { key: 'consumes', agg: 'sum', title: 'Shop minions Consumed', art: 'consume', group: 'tribes', act: (n, o) => `Consumed ${n} Shop ${s(o, 'minion')}` },
  { key: 'shouts', agg: 'sum', title: 'Shouts triggered', art: 'shout', group: 'tribes', act: (n, o) => `triggered ${n} ${s(o, 'Shout')}` },
  { key: 'spellsCast', agg: 'sum', title: 'Shop spells cast', art: 'spell', group: 'shop', act: (n, o) => `cast ${n} Shop ${s(o, 'spell')}` },
  { key: 'echoTriggers', agg: 'sum', title: 'Echoes triggered', art: 'echo', group: 'combat', act: (n, o) => `triggered ${n} ${s(o, 'Echo', 'Echoes')}` },
  { key: 'rallies', agg: 'sum', title: 'Rallies triggered', art: 'rally', group: 'combat', act: (n, o) => `triggered ${n} ${s(o, 'Rally', 'Rallies')}` },
  { key: 'impSummons', agg: 'sum', title: 'Imps summoned', art: 'demon', group: 'tribes', act: (n, o) => `summoned ${n} ${s(o, 'Imp')}` },
  { key: 'beastSummons', agg: 'sum', title: 'Beasts summoned', art: 'beast', group: 'tribes', act: (n, o) => `summoned ${n} ${s(o, 'Beast')} in combat` },
  { key: 'gildsMade', agg: 'sum', title: 'Minions Gilded', art: 'gild', group: 'shop', act: (n, o) => `Gilded ${n} ${s(o, 'minion')}` },
  { key: 'goldSpent', agg: 'sum', title: 'Gold spent', art: 'spend', group: 'shop', act: (n) => `spent ${n} Gold` },
  { key: 'refreshes', agg: 'sum', title: 'Shop refreshes', art: 'refresh', group: 'shop', act: (n, o) => `refreshed the Shop ${n} ${s(o, 'time')}` },
  { key: 'sells', agg: 'sum', title: 'Minions sold', art: 'sell', group: 'shop', act: (n, o) => `sold ${n} ${s(o, 'minion')}` },
  { key: 'discovers', agg: 'sum', title: 'Discover picks', art: 'discover', group: 'shop', act: (n, o) => `made ${n} Discover ${s(o, 'pick')}` },
  { key: 'heroPowerUses', agg: 'sum', title: 'Hero powers used', art: 'power', group: 'shop', act: (n, o) => `used a hero power ${n} ${s(o, 'time')}` },
  { key: 'basicRunesForged', agg: 'sum', title: 'Runes forged', art: 'runes', group: 'shop', act: (n, o) => `forged ${n} ${s(o, 'Rune')}` },
  { key: 'epicRunesForged', agg: 'sum', title: 'Epic Runes forged', art: 'epic', group: 'shop', act: (n, o) => `forged ${n} Epic ${s(o, 'Rune')}` },
  { key: 'enemyKills', agg: 'sum', title: 'Enemy minions destroyed', art: 'skull', group: 'combat', act: (n, o) => `destroyed ${n} enemy ${s(o, 'minion')}` },
  { key: 'knockouts', agg: 'sum', title: 'Players knocked out', art: 'sword', group: 'combat', act: (n, o) => `knocked out ${n} ${s(o, 'player')}` },
  { key: 'heroDamageDealt', agg: 'sum', title: 'Damage to players', art: 'pummel', group: 'combat', act: (n) => `dealt ${n} damage to players` },
  { key: 'flawlessWins', agg: 'sum', title: 'Flawless fights', art: 'flag', group: 'combat', act: (n, o) => `won ${n} ${s(o, 'fight')} without losing a minion` },
  // per-game bests (the record and each player's best only)
  { key: 'goldSpentTurnMax', agg: 'max', title: 'Most Gold in one turn', art: 'spend', group: 'shop', act: (n) => `spent ${n} Gold in one turn` },
  { key: 'alesTurnMax', agg: 'max', title: 'Most Ales in one turn', art: 'ale', group: 'tribes', act: (n, o) => `cast ${n} Dwarven ${s(o, 'Ale')} in one turn` },
  { key: 'rubyPlaysTurnMax', agg: 'max', title: 'Most Rubies in one turn', art: 'ruby', group: 'tribes', act: (n, o) => `played ${n} ${s(o, 'Ruby', 'Rubies')} in one turn` },
  { key: 'shoutsTurnMax', agg: 'max', title: 'Most Shouts in one turn', art: 'shout', group: 'tribes', act: (n, o) => `triggered ${n} ${s(o, 'Shout')} in one turn` },
  { key: 'spellsTurnMax', agg: 'max', title: 'Most spells in one turn', art: 'spell', group: 'shop', act: (n, o) => `cast ${n} Shop ${s(o, 'spell')} in one turn` },
  { key: 'hitDamageMax', agg: 'max', title: 'Biggest single hit', art: 'crit', group: 'combat', act: (n) => `hit an enemy minion for ${n} damage` },
  { key: 'boardStatsCombatMax', agg: 'max', title: 'Biggest board', art: 'minions', group: 'combat', act: (n) => `took a ${n} stat board into a fight` },
  { key: 'consumedStatsMax', agg: 'max', title: 'Biggest minion Consumed', art: 'consume', group: 'tribes', act: (n) => `Consumed a ${n} stat Shop minion` },
  { key: 'combatWinStreakMax', agg: 'max', title: 'Longest win streak', art: 'podium', group: 'combat', act: (n, o) => `won ${n} ${s(o, 'fight')} in a row` },
  { key: 'heroDamageCombatMax', agg: 'max', title: 'Biggest hit on a player', art: 'pummel', group: 'combat', act: (n) => `dealt ${n} damage to a player in one fight` },
  { key: 'enemyKillsCombatMax', agg: 'max', title: 'Most kills in one fight', art: 'skull', group: 'combat', act: (n, o) => `destroyed ${n} enemy ${s(o, 'minion')} in one fight` },
];
export const FUN_INDEX: Readonly<Record<string, FunDef>> = Object.fromEntries(FUN_STATS.map((d) => [d.key, d]));
export const FUN_GROUP_LABEL: Record<FunGroup, string> = { tribes: 'Tribes', shop: 'Shop', combat: 'Combat' };

/** The date this build started stamping the peak minion on the Career entry (`entry.peak`). */
export const PEAK_TRACKING_FROM = '2026-11-28';

// ── Words ─────────────────────────────────────────────────────────────────────────────────────────────────
/** `LEMON #9459` (the in-game handle), `LEMON` with no tag, or a short id for an account with no name. */
export function handleOf(w: Pick<Who, 'id' | 'name' | 'tag'> | null | undefined): string {
  if (!w) return 'Someone';
  if (w.name) return w.tag ? `${w.name} #${w.tag}` : w.name;
  return `Player ${w.id.slice(0, 6)}`;
}

/** 3 h 12 m, 18 m, 45 s. */
export function duration(ms: number | null | undefined): string {
  if (ms == null || !(ms >= 0)) return 'n/a';
  const sec = Math.round(ms / 1000);
  if (sec < 60) return `${sec} s`;
  const m = Math.round(sec / 60);
  if (m < 60) return `${m} m`;
  const h = Math.floor(m / 60);
  return h >= 100 ? `${int(h)} h` : `${h} h ${m % 60} m`;
}
/** Hours, for the big numbers: "31.4" (one decimal under 100, whole above). */
export function hours(ms: number): string {
  const h = ms / 3_600_000;
  return h >= 100 ? int(h) : (Math.round(h * 10) / 10).toLocaleString('en-US');
}

/** 1,234 below 100k, then 123k and 1.2M (a big number on a card must fit). */
export function compact(n: number): string {
  if (Math.abs(n) < 100_000) return int(n);
  if (Math.abs(n) < 1_000_000) return `${Math.round(n / 1000)}k`;
  return `${(Math.round(n / 100_000) / 10).toLocaleString('en-US')}M`;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** `22 Nov` from an ISO time (the viewer's day). */
export function dayOf(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : `${d.getDate()} ${MONTHS[d.getMonth()]}`;
}

/** A player sentence for a counter: "LEMON #9459 has cast 412 Dwarven Ales" (a total) or "... spent 55 Gold in one turn". */
export function playerLine(def: FunDef, who: string, n: number): string {
  const act = def.act(int(n), n === 1);
  return def.agg === 'sum' ? `${who} has ${act}` : `${who} ${act}`;
}
/** The best single game of a total: "Cee cast 77 Dwarven Ales in one game". */
export function bestGameLine(def: FunDef, who: string, n: number): string {
  return def.agg === 'sum' ? `${who} ${def.act(int(n), n === 1)} in one game` : `${who} ${def.act(int(n), n === 1)}`;
}
/** The lobby-wide total: "Players have cast 12,408 Dwarven Ales". */
export function totalLine(def: FunDef, n: number): string {
  return `Players have ${def.act(int(n), n === 1)}`;
}

/** Is a counter new in this range (its first game came a day or more after the range began)? Then it is shown with
 *  "tracked since". */
export function trackedSince(since: string | null | undefined, rangeFrom: string): string | null {
  if (!since) return null;
  return since.slice(0, 10) > rangeFrom ? dayOf(since) : null;
}

// ── Insights: the shareable cards ─────────────────────────────────────────────────────────────────────────────
export interface Insight {
  id: string;
  /** Art: a fun token key (`fun:<key>`) or a minion id (`minion:<id>`). */
  art: string | null;
  eyebrow: string;
  big: string;
  /** The words under the big number. */
  line: string;
  sub: string;
  /** The text the Copy button puts on the clipboard. */
  text: string;
  /** The eyebrow on the PNG when it differs from the page's (the image always names the range). */
  png?: string;
  /** The PNG's file name. */
  file: string;
}

/** A minion's name (from the synced data) or its id. */
export type MinionName = (id: string) => string;
const stats = (m: Pick<MinionRecord, 'attack' | 'health'>): string => `${m.attack ?? '?'}/${m.health ?? '?'}`;
const slug = (x: string) => x.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'card';

export function statInsight(def: FunDef, st: FunStat, range: string): Insight | null {
  if (def.agg === 'sum') {
    if (!(st.total > 0)) return null;
    const lead = st.top[0];
    return {
      id: `total:${def.key}`, art: `fun:${def.art}`, eyebrow: `${def.title} · ${range}`, big: compact(st.total), line: def.title,
      sub: lead ? `${handleOf(lead)} leads with ${int(lead.total)}` : `${int(st.players)} players`,
      text: `${totalLine(def, st.total)} in ASCENT (${range}).${lead ? ` ${playerLine(def, handleOf(lead), lead.total)}.` : ''}`,
      file: `ascent-${slug(def.title)}`,
    };
  }
  const b = st.best;
  if (!b || !(b.value > 0)) return null;
  return {
    id: `record:${def.key}`, art: `fun:${def.art}`, eyebrow: `Record · ${range}`, big: compact(b.value), line: def.title,
    sub: `${handleOf(b)}${b.at ? ` on ${dayOf(b.at)}` : ''}`,
    text: `${bestGameLine(def, handleOf(b), b.value)} in ASCENT${b.at ? ` on ${dayOf(b.at)}` : ''}.`,
    file: `ascent-record-${slug(def.title)}`,
  };
}

/** One player's counter as a card: "LEMON #9459 has cast 412 Dwarven Ales". */
export function playerStatInsight(def: FunDef, who: string, cell: { total: number; best: number | null }, range: string): Insight | null {
  const n = def.agg === 'sum' ? cell.total : cell.best ?? 0;
  if (!(n > 0)) return null;
  const sentence = playerLine(def, who, n);
  return {
    id: `player:${who}:${def.key}`, art: `fun:${def.art}`, eyebrow: `${who} · ${range}`, big: compact(n), line: def.agg === 'sum' ? def.title : def.title.replace(/^Most /, 'Best: '),
    sub: def.agg === 'sum' && cell.best ? `Best game: ${int(cell.best)}` : '',
    text: `${sentence} in ASCENT (${range}).`, file: `ascent-${slug(who)}-${slug(def.title)}`,
  };
}

export function minionInsight(m: Who & MinionRecord, name: MinionName, range: string, kind: 'final' | 'peak' = 'final'): Insight {
  const card = name(m.cardId);
  const who = handleOf(m);
  const golden = m.golden ? 'Gilded ' : '';
  const where = kind === 'peak' ? 'at its peak' : 'on the final board';
  return {
    id: `${kind}:${m.id}:${m.cardId}:${m.at}`, art: `minion:${m.cardId}`, eyebrow: `Biggest minion · ${range}`, big: stats(m),
    line: `${golden}${card}`, sub: `${who} · ${where}${m.at ? ` · ${dayOf(m.at)}` : ''}`,
    text: `${who}'s ${golden}${card} reached ${m.attack ?? '?'}/${m.health ?? '?'} ${where} in ASCENT${m.at ? ` (${dayOf(m.at)})` : ''}.`,
    file: `ascent-biggest-${slug(card)}`,
  };
}

/** The Highlights strip ("Wrapped"): the range's best cards, in a fixed order, only those with data. */
export function highlights(f: FunData, name: MinionName, range: string, limit = 8): Insight[] {
  const out: Insight[] = [];
  if (f.activeMs > 0) {
    const lead = f.records.playtime[0];
    out.push({
      id: 'playtime', art: 'fun:clock', eyebrow: `Time played · ${range}`, big: `${hours(f.activeMs)} h`, line: 'played in ASCENT',
      sub: lead ? `${handleOf(lead)} played the most: ${duration(lead.ms)}` : `${int(f.players)} players`,
      text: `Players spent ${hours(f.activeMs)} hours in ASCENT games (${range}).${lead ? ` ${handleOf(lead)} played the most: ${duration(lead.ms)}.` : ''}`,
      file: 'ascent-time-played',
    });
  }
  const big = f.records.biggest[0];
  if (big) out.push(minionInsight(big, name, range));
  const pick = (key: string, record = false): void => {
    const def = FUN_INDEX[key];
    const st = f.stats[key];
    if (!def || !st) return;
    if (record || def.agg === 'max') {
      const ins = statInsight({ ...def, agg: 'max' }, { ...st, best: st.best }, range);
      if (ins) out.push(ins);
      return;
    }
    const lead = st.top[0];
    if (!lead || !(lead.total > 0)) return;
    const ins = playerStatInsight(def, handleOf(lead), { total: lead.total, best: lead.best }, range)!;
    out.push({ ...ins, id: `lead:${key}`, eyebrow: 'Top player', sub: `${handleOf(lead)}${lead.best ? ` · best game ${int(lead.best)}` : ''}` });
  };
  pick('alesCast');
  pick('goldSpentTurnMax');
  const long = f.records.longest[0];
  if (long) {
    out.push({
      id: 'longest', art: 'fun:clock', eyebrow: `Longest game · ${range}`, big: duration(long.ms), line: 'in one game',
      sub: `${handleOf(long)}${long.at ? ` · ${dayOf(long.at)}` : ''}`,
      text: `${handleOf(long)} played a ${duration(long.ms)} game of ASCENT${long.at ? ` on ${dayOf(long.at)}` : ''}.`, file: 'ascent-longest-game',
    });
  }
  pick('rubyPlays');
  pick('consumes');
  pick('shouts');
  pick('hitDamageMax');
  // the strip's heading names the range, so each card's eyebrow keeps only its title (the PNG text still carries it)
  return out.slice(0, limit).map((x) => ({ ...x, eyebrow: x.eyebrow.split(' · ')[0]!, png: x.eyebrow }));
}

/** A player's own cards (the panel): play time, biggest minion, then their counters by size of the number. */
export function playerInsights(p: PlayerDetail, name: MinionName, range: string): Insight[] {
  const who = handleOf(p);
  const out: Insight[] = [];
  if (p.totals.ms > 0) {
    out.push({
      id: `player:${p.id}:time`, art: 'fun:clock', eyebrow: `${who} · ${range}`, big: duration(p.totals.ms), line: 'played',
      sub: `${int(p.totals.games)} games · ${duration(p.totals.timed ? p.totals.ms / p.totals.timed : null)} a game`,
      text: `${who} has played ${duration(p.totals.ms)} of ASCENT (${range}).`, file: `ascent-${slug(who)}-time`,
    });
  }
  if (p.records.biggest) out.push(minionInsight({ ...p.records.biggest, id: p.id, name: p.name, tag: p.tag }, name, range));
  const rows = FUN_STATS.map((d) => ({ d, c: p.fun[d.key] })).filter((x) => x.c && (x.d.agg === 'sum' ? x.c.total : x.c.best ?? 0) > 0);
  for (const { d, c } of rows) { const ins = playerStatInsight(d, who, c!, range); if (ins) out.push(ins); }
  return out;
}
