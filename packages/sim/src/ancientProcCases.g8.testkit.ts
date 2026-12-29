/** Ancient trigger proc cases, group 8 (R-FX-ANCIENT-PROC-01): see `ancientProcs.test.ts`. The heroes brought back 2026-12-29:
 *  Fibbsy, Tiff, Runesmith, Guardian (`runeguard`), Harlan, Odelle. */
import { CARD_INDEX, EPIC_RUNES, RUNES } from '@game/content';
import type { RunState } from './index';
import { body, eotAncientBeats, fight, foes, pickedRun, shopProcs, shopProcsOver, sotProcsAfterFight, type ProcCase } from './ancientProcs.testkit';
import { destroyMinionInShop, makeContext } from './recruit';

const plain = (c: (typeof CARD_INDEX)[string]) => !!c && !c.spell && !c.ruby && !c.token && c.effects.length === 0 && c.keywords.length === 0 && !c.universalTribe;
const NEUTRALS = Object.values(CARD_INDEX).filter((c) => plain(c) && c.tribe === 'neutral' && !c.tribe2 && !c.henchman).map((c) => c.id);
const N = (i: number): string => NEUTRALS[i % NEUTRALS.length]!;
const frail = (n: number): RunState['board'] => Array.from({ length: n }, (_, i) => body(`f${i}`, N(i), { attack: 1, health: 1 }));
const offer = (uid: string, cardId: string): RunState['shop'][number] => ({ uid, cardId } as RunState['shop'][number]);
/** Owned runes by id alone (their effects are not wired in, so nothing but the count moves). */
export const TWO_RUNES = RUNES.slice(0, 2).map((r) => r.id);
export const THREE_RUNES = [...TWO_RUNES, EPIC_RUNES[0]!.id];
const DRAGON = 'd2_towncrier', BEAST = 'b2_packmother', KOBOLD = 's6_k_rookieminer', ECHO = 'k_faultline';

function shopDeaths(s: RunState, n: number): number {
  const c = structuredClone(s);
  const before = c.ancients?.procs ?? 0;
  for (let i = 0; i < n; i++) destroyMinionInShop(makeContext(c), c.board[0]!);
  return (c.ancients?.procs ?? 0) - before;
}
const combatDeaths = (s: RunState): number => fight(s, foes(s.wave, 100, 100000)).procs;
const strong = (n: number): RunState['board'] => Array.from({ length: n }, (_, i) => body(`s${i}`, N(i), { attack: 1, health: 500 }));
/** One Exhibition: a minion played between a Dragon and a Kobold (Death: a Beast, since its Echo minion is a Kobold). */
const exhibitions = (id: 'death' | 'fortune' | 'war' | 'genesis' | 'bonds', middle = BEAST): number => shopProcsOver(
  pickedRun('odelle', id, { board: [body('l', DRAGON), body('r', id === 'death' ? BEAST : KOBOLD)], hand: [body('m', middle)] }),
  [{ type: 'play', uid: 'm', toIndex: 1 }],
).procs;

