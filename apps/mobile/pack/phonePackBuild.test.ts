import { afterEach, describe, expect, it } from 'vitest';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
// @ts-expect-error a plain .mjs build script, no types
import * as build from './phonePackBuild.mjs';
import { MAX_PACK_BYTES, PHONE_MANIFEST_FILE, PHONE_PACK_FILE, validPhoneJson } from '../src/phonePack';
import { MOBILE_RUNTIME } from '../mobileRuntime';
import { RELEASE_ASSETS, phoneFeedProblem, phoneZipProblem } from '../../desktop/ship/shipLib.mjs';

/**
 * BUILDING THE PHONE PACK (R-MOBILE-PACK-01, owner 2026-12-15: "Yes, start it", on publishing the phone version of
 * the game with each release). Pins:
 *  - the pack is the web build minus every full-size original that has a phone copy, and nothing else is dropped;
 *  - it is staged from the LOOSE build (before game.pak), into a new folder, leaving the build untouched;
 *  - phone.json is written only when the zip is exactly the staged files with index.html at its root;
 *  - what the build writes is what the shell accepts (validPhoneJson), at the shell's own runtime;
 *  - the release workflow builds it from the desktop release's own web build, and ship requires both files.
 */
const b = build as {
  PHONE_ZIP: string; PHONE_MANIFEST: string; MAX_PACK_BYTES: number;
  originalOf(rel: string): string | null;
  phoneFiles(rels: string[]): { keep: string[]; dropped: string[] };
  validPhoneManifest(o: unknown): boolean;
  readMobileRuntime(): number;
  stagePhonePack(o: { dist: string; stageDir: string }): { files: number; bytes: number; droppedFiles: number; droppedBytes: number };
  phoneManifest(o: { version: string; runtime: number; stageDir: string; zipFile: string; entries?: Map<string, number> }): Promise<Record<string, unknown>>;
};

const tmps: string[] = [];
afterEach(() => { for (const t of tmps.splice(0)) rmSync(t, { recursive: true, force: true }); });
function tree(files: Record<string, string>): string {
  const root = mkdtempSync(path.join(tmpdir(), 'phonepack-'));
  tmps.push(root);
  for (const [rel, body] of Object.entries(files)) {
    const p = path.join(root, 'dist', ...rel.split('/'));
    mkdirSync(path.dirname(p), { recursive: true });
    writeFileSync(p, body);
  }
  return root;
}
const BUILD = {
  'index.html': '<html>',
  'release.json': '{}',
  'assets/app-abc.js': 'js',
  'assets/hero-123.webp': 'FULL-SIZE-HERO',
  'assets/m1/hero-123.webp': 'small',
  'assets/icon-9.webp': 'no copy',
  'frames/gold.webp': 'FULL-SIZE-FRAME',
  'm1/frames/gold.webp': 'sm',
  'cursors/gauntlet_open.svg': '<svg/>',
};

describe('which files a phone needs', () => {
  it('maps a phone copy back to the original it replaces', () => {
    expect(b.originalOf('assets/m1/hero-123.webp')).toBe('assets/hero-123.webp');
    expect(b.originalOf('m1/frames/gold.webp')).toBe('frames/gold.webp');
    expect(b.originalOf('assets/hero-123.webp')).toBeNull();
    expect(b.originalOf('frames/m1/x.webp')).toBeNull();
  });

  it('drops only an original whose phone copy is in the build', () => {
    const { keep, dropped } = b.phoneFiles(Object.keys(BUILD));
    expect(dropped).toEqual(['assets/hero-123.webp', 'frames/gold.webp']);
    expect(keep).toEqual(['assets/app-abc.js', 'assets/icon-9.webp', 'assets/m1/hero-123.webp', 'cursors/gauntlet_open.svg', 'index.html', 'm1/frames/gold.webp', 'release.json']);
  });

  it('refuses a build that cannot be a phone pack', () => {
    expect(() => b.phoneFiles(['assets/a.js'])).toThrow(/no index\.html/);
    expect(() => b.phoneFiles(['index.html', 'game.pak', 'release.json'])).toThrow(/BEFORE gamePak/);
    expect(() => b.phoneFiles(['index.html', 'assets/a.js', 'assets/hero.webp'])).toThrow(/no phone art copies/);
  });
});

