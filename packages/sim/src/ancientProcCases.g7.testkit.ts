/** Ancient trigger proc cases, group 7 (R-FX-ANCIENT-PROC-01): see `ancientProcs.test.ts`. Tobin: each hero Quest bursts
 *  once as it completes. */
import type { RunState } from './index';
import { reduce } from './index';
import type { AncientId } from './ancients';
import { body, fight, foes, pickedRun, shopProcs, type ProcCase } from './ancientProcs.testkit';

const at = (id: AncientId, heroQuest: Record<string, unknown>, over: Partial<RunState> = {}): RunState => {
  const s = pickedRun('tobin', id, over);
  return { ...s, ancients: { ...s.ancients!, heroQuest } } as RunState;
};
const buy = (s: RunState): number => shopProcs({ ...s, shop: [{ uid: 'o', cardId: 'sandbag' }] } as RunState, { type: 'buy', uid: 'o' }).procs;
const wall = (uid: string) => body(uid, 'sandbag', { attack: 1, health: 900 });

export const CASES: ProcCase[] = [
  { hero: 'tobin', ancient: 'death', phase: 'shop', fires: 1, note: 'the 9th buy', run: () => buy(at('death', { n: 8 })) },
  { hero: 'tobin', ancient: 'death', phase: 'combat', fires: 1, note: 'the first Echo of the fight only',
    run: () => fight(at('death', { n: 9, done: true }, { board: [body('a', 'pack'), body('b', 'pack')] }), foes(1, 100, 100000)).procs },
  { hero: 'tobin', ancient: 'fortune', phase: 'shop', fires: 1, note: 'the 6th Shop spell',
    run: () => shopProcs(at('fortune', { n: 5 }, { board: [wall('a')], hand: [body('g', 'emberpouch')] }), { type: 'play', uid: 'g' }).procs },
  { hero: 'tobin', ancient: 'war', phase: 'shop', fires: 1, note: 'the 10th attack, counted as the fight settles',
    run: () => { const f = fight(at('war', { n: 9 }, { board: [wall('a')] })).s; return (reduce(f, { type: 'resolveCombat' }).ancients?.procs ?? 0); } },
  { hero: 'tobin', ancient: 'genesis', phase: 'shop', fires: 1, note: 'the 12th minion played',
    run: () => shopProcs(at('genesis', { n: 11 }, { hand: [body('h', 'sandbag')] }), { type: 'play', uid: 'h' }).procs },
  { hero: 'tobin', ancient: 'time', phase: 'shop', fires: 1, note: 'the 5th minion bought', run: () => buy(at('time', { n: 4 }, { board: [wall('a')] })) },
  { hero: 'tobin', ancient: 'bonds', phase: 'shop', fires: 1, note: 'the last missing type',
    run: () => { const s = pickedRun('tobin', 'bonds'); const [t, ...rest] = s.tribes.filter((x) => x !== 'neutral');
      return shopProcs({ ...s, hand: [body('h', 'sandbag', { addedTribes: [t!] })], ancients: { ...s.ancients!, heroQuest: { n: 4, types: rest } } } as RunState, { type: 'play', uid: 'h' }).procs; } },
];
