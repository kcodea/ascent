/**
 * THE HERO POWER TIP FOOTER (R-TEXT-POWER-TIP-FOOT-01): the kind on the left, the live state on the right, baked into
 * the panel. A countdown shows the pips and a few words; nothing repeats the kind; no native tooltip.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { PowerTipFoot, countdownWords, powerKindLabel } from './PowerTipFoot';

describe('powerKindLabel', () => {
  it('names the kind, never the state', () => {
    expect(powerKindLabel({ passive: true })).toBe('Passive');
    expect(powerKindLabel({})).toBe('Once per turn');
    expect(powerKindLabel({ oncePerGame: true })).toBe('Once per game');
    expect(powerKindLabel({ maxUses: 2 })).toBe('Twice per game');
    expect(powerKindLabel({ usesPerTurn: 2 })).toBe('2 times per turn');
  });
});

describe('countdownWords', () => {
  it('this turn, next turn, in N turns; a lock says when it unlocks', () => {
    expect(countdownWords({ period: 3, turnsLeft: 0 })).toBe('This turn');
    expect(countdownWords({ period: 3, turnsLeft: 1 })).toBe('Next turn');
    expect(countdownWords({ period: 5, turnsLeft: 3 })).toBe('In 3 turns');
    expect(countdownWords({ period: 4, turnsLeft: 2 }, true)).toBe('Unlocks in 2 turns');
    expect(countdownWords({ period: 4, turnsLeft: 1 }, true)).toBe('Unlocks next turn');
  });
});

describe('<PowerTipFoot>', () => {
  it('a countdown: kind, pips and words, and the ready class on the firing turn', () => {
    const s = renderToStaticMarkup(<PowerTipFoot kind="Passive" countdown={{ period: 3, turnsLeft: 0 }} name="Second Hand" />);
    expect(s).toContain('<span class="hptip-kind">Passive</span>');
    expect(s).toContain('hptip-foot ready');
    expect(s).toContain('This turn');
    expect((s.match(/class="tpip on"/g) ?? []).length).toBe(2);
    expect(s).toContain('aria-label="Second Hand: 2 of 2, fires this turn"');
    expect(s).not.toContain('title=');
  });
  it('a plain state, or the kind alone', () => {
    expect(renderToStaticMarkup(<PowerTipFoot kind="Once per turn" state="3 Gold" />)).toContain('<span class="hptip-state">3 Gold</span>');
    expect(renderToStaticMarkup(<PowerTipFoot kind="Once per game" />)).not.toContain('hptip-state');
  });
  it('the Ancient\'s state comes after the power\'s, in the Ancient\'s colour (R-HUD-POWER-COUNTERS-01)', () => {
    const s = renderToStaticMarkup(<PowerTipFoot kind="Once per turn" state="3 Gold" ancient={{ color: '#84cfc7', texts: ['Avenge 2/4'] }} />);
    expect(s.indexOf('3 Gold')).toBeLessThan(s.indexOf('Avenge 2/4'));
    expect(s).toMatch(/class="hptip-state hptip-anc" style="color:#84cfc7"/);
  });
  it('the styles: no bare cursor, no looping paint', () => {
    const css = readFileSync(new URL('./tooltips.css', import.meta.url), 'utf8');
    const block = css.slice(css.indexOf('THE HERO POWER TIP FOOTER'), css.indexOf('.hptip-foot.ready .hptip-when'));
    expect(block).not.toMatch(/cursor:|animation:/);
  });
});
