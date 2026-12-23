// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { CARD_INDEX } from '@game/content';
import { createRun, type BoardCard, type RunState } from '@game/sim';
import { mount, type Mounted } from './renderedText.mount';
import { DiscoverDialog } from './discoverEntrance/DiscoverDialog';
import { completesTriple, discoverTriples } from './tripleHint';

// R-TRIPLE-HINT-DISCOVER-01: a Discover option that completes a triple wears the Shop's hint, by the Shop's rule.
const [A, B, C] = Object.values(CARD_INDEX).filter((c) => !c.spell && !c.ruby && !c.token && !c.noTriple && !c.noGild).slice(0, 3).map((c) => c.id) as [string, string, string];
const card = (uid: string, cardId: string, extra: Partial<BoardCard> = {}): BoardCard => ({ uid, cardId, tribe: CARD_INDEX[cardId]!.tribe, attack: 1, health: 1, keywords: [], golden: false, ...extra });
const run = (extra: Partial<RunState>): RunState => ({ ...createRun(7), board: [], hand: [], shop: [], discover: [A, B, C], ...extra });
let m: Mounted | null = null;
afterEach(() => { m?.unmount(); m = null; });

describe('the triple hint on a Discover option (R-TRIPLE-HINT-DISCOVER-01)', () => {
  it('marks only the option whose copy completes the triple, counting board and hand', () => {
    expect(discoverTriples(run({ board: [card('1', B)], hand: [card('2', B), card('3', A)] }))).toEqual([false, true, false]);
  });
  it('one copy is enough when this run Gilds at two', () => {
    expect(discoverTriples(run({ board: [card('1', B)], runeTwinGilding: true }))).toEqual([false, true, false]);
  });
  it('leaves out Gilded and locked copies', () => {
    expect(discoverTriples(run({ board: [card('1', B), card('2', B, { golden: true })] }))[1]).toBe(false);
    expect(discoverTriples(run({ board: [card('1', B)], hand: [card('2', B, { lockedUntilTier: 7 })] }))[1]).toBe(false);
  });
  it('says nothing for a pick that lands Gilded, locked or in the Shop', () => {
    const held = [card('1', B), card('2', B)];
    expect(discoverTriples(run({ board: held, discoverGolden: true }))[1]).toBe(false);
    expect(discoverTriples(run({ board: held, discoverLockTier: 7 }))[1]).toBe(false);
    expect(discoverTriples(run({ board: held, shop: [card('s', A)] as RunState['shop'], discoverIntoShopUid: 's' }))[1]).toBe(false);
  });
  it('never marks a spell', () => {
    const spell = Object.values(CARD_INDEX).find((c) => c.spell)!.id;
    expect(completesTriple(run({ hand: [card('1', spell), card('2', spell)] }))(spell)).toBe(false);
  });
  it('the dialog draws the gold arrows on that option alone', () => {
    const view = (id: string): Parameters<typeof DiscoverDialog>[0]['cards'][number] => { const c = CARD_INDEX[id]!; return { name: c.name, cardId: id, tribe: c.tribe, attack: 1, health: 1, keywords: [], text: '', tier: c.tier }; };
    m = mount(<DiscoverDialog ids={[A, B, C]} cards={[A, B, C].map(view)} triples={[false, true, false]} onPick={() => {}} occasion={null} />);
    expect([...m.container.querySelectorAll('.disc-slot')].map((s) => !!s.querySelector('.card.tripready .triparrows'))).toEqual([false, true, false]);
  });
});
