import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

const { isRemoteNetworkError, smokeIdentity } = createRequire(import.meta.url)('./smokeClassify.cjs') as {
  isRemoteNetworkError: (message: string, sourceId?: string) => boolean;
  smokeIdentity: (boot: unknown, version: string) => { ranFrom: string; version: string };
};

describe('smoke report identity (which files ran, which version)', () => {
  it('a pack boot reports ranFrom pack', () => {
    expect(smokeIdentity({ builtIn: false, version: '0.2.31' }, '0.2.31')).toEqual({ ranFrom: 'pack', version: '0.2.31' });
  });
  it('a built-in boot, or no boot record at all, reports built-in', () => {
    expect(smokeIdentity({ builtIn: true }, '0.2.30')).toEqual({ ranFrom: 'built-in', version: '0.2.30' });
    expect(smokeIdentity(null, '0.2.30')).toEqual({ ranFrom: 'built-in', version: '0.2.30' });
  });
  it('main.cjs stamps it on every smoke report, in the one function that writes them', () => {
    const main = readFileSync(new URL('./main.cjs', import.meta.url), 'utf8');
    const writer = main.slice(main.indexOf('function writeSmokeReport('), main.indexOf('function launcherSmokeCapMs('));
    expect(writer).toContain('...smokeIdentity(BOOT, app.getVersion())');
    expect(main.split('fs.writeFileSync(out, ')).toHaveLength(2); // one writer only
  });
});

describe('smoke console-error classifier', () => {
  it('treats a CORS block against a remote https URL as a network refusal', () => {
    expect(isRemoteNetworkError("Access to fetch at 'https://w.example.workers.dev/rooms' from origin 'app://ascent' has been blocked by CORS policy: x")).toBe(true);
  });
  it('treats net::ERR_* with a remote http(s) URL (message or sourceId) as a network refusal', () => {
    expect(isRemoteNetworkError('GET https://api.example.com/x net::ERR_CONNECTION_REFUSED')).toBe(true);
    expect(isRemoteNetworkError('Failed to load resource: net::ERR_NAME_NOT_RESOLVED', 'https://api.example.com/x')).toBe(true);
  });
  it('keeps a URL-less Failed-to-load net::ERR_* (e.g. a broken app:// asset) as a plain console error', () => {
    expect(isRemoteNetworkError('Failed to load resource: net::ERR_FILE_NOT_FOUND')).toBe(false);
    expect(isRemoteNetworkError('Failed to load resource: net::ERR_FAILED', 'app://ascent/assets/x.js')).toBe(false);
  });
  it('keeps ordinary script errors as console errors', () => {
    expect(isRemoteNetworkError('Uncaught TypeError: x is undefined', 'https://example.com/a.js')).toBe(false);
  });
});
