import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { raceTimeout } from '../src/core/raceTimeout';

const fakeTimers = () => {
  const live = new Map<number, () => void>();
  let next = 1;
  return {
    live,
    timers: {
      set: (fn: () => void) => { const h = next++; live.set(h, fn); return h; },
      clear: (h: unknown) => { live.delete(h as number); },
    },
    fire: () => { for (const [h, fn] of [...live]) { live.delete(h); fn(); } },
  };
};

describe('raceTimeout (R-CF-HIBERNATE-01)', () => {
  it('returns the work and leaves no timer scheduled when the work settles first', async () => {
    const t = fakeTimers();
    await expect(raceTimeout(Promise.resolve('done'), 3_000, null, t.timers)).resolves.toBe('done');
    expect(t.live.size).toBe(0);
  });

  it('returns the fallback when the deadline passes first', async () => {
    const t = fakeTimers();
    const p = raceTimeout(new Promise<string>(() => undefined), 3_000, null, t.timers);
    expect(t.live.size).toBe(1);
    t.fire();
    await expect(p).resolves.toBeNull();
  });

  it('rejects with the work and clears the timer', async () => {
    const t = fakeTimers();
    await expect(raceTimeout(Promise.reject(new Error('x')), 3_000, null, t.timers)).rejects.toThrow('x');
    expect(t.live.size).toBe(0);
  });

  it('no Durable Object source schedules a bare setTimeout (it would block hibernation for its whole delay)', () => {
    const dir = join(__dirname, '..', 'src');
    // client.ts runs in the game, not in a Durable Object; raceTimeout.ts is the one sanctioned timer.
    const allowed = new Set(['client.ts', join('core', 'raceTimeout.ts')]);
    const offenders: string[] = [];
    const walk = (d: string, rel: string): void => {
      for (const e of readdirSync(d, { withFileTypes: true })) {
        const r = rel ? join(rel, e.name) : e.name;
        if (e.isDirectory()) walk(join(d, e.name), r);
        else if (e.name.endsWith('.ts') && !allowed.has(r) && /\bsetTimeout\(|\bsetInterval\(/.test(readFileSync(join(d, e.name), 'utf8'))) offenders.push(r);
      }
    };
    walk(dir, '');
    expect(offenders).toEqual([]);
  });
});