describe('staging', () => {
  it('copies the phone files into a new folder and leaves the build untouched', () => {
    const root = tree(BUILD);
    const r = b.stagePhonePack({ dist: path.join(root, 'dist'), stageDir: path.join(root, 'stage') });
    expect(r).toMatchObject({ files: 7, droppedFiles: 2, droppedBytes: 'FULL-SIZE-HERO'.length + 'FULL-SIZE-FRAME'.length });
    expect(existsSync(path.join(root, 'stage', 'index.html'))).toBe(true);
    expect(readFileSync(path.join(root, 'stage', 'assets', 'm1', 'hero-123.webp'), 'utf8')).toBe('small');
    expect(existsSync(path.join(root, 'stage', 'assets', 'hero-123.webp'))).toBe(false);
    expect(existsSync(path.join(root, 'stage', 'frames', 'gold.webp'))).toBe(false);
    expect(existsSync(path.join(root, 'dist', 'assets', 'hero-123.webp'))).toBe(true); // the desktop build still has it
  });

  it('refuses to stage over an existing folder', () => {
    const root = tree(BUILD);
    mkdirSync(path.join(root, 'stage'));
    expect(() => b.stagePhonePack({ dist: path.join(root, 'dist'), stageDir: path.join(root, 'stage') })).toThrow(/already exists/);
  });
});

describe('phone.json', () => {
  function staged() {
    const root = tree(BUILD);
    const stageDir = path.join(root, 'stage');
    b.stagePhonePack({ dist: path.join(root, 'dist'), stageDir });
    const zipFile = path.join(root, b.PHONE_ZIP);
    writeFileSync(zipFile, 'pretend zip bytes');
    const entries = new Map<string, number>([['index.html', 6], ['release.json', 2], ['assets/app-abc.js', 2], ['assets/m1/hero-123.webp', 5], ['assets/icon-9.webp', 7], ['m1/frames/gold.webp', 2], ['cursors/gauntlet_open.svg', 6]]);
    return { stageDir, zipFile, entries };
  }

  it('is exactly what the shell accepts, at the shell\'s runtime, with the zip\'s own size and SHA-256', async () => {
    const s = staged();
    const m = await b.phoneManifest({ version: '0.3.1', runtime: b.readMobileRuntime(), ...s });
    expect(validPhoneJson(m)).toEqual(m);
    expect(m).toMatchObject({ version: '0.3.1', runtime: MOBILE_RUNTIME, file: PHONE_PACK_FILE, size: 'pretend zip bytes'.length });
    expect(m.sha256).toBe(createHash('sha256').update('pretend zip bytes').digest('hex'));
  });

  it('refuses a zip that is not exactly the staged files', async () => {
    const s = staged();
    const wrapped = new Map([...s.entries].map(([k, v]) => [`stage/${k}`, v] as const));
    await expect(b.phoneManifest({ version: '0.3.1', runtime: 1, ...s, entries: wrapped })).rejects.toThrow(/index\.html is at the root/);
    const short = new Map(s.entries); short.delete('assets/app-abc.js');
    await expect(b.phoneManifest({ version: '0.3.1', runtime: 1, ...s, entries: short })).rejects.toThrow(/missing assets\/app-abc\.js/);
    const resized = new Map(s.entries); resized.set('index.html', 999);
    await expect(b.phoneManifest({ version: '0.3.1', runtime: 1, ...s, entries: resized })).rejects.toThrow(/999 bytes/);
  });

  it('refuses a stage with a full-size original back in it, and a bad version', async () => {
    const s = staged();
    writeFileSync(path.join(s.stageDir, 'assets', 'hero-123.webp'), 'FULL');
    await expect(b.phoneManifest({ version: '0.3.1', runtime: 1, ...s })).rejects.toThrow(/originals must be left out/);
    await expect(b.phoneManifest({ version: 'v0.3.1', runtime: 1, ...s })).rejects.toThrow(/plain semver/);
  });

  it('the build script and the shell agree on names, limits and what is valid', () => {
    expect(b.PHONE_ZIP).toBe(PHONE_PACK_FILE);
    expect(b.PHONE_MANIFEST).toBe(PHONE_MANIFEST_FILE);
    expect(b.MAX_PACK_BYTES).toBe(MAX_PACK_BYTES);
    expect(b.readMobileRuntime()).toBe(MOBILE_RUNTIME);
    const good = { version: '0.3.1', runtime: 1, file: PHONE_PACK_FILE, size: 10, sha256: 'a'.repeat(64) };
    for (const v of [good, { ...good, runtime: 0 }, { ...good, file: 'ASCENT-pack.zip' }, { ...good, sha256: 'A'.repeat(64) }, { ...good, size: MAX_PACK_BYTES + 1 }, { ...good, version: '1.2' }, null, []]) {
      expect(b.validPhoneManifest(v), JSON.stringify(v)).toBe(validPhoneJson(v) !== null);
    }
  });
});

