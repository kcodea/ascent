// @vitest-environment jsdom
/** The Shard Weaver's power holds the Core's values: the lines, the one that matters now, and both test looks. */
import { describe, expect, it } from 'vitest';
import { act } from 'react';
import type { CombatEvent, CoreState, MinionSnapshot } from '@game/core';
import { CORE_AWAKENINGS } from '@game/content';
import { CorePowerFace } from './CorePower';
import { coreLook } from './corePowerLook';
import { coreLines, coreNext, coreNow, fanSpots } from './corePowerValues';
import { mount } from './renderedText.mount';
import { questEventDeltaAt } from './useCombatReplay';

const core = (o: Partial<CoreState> = {}): CoreState => ({ pulse: 3, shards: {}, given: {}, bought: 0, awake: [], ...o });
const MID = core({ pulse: 8, shards: { shard_stone: 1, shard_surge: 1, shard_pulse: 2, shard_ember: 1, shard_battle: 2 }, given: { shard_stone: 4, shard_surge: 6, shard_pulse: 6, shard_ember: 6, shard_battle: 9 } });
const say = (c: CoreState): string[] => coreLines(c).map((l) => `${l.label} ${l.value}`);

describe('what the power says', () => {
  it('one line for each thing the Core gives, with its own stats as one entry', () => {
    expect(say(core())).toEqual(['End of Turn +3']);
    expect(say(MID)).toEqual(['End of Turn +8', 'Rally +9/+9', 'Echo +6/+6', 'The Core +10/+10']);
    expect(say(core({ everyMinion: true }))).toEqual(['End of Turn +3/+3']);
  });
  it('every Awakening adds its own Shard, and Giant joins the Core', () => {
    for (const { id } of CORE_AWAKENINGS) {
      const c = core({ awake: [id], shards: { [`shard_${id}`]: 2 }, given: { [`shard_${id}`]: 8 } }), t = say(c);
      expect(t).toHaveLength(2); expect(t[1]).toMatch(/8|2/); expect(t.join() + coreNext(c)).not.toMatch(/undefined|NaN|—/);
      if (id === 'giant') expect(t[1]).toBe('The Core +8/+8');
    }
  });
  it('End of Turn in the Shop, Rally in a fight, Echo once the Core is dead', () => {
    const at = (c: CoreState, fight: boolean, dead = false): string => coreNow(coreLines(c), fight, dead).key;
    expect([at(MID, false), at(MID, true), at(MID, true, true), at(core(), true, true)]).toEqual(['endTurn', 'rally', 'echo', 'endTurn']);
  });
  it('says how far off the next thing is', () => {
    expect(coreNext(core({ shards: { shard_stone: 2 } }))).toBe('4 more to awaken');
    expect([coreNext(core({ awake: ['hungry'], sold: 1 })), coreNext(core({ awake: ['frothing'], spent: 4 })), coreNext(core({ awake: ['spellbound'], cast: 1 }))]).toEqual(['Sell 2 to Consume', 'Ale in 6 Gold', 'Buff in 1 spell']);
  });
  it('a fan of any size never puts two entries on top of each other', () => {
    for (let n = 2; n <= 5; n++) {
      const s = fanSpots(Array.from({ length: n }, (_, i) => ({ key: `${i}`, label: '', value: '', gems: [], live: true })));
      for (let i = 1; i < n; i++) expect(Math.hypot(s[i]!.x - s[i - 1]!.x, s[i]!.y - s[i - 1]!.y)).toBeGreaterThan(125);
    }
  });
});

it('the fight says when the Core attacks and when it dies for good', () => {
  const board = [{ uid: 'c', cardId: 'nexuscore' }, { uid: 'x', cardId: 'y' }] as unknown as MinionSnapshot[];
  const log = [{ type: 'attack', attacker: 'x', defender: 'e', swing: 1 }, { type: 'attack', attacker: 'c', defender: 'e', swing: 1 }, { type: 'death', target: 'c', side: 'player', rise: true }, { type: 'death', target: 'c', side: 'player' }] as CombatEvent[];
  const at = (n: number): unknown[] => { const d = questEventDeltaAt(log, n, board) as { coreRallies?: number; coreDead?: true }; return [d.coreRallies, d.coreDead]; };
  expect([at(2), at(3), at(4)].map((v) => v[0])).toContain(1);
  expect(at(log.length)).toEqual([1, true]);
});

describe('on the power', () => {
  const face = (look: 'number' | 'fan', p: { fighting?: boolean; dead?: boolean } = {}): ReturnType<typeof mount> => mount(<CorePowerFace core={MID} look={look} name="Feed the Core" fighting={!!p.fighting} dead={!!p.dead} fired={0} />);
  it('C wears the number that matters now, and a click turns to the next', () => {
    const m = face('number'), num = (): string => m.container.querySelector('.cpnum strong')!.textContent!;
    expect(num()).toBe('+8');
    act(() => m.container.querySelector<HTMLButtonElement>('.cpnum')!.click()); expect(num()).toBe('+9/+9');
    act(() => m.container.querySelector<HTMLButtonElement>('.cpnum')!.click()); expect(num()).toBe('+6/+6');
    act(() => m.container.querySelector<HTMLButtonElement>('.cpnum')!.click()); expect(num()).toBe('+8');
    m.unmount();
    const f = face('number', { fighting: true, dead: true }); expect(f.container.querySelector('.cpnum strong')!.textContent).toBe('+6/+6'); f.unmount();
  });
  it('D shows the count, and one entry for each line', () => {
    const m = face('fan');
    expect(m.container.querySelector('.hpb-face')!.textContent).toBe('6/6'); expect(m.container.querySelectorAll('.cpfan-one')).toHaveLength(4); m.unmount();
  });
  it('the player build and the tests keep the power as it is', () => { expect(coreLook()).toEqual({ look: 'today', row: true }); });
});
