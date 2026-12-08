import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { FUN_INDEX, FUN_STATS, bestGameLine, compact, duration, handleOf, highlights, playerInsights, playerLine, totalLine, trackedSince } from './fun';
import { fixtureFun, fixtureLive, fixturePlayer, fixtureRoster } from './fixture3';
import { DEFAULT_ROSTER, activityLine, ago, gameLine, renderPlayer, renderRoster, rosterRows, viewOf, type PlayersCtx } from './players';
import { renderFun, renderLive } from './views';
import { cardHtml } from './shareCard';
import type { PlayerDetail } from './types';

/** Round three's pure parts: the fun stats' words and cards, the players table, the live lines, and the renderers on the
 *  made-up fixture (no inline styles, no em dash, every name escaped). */
const NOW = new Date('2026-11-28T15:00:00Z');
const R = { from: '2026-10-30', to: '2026-11-28' };
const kept: string[] = [];
const ctx: PlayersCtx = {
  game: null, names: null, heroCell: (id) => `<hero ${id}>`, tribeCell: (id) => `<tribe ${id}>`, img: (src) => `<img src="${src}">`, chartWidth: 900,
  divName: (d) => `Div ${d}`, medalArt: () => null, artUrl: (a) => (a ? `/art/${a}` : null), minionName: (id) => `Minion ${id}`, rangeLabel: 'Last 30 days',
  keep: (list) => { kept.push(...list.map((x) => x.id)); },
};

describe('fun stats words', () => {
  it('make plain sentences, singular and plural, from the in-game handle', () => {
    expect(handleOf({ id: 'abcdef12', name: 'LEMON', tag: '9459' })).toBe('LEMON #9459');
    expect(handleOf({ id: 'abcdef12', name: null, tag: null })).toBe('Player abcdef');
    expect(playerLine(FUN_INDEX.alesCast!, 'LEMON #9459', 412)).toBe('LEMON #9459 has cast 412 Dwarven Ales');
    expect(playerLine(FUN_INDEX.alesCast!, 'A', 1)).toBe('A has cast 1 Dwarven Ale');
    expect(playerLine(FUN_INDEX.goldSpentTurnMax!, 'A', 55)).toBe('A spent 55 Gold in one turn');
    expect(bestGameLine(FUN_INDEX.consumes!, 'A', 9)).toBe('A Consumed 9 Shop minions in one game');
    expect(totalLine(FUN_INDEX.rubyPlays!, 12408)).toBe('Players have played 12,408 Rubies');
  });
  it('format durations and big numbers', () => {
    expect(duration(45_000)).toBe('45 s');
    expect(duration(18 * 60_000)).toBe('18 m');
    expect(duration(3 * 3_600_000 + 12 * 60_000)).toBe('3 h 12 m');
    expect(duration(null)).toBe('n/a');
    expect(compact(99_999)).toBe('99,999');
    expect(compact(123_456)).toBe('123k');
    expect(compact(1_250_000)).toBe('1.3M');
  });
  it('a counter newer than the range says from when', () => {
    expect(trackedSince('2026-11-20T10:00:00Z', '2026-10-30')).toBe('20 Nov');
    expect(trackedSince('2026-10-30T10:00:00Z', '2026-10-30')).toBeNull();
    expect(trackedSince(null, '2026-10-30')).toBeNull();
  });
  it('the catalog matches the SQL list (analytics.fun_agg), no em dash in any visible text', () => {
    const sql = readFileSync(join(__dirname, '../../../supabase/migrations/2026-12-01-analytics-players-fun.sql'), 'utf8');
    for (const d of FUN_STATS) expect(sql, d.key).toContain(`('${d.key}', '${d.agg}', `);
    for (const d of FUN_STATS) { expect(d.title).not.toMatch(/—|--/); expect(d.act('3', false)).not.toMatch(/—|--/); }
  });
});

describe('insights (the shareable cards)', () => {
  const fun = fixtureFun(R, NOW, { minions: ['m1'] });
  it('the Highlights strip opens with play time and the biggest minion, each card with copy text and a file name', () => {
    const h = highlights(fun, (id) => `Minion ${id}`, 'Last 30 days');
    expect(h.length).toBeGreaterThanOrEqual(5);
    expect(h[0]!.id).toBe('playtime');
    expect(h[1]!.art).toBe('minion:m1');
    for (const x of h) { expect(x.text.length).toBeGreaterThan(10); expect(x.file).toMatch(/^ascent-[a-z0-9-]+$/); expect(x.text).not.toMatch(/—/); }
    const lead = h.find((x) => x.id === 'lead:alesCast')!;
    expect(lead.text).toMatch(/has cast [\d,]+ Dwarven Ales in ASCENT/);
  });
  it('a player panel makes their own cards, only for counters they have', () => {
    const p = fixturePlayer(fixtureRoster(R, NOW).players[0]!.id, R, NOW, { minions: ['m1'] }) as PlayerDetail;
    const ins = playerInsights(p, (id) => id, 'Last 30 days');
    expect(ins[0]!.text).toContain('has played');
    expect(ins.some((x) => x.text.includes('Dwarven Ales'))).toBe(true);
    const html = cardHtml({ ...ins[0]!, line: '<b>x</b>' }, () => null);
    expect(html).toContain('&lt;b&gt;x&lt;/b&gt;');
    expect(html).not.toMatch(/\stitle=/);
  });
});

