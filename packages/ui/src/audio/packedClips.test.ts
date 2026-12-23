import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createPackedClips, createPlainClips, packChannel, unpackChannel } from './packedClips';

/** R-PHONE-AUDIO-PACKED-01: a phone keeps its clips at half the bytes, and they play back the same. */
const fake = (channels: number, length: number, rate: number): AudioBuffer => {
  const data = Array.from({ length: channels }, () => new Float32Array(length));
  return { numberOfChannels: channels, length, sampleRate: rate, duration: length / rate, getChannelData: (c: number) => data[c]! } as unknown as AudioBuffer;
};
const tone = (length: number, level: number, rate = 48000): AudioBuffer => {
  const b = fake(1, length, rate);
  const d = b.getChannelData(0);
  for (let i = 0; i < length; i++) d[i] = Math.sin(i / 7) * level;
  return b;
};

describe('packed clips', () => {
  it.each([1.3, 1, 0.01])('a clip at level %s comes back within one 16-bit step of its own peak', (level) => {
    const src = tone(4800, level).getChannelData(0);
    const out = new Float32Array(src.length);
    unpackChannel(packChannel(src), out);
    let worst = 0;
    for (let i = 0; i < src.length; i++) worst = Math.max(worst, Math.abs(src[i]! - out[i]!));
    expect(worst).toBeLessThanOrEqual((level / 32767) * 1.01);
  });

  it('silence stays silence', () => {
    const out = new Float32Array(4).fill(1);
    unpackChannel(packChannel(new Float32Array(4)), out);
    expect([...out]).toEqual([0, 0, 0, 0]);
  });

  it('holds half the bytes of the float buffer until the clip plays', () => {
    const packed = createPackedClips(fake);
    const plain = createPlainClips();
    for (const s of [packed, plain]) s.set('roll', tone(48000, 0.5));
    expect(packed.bytes()).toBe(plain.bytes() / 2);
    expect(packed.seconds('roll')).toBe(1);
    expect(packed.bytes()).toBe(plain.bytes() / 2); // reading its length built nothing
  });

  it('keeps the latest plays built, up to the cap, and lets go of the oldest', () => {
    let built = 0;
    const s = createPackedClips((c, n, r) => { built++; return fake(c, n, r); }, 8000); // two 1000-sample clips
    for (const n of ['a', 'b', 'c']) s.set(n, tone(1000, 0.5));
    const a = s.get('a');
    expect(s.get('a')).toBe(a);
    expect(built).toBe(1);
    s.get('b'); s.get('a'); s.get('c'); // over the cap: `b` is the oldest play
    expect(built).toBe(3);
    expect(s.get('a')).toBe(a);
    s.get('b');
    expect(built).toBe(4);
    expect(s.bytes()).toBe(3 * 2000 + 8000);
  });

  it('silence at either end costs nothing, and the clip keeps its length and timing (R-PHONE-AUDIO-TRIM-01)', () => {
    const src = tone(40000, 0.8);
    src.getChannelData(0).fill(0, 0, 5000);
    src.getChannelData(0).fill(0.0004, 20000); // a tail 66 dB under the peak
    const s = createPackedClips(fake);
    s.set('woosh', src);
    expect(s.bytes()).toBeLessThanOrEqual(15000 * 2);
    expect(s.seconds('woosh')).toBeCloseTo(40000 / 48000, 6);
    const out = s.get('woosh')!;
    expect(out.length).toBe(40000);
    const [a, b] = [src.getChannelData(0), out.getChannelData(0)];
    let worst = 0;
    for (let i = 0; i < 40000; i++) worst = Math.max(worst, Math.abs(a[i]! - b[i]!));
    expect(worst).toBeLessThanOrEqual(0.0008); // nothing audible went, and nothing moved
  });

  it('a clip bigger than the cap still plays, and a dropped clip leaves nothing behind', () => {
    const s = createPackedClips(fake, 100);
    s.set('long', tone(1000, 0.5));
    expect(s.get('long')?.length).toBe(1000);
    expect(s.delete('long')).toBe(true);
    expect([s.has('long'), s.get('long'), s.size, s.bytes(), s.seconds('long')]).toEqual([false, undefined, 0, 0, 0]);
  });

  it('the sound bank uses it on a phone, and desktop keeps its buffers as they were', () => {
    const src = readFileSync(new URL('../sfx.ts', import.meta.url), 'utf8');
    expect(src).toMatch(/const buffers = LITE_ART \? createPackedClips\(.+\) : createPlainClips\(\);/);
  });
});
