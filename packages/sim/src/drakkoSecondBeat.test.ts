/**
 * R-DRAKKO-BEAT-01 (owner 2026-12-19): every Shout a Drakko makes go off again is named as his, once per repeat, in the Shop
 * (`shoutAgainFx`), at Start / End of Turn and in combat (`drakko` on the `shout` event). A repeat from anything else names
 * nobody, and naming it changes nothing about the run.
 */
import { describe, expect, it } from 'vitest';
import { CARD_INDEX } from '@game/content';
import { combatSide, drakkoOfFire, makeRng, simulate, type BoardMinion, type CombatEvent, type CombatSideState } from '@game/core';
import { CONFIG, createRun, reduce, type Action, type BoardCard, type RunState } from './index';

const card = (id: string) => CARD_INDEX[id];
const m = (uid: string, cardId: string, golden = false) => ({ uid, cardId, golden });

describe('which fires are Drakko\'s', () => {
  const who = (board: ReturnType<typeof m>[], fires: number): (string | null)[] => Array.from({ length: fires }, (_, r) => drakkoOfFire(board, card, r));
  it('every fire he adds: one for a plain Drakko, two for a Gilded one, the first never', () => {
    expect(who([m('d', 'drummer')], 2)).toEqual([null, 'd']);
    expect(who([m('d', 'drummer', true)], 3)).toEqual([null, 'd', 'd']);
    expect(who([m('x', 'whelpling')], 3)).toEqual([null, null, null]);
  });
  it('two Drakkos do not add up: the Gilded one is the one that counts, else the left-most', () => {
    expect(who([m('d1', 'drummer'), m('d2', 'drummer')], 2)).toEqual([null, 'd1']);
    expect(who([m('d1', 'drummer'), m('d2', 'drummer', true)], 3)).toEqual([null, 'd2', 'd2']);
  });
  it('a fire another source gave is not his, the one he adds to it is', () => {
    expect(who([m('d', 'drummer'), m('z', 'zyff')], 4)).toEqual([null, 'd', null, 'd']); // Zyff: 2 fires, Drakko doubles each
    expect(who([m('z', 'zyff')], 2)).toEqual([null, null]);
  });
});

const bm = (cardId: string, uid: string, attack: number, health: number, golden = false): BoardMinion =>
  ({ cardId, attack, health, sourceUid: uid, keywords: [...(CARD_INDEX[cardId]?.keywords ?? [])], golden } as unknown as BoardMinion);
type Shout = Extract<CombatEvent, { type: 'shout' }>;
const board = (...drakkos: BoardMinion[]): BoardMinion[] => [
  bm('d2_cinderchef', 'chef', 1, 3), bm('b2_dawnclaw', 'dawn', 5, 3), bm('dw_wardkeeper', 'ward', 12, 8, true), ...drakkos, bm('b2_hawkus', 'hawk', 6, 9),
];
const foes = (): BoardMinion[] => [bm('k_candleback', 'e1', 1, 30), bm('k_candleback', 'e2', 1, 30)];
/** The first run of Shouts of a fight, as [who re-triggered it was Drakko] per fire, with Drakko's own uid swapped for his card. */
const firstShouts = (mine: BoardMinion[], flip = false, state: Partial<CombatSideState> = {}): (string | undefined)[] => {
  const us = combatSide({ tier: 6, ...state }), them = combatSide({ tier: 6 });
  const r = flip ? simulate(foes(), mine, makeRng(1), CARD_INDEX, them, us) : simulate(mine, foes(), makeRng(1), CARD_INDEX, us, them);
  const ids = new Map((flip ? r.initial.enemy : r.initial.player).map((x, i) => [x.uid, mine[i]!.sourceUid]));
  const at = r.events.findIndex((e) => e.type === 'shout'), end = r.events.findIndex((e, i) => i > at && (e.type === 'dmg' || e.type === 'attack'));
  return r.events.slice(at, end).filter((e): e is Shout => e.type === 'shout').map((e) => (e.drakko ? ids.get(e.drakko) : undefined));
};

