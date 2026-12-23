// @vitest-environment jsdom
/** R-SHOP-STIR-01 (owner 2026-12-20): a buff on the Shop's minions. When each lands, where it starts, which buffs get it. */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FireBuf, MAX_PICTURES } from '../felFire/fireMesh';
import { buildStir, drawStir, giverPose, RY, struckPose } from './stirDraw';
import { frameShape } from './frameShape';
import { playStir } from './stirFx';
import { stirLevel, shopStirMix } from './stirMix';
import { eotStirsOf, holdStirs, planStirs, stirsCover, type StirRecord } from './stirShop';
import { pairHitAt, repeatGap, STIR_REPEAT_MS, STIR_REPEATS_MAX_MS, TWIN } from './stirTiming';
import { holdStat } from '../fx/statHold';

vi.mock('../fx/statHold', async (real) => ({ ...(await real<typeof import('../fx/statHold')>()), holdStat: vi.fn() }));
const held = vi.mocked(holdStat);
beforeEach(() => held.mockClear());
afterEach(() => { document.body.innerHTML = ''; });

const rec = (x: Partial<StirRecord> = {}): StirRecord => ({ kind: 'minion', sourceUid: 'g', cardId: 'dm_malphas', all: true, hits: [{ uid: 's1', attack: 8, health: 8 }, { uid: 's2', attack: 8, health: 8 }], ...x });
const row = (n: number) => Array.from({ length: n }, (_, i) => ({ x: 800 + (i - (n - 1) / 2) * 212, y: 212 }));

describe('the outline of a struck card', () => {
  it('is left to the card’s own frame until a ready one is made, and always for a Gilded or Classic frame', () => {
    for (const src of ['frames/minion/silver-demon.webp', 'frames/minion/gilded-demon.webp', 'frames/minion-classic/silver-demon.webp']) {
      const card = document.createElement('div');
      card.innerHTML = `<img class="cframe-img" src="${src}">`;
      expect(frameShape(card)).toBeNull();
    }
  });
});

describe('the picture', () => {
  it('one minion is struck at 460 ms, a whole Shop from the middle out', () => {
    expect(buildStir({ x: 800, y: 400 }, row(1), false).to[0]!.hit).toBe(TWIN.hit);
    const s = buildStir({ x: 800, y: 400 }, row(5), true);
    expect(s.to.map((c) => Math.round(c.hit))).toEqual([477, 456, 435, 456, 477]);
    expect(pairHitAt(-300)).toBe(pairHitAt(300));
  });
  it('every tendril leaves the giver, and goes round its minion', () => {
    for (const all of [true, false]) for (const from of [{ x: 100, y: 410 }, { x: 800, y: 410 }, { x: 1500, y: 410 }]) {
      const s = buildStir(from, all ? row(7) : row(7).slice(6), all);
      expect(s.pairs).toHaveLength(all ? 14 : 2);
      for (const p of s.pairs) {
        expect([p.T.P.xs[0], p.T.P.ys[0]]).toEqual([from.x, from.y]);
        const ends = s.to.some((c) => Math.hypot(p.T.P.xs[p.T.P.n]! - c.x, p.T.P.ys[p.T.P.n]! - c.y) < 1.2 * RY);
        expect(ends).toBe(true);
      }
    }
  });
  it('a full Shop fits in its three layers, and the board is empty again at the end', () => {
    const bufs = [new FireBuf(), new FireBuf(), new FireBuf()] as const, s = buildStir({ x: 1500, y: 410 }, row(7), true);
    let most = 0;
    for (let t = 0; t <= s.end + 20; t += 10) { for (const b of bufs) b.reset(); drawStir(...bufs, t, s); most = Math.max(most, ...bufs.map((b) => b.n)); }
    expect(most).toBeGreaterThan(200);
    expect(most).toBeLessThan(MAX_PICTURES);
    expect(bufs.map((b) => b.n)).toEqual([0, 0, 0]);
  });
  it('the cards end where they began', () => {
    expect(struckPose(1e6)).toMatchObject({ s: 1, flash: 0 });
    expect(giverPose(1e6).s).toBeCloseTo(1, 5);
  });
});

describe('when it plays', () => {
  it('with nothing to draw on, the numbers still land', () => {
    expect([...playStir({ from: null, to: [{ uid: 's1', el: null }], all: false, delayMs: 100 })]).toEqual([['s1', 560]]);
  });
  it('repeats from one giver overlap, two givers go off together, a long run stays short', () => {
    expect(planStirs([rec(), rec(), rec({ sourceUid: 'h' })]).map((c) => c.at)).toEqual([0, STIR_REPEAT_MS, 0]);
    expect(repeatGap(20) * 19).toBeCloseTo(STIR_REPEATS_MAX_MS, 5);
  });
  it('a repeat with a beat of its own waits for it', () => {
    expect(planStirs([rec(), rec()], (i) => (i === 1 ? 900 : null)).map((c) => c.at)).toEqual([0, 900]);
  });
  it('a card with a Shop effect of its own keeps it, and the stock burst goes only when the mist shows the buff', () => {
    const enigma = rec({ cardId: 'dm_jumbo' }), butcher = rec({ cardId: 'dm_butcher' });
    expect(planStirs([enigma, rec()])).toHaveLength(1);
    expect(stirsCover([enigma], 8, 8)).toBe(false);
    expect(planStirs([butcher, rec()]), 'Contract Butcher has the mist (owner 2026-12-21)').toHaveLength(2);
    expect(stirsCover([butcher], 8, 8)).toBe(true);
    expect(stirsCover([rec()], 8, 8)).toBe(true);
    expect(stirsCover([rec()], 10, 10), 'a rune gave the rest').toBe(false);
    expect(stirsCover(undefined, 2, 2)).toBe(false);
  });
});

