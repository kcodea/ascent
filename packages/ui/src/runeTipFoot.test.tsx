/**
 * R-TEXT-RUNE-TIP-FOOT-01: a rune tip wears the hero power tip's frame. The title band on top; no "Rune · active" pill;
 * a live meter goes in the footer strip (kind left, meter right); a rune with no meter has no footer.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { RuneTipBody, runeTipLines } from './runeTipBody';

const src = (p: string): string => readFileSync(new URL(p, import.meta.url), 'utf8');

describe('R-TEXT-RUNE-TIP-FOOT-01: the rune tip', () => {
  it('a rune with a meter: title band, the meter in the footer, no "active" pill', () => {
    const s = renderToStaticMarkup(<RuneTipBody runeId="rune_returning_pack" src={{ live: null, tally: '2/5' }} />);
    expect(s).toContain('<div class="herotip-head"><b>');
    expect(s).toContain('<span class="hptip-kind">Rune</span>');
    expect(s).toContain('<span class="hptip-state">2/5</span>');
    expect(s).not.toContain('questbadge-tip-state');
    expect(s).not.toContain('active');
    expect(s).not.toContain('title=');
  });
  it('a rune with no meter has no footer', () => {
    const s = renderToStaticMarkup(<RuneTipBody runeId="rune_overtime" src={{ live: null }} />);
    expect(runeTipLines('rune_overtime', { live: null })!.counter).toBeNull();
    expect(s).toContain('herotip-head');
    expect(s).not.toContain('hptip-foot');
    expect(s).not.toContain('Rune · active');
  });
  it('every rune tip surface uses the one body (the foe in combat and the opponent frame too)', () => {
    for (const f of ['./CombatOpponent.tsx', './OpponentFrame.tsx', './QuestBadges.tsx', './LobbyPanel.tsx']) {
      expect(src(f), f).toContain('<RuneTipBody');
      expect(src(f), f).not.toContain('Rune · active');
    }
  });
});