describe('the players table', () => {
  const d = fixtureRoster(R, NOW);
  it('filters by mode (a player with no game in it drops out), searches by name or Name #tag, and sorts with gaps last', () => {
    const all = rosterRows(d, DEFAULT_ROSTER);
    expect(all.length).toBe(d.players.length);
    const first = d.players[0]!;
    expect(rosterRows(d, { ...DEFAULT_ROSTER, q: `${first.name} #${first.tag}` }).map((r) => r.id)).toEqual([first.id]);
    expect(rosterRows(d, { ...DEFAULT_ROSTER, q: first.name!.slice(0, 3).toUpperCase() }).some((r) => r.id === first.id)).toBe(true);
    const vs = rosterRows(d, { ...DEFAULT_ROSTER, mode: 'versus' });
    for (const r of vs) expect(r.games).toBeGreaterThan(0);
    const byAvg = rosterRows(d, { ...DEFAULT_ROSTER, key: 'avgMs', dir: -1 });
    const vals = byAvg.map((r) => r.avgMs).filter((x): x is number => x != null);
    expect(vals).toEqual([...vals].sort((a, b) => b - a));
  });
  it('a mode view sums its cells (play time over timed games only)', () => {
    const row = { ...d.players[0]!, modes: { ranked: [4, 3, 3_600_000, 2, 14, 4] as [number, number, number, number, number, number], versus_duel: [2, 0, 0, 1, 0, 0] as [number, number, number, number, number, number] } };
    expect(viewOf(row, 'ranked')).toMatchObject({ games: 4, timed: 3, ms: 3_600_000, avgMs: 1_200_000, best: 2, avgPlace: 3.5 });
    expect(viewOf(row, 'versus')).toMatchObject({ games: 2, timed: 0, avgMs: null, avgPlace: null });
    expect(viewOf(row, 'practice')).toBeNull();
  });
  it('renders without inline styles or native tooltips, says how time is measured, and escapes names', () => {
    const evil = { ...d, players: [{ ...d.players[0]!, name: '<img src=x onerror=1>' }] };
    const html = renderRoster(evil, DEFAULT_ROSTER, ctx);
    expect(html).not.toMatch(/\sstyle=|\stitle=/);
    expect(html).toContain('&lt;img');
    expect(html).toContain('record no clock');
    const p = renderPlayer(fixturePlayer(d.players[1]!.id, R, NOW) as PlayerDetail, ctx);
    expect(p).not.toMatch(/\sstyle=|\stitle=/);
    expect(p).toContain('Recent games');
  });
  it('the player panel shows packs ripped and the average Aether per bought pack (owner 2026-12-07)', () => {
    const base = fixturePlayer(d.players[1]!.id, R, NOW) as PlayerDetail;
    const p = renderPlayer({ ...base, packs: { opened: 7, made: 9, bought: 4, spent: 1000 } }, ctx);
    expect(p).toContain('>7</span><span class="dk-statlbl">packs ripped');
    expect(p).toContain('>250</span><span class="dk-statlbl">avg Aether per pack · 4 bought, 1,000 total');
    const none = renderPlayer({ ...base, packs: { opened: 2, made: 2, bought: 0, spent: 0 } }, ctx);
    expect(none).toContain('>n/a</span><span class="dk-statlbl">avg Aether per pack</span>');
    expect(renderPlayer({ ...base, packs: undefined }, ctx)).not.toContain('packs ripped');
  });
});

describe('live', () => {
  it('game and activity lines in plain words', () => {
    expect(gameLine({ round: 7, phase: 'shop', place: { rank: 3, left: 5 } })).toBe('Round 7 · Shopping · 3rd of 5 left');
    expect(gameLine({ round: 4, phase: 'combat', foe: 'Ann' })).toBe('Round 4 · Fighting Ann');
    expect(gameLine({ round: 9, phase: 'shop', step: 'done', final: 2 })).toBe('Round 9 · Finished 2nd');
    expect(gameLine({ act: 'career' } as never)).toBeNull();
    expect(activityLine('career')).toBe('Browsing Career');
    expect(activityLine('whatever')).toBe('Online');
    expect(ago(new Date(NOW.getTime() - 5 * 60_000).toISOString(), NOW.getTime())).toBe('5 m ago');
  });
  it('the Live and Fun stats parts render on the fixture without inline styles or native tooltips', () => {
    const live = renderLive(fixtureLive(NOW), null, ctx);
    const fun = renderFun(fixtureFun(R, NOW), ctx);
    for (const html of [live, fun]) { expect(html).not.toMatch(/\sstyle=|\stitle=/); expect(html).not.toMatch(/—/); }
    expect(live).toContain('In a game');
    expect(fun).toContain('Biggest minions');
    expect(kept.length).toBeGreaterThan(10);
  });
});
