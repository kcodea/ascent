import { afterEach, describe, expect, it, vi } from 'vitest';
import { sfx } from '../../sfx';
// The Ward-loss burst is the owner-authored `ward-lost-blast` def, fired through `playDef` (2026-09-09,
// replacing the old `shatterAt('shield')` gold-shard burst; the sound is unchanged). Mock at the MODULE —
// `playDef` is a bare function export — so these assertions check WHICH def fired and where, like impact.test.
vi.mock('../../fx/playDef', () => ({ playDef: vi.fn(() => null) }));
vi.mock('../../riseReturn/riseFx', () => ({ breakRise: vi.fn(() => true), landRise: vi.fn() }));
import { breakRise, landRise } from '../../riseReturn/riseFx';
import { playDef } from '../../fx/playDef';
import { burstDeathAuras, breakShieldAura, crackResilientWard, reformReborn } from './aura';

const playDefMock = vi.mocked(playDef);

afterEach(() => { vi.restoreAllMocks(); vi.useRealTimers(); vi.unstubAllGlobals(); playDefMock.mockClear(); vi.mocked(breakRise).mockClear(); vi.mocked(landRise).mockClear(); });

// The suite runs in bare Node (no jsdom — see vitest.config.ts), so stub the single `document.querySelector`
// call the aura channel makes: return a card whose classList carries the given marker classes, or null.
const UNIT = {} as HTMLElement;
const stubCard = (...classes: string[]): void => {
  const card = { classList: { contains: (c: string) => classes.includes(c) }, closest: () => UNIT };
  vi.stubGlobal('document', { querySelector: () => card });
};
const stubNoCard = (): void => { vi.stubGlobal('document', { querySelector: () => null }); };
const RECT = { cx: 200, cy: 150, w: 80, h: 100 };

describe('burstDeathAuras', () => {
  it('a Reborn unit comes apart in its slot + the rebornShatter sound', () => {
    stubCard('reborncard');
    const reborn = vi.spyOn(sfx, 'rebornShatter').mockImplementation(() => {});
    const shieldSfx = vi.spyOn(sfx, 'shieldBreak').mockImplementation(() => {});
    burstDeathAuras('u1', RECT);
    expect(breakRise).toHaveBeenCalledWith('u1', UNIT, { tint: undefined, speed: 1, rest: { x: 200, y: 150 }, ahead: undefined });
    expect(reborn).toHaveBeenCalledTimes(1);
    expect(shieldSfx).not.toHaveBeenCalled(); // no ward marker → no gold-break sound
  });

  it('a tinted Rise comes apart in its own colour, at the speed the fight plays', () => {
    stubCard('reborncard', 'risetint-blue');
    vi.spyOn(sfx, 'rebornShatter').mockImplementation(() => {});
    burstDeathAuras('u1', RECT, 2);
    expect(breakRise).toHaveBeenCalledWith('u1', UNIT, { tint: 'blue', speed: 2, rest: { x: 200, y: 150 }, ahead: undefined });
  });

  it('passes on what the log says comes next, which only picks the picture', () => {
    stubCard('reborncard');
    vi.spyOn(sfx, 'rebornShatter').mockImplementation(() => {});
    burstDeathAuras('u1', RECT, 1, { returns: false, summons: true });
    expect(vi.mocked(breakRise).mock.calls[0]![2]).toMatchObject({ ahead: { returns: false, summons: true } });
  });

  it('a Warded unit bursts ward-lost-blast at the rect + shieldBreak sound', () => {
    stubCard('dscard');
    const shieldSfx = vi.spyOn(sfx, 'shieldBreak').mockImplementation(() => {});
    const reborn = vi.spyOn(sfx, 'rebornShatter').mockImplementation(() => {});
    burstDeathAuras('u1', RECT);
    expect(playDefMock).toHaveBeenCalledWith('ward-lost-blast', { target: { x: 200, y: 150 } }, { uids: { source: null, target: 'u1' } });
    expect(breakRise).not.toHaveBeenCalled();
    expect(shieldSfx).toHaveBeenCalledTimes(1);
    expect(reborn).not.toHaveBeenCalled();
  });

  it('a unit carrying BOTH auras bursts each once — ward via the def, the body comes apart', () => {
    stubCard('dscard', 'reborncard');
    vi.spyOn(sfx, 'shieldBreak').mockImplementation(() => {});
    vi.spyOn(sfx, 'rebornShatter').mockImplementation(() => {});
    burstDeathAuras('u1', RECT);
    expect(playDefMock).toHaveBeenCalledWith('ward-lost-blast', { target: { x: 200, y: 150 } }, { uids: { source: null, target: 'u1' } });
    expect(playDefMock).toHaveBeenCalledTimes(1);
    expect(breakRise).toHaveBeenCalledWith('u1', UNIT, { tint: undefined, speed: 1, rest: { x: 200, y: 150 }, ahead: undefined });
    expect(breakRise).toHaveBeenCalledTimes(1);
  });

  it('a unit carrying no aura marker bursts nothing', () => {
    stubNoCard();
    burstDeathAuras('u2', RECT);
    expect(breakRise).not.toHaveBeenCalled();
  });

  it('with no rect (unit not measurable) bursts nothing', () => {
    stubCard('reborncard'); // marker present, but no rect to anchor the burst
    burstDeathAuras('u1', null);
    expect(breakRise).not.toHaveBeenCalled();
  });
});

