import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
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

describe('hashInstallerInputs', () => {
  it('hashes text inputs by content, not line endings: a CRLF checkout and an LF checkout agree (git stores LF; CI checks out LF)', () => {
    const tmp = (tag: string) => fs.mkdtempSync(path.join(os.tmpdir(), `ascent-runtime-${tag}-`));
    const lf = tmp('lf');
    const crlf = tmp('crlf');
    const ico = Buffer.from([0, 0, 1, 0, 13, 10, 13, 10]); // binary: kept as raw bytes, even its \r\n pairs
    for (const [dir, eol] of [[lf, '\n'], [crlf, '\r\n']] as const) {
      fs.writeFileSync(path.join(dir, 'electron-builder.json'), ['{', '  "a": 1', '}', ''].join(eol));
      fs.writeFileSync(path.join(dir, 'boot.cjs'), ['const a = 1;', 'module.exports = a;', ''].join(eol));
      fs.writeFileSync(path.join(dir, 'installer.nsh'), ['!macro customUnInstall', '!macroend', ''].join(eol));
      fs.writeFileSync(path.join(dir, 'icon.ico'), ico);
    }
    expect(hashInstallerInputs(fs, crlf)).toBe(hashInstallerInputs(fs, lf));
    // the icon stays raw bytes: normalising its \r\n would change the hash
    fs.writeFileSync(path.join(crlf, 'icon.ico'), Buffer.from([0, 0, 1, 0, 10, 10]));
    expect(hashInstallerInputs(fs, crlf)).not.toBe(hashInstallerInputs(fs, lf));
  });
});