describe('in a fight, on both sides', () => {
  for (const flip of [false, true]) {
    it(`${flip ? 'the enemy side' : 'your side'}: one named fire for each he adds`, () => {
      expect(firstShouts(board(), flip)).toEqual([undefined]);
      expect(firstShouts(board(bm('drummer', 'd', 4, 8)), flip)).toEqual([undefined, 'd']);
      expect(firstShouts(board(bm('drummer', 'd', 4, 8, true)), flip)).toEqual([undefined, 'd', 'd']);
      expect(firstShouts(board(bm('drummer', 'd', 4, 8), bm('drummer', 'g', 4, 8, true)), flip)).toEqual([undefined, 'g', 'g']);
    });
  }
  it('with Zyff beside him, only the ones he adds (Zyff gives Dawnclaw\'s Echo a second go too)', () => {
    expect(firstShouts(board(bm('drummer', 'd', 4, 8), bm('zyff', 'z', 4, 8)))).toEqual([0, 1, 2, 3].flatMap(() => [undefined, 'd']));
    expect(firstShouts(board(bm('zyff', 'z', 4, 8)))).toEqual([undefined, undefined, undefined, undefined]);
  });
  it('a Gilded minion that sets a Shout off twice: the second go is its own, each followed by one of his', () => {
    const b = board(bm('drummer', 'd', 4, 8));
    b[1] = bm('b2_dawnclaw', 'dawn', 5, 3, true);
    expect(firstShouts(b)).toEqual([undefined, 'd', undefined, 'd']);
  });
});

const bc = (uid: string, cardId: string, over: Partial<BoardCard> = {}): BoardCard => {
  const d = CARD_INDEX[cardId]!;
  return { uid, cardId, tribe: d.tribe, attack: d.attack, health: d.health, keywords: [...d.keywords], golden: false, ...over };
};
const shop = (x: Partial<RunState>): RunState => ({
  ...createRun(3, 'runesmith', 'ascent', CONFIG.defaultLine, 'set2'),
  tribes: ['kobold', 'dragon', 'beast', 'demon', 'dwarf'], wave: 7, tier: 6, phase: 'recruit', embers: 40, hand: [bc('bf', 'd2_broodfire')], board: [], ...x,
} as RunState);
const playIt: Action = { type: 'play', uid: 'bf' } as Action;
const statsOf = (s: RunState, uid: string): [number, number] => { const c = s.board.find((b) => b.uid === uid)!; return [c.attack, c.health]; };

describe('in the Shop', () => {
  const dragon = bc('dr', 'd2_broodfire');
  it('one record per repeat, with what that repeat gave and the buff records that show it', () => {
    for (const golden of [false, true]) {
      const s = shop({ board: [dragon, bc('d', 'drummer', { golden })] }), after = reduce(s, playIt), again = after.shoutAgainFx ?? [];
      expect(again.map((a) => [a.sourceUid, a.targetUid, a.cardId])).toEqual(Array.from({ length: golden ? 2 : 1 }, () => ['d', 'bf', 'd2_broodfire']));
      for (const a of again) {
        expect(a.gains).toEqual([{ uid: 'dr', attack: 2, health: 2 }]);
        const records = a.fx.flatMap(([from, to]) => after.recruitBuffFx.slice(from, to));
        expect(records.map((b) => [b.targetUid, b.attack, b.health])).toEqual([['dr', 2, 2]]);
      }
      expect(after.shoutAgainFxSeq).toBe((s.shoutAgainFxSeq ?? 0) + again.length);
      const gain = 2 * (again.length + 1);
      expect(statsOf(after, 'dr')).toEqual([dragon.attack + gain, dragon.health + gain]);
    }
  });
  it('two Drakkos: one repeat, from one of them', () => {
    const after = reduce(shop({ board: [dragon, bc('d1', 'drummer'), bc('d2', 'drummer')] }), playIt);
    expect(after.shoutAgainFx!.map((a) => a.sourceUid)).toEqual(['d1']);
  });
  it('extra Shouts from a rune are not his', () => {
    const extra = shop({ board: [dragon], shoutExtraAlways: 1 });
    expect(reduce(extra, playIt).shoutAgainFx ?? []).toEqual([]);
    expect(statsOf(reduce(extra, playIt), 'dr')[0]).toBe(dragon.attack + 4);
    const both = reduce(shop({ board: [dragon, bc('d', 'drummer')], shoutExtraAlways: 1 }), playIt);
    expect(both.shoutAgainFx).toHaveLength(1);
    expect(statsOf(both, 'dr')[0]).toBe(dragon.attack + 6);
  });
  it('a Shout set off by another minion knows which link it belongs to', () => {
    const s = shop({ board: [bc('l', 'd2_broodfire'), bc('dc', 'b2_dawnclaw'), bc('r', 'd2_broodfire'), bc('d', 'drummer')], hand: [bc('o', 'ossuaryrite')] });
    const after = reduce(s, { type: 'play', uid: 'o', targetUid: 'dc' } as Action);
    expect(after.shoutLinkFx!.map((l) => l.toUid)).toEqual(['l', 'r']);
    expect(after.shoutAgainFx!.map((a) => [a.targetUid, a.link])).toEqual([['l', 0], ['r', 1]]);
  });
  it('the record is per action', () => {
    const after = reduce(shop({ board: [dragon, bc('d', 'drummer')] }), playIt);
    expect(reduce(after, { type: 'freeze' }).shoutAgainFx ?? []).toEqual([]);
  });
});

