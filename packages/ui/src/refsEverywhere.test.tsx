// @vitest-environment jsdom
/**
 * R-REFS-EVERYWHERE-01 (owner 2027-01-01: "you actually don't see the equip card also on hovering over the unit ... it's
 * extremely important that the player has all of the information available to them without having to navigate"): anything that
 * names, gives, makes or casts a card shows it, on every screen.
 */
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ALL_CARDS, CARD_INDEX, EPIC_RUNES, EQUIPMENT_INDEX, RUNES } from '@game/content';
import { Card, type CardView } from './Card';
import { branchCardIds, grantedEquipmentIds, namedCardIds, pickOnePoolsFor, relatedCardIds, spotRefs } from './cardRefs';
import { NamedCardsLayer } from './NamedCardsLayer';
import { refPopupFitScale } from './refPreviewPlacement';
import { cardRefViews, MAX_REFS, runeRefViews, spotRefViews } from './refViews';
import './Recruit'; // hands refViews its live builders, as the game does
import { mount, type Mounted } from './renderedText.mount';

const view = (id: string, x: Partial<CardView> = {}): CardView => {
  const c = CARD_INDEX[id]!;
  return { name: c.name, cardId: id, tribe: c.tribe, attack: c.attack, health: c.health, keywords: [], text: c.text, ...x } as CardView;
};
const names = (): string[] => [...document.querySelectorAll('.cardref .card')].map((c) => c.textContent ?? '');

describe('which cards', () => {
  const equips = ALL_CARDS.filter((c) => grantedEquipmentIds(c.id).length > 0);

  it('every Equip minion shows its Equipment first, as a card with its price and rule', () => {
    expect(equips.length).toBeGreaterThan(20);
    for (const c of equips) {
      const id = grantedEquipmentIds(c.id)[0]!;
      const [first] = cardRefViews(view(c.id));
      expect([c.id, first!.cardId, first!.name, first!.cost]).toEqual([c.id, `equipment:${id}`, EQUIPMENT_INDEX[id]!.name, EQUIPMENT_INDEX[id]!.baseCost]);
      expect(first!.text.length).toBeGreaterThan(5);
    }
  });

  it('a Gilded Equip minion shows the Gilded Equipment, at its own price', () => {
    const [plain] = cardRefViews(view('k_lapidary')), [gilded] = cardRefViews(view('k_lapidary', { golden: true }));
    expect([plain!.cost, gilded!.cost]).toEqual([2, 1]);
    expect(gilded!.golden).toBe(true);
  });

  it('a card named by its printed name is found, never itself, never one it only excludes', () => {
    expect(namedCardIds('Get a **Gold Pouch** and 2 **Staff of Guels**.').map((id) => CARD_INDEX[id]!.name)).toEqual(['Gold Pouch', 'Staff of Guel']);
    expect(namedCardIds('Get a copy of the last **Shop spell**. (Except Tune-Up)')).toEqual([]);
    for (const c of ALL_CARDS) expect(relatedCardIds(c.id), c.id).not.toContain(c.id);
  });

  it('a Choose One option shows only its own cards', () => {
    const cutter = CARD_INDEX['k_veinbreaker']!;
    expect(branchCardIds(cutter, 0)).toEqual(['ruby']);
    expect(branchCardIds(cutter, 1)).toEqual([]); // its Special Ruby is drawn from the group
  });

  it('a group gets one card each, and a Duos card never stands for a Whisper', () => {
    expect(pickOnePoolsFor('After you cast a **Dwarven Ale**, get a random **Whisper**.', [])).toHaveLength(2);
    expect(pickOnePoolsFor('Get a random **Whisper**.', [])[0]!.some((id) => CARD_INDEX[id]!.name === 'Pass')).toBe(false);
  });

  it('no preview shows the same card twice, or more than there is room for', () => {
    for (const r of [...RUNES, ...EPIC_RUNES]) {
      const shown = runeRefViews(r).map((v) => v.name);
      expect(new Set(shown).size, r.id).toBe(shown.length);
      expect(shown.length, r.id).toBeLessThanOrEqual(MAX_REFS);
    }
    for (const c of ALL_CARDS) expect(cardRefViews(view(c.id)).length, c.id).toBeLessThanOrEqual(MAX_REFS);
  });

  it('a hero power, a rune and an Equipment on the HUD name their cards', () => {
    expect(spotRefs('hero:midas').ids.map((x) => CARD_INDEX[x.id]!.name)).toContain('Gold Pouch');
    expect(spotRefViews('equip:chisel').map((v) => v.cardId)).toEqual(['ruby']);
    expect(spotRefViews('rune:rune_lassoing').map((v) => v.name)).toEqual(expect.arrayContaining(['Lasso']));
    expect(spotRefViews('hero:nobody rune:nothing')).toEqual([]);
  });
});

