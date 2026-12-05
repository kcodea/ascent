import { describe, expect, it } from 'vitest';
import type { CosmeticDef } from './cosmetics';
import { handleInventory, validateInventoryBody } from './inventory';
import { DEFAULT_PACK_ECONOMY, parsePackEconomy, type PackEconomy } from './packEconomy';
import { parsePackOpenResult, type PackLook } from './packs';
import { PACK_HOLO_DRAW_COUNT, rollPack } from './packRoll';
import { parseProgressionProfile } from './rules';
import type { RpcCall } from './server';

/**
 * THE HOLOGRAPHIC VERSION OF A MINION SKIN, the pure half (owner 2026-12-04, R-PROG-PACK-35): the roll's rule, the
 * card and profile shapes, and the switch request. The SQL twin is pinned card for card in `packRoll.db.test.ts` and the
 * opening itself in `packs.db.test.ts`.
 */
const item = (id: string, category: CosmeticDef['category']): CosmeticDef =>
  ({ id, category, name: id, rarity: 'common', acquisition: { type: 'crate' }, assets: {}, active: true });
/** One Common minion skin and one Common emote: the skin sorts first, so an all-zero draw set gives five of it. */
const CATALOG: CosmeticDef[] = [item('a_skin', 'minion_skin'), item('b_emote', 'emote')];
const LOOK: PackLook = { kind: 'rarity', id: 'rarity-common', name: 'Common Pack', guaranteedFloor: 'common' };
const zeros = Array.from({ length: 15 }, () => 0);
/** No skin cap, so the second draw alone picks the item: 0 = the skin, 0.99 = the emote. */
const ECO: PackEconomy = { ...DEFAULT_PACK_ECONOMY, skinCapPercent: 100 };
const DUP = { aether: DEFAULT_PACK_ECONOMY.duplicateAether.common };
const roll = (o: { owned?: string[]; holos?: string[]; holoDraws?: number[]; draws?: number[]; eco?: PackEconomy }) =>
  rollPack({ look: LOOK, owned: o.owned ?? [], holos: o.holos, draws: o.draws ?? zeros, holoDraws: o.holoDraws, catalog: CATALOG, eco: o.eco ?? ECO });

describe('rollPack: the holographic version', () => {
  it('the default chance is 1% and one draw per card decides it', () => {
    expect(DEFAULT_PACK_ECONOMY.holoPermille).toBe(10);
    expect(PACK_HOLO_DRAW_COUNT).toBe(5);
  });

  it('a duplicate minion skin under the chance comes holographic INSTEAD of its Aether', () => {
    const cards = roll({ owned: ['a_skin'], holoDraws: [0.5, 0.0099, 0.5, 0.5, 0.5] });
    expect(cards.map((c) => c.rewardId)).toEqual(['a_skin', 'a_skin', 'a_skin', 'a_skin', 'a_skin']);
    expect(cards[1]).toEqual({ rewardId: 'a_skin', rarity: 'common', guaranteed: false, duplicate: null, holo: true });
    for (const i of [0, 2, 3, 4]) expect(cards[i]).toEqual({ rewardId: 'a_skin', rarity: 'common', guaranteed: i === 4, duplicate: DUP });
  });

  it('at or above the chance it is an ordinary duplicate', () => {
    expect(roll({ owned: ['a_skin'], holoDraws: [0.01, 0.01, 0.5, 0.99, 0.01] }).every((c) => !c.holo && c.duplicate)).toBe(true);
  });

  it('found once, never again: not in the same pack, not when the account already has it', () => {
    const allHit = [0, 0, 0, 0, 0];
    const cards = roll({ owned: ['a_skin'], holoDraws: allHit });
    expect(cards.map((c) => !!c.holo)).toEqual([true, false, false, false, false]);
    expect(cards.slice(1).every((c) => c.duplicate?.aether === DUP.aether)).toBe(true);
    expect(roll({ owned: ['a_skin'], holos: ['a_skin'], holoDraws: allHit }).some((c) => c.holo)).toBe(false);
  });

  it('a NEW skin is never holographic; its second copy in the same pack is a duplicate and can be', () => {
    const cards = roll({ owned: [], holoDraws: [0, 0, 0, 0, 0] });
    expect(cards[0]).toEqual({ rewardId: 'a_skin', rarity: 'common', guaranteed: false, duplicate: null });
    expect(cards[1]!.holo).toBe(true);
  });

  it('only minion skins: a duplicate of anything else pays its Aether', () => {
    const emotes = zeros.map((_, i) => (i % 3 === 1 ? 0.99 : 0));
    const cards = roll({ owned: ['b_emote'], draws: emotes, holoDraws: [0, 0, 0, 0, 0] });
    expect(cards.every((c) => c.rewardId === 'b_emote' && !c.holo && c.duplicate)).toBe(true);
  });

  it('no holographic draws, or a chance of 0, never gives one, and the fifteen draws roll the same cards', () => {
    const plain = roll({ owned: ['a_skin'] });
    expect(plain.some((c) => c.holo)).toBe(false);
    expect(roll({ owned: ['a_skin'], holoDraws: [0, 0, 0, 0, 0], eco: { ...ECO, holoPermille: 0 } })).toEqual(plain);
    expect(roll({ owned: ['a_skin'], holoDraws: [0.5, 0.5, 0.5, 0.5, 0.5] })).toEqual(plain);
  });

  it('refuses malformed holographic draws', () => {
    for (const bad of [[0, 0, 0, 0], [0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 1], [0, 0, 0, 0, -0.1], [0, 0, 0, 0, Number.NaN]]) {
      expect(() => roll({ holoDraws: bad }), String(bad)).toThrow();
    }
  });
});

