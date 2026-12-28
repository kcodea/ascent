// @vitest-environment jsdom
/** R-FX-GOLDEN-ALE-01: a Golden Ale pays its own coins from every source, and an enemy's never reach your Gold. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { playDef } from '../fx/playDef';
import { playCastAtSource, playCombatSpellCastFx, playRecordedCastFx, resetSpellCastSoundGate } from '../fx/spellCastFx';
import { printedGold } from './coinFx';
import { setCastPreviewValue } from '../castPreviewConfig';

vi.mock('../fx/playDef', () => ({ playDef: vi.fn(() => () => {}), canPlayDefs: vi.fn(() => true) }));
vi.mock('../fx/combatAnchors', () => ({ anchorsForUnits: vi.fn(() => ({ source: { x: 500, y: 500 }, target: { x: 500, y: 500 } })) }));
vi.mock('../sfx', () => ({ sfx: new Proxy({} as Record<string, unknown>, { get: (t, k: string) => (t[k] ??= vi.fn()) }) }));

const paid = (): unknown[] => vi.mocked(playDef).mock.calls.filter((c) => c[0] === 'coin-ale').map((c) => c[2]?.coins);
const mount = (cls: string, set: Record<string, string>): void => {
  const el = document.createElement('div'); el.className = cls; Object.assign(el.dataset, set);
  el.getBoundingClientRect = () => ({ left: 40, top: 10, width: 40, height: 40, right: 80, bottom: 50, x: 40, y: 10, toJSON: () => ({}) }) as DOMRect;
  const rail = document.createElement('div'); rail.className = 'questbadges'; rail.append(el); document.body.append(rail);
};
beforeEach(() => { vi.mocked(playDef).mockClear(); resetSpellCastSoundGate(); setCastPreviewValue('runeFlourishOn', 0); document.body.innerHTML = ''; });

describe('Golden Ale coins, by source', () => {
  it('a rune: what is printed, or doubled when it repeats a cast Edward doubled', () => {
    mount('runebadge', { sourceId: 'rune_shared_pour' });
    const cast = { source: { kind: 'rune' as const, id: 'rune_shared_pour' }, spellId: 'wo_mine', phase: 'recruit' as const };
    playRecordedCastFx([cast], 'recruit');
    playRecordedCastFx([{ ...cast, mag: 2 }], 'recruit');
    expect(paid()).toEqual([expect.objectContaining({ gold: 2 }), expect.objectContaining({ gold: 4 })]);
  });
  it('a minion: the printed Gold, which `playDef` pays when no amount is given', () => {
    mount('card', { uid: 'p' });
    playRecordedCastFx([{ source: { kind: 'minion', uid: 'p' } as never, spellId: 'wo_mine', phase: 'recruit' }], 'recruit');
    expect(paid()).toEqual([undefined]);
    expect(printedGold('wo_mine')).toBe(2);
  });
  it('a fight: yours fly, an enemy\'s melt', () => {
    playCombatSpellCastFx([{ source: 'm0', spellId: 'wo_mine', side: 'player' } as never]);
    playCombatSpellCastFx([{ source: 'e0', spellId: 'wo_mine', side: 'enemy' } as never]);
    expect(paid()).toEqual([{ gold: 2, theirs: false }, { gold: 2, theirs: true }]);
  });
  it('no other Ale has coins', () => {
    playCastAtSource('wo_reinforcement', { x: 1, y: 1 }, null, undefined, { gold: 2 });
    expect(vi.mocked(playDef).mock.calls[0]?.[2]).not.toHaveProperty('coins');
  });
});
