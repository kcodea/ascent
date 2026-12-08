import { describe, expect, it, vi } from 'vitest';
import { ENTER_EMBLEM_LEVELS, ENTER_EMBLEM_TAIL_S, playEnterEmblemSound } from './enterEmblem';

/** A recording stand-in for the few Web Audio nodes the sound uses. */
function fakeCtx() {
  const param = () => ({ value: 0, setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() });
  const node = <T extends object>(extra: T) => ({ connect: vi.fn((n: unknown) => n), disconnect: vi.fn(), ...extra });
  const gains: Array<ReturnType<typeof param>> = [];
  const oscs: Array<{ frequency: ReturnType<typeof param>; start: ReturnType<typeof vi.fn>; stop: ReturnType<typeof vi.fn> }> = [];
  const ctx = {
    currentTime: 10,
    sampleRate: 8000,
    createGain: () => { const gain = param(); gains.push(gain); return node({ gain }); },
    createBuffer: (_c: number, len: number) => ({ getChannelData: () => new Float32Array(len) }),
    createBufferSource: () => node({ buffer: null, start: vi.fn(), stop: vi.fn() }),
    createBiquadFilter: () => node({ type: '', Q: param(), frequency: param() }),
    createOscillator: () => { const o = node({ type: '', frequency: param(), start: vi.fn(), stop: vi.fn() }); oscs.push(o); return o; },
  };
  return { ctx: ctx as unknown as AudioContext, gains, oscs };
}

describe('the emblem sound (R-LAUNCHER-10)', () => {
  it('is quiet: the whoosh peaks under a tenth, the boom at a half, before the game-sounds volume', () => {
    expect(ENTER_EMBLEM_LEVELS.whoosh).toBeLessThanOrEqual(0.1);
    expect(ENTER_EMBLEM_LEVELS.boom).toBeLessThanOrEqual(0.5);
    const { ctx, gains } = fakeCtx();
    playEnterEmblemSound(ctx, {} as AudioNode, 0.9)();
    const peaks = gains.flatMap((g) => g.linearRampToValueAtTime.mock.calls.map((c) => c[0] as number));
    expect(Math.max(...peaks)).toBe(ENTER_EMBLEM_LEVELS.boom);
  });

  it('the boom is deep (a sine that starts at 62 Hz and falls) and lands during the fade-in', () => {
    const { ctx, oscs } = fakeCtx();
    playEnterEmblemSound(ctx, {} as AudioNode, 0.9)();
    const sub = oscs[0];
    expect(sub.frequency.setValueAtTime.mock.calls[0][0]).toBe(62);
    expect(sub.frequency.exponentialRampToValueAtTime.mock.calls[0][0]).toBe(34);
    const at = sub.start.mock.calls[0][0] as number;
    expect(at).toBeGreaterThan(10);
    expect(at).toBeLessThan(10 + 0.9);
  });

  it('releases its nodes on its own after the tail', () => {
    vi.useFakeTimers();
    const { ctx, gains } = fakeCtx();
    playEnterEmblemSound(ctx, {} as AudioNode, 0.9);
    expect(gains.length).toBeGreaterThan(0);
    expect(() => vi.advanceTimersByTime(ENTER_EMBLEM_TAIL_S * 1000)).not.toThrow();
    vi.useRealTimers();
  });
});
