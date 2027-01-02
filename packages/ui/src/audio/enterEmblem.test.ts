import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ENTER_EMBLEM_BOOM_AT_S, ENTER_EMBLEM_LEVELS, ENTER_EMBLEM_WHOOSH_SKIP_S, __resetEnterEmblemForTests, playEnterEmblemSound, prepareEnterEmblemSound } from './enterEmblem';

interface Started { buffer: unknown; level: number; at: number; skip: number }

function fakeCtx() {
  const started: Started[] = [];
  const ctx = {
    currentTime: 10,
    decodeAudioData: vi.fn(async (ab: ArrayBuffer) => ({ bytes: ab.byteLength })),
    createGain: () => ({ gain: { value: 0 }, connect: (n: unknown) => n, disconnect: vi.fn() }),
    createBufferSource: () => {
      const src = {
        buffer: null as unknown, onended: null as unknown, level: 0,
        connect: (g: { gain: { value: number } }) => { src.level = g.gain.value; return g; },
        start: (at: number, skip = 0) => { started.push({ buffer: src.buffer, level: src.level, at, skip }); },
      };
      return src;
    },
  };
  return { ctx: ctx as unknown as AudioContext, raw: ctx, started };
}

describe('the emblem sound (R-LAUNCHER-10)', () => {
  beforeEach(() => {
    __resetEnterEmblemForTests();
    vi.stubGlobal('fetch', vi.fn(async (url: string) => ({ arrayBuffer: async () => new ArrayBuffer(String(url).includes('boom') ? 2 : 1) })));
  });
  afterEach(() => { vi.unstubAllGlobals(); });

  it('both clips are in the repo and neither plays at full level', () => {
    for (const f of ['enter-whoosh.mp3', 'enter-boom.mp3']) expect(existsSync(resolve(__dirname, 'launcher', f))).toBe(true);
    expect(ENTER_EMBLEM_LEVELS.whoosh).toBeLessThan(1);
    expect(ENTER_EMBLEM_LEVELS.boom).toBeLessThan(1);
  });

  it('plays the whoosh at once and the boom on its peak, each at its level', async () => {
    const { ctx, started } = fakeCtx();
    await prepareEnterEmblemSound(ctx);
    playEnterEmblemSound(ctx, {} as AudioNode);
    await vi.waitFor(() => expect(started.length).toBe(2), 30_000);
    expect(started[0].level).toBe(ENTER_EMBLEM_LEVELS.whoosh);
    expect(started[1].level).toBe(ENTER_EMBLEM_LEVELS.boom);
    expect(started[1].at - started[0].at).toBeCloseTo(ENTER_EMBLEM_BOOM_AT_S, 5);
    expect(started[0].skip).toBe(ENTER_EMBLEM_WHOOSH_SKIP_S); // the whoosh's silent opening is skipped
    expect(started[1].skip).toBe(0);
  });

  it('decodes each clip once however often it is prepared', async () => {
    const { ctx, raw } = fakeCtx();
    await prepareEnterEmblemSound(ctx);
    await prepareEnterEmblemSound(ctx);
    expect(raw.decodeAudioData).toHaveBeenCalledTimes(2);
  });

  it('clips that are ready too late stay silent; a clip that fails to load is skipped', async () => {
    const late = fakeCtx();
    playEnterEmblemSound(late.ctx, {} as AudioNode);
    late.raw.currentTime = 11; // decoding took a second
    await new Promise((r) => setTimeout(r, 20));
    expect(late.started.length).toBe(0);

    __resetEnterEmblemForTests();
    vi.stubGlobal('fetch', vi.fn(async (url: string) => { if (String(url).includes('boom')) throw new Error('gone'); return { arrayBuffer: async () => new ArrayBuffer(1) }; }));
    const one = fakeCtx();
    await prepareEnterEmblemSound(one.ctx);
    playEnterEmblemSound(one.ctx, {} as AudioNode);
    await vi.waitFor(() => expect(one.started.length).toBe(1), 30_000);
  });
});
