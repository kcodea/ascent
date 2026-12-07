// @vitest-environment jsdom
/**
 * THE AETHER CUP's two surfaces (R-CUP-05, R-CUP-06): the Ranked tab's panel and the Leaderboard's Cup section, fed a
 * standings answer through the shared cache. Pins: the panel shows the dates, the time left, your points, rank and band
 * with its prize, and its Standings button opens the Leaderboard on the Cup; between weeks it says when the next one opens;
 * the Leaderboard section lays out every band with the ranks it covers, splits the rows by band, lights your row or pins
 * your standing. Plus the UI rules: no native tooltips, no bare cursor, loops only on transform / opacity, no em dash /
 * Oath / climb in player text.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { DEFAULT_AETHER_CUP, cupWeekAt, type CupStandings as Standings } from '@game/progression';
import { mount } from '../renderedText.mount';
import { clearSocialCache, putSocial } from '../socialCache';
import { useGame } from '../store';
import { CupPanel } from './CupPanel';
import { CupStandings } from './CupStandings';
import { takeLeaderboardBoard } from './cupNav';
import { CUP_KEY, sampleCupStandings } from './cupRemote';
import { bandRanksText, nudgeText, timeLeftText, weekRangeText } from './cupText';

const here = (f: string): string => readFileSync(fileURLToPath(new URL(f, import.meta.url)), 'utf8');
afterEach(() => { clearSocialCache(); vi.useRealTimers(); });

const LIVE_AT = Date.UTC(2026, 11, 2, 18); // Wednesday of the week that opened Tue Dec 1
function standings(over: Partial<Standings> = {}): Standings {
  return { ...sampleCupStandings(LIVE_AT), ...over };
}

describe('the words', () => {
  it('time left, dates and band ranks', () => {
    expect(timeLeftText(3 * 86_400_000 + 4 * 3_600_000 + 5 * 60_000)).toBe('3d 4h');
    expect(timeLeftText(5 * 3_600_000 + 12 * 60_000)).toBe('5h 12m');
    expect(timeLeftText(12 * 60_000 + 30_000)).toBe('12m');
    expect(timeLeftText(-5)).toBe('Under a minute');
    const w = cupWeekAt(LIVE_AT, { ...DEFAULT_AETHER_CUP, opensAt: undefined });
    expect(weekRangeText(w.startsAt, w.endsAt)).toMatch(/Dec 1 to Dec 7/);
    const bands = [{ id: 'top1', topPercent: 1, aether: 1, cutoff: 1 }, { id: 'top10', topPercent: 10, aether: 1, cutoff: 1 }, { id: 'all', topPercent: 100, aether: 1, cutoff: 5 }];
    expect(bandRanksText(bands, 0, 5)).toBe('Rank 1');
    expect(bandRanksText(bands, 1, 5)).toBe('No ranks this week');
    expect(bandRanksText(bands, 2, 5)).toBe('Ranks 2 to 5');
    expect(nudgeText(standings({ me: null }))).toBe('Play a game to join');
  });
});

describe('the Ranked tab panel (R-CUP-06)', () => {
  it('shows only the name, the time left, your rank with its band and prize, and opens the standings', () => {
    // Pin the clock to the sample week (Dec 1 to 7): on the real clock the time left drops under a day on the week's
    // last day ("15h 44m") and is gone after it, so this pin failed from 2026-12-07 on. Only Date is faked.
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(LIVE_AT);
    const s = standings();
    putSocial(CUP_KEY, s);
    const m = mount(<CupPanel />);
    const text = m.container.textContent ?? '';
    expect(text).toContain('Aether Cup');
    expect(text).toMatch(/\d+d \d+h left/);
    expect(text).toContain(`#${s.me!.rank}`);
    expect(text).toContain('Top 10%');
    expect(text).toContain('7,500');
    // Trimmed (owner round 2): no dates, no points label, no "Of N".
    expect(text).not.toContain(weekRangeText(s.week.startsAt, s.week.endsAt));
    expect(text).not.toMatch(/Your points|Of \d+|Prize band/);
    act(() => { m.container.querySelector<HTMLButtonElement>('.cup-go')!.click(); });
    expect(useGame.getState().showRankings).toBe(true);
    expect(takeLeaderboardBoard()).toBe('cup');
    m.unmount();
  });

  it('between weeks it says when the next Cup opens', () => {
    const s = standings();
    putSocial(CUP_KEY, { ...s, week: { ...s.week, live: false } });
    const m = mount(<CupPanel />);
    expect(m.container.textContent).toMatch(/Opens/);
    m.unmount();
  });

  it('a failed read leaves the line empty', () => {
    putSocial(CUP_KEY, null);
    const m = mount(<CupPanel />);
    expect(m.container.querySelector('.cup-panel')).toBeNull();
    m.unmount();
  });
});

describe('the Leaderboard section (R-CUP-05)', () => {
  it('one list, each band bracketed in the gutter with its label and prize; your row lit; no fluff text', () => {
    const s = standings();
    putSocial(CUP_KEY, s);
    const m = mount(<CupStandings myId={null} showOpp={false} />);
    const groups = [...m.container.querySelectorAll('.cupb-group')];
    const tags = groups.map((g) => g.querySelector('.cupb-tag .cupb-tagname')?.textContent);
    expect(tags.slice(0, 3)).toEqual(['Top 1%', 'Top 10%', 'Top 25%']);
    // Every row sits inside the group of its own band (the bracket spans exactly its rows).
    for (const g of groups) {
      const label = g.querySelector('.cupb-tag .cupb-tagname')!.textContent;
      for (const row of g.querySelectorAll('.cupb-row')) {
        const r = s.rows.find((x) => String(x.rank) === row.getAttribute('data-rank'))!;
        expect(s.bands.find((b) => b.id === r.bandId)!.topPercent >= 100 ? 'Every player' : `Top ${s.bands.find((b) => b.id === r.bandId)!.topPercent}%`).toBe(label);
      }
    }
    expect(m.container.querySelectorAll('.cupb-row').length).toBe(s.rows.length);
    expect(m.container.querySelector('.cupb-row.me')!.textContent).toContain('Claudebot1');
    // Owner round 4: the player's chosen portrait is the row art (yours always), the title sits under the name, and no
    // hero name line remains.
    const me = m.container.querySelector('.cupb-row.me')!;
    expect(me.querySelector('.cupb-face img')).not.toBeNull();
    expect(m.container.querySelectorAll('.cupb-row .phk-rowsub').length).toBe(0);
    expect(m.container.querySelectorAll('.cupb-row .cupb-name').length).toBe(s.rows.length);
    // The podium: ranks 1 to 3 wear their metal (ties share it); no row repeats the band's prize chip.
    expect(m.container.querySelectorAll('.cupb-row.p1').length).toBe(s.rows.filter((r) => r.rank === 1).length);
    expect(m.container.querySelectorAll('.cupb-row .cup-prize').length).toBe(0);
    expect(m.container.querySelectorAll('.cupb-step, .cupb-divider').length).toBe(0);
    const text = m.container.textContent ?? '';
    expect(text).not.toMatch(/Last week|Ties share|Every Ranked and Unranked|Prizes pay/);
    // The rule lives behind the one info mark, on the game's hover tip (never a native title).
    expect(m.container.querySelector('.cupb-info')!.getAttribute('data-tip')).toContain('1st scores 3 points');
    m.unmount();
  });

  it('pins your standing when you are below the rows shown', () => {
    const s = standings();
    putSocial(CUP_KEY, { ...s, rows: s.rows.slice(0, 10).map((r) => ({ ...r, userId: `x${r.rank}-${r.author}` })) });
    const m = mount(<CupStandings myId="someone" showOpp={false} />);
    expect(m.container.querySelector('.cupb-pin')!.textContent).toContain('You');
    m.unmount();
  });
});

describe('UI rules', () => {
  it('no native tooltips, no own cursor, loops are transform / opacity only, no em dash / Oath / climb', () => {
    const tsx = [here('./CupPanel.tsx'), here('./CupStandings.tsx'), here('./cupText.ts')].join('\n');
    const css = here('./aetherCup.css');
    expect(tsx).not.toMatch(/<[a-z][a-z0-9]*\s[^>]*\stitle=/);
    expect(css).not.toMatch(/cursor:/);
    // Every keyframe that a loop (infinite) uses animates transform / opacity only.
    const looped = [...css.matchAll(/animation:\s*([a-z-]+)[^;]*infinite/g)].map((x) => x[1]!);
    expect(looped.length).toBeGreaterThan(0);
    for (const name of looped) {
      if (name === 'kwglow') continue; // the shared opacity-only glow (styles.css)
      const body = css.match(new RegExp(`@keyframes ${name} \\{([^@]*?)\\}\\s*(?:@|$|\\n)`, 's'))?.[1] ?? '';
      expect(body.length).toBeGreaterThan(0);
      for (const prop of body.matchAll(/([a-z-]+)\s*:/g)) expect(['transform', 'opacity']).toContain(prop[1]);
    }
    const strings = [...tsx.matchAll(/'([^'\n]*)'/g), ...tsx.matchAll(/>([^<>{}\n]+)</g), ...tsx.matchAll(/`([^`\n]*)`/g)].map((x) => x[1] ?? '');
    for (const s of strings) { expect(s).not.toMatch(/—|\s--\s/); expect(s).not.toMatch(/\b(Oath|climb)\b/i); }
  });
});
