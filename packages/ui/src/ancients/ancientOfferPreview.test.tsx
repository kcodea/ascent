// @vitest-environment jsdom
/**
 * R-ANCIENT-OFFER-PREVIEW-01 (owner 2026-12-09: "kindness's ancients should showcase the gift when hovering on them
 * as an option"). An Ancient option whose text names a card floats that card beside it on hover, in the awakening's
 * choice; an option that names no card opens nothing.
 */
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CARD_INDEX } from '@game/content';
import { ANCIENT_PAIRINGS, ANCIENT_IDS, ancientOfferCardIds, createRun, enableAncients, type AncientId, type RunState } from '@game/sim';
import { mount, type Mounted } from '../renderedText.mount';
import type { CardView } from '../Card';
import { AncientOfferOverlay } from './AncientOffer';
import { setAwakenStage } from './ancientsFx';

vi.hoisted(() => {
  HTMLCanvasElement.prototype.getContext = (() => null) as unknown as HTMLCanvasElement['getContext'];
  // jsdom has no Web Animations: the reveal's one-shot beats animate through this no-op.
  const anim = { cancel: () => undefined, finished: Promise.resolve(), onfinish: null };
  Element.prototype.animate = (() => anim) as unknown as Element['animate'];
  Element.prototype.getAnimations = (() => []) as unknown as Element['getAnimations'];
});

const offerRun = (offer: AncientId[]): RunState => {
  const r = enableAncients({ ...createRun(7, 'kindness'), phase: 'recruit' } as RunState);
  return { ...r, ancients: { ...r.ancients!, points: r.ancients!.cost, offer, offerSeq: 1, awakenedWave: 1 } } as RunState;
};
/** A plain view of the card (the live chain is Recruit's; this test pins the hover, not the numbers). */
const view = (cardId: string): CardView | null => {
  const d = CARD_INDEX[cardId];
  return d ? { name: d.name, cardId: d.id, tribe: d.tribe, attack: d.attack, health: d.health, keywords: [...d.keywords], text: d.text, tier: d.tier, spell: d.spell, cost: d.cost, baseAttack: d.attack, baseHealth: d.health } : null;
};

let m: Mounted | null = null;
beforeEach(() => { vi.useFakeTimers(); setAwakenStage('idle', 0); });
afterEach(() => { m?.unmount(); m = null; vi.useRealTimers(); document.body.className = ''; });

const open = (offer: AncientId[]): HTMLElement[] => {
  act(() => { setAwakenStage('reveal', 1); });
  m = mount(<AncientOfferOverlay held={false} run={offerRun(offer)} dispatch={() => undefined} cardView={view} />);
  act(() => { vi.advanceTimersByTime(20000); }); // the emergence plays through: every option is present
  return Array.from(document.querySelectorAll<HTMLElement>('.anc-offer .anc-card'));
};
const hover = (el: HTMLElement): void => {
  act(() => { el.dispatchEvent(new MouseEvent('mouseover', { bubbles: true })); });
  act(() => { vi.advanceTimersByTime(300); });
};
const leave = (el: HTMLElement): void => { act(() => { el.dispatchEvent(new MouseEvent('mouseout', { bubbles: true })); }); };
const shownNames = (): string[] => Array.from(document.querySelectorAll('.anc-ref .card .name, .anc-ref .card .cname, .anc-ref .card')).map((e) => e.textContent ?? '');

describe('R-ANCIENT-OFFER-PREVIEW-01: an Ancient option previews the card it names', () => {
  it('Kindness: Death, War and Fortune name their Gift; Genesis, Time and Bonds name none', () => {
    expect(ancientOfferCardIds('kindness', 'death')).toEqual(['gift_grave_invitation']);
    expect(ancientOfferCardIds('kindness', 'war')).toEqual(['gift_regalia']);
    expect(ancientOfferCardIds('kindness', 'fortune')).toEqual(['gift_allowance']);
    expect(ancientOfferCardIds('kindness', 'genesis')).toEqual([]);
    expect(ancientOfferCardIds('kindness', 'time')).toEqual([]);
  });

  it('every card a pairing hands over or casts is previewed, for every hero (no second list to forget)', () => {
    for (const [heroId, byAncient] of Object.entries(ANCIENT_PAIRINGS)) {
      for (const id of ANCIENT_IDS) {
        const named = (byAncient[id]?.effects ?? []).flatMap((e) => {
          const x = e as { cardId?: string; spellId?: string };
          return [x.cardId, x.spellId].filter((c): c is string => typeof c === 'string' && !!CARD_INDEX[c]);
        });
        expect(ancientOfferCardIds(heroId, id), `${heroId} × ${id}`).toEqual([...new Set(named)]);
      }
    }
  });

  it('hovering the Death option floats the Grave Invitation; leaving closes it', () => {
    const cards = open(['death', 'genesis', 'war']);
    expect(cards).toHaveLength(3);
    expect(document.querySelector('.anc-ref')).toBeNull();
    hover(cards[0]!);
    expect(document.querySelector('.anc-ref')).not.toBeNull();
    expect(shownNames().join(' ')).toContain(CARD_INDEX['gift_grave_invitation']!.name);
    leave(cards[0]!);
    expect(document.querySelector('.anc-ref')).toBeNull();
    hover(cards[2]!);
    expect(shownNames().join(' ')).toContain(CARD_INDEX['gift_regalia']!.name);
  });

  it('an option that names no card opens nothing', () => {
    const cards = open(['death', 'genesis', 'war']);
    hover(cards[1]!);
    expect(document.querySelector('.anc-ref')).toBeNull();
  });
});