describe('on screen', () => {
  let m: Mounted | null = null;
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { m?.unmount(); m = null; vi.useRealTimers(); });
  const rest = (el: Element): void => {
    act(() => { el.dispatchEvent(new MouseEvent('mouseover', { bubbles: true })); });
    act(() => { vi.advanceTimersByTime(600); });
  };

  it('a screen that hands a card no list still shows the cards it names', () => {
    m = mount(<Card card={view('k_jewelsmith')} forceFull plated />);
    expect(names()).toEqual([]);
    rest(m.container.querySelector('.card')!);
    expect(names().join(' ')).toMatch(/Chisel.*Ruby/);
  });

  it('a HUD spot floats the cards it names, and takes them away when the pointer leaves', () => {
    m = mount(<><div id="spot" data-refs="hero:midas"><i>power</i></div><NamedCardsLayer /></>);
    const spot = document.querySelector('#spot')!;
    rest(spot.firstElementChild!);
    expect(names().join(' ')).toContain('Gold Pouch');
    act(() => { spot.dispatchEvent(new MouseEvent('pointerout', { bubbles: true, relatedTarget: document.body })); });
    expect(names()).toEqual([]);
  });

  it('a chain too wide for either side is drawn a little smaller, never under 0.7', () => {
    const at = { anchorLeft: 800, anchorRight: 1100, viewportW: 1920 };
    expect(refPopupFitScale({ ...at, w: 700 })).toBe(1);
    expect(refPopupFitScale({ ...at, w: 900 })).toBeCloseTo(803 / 900);
    expect(refPopupFitScale({ ...at, w: 1400 })).toBe(1);
  });
});

/** THE GUARD: a component that prints a rune's, quest's or hero power's rule must also say which cards it names. */
describe('no screen forgets', () => {
  /** Files that print a rule but are never what is hovered. */
  const NOT_A_SPOT: Record<string, string> = {
    'runeTipBody.tsx': 'the body of a tip; the badge that opens it carries the refs',
    'QaWorkbench.tsx': 'developer tool',
    'hero-select/HeroPowerLine.tsx': 'a line inside the hero card, which carries the refs',
    'rossler/RosslerFaces.tsx': 'picks a face of one power; no face names a card',
  };
  it('every component that prints a rule carries its cards (`data-refs`, or a Card / RuneCard, which find their own)', () => {
    const bare: string[] = [];
    const walk = (dir: string): void => {
      for (const e of readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, e.name);
        if (e.isDirectory()) { walk(full); continue; }
        if (!e.name.endsWith('.tsx') || e.name.includes('.test.')) continue;
        const src = readFileSync(full, 'utf8');
        if (!/power\.text|[rR]une\.text|heroPowerText|RosslerRuleText|QUEST_INDEX\[/.test(src)) continue;
        const rel = path.relative(__dirname, full).split(path.sep).join('/');
        if (!/data-refs|runeRefViews|<Card\b|<RuneCard\b/.test(src) && !NOT_A_SPOT[rel]) bare.push(rel);
      }
    };
    walk(__dirname);
    expect(bare).toEqual([]);
  });
});
