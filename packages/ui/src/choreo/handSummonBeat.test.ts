/**
 * A SUMMON FROM THE HAND IS ITS OWN BEAT (R-HANDSUMMON-BEAT-01, owner 2026-11-30: "it should have its own beat in combat
 * and be very clean when it triggers"). Driven by real fights through `simulate`: a Rise Beast dies with Griff in hand.
 *  - the compiled order is death, the Echo's consequences, the Rise return, THEN the hand summon, as its own moment;
 *  - the clock reserves a real window: a lead in, then the whole effect before the next swing (the compiled timeline
 *    GROWS by the beat; counting beats proves nothing);
 *  - two hand summons in one death step are two beats, in order;
 *  - normal, accelerated and skipped playback reach the same final board.
 */
import { describe, expect, it, vi } from 'vitest';
import { combatSide, makeRng, simulate, type BoardMinion, type CombatEvent, type Keyword } from '@game/core';
import { CARD_INDEX } from '@game/content';
import { replayBeats, replayOrder } from './replayOrder';
import { holdMs } from './clock';
import { momentKind } from './kinds';
import { HAND_SUMMON_LEAD_MS, handSummonBeatMs } from '../handSummonConfig';
import { computeFrame } from '../useCombatReplay';

vi.mock('../fx/playDef', () => ({ playDef: vi.fn(() => () => {}), canPlayDefs: vi.fn(() => false) }));
vi.mock('../fx/combatAnchors', () => ({ anchorsForUnits: vi.fn(() => null) }));

const bm = (cardId: string, attack: number, health: number, keywords: Keyword[] = []): BoardMinion =>
  ({ cardId, attack, health, keywords } as BoardMinion);
const griff = (uid: string) => ({ uid, cardId: 'b2_griff', attack: 3, health: 3, keywords: [] as Keyword[], golden: false });
const fight = (hand: ReturnType<typeof griff>[], side: 'player' | 'enemy' = 'player') => {
  const mine = [bm('pack', 3, 1, ['T', 'R']), bm('sandbag', 1, 5000)];
  const foe = [bm('sandbag', 5, 5000)];
  const ours = combatSide({ tier: 6, tribes: ['beast'], handMinions: hand });
  return side === 'player'
    ? simulate(mine, foe, makeRng(5), CARD_INDEX, ours, combatSide({ tier: 1 }))
    : simulate(foe, mine, makeRng(5), CARD_INDEX, combatSide({ tier: 1 }), ours);
};
const total = (ms: ReturnType<typeof replayBeats>): number => ms.reduce((sum, m, i) => (i === 0 ? 0 : sum + holdMs(m, ms[i - 1], 1)), 0);

describe('the hand summon is its own beat, after the death, the Echo and the Rise', () => {
  for (const side of ['player', 'enemy'] as const) {
    it(`${side} side: death, Echo, Rise, then the hand summon as its own moment`, () => {
      const r = fight([griff('g')], side);
      const ms = replayBeats(r.events as CombatEvent[]);
      const at = ms.findIndex((m) => m.kind === 'handSummon');
      expect(at).toBeGreaterThan(0);
      const m = ms[at]!;
      expect(m.end - m.start, 'nothing else resolves in its moment').toBe(1);
      expect(momentKind(m.primary)).toBe('handSummon');
      expect((m.primary as { fromHandUid?: string }).fromHandUid).toBe('g');
      // What came before it, in moment order: the Rise death, the Echo's two Pups, the Rise return.
      const kinds = ms.slice(0, at).map((x) => x.kind);
      const rise = kinds.lastIndexOf('reborn');
      const pups = kinds.reduce<number[]>((acc, k, i) => (k === 'summon' ? [...acc, i] : acc), []);
      expect(pups.length).toBeGreaterThanOrEqual(2);
      expect(pups[1]!, 'the Echo before the Rise').toBeLessThan(rise);
      expect(rise, 'the Rise right before the hand summon').toBe(at - 1);
    });
  }

  it('the clock reserves a real window: a lead in, the whole effect, then the next swing', () => {
    const r = fight([griff('g')]);
    const ms = replayBeats(r.events as CombatEvent[]);
    const at = ms.findIndex((m) => m.kind === 'handSummon');
    expect(holdMs(ms[at]!, ms[at - 1], 1)).toBeGreaterThanOrEqual(HAND_SUMMON_LEAD_MS);
    expect(holdMs(ms[at + 1]!, ms[at], 1)).toBe(handSummonBeatMs());
    expect(holdMs(ms[at + 1]!, ms[at], 2)).toBe(handSummonBeatMs() / 2); // accelerated: the same shape, faster
  });

  it('the compiled timeline GROWS by the beat (counting beats does not prove it got room)', () => {
    const msWith = replayBeats(fight([griff('g')]).events as CombatEvent[]);
    const msWithout = replayBeats(fight([]).events as CombatEvent[]);
    const at = msWith.findIndex((m) => m.kind === 'handSummon');
    // Identical up to the Rise; the fights diverge after the summon (a Griff on the board changes them), so the window
    // compared is "through the swing after the Rise": with Griff it holds the lead in and the whole beat.
    expect(msWith.slice(0, at).map((m) => m.kind)).toEqual(msWithout.slice(0, at).map((m) => m.kind));
    const grew = total(msWith.slice(0, at + 2)) - total(msWithout.slice(0, at + 1));
    const replaced = holdMs(msWithout[at]!, msWithout[at - 1], 1); // the Rise -> next swing hold it replaced
    expect(grew).toBe(holdMs(msWith[at]!, msWith[at - 1], 1) + handSummonBeatMs() - replaced);
    expect(grew).toBeGreaterThanOrEqual(handSummonBeatMs() - 100);
  });

  it('two Griffs in hand: one beat each, in hand order, each held in full', () => {
    const r = fight([griff('g1'), griff('g2')]);
    const ms = replayBeats(r.events as CombatEvent[]);
    const beats = ms.map((m, i) => ({ m, i })).filter((x) => x.m.kind === 'handSummon');
    expect(beats.map((x) => (x.m.primary as { fromHandUid?: string }).fromHandUid).slice(0, 2)).toEqual(['g1', 'g2']);
    expect(beats[1]!.i).toBe(beats[0]!.i + 1);
    expect(holdMs(beats[1]!.m, beats[0]!.m, 1), 'the second waits for the whole first').toBe(handSummonBeatMs());
  });

  it('normal, accelerated and skipped playback reach the same board (the replay order changes nothing)', () => {
    const r = fight([griff('g')]);
    const raw = r.events as CombatEvent[];
    const ord = replayOrder(raw);
    const ms = replayBeats(raw);
    const at = ms.findIndex((m) => m.kind === 'handSummon');
    const names = new Map<string, string>();
    const through = ms[at]!.end;
    const shown = computeFrame(r.initial, ord, through, through, names).player.map((u) => `${u.cardId}:${u.attack}/${u.health}`);
    const truth = computeFrame(r.initial, raw, through, through, names).player.map((u) => `${u.cardId}:${u.attack}/${u.health}`);
    expect(shown).toEqual(truth);
    expect(shown.indexOf('b2_griff:3/3'), 'Griff stands right of the risen Mama Pup').toBe(shown.findIndex((x) => x.startsWith('pack')) + 1);
  });
});