describe('the release', () => {
  const wf = readFileSync(fileURLToPath(new URL('../../../.github/workflows/desktop-release.yml', import.meta.url)), 'utf8').replace(/\r\n/g, '\n');

  it('stages the phone pack from the desktop release\'s own web build, before that build is packed into game.pak', () => {
    const stage = wf.indexOf('node apps/mobile/pack/phonePackBuild.mjs stage apps/web/dist phone-out/stage');
    expect(stage).toBeGreaterThan(wf.indexOf('- name: Write release.json'));
    expect(stage).toBeLessThan(wf.indexOf('node apps/desktop/gamePak.cjs apps/web/dist'));
  });

  it('zips the stage\'s contents (index.html at the root), then writes and checks phone.json', () => {
    expect(wf).toMatch(/cd phone-out\/stage && 7z a -tzip -mx=1 [^\n]*\.\.\/ASCENT-phone\.zip \.\)/);
    expect(wf).toContain('node apps/mobile/pack/phonePackBuild.mjs manifest phone-out/stage phone-out/ASCENT-phone.zip "$BUILD_VERSION"');
  });

  it('a pull request touching the phone pack build runs the workflow', () => {
    expect(wf).toContain("- 'apps/mobile/pack/**'");
    expect(wf).toContain("- 'apps/mobile/mobileRuntime.ts'");
  });

  it('ship requires both phone files on every release', () => {
    expect(RELEASE_ASSETS).toContain(PHONE_PACK_FILE);
    expect(RELEASE_ASSETS).toContain(PHONE_MANIFEST_FILE);
  });

  it('the phone pack is its own artifact, and the publish job attaches both files from it', () => {
    expect(wf).toContain('name: ascent-phone-${{ env.BUILD_VERSION }}');
    expect(wf).toContain('name: ascent-phone-${{ inputs.version }}\n          path: phone');
    expect(wf).toContain('phone/ASCENT-phone.zip');
    expect(wf).toContain('phone/phone.json');
    expect(wf).toContain('pack/ASCENT-pack.zip \\'); // the game pack artifact keeps its layout
  });

  const good = { version: '0.3.1', runtime: 1, file: PHONE_PACK_FILE, size: 305_000_000, sha256: 'a'.repeat(64) };
  it('after publishing, ship accepts only a phone.json the shell would accept, naming the shipped version', () => {
    expect(phoneFeedProblem(JSON.stringify(good), '0.3.1')).toBeNull();
    expect(phoneFeedProblem(JSON.stringify(good), '0.3.2')).toMatch(/reports 0\.3\.1, not 0\.3\.2/);
    expect(phoneFeedProblem('<html>Not Found</html>', '0.3.1')).toMatch(/JSON/);
    for (const bad of [{ ...good, file: 'ASCENT-pack.zip' }, { ...good, sha256: 'x' }, { ...good, runtime: 0 }, { ...good, size: 0 }, []]) {
      expect(validPhoneJson(bad)).toBeNull();
      expect(phoneFeedProblem(JSON.stringify(bad), '0.3.1'), JSON.stringify(bad)).toMatch(/valid/);
    }
  });

  it('and requires the published zip to be exactly the size phone.json names', () => {
    const assets = (size: number) => [{ name: 'ASCENT-pack.zip', size: 5 }, { name: PHONE_PACK_FILE, size }, { name: 'phone.json', size: 9 }];
    expect(phoneZipProblem(assets(305_000_000), JSON.stringify(good))).toBeNull();
    expect(phoneZipProblem(assets(304_999_999), JSON.stringify(good))).toMatch(/304999999.*305000000/);
    expect(phoneZipProblem([{ name: 'ASCENT-pack.zip', size: 5 }], JSON.stringify(good))).toMatch(/0 ASCENT-phone\.zip/);
    expect(phoneZipProblem(assets(1), 'garbage')).toMatch(/JSON/);
  });

  it('ship runs both phone checks after the desktop pack checks and before it reports success', () => {
    const ship = readFileSync(fileURLToPath(new URL('../../../scripts/ship.mjs', import.meta.url)), 'utf8').replace(/\r\n/g, '\n');
    expect(ship).toContain('`https://github.com/${REPO}/releases/latest/download/phone.json`');
    const desktop = ship.indexOf('✓ ASCENT-pack.zip matches pack.json');
    const feed = ship.indexOf('✓ phone.json reports');
    const zip = ship.indexOf('✓ ASCENT-phone.zip matches phone.json');
    expect(desktop).toBeGreaterThan(0);
    expect(feed).toBeGreaterThan(desktop);
    expect(zip).toBeGreaterThan(feed);
    expect(ship.indexOf('✓ SHIPPED ASCENT')).toBeGreaterThan(zip);
    expect(ship.slice(desktop, zip)).toContain('phoneFeedProblem(phoneText, plan.version)');
    expect(ship.slice(desktop, zip)).toContain('phoneZipProblem(released?.assets, phoneText)');
  });
});
