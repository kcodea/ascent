// @vitest-environment jsdom
/**
 * THE TIER BADGE (owner 2026-12-01): one numbered shield per card, silver or gold, in place of the old steel plaque,
 * its stars and the Tier 7 halo. Spec: docs/superpowers/specs/2026-12-01-card-frames-tier-shields-design.md.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { act } from 'react';
import { mount, type Mounted } from './renderedText.mount';
import { Card, type CardView } from './Card';
import { boardTierBadgesOn, setBoardTierBadgesOn } from './boardTierBadges';
import { TIER_BADGE_STYLES, setTierBadgeStyle, tierBadgeStyle } from './tierBadgeStyle';
import { existsSync } from 'node:fs';

const view = (over: Partial<CardView> = {}): CardView => ({
  name: 'Test', cardId: 'ce3_seer', tribe: 'neutral', attack: 2, health: 2, keywords: [], text: '', tier: 3, baseAttack: 2, baseHealth: 2, ...over,
} as CardView);

let m: Mounted | null = null;
afterEach(() => { m?.unmount(); m = null; });
const badges = (sel: string): Element[] => [...m!.container.querySelectorAll(sel)];

// R-TIER-BADGE-STYLE-01 (owner 2026-12-03): "we are going to create medallion options for players to select from in the
// settings menu": the numbered shields (default), orbs, horizontal plates and pip shields.
describe('the tier medallion style setting', () => {
  afterEach(() => { setTierBadgeStyle('shield'); });

  it('defaults to the numbered shield and switches every card live, saved on this device', () => {
    localStorage.removeItem('ascent.tierBadgeStyle');
    expect(tierBadgeStyle()).toBe('shield');
    m = mount(<Card card={view({ tier: 4 })} />);
    const src = (): string => badges('img.tiershield')[0]!.getAttribute('src')!;
    expect(src()).toContain('frames/tier/silver-4.webp');
    act(() => { setTierBadgeStyle('orb'); });
    expect(src()).toContain('frames/tier-orb/silver-4.webp');
    expect(badges('img.tiershield')[0]!.getAttribute('data-tstyle')).toBe('orb');
    expect(localStorage.getItem('ascent.tierBadgeStyle')).toBe('orb');
    act(() => { setTierBadgeStyle('plate'); });
    expect(src()).toContain('frames/tier-plate/silver-4.webp');
    act(() => { setTierBadgeStyle('metal'); });
    expect(src()).toContain('frames/tier-metal/silver-4.webp');
    act(() => { setTierBadgeStyle('pip'); });
    expect(src()).toContain('frames/tier-pip/silver-4.webp');
    act(() => { setTierBadgeStyle('shield'); });
    expect(src()).toContain('frames/tier/silver-4.webp');
    expect(localStorage.getItem('ascent.tierBadgeStyle')).toBeNull();
  });

  it('the Tier 5+ aura carries the style, so the plate gets its own wide glow', () => {
    setTierBadgeStyle('plate');
    m = mount(<Card card={view({ tier: 6 })} />);
    expect(badges('.tieraura')[0]!.getAttribute('data-tstyle')).toBe('plate');
    const css = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'styles.css'), 'utf8');
    expect(css).toContain('.tieraura[data-tstyle="plate"] .ta-glow, .tieraura[data-tstyle="plate"] .ta-boost {\n  inset: calc(var(--ccw) * var(--ta-reach-v)) var(--ta-reach-h);');
    expect(css).toContain('.card.compact .tierbadge.tieraura[data-tstyle="plate"] {\n  width: calc(var(--ccw) * var(--tier-plate-w, 0.76)); aspect-ratio: 600 / 182;');
  });

  it('the Gold cost coin sits over the medallion, a discounted minion coin included', () => {
    setTierBadgeStyle('plate');
    m = mount(<Card card={view({ cost: 2, costChanged: true })} />); // a minion off its flat 3 shows its coin
    expect(badges('.cost.discount')).toHaveLength(1);
    const css = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'styles.css'), 'utf8');
    expect(css).toContain('.card .cost { z-index: 8; }'); // over the medallion (z 7) and its aura (z 6)
    expect(css).toMatch(/\.card\.compact img\.tierbadge\.tiershield \{[^}]*z-index: 7;/);
  });

  it('a Gilded card wears the gold art of the chosen style', () => {
    setTierBadgeStyle('pip');
    m = mount(<Card card={view({ tier: 6, golden: true })} />);
    expect(badges('img.tiershield')[0]!.getAttribute('src')).toContain('frames/tier-pip/gilded-6.webp');
  });

  it('the Shop warband medallion follows the style too, and the board seat ignores it', () => {
    setTierBadgeStyle('orb');
    setBoardTierBadgesOn(true);
    try {
      m = mount(<Card card={view()} onBoard shopWarband />);
      expect(badges('img.tiershield')[0]!.getAttribute('src')).toContain('frames/tier-orb/silver-3.webp');
      m.unmount(); m = mount(<Card card={view()} onBoard />);
      expect(badges('img.tierbadge')).toHaveLength(0);
      expect(badges('span.tierseat')).toHaveLength(1);
    } finally { setBoardTierBadgesOn(false); }
  });

  it('every style ships silver and gilded art for Tiers 1 to 7, plus its settings preview', () => {
    const pub = join(dirname(fileURLToPath(import.meta.url)), '../../../apps/web/public/frames');
    const dirOf = { shield: 'tier', metal: 'tier-metal', orb: 'tier-orb', plate: 'tier-plate', pip: 'tier-pip' } as const;
    for (const st of TIER_BADGE_STYLES) {
      for (const metal of ['silver', 'gilded']) for (let t = 1; t <= 7; t++) expect(existsSync(join(pub, dirOf[st], `${metal}-${t}.webp`))).toBe(true);
      expect(existsSync(join(pub, 'tier-preview', `${st}.webp`))).toBe(true);
    }
  });

  it('the picker is in both settings menus', () => {
    const here = dirname(fileURLToPath(import.meta.url));
    for (const f of ['EscMenu.tsx', 'partyHome/pages/PhSettings.tsx']) {
      const text = readFileSync(join(here, f), 'utf8');
      expect(text).toContain('TIER_BADGE_STYLES.map(');
      expect(text).toContain('setTierBadgeStyle(st)');
    }
  });
});

describe('the tier badge', () => {
  it('shows one shield for the tier', () => {
    m = mount(<Card card={view()} />);
    const imgs = badges('img.tierbadge');
    expect(imgs).toHaveLength(1);
    expect(imgs[0]!.className).toContain('tiershield');
    expect(imgs[0]!.getAttribute('src')).toContain('frames/tier/silver-3.webp');
    expect(imgs[0]!.getAttribute('data-tier')).toBe('3');
    expect(badges('.tierglow, .tierplate, .tierstars')).toHaveLength(0);
  });

  it('a Gilded card wears the gold shield', () => {
    m = mount(<Card card={view({ golden: true, tier: 7 })} />);
    expect(badges('img.tiershield')[0]!.getAttribute('src')).toContain('frames/tier/gilded-7.webp');
  });

  it('a card with no tier has no badge', () => {
    m = mount(<Card card={view({ tier: undefined })} />);
    expect(badges('.tierbadge')).toHaveLength(0);
  });

  it('a tier outside 1 to 7 keeps the text pill', () => {
    m = mount(<Card card={view({ tier: 9 })} />);
    expect(badges('img.tierbadge')).toHaveLength(0);
    expect(badges('span.tierbadge')[0]!.textContent).toBe('Tier 9');
  });

  // R-TIER-BADGE-BOARD-01 (owner 2026-12-01): "these tier badges do not need to show when the unit is played on the
  // board, for both shop and combat phase". A board minion keeps an UNPAINTED seat of the same size in the same
  // place, so the FX that anchor to the tier (damage formation, quest emblem) stand where the badge would be.
  it('on a board: no image, an unpainted seat in the same place', () => {
    m = mount(<Card card={view()} onBoard />);
    expect(badges('img.tierbadge')).toHaveLength(0);
    const seat = badges('span.tierbadge.tierseat');
    expect(seat).toHaveLength(1);
    expect(seat[0]!.getAttribute('aria-hidden')).toBe('true');
    expect(seat[0]!.textContent).toBe('');
    expect(badges('.tierbadge')).toHaveLength(1);
  });

  it('a board Taunt minion has the seat too', () => {
    m = mount(<Card card={view({ keywords: ['T'] })} onBoard />);
    expect(badges('img.tierbadge')).toHaveLength(0);
    expect(badges('span.tierbadge.tierseat')).toHaveLength(1);
  });

  // R-TIER-BADGE-BOARD-02 (owner 2026-12-02): "create a togglable setting for players to turn on the tier medallions for
  // their warband minions or off (like we have now)". Off by default (the board as it shipped); on, a board minion wears
  // the Shop's medallion, Tier 5+ aura included, and the switch applies live.
  it('the board medallion setting: off by default, on shows the Shop medallion on the Shop warband, live', () => {
    try {
      localStorage.removeItem('ascent.boardTierBadges');
      expect(boardTierBadgesOn()).toBe(false);
      m = mount(<Card card={view({ tier: 6 })} onBoard shopWarband />);
      expect(badges('img.tierbadge')).toHaveLength(0);
      expect(badges('.tieraura')).toHaveLength(0);
      act(() => { setBoardTierBadgesOn(true); });
      const img = badges('img.tierbadge.tiershield');
      expect(img).toHaveLength(1);
      expect(img[0]!.getAttribute('src')).toContain('frames/tier/silver-6.webp');
      expect(badges('.tieraura')).toHaveLength(1);
      expect(badges('.tierseat')).toHaveLength(0);
      expect(localStorage.getItem('ascent.boardTierBadges')).toBe('1');
      act(() => { setBoardTierBadgesOn(false); });
      expect(badges('img.tierbadge')).toHaveLength(0);
      expect(badges('span.tierbadge.tierseat')).toHaveLength(1);
      expect(localStorage.getItem('ascent.boardTierBadges')).toBeNull();
    } finally { setBoardTierBadgesOn(false); }
  });

  // owner 2026-12-02: "just in shop on tohe players warband when they play them". Any other board card (combat units, the
  // foe, end screens) keeps the bare seat with the switch on.
  it('the setting dresses only the Shop warband: other board cards keep the seat', () => {
    try {
      setBoardTierBadgesOn(true);
      m = mount(<Card card={view({ tier: 6 })} onBoard />);
      expect(badges('img.tierbadge')).toHaveLength(0);
      expect(badges('.tieraura')).toHaveLength(0);
      expect(badges('span.tierbadge.tierseat')).toHaveLength(1);
    } finally { setBoardTierBadgesOn(false); }
    const here = dirname(fileURLToPath(import.meta.url));
    const recruit = readFileSync(join(here, 'Recruit.tsx'), 'utf8');
    expect(recruit.match(/\bshopWarband\b/g)).toHaveLength(2); // the warband row + the board drag
    expect(recruit).toContain("onBoard={drag.source === 'board'} shopWarband={drag.source === 'board'}");
    expect(readFileSync(join(here, 'Unit.tsx'), 'utf8')).not.toContain('shopWarband'); // combat never
  });

  it('the switch is in both settings menus', () => {
    const here = dirname(fileURLToPath(import.meta.url));
    for (const f of ['EscMenu.tsx', 'partyHome/pages/PhSettings.tsx']) {
      const text = readFileSync(join(here, f), 'utf8');
      expect(text).toContain('label="Board tier medallions"');
      expect(text).toContain('setBoardTierBadgesOn(!boardTiersOn)');
    }
  });

  it('a board card with no tier has no seat', () => {
    m = mount(<Card card={view({ tier: undefined })} onBoard />);
    expect(badges('.tierbadge')).toHaveLength(0);
  });

  it('every board render passes onBoard', () => {
    const here = dirname(fileURLToPath(import.meta.url));
    const src = (f: string): string => readFileSync(join(here, f), 'utf8');
    /** Every <Card in the file is a board card. */
    const allCardsOnBoard = (f: string): void => {
      const text = src(f);
      const all = text.match(/<Card\s/g) ?? [];          // a rendered card (a `<Card>` named in a comment has no props)
      const onBoard = text.match(/<Card\s[^>]*\bonBoard\b/g) ?? [];
      expect(all.length, f).toBeGreaterThan(0);
      expect(onBoard.length, f).toBe(all.length);
    };
    for (const f of ['Unit.tsx', 'StoredTeam.tsx', 'LadderBits.tsx', 'EndScreen.tsx', 'gauntlet/GauntletEndScreen.tsx']) allCardsOnBoard(f);
    const recruit = src('Recruit.tsx');
    expect(recruit).toContain("onBoard={drag.source === 'board'}");
    const warband = recruit.slice(recruit.indexOf('className="row warband"'));
    expect(warband.slice(0, 4000)).toMatch(/<Card\b[^>]*\bonBoard\b/);
  });

  // LAST: a failed load flips a module-level flag so the missing image is not re-requested by every card.
  it('falls back to the text pill when the image fails to load', () => {
    m = mount(<Card card={view()} />);
    act(() => { badges('img.tiershield')[0]!.dispatchEvent(new Event('error')); });
    expect(badges('img.tierbadge')).toHaveLength(0);
    expect(badges('span.tierbadge')[0]!.textContent).toBe('Tier 3');
  });
});