describe('the numbers', () => {
  it('go up as the mist lands, once: a minion struck twice starts on the first and keeps climbing', () => {
    holdStirs([{ rec: rec(), hits: new Map([['s1', 435], ['s2', 460]]) }, { rec: rec(), hits: new Map([['s1', 605], ['s2', 630]]) }]);
    expect(held.mock.calls.map(([uid, d, o]) => [uid, d, o?.startAt])).toEqual([['s1', { attack: 16, health: 16 }, 435], ['s2', { attack: 16, health: 16 }, 460]]);
    expect(held.mock.calls[0]![2]!.rollMs).toBeGreaterThan(170);
  });
});

describe('End of Turn', () => {
  const beat = (kind: string) => ({ id: 'b1', source: { kind, uid: 'g', id: 'dm_malphas' } }) as never;
  const deliver = (payload: unknown, beatId = 'b1') => ({ beatId, consequence: { payload } }) as never;
  const buff = (uid: string) => deliver({ type: 'shopChanged', change: 'buffed', target: { uid }, attack: 2, health: 3 });
  it('a minion\'s beat is one buff, however many minions it lands on', () => {
    expect(eotStirsOf(beat('minion'), [buff('s1'), buff('s2'), deliver({ type: 'auraChanged', aura: 'shopBuff' })], 3))
      .toEqual([{ kind: 'minion', sourceUid: 'g', cardId: 'dm_malphas', all: true, hits: [{ uid: 's1', attack: 2, health: 3 }, { uid: 's2', attack: 2, health: 3 }] }]);
    expect(eotStirsOf(beat('minion'), [buff('s1')], 3)).toMatchObject([{ all: false }]);
  });
  it('a Quest\'s beat, and a Ruby, are not', () => {
    expect(eotStirsOf(beat('quest'), [buff('s1')], 1)).toEqual([]);
    expect(eotStirsOf(beat('minion'), [buff('s1'), deliver({ type: 'rubyPlayed', target: { uid: 's1' }, count: 1 })], 1)).toEqual([]);
  });
  it('what a rune gave inside any beat is its own buff, from its badge, and the minion keeps the rest (R-RUNE-SHOP-MIST-01)', () => {
    const paid = (uid: string, attack: number) => deliver({ type: 'shopChanged', change: 'buffed', target: { uid }, attack, health: attack, runes: [{ id: 'rune_infernal_ink', attack: 1, health: 1 }] });
    const wide = deliver({ type: 'auraChanged', aura: 'shopBuff' });
    const ink = (...uids: string[]) => ({ kind: 'rune', cardId: 'rune_infernal_ink', runeId: 'rune_infernal_ink', all: true, hits: uids.map((uid) => ({ uid, attack: 1, health: 1 })) });
    for (const kind of ['rune', 'spell', 'minion']) expect(eotStirsOf(beat(kind), [paid('s1', 1), paid('s2', 1), wide], 2)).toEqual([ink('s1', 's2')]);
    expect(eotStirsOf(beat('minion'), [paid('s1', 3), paid('s2', 3), wide], 2)).toEqual([
      { kind: 'minion', sourceUid: 'g', cardId: 'dm_malphas', all: true, hits: [{ uid: 's1', attack: 2, health: 2 }, { uid: 's2', attack: 2, health: 2 }] }, ink('s1', 's2')]);
  });
});

describe('the sound', () => {
  it('lands with the buff, and never piles up', () => {
    const [wind, land] = shopStirMix(460);
    expect(wind![0]).toBe(0);
    expect(land![0] + 20 / land![3]).toBeCloseTo(460, 5);
    expect(stirLevel([], 1000)).toBe(1);
    expect(stirLevel([990], 1000)).toBe(0);
    expect(stirLevel([800], 1000)).toBeLessThan(1);
    expect(stirLevel([500, 600, 700, 800], 1000)).toBe(0);
  });
});

describe('the wiring', () => {
  const src = readFileSync(resolve(__dirname, '../Recruit.tsx'), 'utf8');
  it('a spell leaves the pointer, a minion\'s buff leaves the minion', () => {
    expect(src).toContain('from: rec.sourceUid ? null : rec.runeId ? runeNodeCentre(rec.runeId) : rec.kind === \'heroPower\' ? heroPowerPoint() : castAtRef.current');
    expect(src).toContain('castAtRef.current = a.at;');
  });
  it('the picture lies under the cards', () => {
    expect(readFileSync(resolve(__dirname, 'stirFx.ts'), 'utf8')).toContain("pixiFx.mountLayer(this.underBox, 'under')");
  });
});