describe('with a Sylus on the board too (R-SYLUS-ECHO-AGAIN-01): one action can hold both kinds of repeat', () => {
  const both = (x: Partial<RunState>): RunState => shop({ board: [bc('dr', 'd2_broodfire'), bc('dr2', 'd2_broodfire'), bc('d', 'drummer'), bc('s', 'sylus')], ...x });
  const owner = (after: RunState, k: number): number => (after.shoutAgainFx ?? []).filter((r) => r.fx.some(([a, b]) => a <= k && k < b)).length;
  /** Nothing is credited twice: each card arrived with one repeat, and no minion's repeats add up to more than it gained. */
  const sound = (before: RunState, after: RunState): void => {
    const all = [...(after.shoutAgainFx ?? []), ...(after.echoAgainFx ?? [])], came = all.flatMap((r) => r.arrivals);
    expect(new Set(came).size).toBe(came.length);
    for (const was of before.board) {
      const now = after.board.find((c) => c.uid === was.uid), mine = all.flatMap((r) => r.gains).filter((g) => g.uid === was.uid);
      if (!now) continue;
      expect(mine.reduce((n, g) => n + g.attack, 0)).toBeLessThanOrEqual(now.attack - was.attack);
      expect(mine.reduce((n, g) => n + g.health, 0)).toBeLessThanOrEqual(now.health - was.health);
    }
  };
  it('a Shout that sets off an Echo (Crypt Broker): what Sylus\'s repeat gave is his, not also Drakko\'s', () => {
    let inside = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const s = both({ rngCursor: seed * 7919, hand: [bc('cb', 'cryptbroker')] }), after = reduce(s, { type: 'play', uid: 'cb' } as Action);
      expect(after.shoutAgainFx).toHaveLength(1);
      sound(s, after);
      for (const e of after.echoAgainFx ?? []) for (let k = e.fxStart; k < e.fxEnd; k++) { inside++; expect(owner(after, k)).toBe(0); }
    }
    expect(inside).toBeGreaterThan(0); // some of those Echoes did buff the board
  });
  it('an Echo that sets off Shouts (Dawnclaw): what Drakko\'s repeat gave is his, not also Sylus\'s', () => {
    const s = both({ hand: [bc('gr', 'graverobber')] });
    s.board.splice(1, 0, bc('dawn', 'b2_dawnclaw'));
    const played = reduce(s, { type: 'play', uid: 'gr' } as Action), aimed = reduce(played, { type: 'battlecryTarget', targetUid: 'dawn' } as Action);
    const after = reduce(aimed, { type: 'resolveShopDeath' } as Action); // the death, and its Echo, land as their own action
    const echo = (after.echoAgainFx ?? []).find((e) => e.targetUid === 'dawn')!;
    const within = after.shoutAgainFx!.filter((r) => r.fx.some(([a, b]) => echo.fxStart <= a && b <= echo.fxEnd));
    expect(within.length).toBeGreaterThan(0);
    expect(within.some((r) => r.gains.length > 0)).toBe(true);
    sound(aimed, after);
  });
});
