import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const req = createRequire(import.meta.url);
const { RUNTIME, hashInstallerInputs } = req('./runtime.cjs') as {
  RUNTIME: number;
  hashInstallerInputs: (fs: unknown, dir: string) => string;
};
const lock = JSON.parse(fs.readFileSync(path.join(__dirname, 'runtime.lock.json'), 'utf8')) as {
  runtime: number; electron: string; installerInputs: string;
};
const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, 'package.json'), 'utf8')) as { devDependencies: Record<string, string> };

describe('runtime lock', () => {
  it('the lock names the pinned Electron version, exactly', () => {
    expect(pkg.devDependencies.electron).toBe(lock.electron);
    expect(lock.electron).toMatch(/^\d+\.\d+\.\d+$/);
  });
  it('RUNTIME matches the lock', () => expect(RUNTIME).toBe(lock.runtime));
  it('installer-only inputs are unchanged since the lock (changed? bump RUNTIME in runtime.cjs and the lock, then update the hash)', () => {
    expect(hashInstallerInputs(fs, __dirname)).toBe(lock.installerInputs);
  });
});
