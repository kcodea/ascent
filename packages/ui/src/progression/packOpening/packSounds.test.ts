import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ ctx: null as unknown, clips: [] as { clip?: string; category: string; gain: number; rate: number }[], buf: null as unknown }));
vi.mock('../../sfx', () => ({
  audioContext: () => h.ctx,
  fxBusTarget: () => ({ connect: () => undefined }),
  getFxClipBuffer: () => h.buf,
  playTailedClip: (clip: string, category: string, o: { gain: number; rate: number }) => { h.clips.push({ clip, category, gain: o.gain, rate: o.rate }); return null; },
}));

import { CARD_CUES, createPackSounds, FOIL, PACK_CUES } from './packSounds';

interface FakeParam { value: number; targets: number[]; setTargetAtTime(v: number): void; setValueAtTime(v: number): void; exponentialRampToValueAtTime(v: number): void; linearRampToValueAtTime(v: number): void; cancelScheduledValues(): void }
const param = (v = 0): FakeParam => {
  const p: FakeParam = { value: v, targets: [], setTargetAtTime(x) { p.targets.push(x); }, setValueAtTime(x) { p.value = x; }, exponentialRampToValueAtTime() {}, linearRampToValueAtTime() {}, cancelScheduledValues() {} };
  return p;
};
const node = (extra: Record<string, unknown> = {}): Record<string, unknown> => {
  const n: Record<string, unknown> = { connect: (t: unknown) => t, disconnect: () => undefined, start: () => undefined, stop: () => undefined, ...extra };
  return n;
};
function fakeCtx(): { ctx: unknown; gains: Array<{ gain: FakeParam }>; counts: { sources: number } } {
  const gains: Array<{ gain: FakeParam }> = [];
  const counts = { sources: 0 };
  const ctx = {
    currentTime: 0, sampleRate: 8000,
    createBuffer: (_c: number, len: number) => ({ getChannelData: () => new Float32Array(len) }),
    createGain: () => { const g = node({ gain: param(1) }) as { gain: FakeParam }; gains.push(g); return g; },
    createBiquadFilter: () => node({ frequency: param(), Q: param(), type: '' }),
    createBufferSource: () => { counts.sources++; return node({ buffer: null, loop: false, playbackRate: param(1) }); },
    createOscillator: () => { counts.sources++; return node({ frequency: param() }); },
  };
  return { ctx, gains, counts };
}

const callAll = (s: ReturnType<typeof createPackSounds>): void => {
  s.pop(); s.tear(5); s.crackle(5, 1); s.rip(); s.sleeveFree(); s.slide(5); s.drop(); s.whoosh();
  s.squeeze(); s.handle(0.5); s.handle(0); s.press(); s.tease(0); s.tease(4); s.tease(99); s.tease(-1); s.heartbeat(3); s.heartbeat(4); s.land('common'); s.land('epic'); s.land('ancient'); s.flip('epic', true); s.bigPull('legendary'); s.bigPull('ancient'); s.bigPull('none'); s.bigLand('legendary'); s.bigLand('none'); s.stamp(); s.dissolve(0); s.dissolve(3); s.shatter(1); s.stream(); s.tally(0.2); s.tally(0.9); s.aetherLand(); s.aether(); s.summary(); s.silence(); s.dispose();
};