describe('the economy document', () => {
  it('holoPermille: absent reads as 0, a whole number 0 to 1000 is kept, anything else refuses the document', () => {
    const doc = JSON.parse(JSON.stringify(DEFAULT_PACK_ECONOMY)) as Record<string, unknown>;
    expect(parsePackEconomy(doc)?.holoPermille).toBe(10);
    const { holoPermille: _gone, ...without } = doc;
    expect(parsePackEconomy(without)?.holoPermille).toBe(0);
    expect(parsePackEconomy({ ...doc, holoPermille: 1000 })?.holoPermille).toBe(1000);
    for (const bad of [-1, 1001, 2.5, '10', null]) expect(parsePackEconomy({ ...doc, holoPermille: bad }), String(bad)).toBeNull();
  });
});

describe('the wire shapes', () => {
  const open = (card: Record<string, unknown>): unknown => ({
    packId: 'p', pack: { kind: 'rarity', id: 'rarity-common', name: 'Common Pack', guaranteedFloor: 'common' },
    cards: [{ rewardId: 'a_skin', rarity: 'common', guaranteed: true, duplicate: null, ...card }],
  });

  it('a pack card: holo is absent or exactly true, and never rides with a duplicate payout', () => {
    expect(parsePackOpenResult(open({}))!.cards[0]!.holo).toBeUndefined();
    expect(parsePackOpenResult(open({ holo: true }))!.cards[0]).toEqual({ rewardId: 'a_skin', rarity: 'common', guaranteed: true, duplicate: null, holo: true });
    expect(parsePackOpenResult(open({ holo: false }))).toBeNull();
    expect(parsePackOpenResult(open({ holo: 'yes' }))).toBeNull();
    expect(parsePackOpenResult(open({ holo: true, duplicate: { aether: 10 } }))).toBeNull();
  });

  it('the profile: holos and the switched-on subset; absent from an older server', () => {
    const base = { accountXp: 0, accountLevel: 1, revision: 3, equippedTitleId: null, titles: [] };
    expect(parseProgressionProfile(base)).not.toHaveProperty('holos');
    const p = parseProgressionProfile({ ...base, holos: ['a_skin', 'c_skin', 7], holosOn: ['c_skin', 'never_found'] })!;
    expect(p.holos).toEqual(['a_skin', 'c_skin']);
    expect(p.holosOn).toEqual(['c_skin']); // one that was never found cannot be on
  });
});

describe('the switch request (set_holo)', () => {
  it('validates the skin id and the boolean', () => {
    expect(validateInventoryBody({ action: 'set_holo', cosmeticId: 'skin_sylus_4', on: true })).toEqual({ ok: true, request: { action: 'set_holo', cosmeticId: 'skin_sylus_4', on: true } });
    expect(validateInventoryBody({ action: 'set_holo', cosmeticId: 'Bad Id', on: true })).toEqual({ ok: false, status: 400, error: 'bad_cosmetic_id' });
    expect(validateInventoryBody({ action: 'set_holo', cosmeticId: 'skin_sylus_4', on: 'yes' })).toEqual({ ok: false, status: 400, error: 'bad_on' });
  });

  it('calls set_cosmetic_holo for the caller only, answers like an equip, and maps a version never found to 409', async () => {
    const profile = { accountXp: 0, accountLevel: 1, revision: 4, equippedTitleId: null, titles: [], holos: ['skin_sylus_4'], holosOn: [] };
    const calls: Array<[string, Record<string, unknown>]> = [];
    const ok: RpcCall = async (fn, args) => { calls.push([fn, args]); return { data: { status: 'equipped', profile }, error: null }; };
    const res = await handleInventory('user-1', { action: 'set_holo', cosmeticId: 'skin_sylus_4', on: false }, ok);
    expect(calls).toEqual([['set_cosmetic_holo', { p_user: 'user-1', p_cosmetic_id: 'skin_sylus_4', p_on: false }]]);
    expect(res).toEqual({ status: 200, body: { status: 'equipped', profile } });
    const refused: RpcCall = async () => ({ data: null, error: { message: 'holo_not_found' } });
    expect(await handleInventory('user-1', { action: 'set_holo', cosmeticId: 'skin_sylus_4', on: true }, refused)).toEqual({ status: 409, body: { error: 'holo_not_found' } });
  });
});