describe('breakShieldAura', () => {
  it('bursts ward-lost-blast at the given rect, carrying the losing unit uid + sound — no Pixi bubble needed', () => {
    const s = vi.spyOn(sfx, 'shieldBreak').mockImplementation(() => {});
    breakShieldAura({ cx: 200, cy: 150, w: 80, h: 100 }, 'u7');
    expect(playDefMock).toHaveBeenCalledWith('ward-lost-blast', { target: { x: 200, y: 150 } }, { uids: { source: null, target: 'u7' } });
    expect(s).toHaveBeenCalledTimes(1);
  });

  it('with no rect (unit not measurable) plays only the sound', () => {
    const s = vi.spyOn(sfx, 'shieldBreak').mockImplementation(() => {});
    breakShieldAura(null, 'u7');
    expect(playDefMock).not.toHaveBeenCalled();
    expect(s).toHaveBeenCalledTimes(1);
  });
});

describe('reformReborn', () => {
  it('lands the new body where the old one fell, in its colour and at the fight\'s speed, with the sound', () => {
    const s = vi.spyOn(sfx, 'rebornSummon').mockImplementation(() => {});
    reformReborn(UNIT, 'u1', { rect: { cx: 5, cy: 6 }, tint: 'red', speed: 2 });
    expect(landRise).toHaveBeenCalledWith(UNIT, { died: 'u1', tint: 'red', speed: 2, rest: { x: 5, y: 6 } });
    expect(s).toHaveBeenCalledTimes(1);
  });
  it('a body that is not on screen still sounds', () => {
    const s = vi.spyOn(sfx, 'rebornSummon').mockImplementation(() => {});
    reformReborn(null, 'u1');
    expect(s).toHaveBeenCalledTimes(1);
  });
});

describe('crackResilientWard (Resilient Ward first hit, owner 2026-09-26)', () => {
  it('fires the orange resilient-ward-shatter sparks at the rect (scaled to the card) + the Ward-break sound', () => {
    const shieldSfx = vi.spyOn(sfx, 'shieldBreak').mockImplementation(() => {});
    crackResilientWard(RECT, 'u9');
    expect(playDefMock).toHaveBeenCalledWith('resilient-ward-shatter', { target: { x: 200, y: 150 } }, { uids: { source: null, target: 'u9' }, scale: 80 / 120 });
    expect(playDefMock).not.toHaveBeenCalledWith('ward-lost-blast', expect.anything(), expect.anything());
    expect(shieldSfx).toHaveBeenCalledTimes(1);
  });

  it('quiet: a real Ward break in the same exchange already plays the sound', () => {
    const shieldSfx = vi.spyOn(sfx, 'shieldBreak').mockImplementation(() => {});
    crackResilientWard(RECT, 'u9', true);
    expect(playDefMock).toHaveBeenCalledTimes(1);
    expect(shieldSfx).not.toHaveBeenCalled();
  });
});