describe('packSounds', () => {
  beforeEach(() => { h.ctx = null; h.clips.length = 0; h.buf = null; });

  it('every cue is a no-op when there is no AudioContext', () => {
    expect(() => callAll(createPackSounds())).not.toThrow();
  });

  it('every cue runs against a minimal fake AudioContext', () => {
    h.ctx = fakeCtx().ctx;
    expect(() => callAll(createPackSounds())).not.toThrow();
  });

  it('silence() stops the loops', () => {
    const f = fakeCtx();
    h.ctx = f.ctx;
    const s = createPackSounds();
    s.tear(9); s.slide(10);
    s.silence();
    const loopGains = f.gains.slice(1).filter((g) => g.gain.targets.length > 0); // gains[0] is the master
    expect(loopGains.length).toBeGreaterThanOrEqual(2);
    for (const g of loopGains) expect(g.gain.targets[g.gain.targets.length - 1]).toBe(0);
  });

  it('tear/slide after the first call create no nodes', () => {
    const f = fakeCtx();
    h.ctx = f.ctx;
    const s = createPackSounds();
    s.tear(4);
    const n = f.counts.sources;
    for (let i = 0; i < 20; i++) { s.tear(i); s.slide(i); }
    expect(f.counts.sources).toBe(n);
  });

  it("bigPull plays the big-pull layers on a big pull (Ancient's own slam and swoosh), never on a common card", () => {
    h.ctx = fakeCtx().ctx;
    const s = createPackSounds();
    s.bigPull('none');
    s.flip('common', false);
    // a flip: the chest's reveal cue and the card's own swish; no big-pull cue
    expect(h.clips.map((c) => c.category)).toEqual(['crateReveal', 'crateWhoosh', 'crateWhoosh']); // the reveal cue, the swish, the card snap
    h.clips.length = 0;
    s.bigPull('legendary');
    s.bigPull('ancient');
    // R-PROG-PACK-15: no chest tier burst (the cinematic swoosh impact); Legendary a shimmer, Ancient its slam + swoosh + shimmer
    expect(h.clips.filter((c) => c.category === 'crateTierBurst')).toEqual([]);
    expect(h.clips.map((c) => c.clip)).toEqual(['fx/reveal-shimmer', 'fx/ancient-slam', 'fx/ancient-explosion-swoosh', 'fx/reveal-shimmer']);
  });

  it('bigLand: a Legendary or Ancient face lands with the cinematic boom; nothing else does', () => {
    h.ctx = fakeCtx().ctx;
    const s = createPackSounds();
    s.bigLand('none');
    expect(h.clips).toEqual([]);
    s.bigLand('legendary');
    s.bigLand('ancient');
    expect(h.clips.map((c) => c.clip)).toEqual(['fx/big-pull-boom', 'fx/big-pull-boom']);
  });

  it('R-PROG-PACK-15: the cinematic swoosh impact never plays anywhere in the pack ceremony', () => {
    const BANNED = 'fx/universfield-cinematic-swoosh-impact-454392';
    h.ctx = fakeCtx().ctx;
    h.buf = { duration: 3 };
    const s = createPackSounds();
    s.pop(); s.tear(6); s.crackle(9, 1); s.rip(); s.sleeveFree(); s.slide(5); s.drop(); s.whoosh(); s.squeeze(); s.handle(1); s.press();
    for (let st = 0; st < 5; st++) { s.tease(st); s.heartbeat(st); }
    for (const r of ['common', 'rare', 'epic', 'legendary', 'ancient'] as const) { s.flip(r, true); s.land(r); }
    s.bigPull('legendary'); s.bigPull('ancient'); s.stamp(); s.dissolve(0); s.shatter(0); s.stream(); s.tally(0.5); s.aetherLand(); s.aether(); s.summary();
    expect(h.clips.length).toBeGreaterThan(10);
    expect(h.clips.filter((c) => c.clip === BANNED || c.category === 'crateTierBurst')).toEqual([]);
    // and no table names it, so a later edit cannot slip it back in through a cue
    expect(JSON.stringify([PACK_CUES, CARD_CUES, FOIL])).not.toContain('universfield-cinematic-swoosh-impact');
  });

  it('the wrapper plays RECORDED foil once it has decoded: one standing loop per recording, grains throttled', () => {
    const f = fakeCtx();
    h.ctx = f.ctx;
    h.buf = { duration: 3 };
    const s = createPackSounds();
    s.tear(4);
    const afterFirst = f.counts.sources;
    for (let i = 0; i < 30; i++) { s.tear(i); s.slide(i); }
    // the recorded tear and slide loops are built once each, never per frame
    expect(f.counts.sources).toBeLessThanOrEqual(afterFirst + 1);
    const n = f.counts.sources;
    // the fake clock never advances, so every grain after the first lands inside the grain gap: no node storm
    for (let i = 0; i < 200; i++) { s.handle(1); s.crackle(40, 1); }
    expect(f.counts.sources).toBeLessThanOrEqual(n + 1);
    // the one-shots play the recordings (a node each), and nothing throws
    expect(() => { s.pop(); s.squeeze(); s.rip(); s.sleeveFree(); s.drop(); s.whoosh(); s.silence(); s.dispose(); }).not.toThrow();
  });

  it('dispose() is idempotent', () => {
    h.ctx = fakeCtx().ctx;
    const s = createPackSounds();
    s.tear(3);
    s.dispose();
    expect(() => s.dispose()).not.toThrow();
    expect(() => s.pop()).not.toThrow();
  });
});
