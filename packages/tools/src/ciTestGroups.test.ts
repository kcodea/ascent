import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import config from '../../../vitest.config';

/** R-CI-SPEED-01: splitting a slow suite over files and runners must never drop a test from CI. */
const root = join(__dirname, '../../..');
const ci = readFileSync(join(root, '.github/workflows/ci.yml'), 'utf8');
const select = (mode: string) => (config as (e: { mode: string; command: 'serve' }) => { test: { include: string[]; exclude: string[] } })({ mode, command: 'serve' }).test;

describe('the CI test groups', () => {
  const heavy = [...ci.matchAll(/--mode heavy-(\d+)/g)].map((m) => Number(m[1]));

  it('CI runs every heavy group, once each', () => {
    expect(heavy).toEqual(heavy.map((_, i) => i));
    for (const i of heavy) expect(select(`heavy-${i}`).include.length).toBeGreaterThan(0);
    expect(() => select(`heavy-${heavy.length}`)).toThrow(/no HEAVY_GROUPS/);
  });

  it('CI runs every light shard, once each', () => {
    const shards = [...ci.matchAll(/--mode light --shard=(\d+)\/(\d+)/g)].map((m) => [Number(m[1]), Number(m[2])]);
    expect(shards.length).toBeGreaterThan(0);
    expect(shards).toEqual(shards.map((_, i) => [i + 1, shards.length]));
  });

  it('every self-play lobby file is in a heavy group', () => {
    const names = heavy.flatMap((i) => select(`heavy-${i}`).include).filter((p) => p.includes('/selfPlayLobby')).flatMap((p) => {
      const f = p.split('/').pop()!; const m = /^(.*)\{(.*)\}(.*)$/.exec(f);
      return m ? m[2]!.split(',').map((x) => m[1] + x + m[3]) : [f];
    });
    const onDisk = readdirSync(join(root, 'packages/sim/src/balance')).filter((f) => /^selfPlayLobby(\..*)?\.test\.ts$/.test(f));
    expect(names.sort()).toEqual(onDisk.sort());
  });
});