export const CASES: ProcCase[] = [
  // ── FIBBSY ──
  { hero: 'fibbsy', ancient: 'death', phase: 'shop', fires: 2, note: 'six Shop deaths, Avenge (3)', run: () => shopDeaths(pickedRun('fibbsy', 'death', { board: frail(6) }), 6) },
  { hero: 'fibbsy', ancient: 'death', phase: 'combat', fires: 2, note: 'six deaths in the fight', run: () => combatDeaths(pickedRun('fibbsy', 'death', { board: frail(6) })) },
  {
    hero: 'fibbsy', ancient: 'war', phase: 'combat', fires: 1, note: 'one attacker with 2 of 3 attacks already counted makes one attack, the 3rd',
    run: () => { const s = pickedRun('fibbsy', 'war', { board: [body('a', N(0), { attack: 60, health: 500 })] }); return fight({ ...s, ancients: { ...s.ancients!, gorunAttacks: 2 } }, foes(s.wave, 1, 100)).procs; },
  },
  { hero: 'fibbsy', ancient: 'time', phase: 'eot', fires: 1, note: 'the End-of-Turn Rubies, one wave', run: () => eotAncientBeats(pickedRun('fibbsy', 'time', { board: strong(2) })) },
  {
    hero: 'fibbsy', ancient: 'bonds', phase: 'shop', fires: 2, note: 'two Rubies cast from hand',
    run: () => shopProcsOver(pickedRun('fibbsy', 'bonds', { board: strong(2), hand: [body('r1', 'ruby'), body('r2', 'ruby')] }), [{ type: 'play', uid: 'r1', targetUid: 's0' }, { type: 'play', uid: 'r2', targetUid: 's1' }]).procs,
  },
  // ── TIFF ──
  { hero: 'tiff', ancient: 'death', phase: 'shop', fires: 1, note: 'four Shop deaths, Avenge (4)', run: () => shopDeaths(pickedRun('tiff', 'death', { board: frail(5) }), 5) },
  { hero: 'tiff', ancient: 'death', phase: 'combat', fires: 1, note: 'five deaths in the fight', run: () => combatDeaths(pickedRun('tiff', 'death', { board: frail(5) })) },
  {
    hero: 'tiff', ancient: 'war', phase: 'combat', fires: 1, note: 'Start of Combat with 2 Dragons played',
    run: () => { const s = pickedRun('tiff', 'war', { board: [body('d', DRAGON, { health: 200 })] }); return fight({ ...s, ancients: { ...s.ancients!, dragonsPlayed: 2 } }).procs; },
  },
  { hero: 'tiff', ancient: 'time', phase: 'sot', fires: 1, note: 'the Start-of-Turn Dragon Discover', run: () => sotProcsAfterFight(pickedRun('tiff', 'time', { board: strong(1) })).procs },
  {
    hero: 'tiff', ancient: 'bonds', phase: 'shop', fires: 2, note: 'two Dragons played beside a Dragon',
    run: () => shopProcsOver(pickedRun('tiff', 'bonds', { board: [body('d', DRAGON)], hand: [body('h1', 'd2_mirrorwing'), body('h2', 's6_d2_chorus')] }), [{ type: 'play', uid: 'h1' }, { type: 'play', uid: 'h2' }]).procs,
  },
  // ── RUNESMITH ──
  { hero: 'runesmith', ancient: 'death', phase: 'combat', fires: 1, note: 'one Start of Combat fire, even when 3 runes trigger the Echo twice', run: () => fight(pickedRun('runesmith', 'death', { ownedRunes: THREE_RUNES, board: [body('e', ECHO, { health: 500 })] })).procs },
  { hero: 'runesmith', ancient: 'fortune', phase: 'eot', fires: 1, note: 'the End-of-Turn Gold', run: () => eotAncientBeats(pickedRun('runesmith', 'fortune', { ownedRunes: TWO_RUNES, board: strong(1) })) },
  { hero: 'runesmith', ancient: 'war', phase: 'combat', fires: 1, note: 'Start of Combat, 2 runes', run: () => fight(pickedRun('runesmith', 'war', { ownedRunes: TWO_RUNES, board: strong(2) })).procs },
  { hero: 'runesmith', ancient: 'genesis', phase: 'shop', fires: 1, note: 'the first action with 3 runes owned', run: () => shopProcs({ ...pickedRun('runesmith', 'genesis', { ownedRunes: TWO_RUNES, tier: 3 }), ownedRunes: THREE_RUNES }, { type: 'roll' }).procs },
  { hero: 'runesmith', ancient: 'time', phase: 'sot', fires: 1, note: 'the Start-of-Turn spells', run: () => sotProcsAfterFight(pickedRun('runesmith', 'time', { ownedRunes: TWO_RUNES, board: strong(1) })).procs },
  { hero: 'runesmith', ancient: 'bonds', phase: 'shop', fires: 1, note: 'a Dragon played beside a Dragon, then a Neutral', run: () => shopProcsOver(pickedRun('runesmith', 'bonds', { ownedRunes: TWO_RUNES, board: [body('d', DRAGON), body('n', N(0))], hand: [body('h', 'd2_mirrorwing'), body('h2', N(1))] }), [{ type: 'play', uid: 'h' }, { type: 'play', uid: 'h2' }]).procs },
  // ── GUARDIAN ──
  { hero: 'runeguard', ancient: 'death', phase: 'shop', fires: 2, note: 'six Shop deaths, Avenge (3)', run: () => shopDeaths(pickedRun('runeguard', 'death', { board: frail(7) }), 6) },
  { hero: 'runeguard', ancient: 'death', phase: 'combat', fires: 1, note: 'the third death Wards the body still standing; it dies fifth of five', run: () => combatDeaths(pickedRun('runeguard', 'death', { board: frail(5) })) },
  { hero: 'runeguard', ancient: 'war', phase: 'combat', fires: 1, note: 'Start of Combat', run: () => fight(pickedRun('runeguard', 'war', { ownedRunes: TWO_RUNES, board: strong(2) })).procs },
  { hero: 'runeguard', ancient: 'time', phase: 'sot', fires: 1, note: 'the Start-of-Turn Refreshes', run: () => sotProcsAfterFight(pickedRun('runeguard', 'time', { ownedRunes: TWO_RUNES, board: strong(1) })).procs },
  { hero: 'runeguard', ancient: 'bonds', phase: 'eot', fires: 1, note: 'one wave over a minion of each type', run: () => eotAncientBeats(pickedRun('runeguard', 'bonds', { ownedRunes: TWO_RUNES, board: [body('d', DRAGON), body('b', BEAST)] })) },
  // ── HARLAN ──
  { hero: 'harlan', ancient: 'death', phase: 'shop', fires: 1, note: 'five Shop deaths, Avenge (5)', run: () => shopDeaths(pickedRun('harlan', 'death', { board: frail(6) }), 6) },
  { hero: 'harlan', ancient: 'death', phase: 'combat', fires: 1, note: 'six deaths in the fight', run: () => combatDeaths(pickedRun('harlan', 'death', { board: frail(6) })) },
  ...(['war', 'genesis', 'bonds'] as const).map((ancient): ProcCase => ({
    hero: 'harlan', ancient, phase: 'shop', fires: 1, note: 'one Buyout',
    run: () => shopProcs(pickedRun('harlan', ancient, { board: [body('d', DRAGON)], shop: [offer('o0', N(0)), offer('o1', N(1))] }), { type: 'heroPower' } as never).procs,
  })),
  { hero: 'harlan', ancient: 'time', phase: 'eot', fires: 1, note: 'the End-of-Turn take', run: () => eotAncientBeats(pickedRun('harlan', 'time', { board: strong(1), shop: [offer('o0', N(0))] })) },
  // ── ODELLE ──
  { hero: 'odelle', ancient: 'death', phase: 'shop', fires: 1, note: 'an Echo minion played in the middle', run: () => exhibitions('death', ECHO) },
  { hero: 'odelle', ancient: 'fortune', phase: 'shop', fires: 1, note: 'one Exhibition', run: () => exhibitions('fortune') },
  { hero: 'odelle', ancient: 'war', phase: 'shop', fires: 1, note: 'one Exhibition', run: () => exhibitions('war') },
  { hero: 'odelle', ancient: 'genesis', phase: 'shop', fires: 1, note: 'the first Exhibition of the turn', run: () => exhibitions('genesis') },
  { hero: 'odelle', ancient: 'bonds', phase: 'shop', fires: 1, note: 'one Exhibition', run: () => exhibitions('bonds') },
  { hero: 'odelle', ancient: 'time', phase: 'eot', fires: 1, note: 'one minion between two others of three types', run: () => eotAncientBeats(pickedRun('odelle', 'time', { board: [body('l', DRAGON), body('m', BEAST), body('r', KOBOLD)] })) },
];
