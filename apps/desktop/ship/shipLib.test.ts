import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { nextVersion, releaseNotesMarkdown, addedPatchNoteFiles, notesFromFiles, PATCH_NOTES_DIR, resumeState, previousReleaseDate, expectedRunName, verifyDraft, parseArgs, pickNewRun, allowedOriginsProblem, installEnv, combatFilesChanged, rescorePlan, owedRescore, rescoreFile, parseEnvText, rescoreEnv, COMBAT_FILES, RELEASE_ASSETS, packFeedProblem, packZipProblem, patchNoteGlobPlugin, staticPatchNoteGlob, PATCH_NOTE_GLOB_FILE, launcherArtProblem, LAUNCHER_ART_FILE, verifyState, earlyStart, runState, shipGate } from './shipLib.mjs';

describe('nextVersion', () => {
  it('starts at 0.2.0 when nothing is released', () => expect(nextVersion(null, 'patch')).toBe('0.2.0'));
  it('bumps patch', () => expect(nextVersion('v0.2.0', 'patch')).toBe('0.2.1'));
  it('bumps minor and resets patch', () => expect(nextVersion('v0.2.9', 'minor')).toBe('0.3.0'));
  it('bumps major and resets the rest', () => expect(nextVersion('v0.3.4', 'major')).toBe('1.0.0'));
  it('accepts a tag without the v', () => expect(nextVersion('1.4.2', 'patch')).toBe('1.4.3'));
  it('rejects a malformed tag', () => expect(() => nextVersion('latest', 'patch')).toThrow());
});

describe('resumeState', () => {
  const saved = { sha: 'abc123', version: '0.2.1', workerUrl: 'https://w', hubUrl: 'https://h', contentRevision: 'r1', extra: 1 };
  it('resumeUsesSavedState: returns the saved fields unchanged and never looks at origin/main', () => {
    expect(resumeState(saved, new Date('2026-11-04T00:00:00Z'))).toEqual({
      sha: 'abc123', version: '0.2.1', workerUrl: 'https://w', hubUrl: 'https://h', contentRevision: 'r1',
    });
  });
  it('refuses incomplete state', () => {
    expect(() => resumeState({ sha: 'abc' }, new Date())).toThrow(/version/);
    expect(() => resumeState(null, new Date())).toThrow();
  });
});

describe('releaseNotesMarkdown', () => {
  const notes = [
    {
      date: '2026-11-04',
      changes: [
        { category: 'Balance', text: 'Rook is stronger.', details: ['+1 Attack', '+2 Health'] },
        { category: 'Systems', text: 'Shop is snappier.' },
        { category: 'Balance', text: 'Sirius reworked.' },
      ],
    },
  ];
  it('groups Game then Systems with details as sub-bullets', () => {
    expect(releaseNotesMarkdown(notes)).toBe(
      ['## Game', '- Rook is stronger.', '  - +1 Attack', '  - +2 Health', '- Sirius reworked.', '', '## Systems', '- Shop is snappier.', ''].join('\n'),
    );
  });
  it('omits an empty group and handles no notes', () => {
    expect(releaseNotesMarkdown([{ date: 'd', changes: [{ category: 'Systems', text: 'x' }] }])).toBe('## Systems\n- x\n');
    expect(releaseNotesMarkdown([])).toContain('ASCENT');
  });
});

describe('previousReleaseDate', () => {
  it('takes YYYY-MM-DD of the newest non-draft release other than the new tag', () => {
    expect(previousReleaseDate([
      { tagName: 'v0.2.1', isDraft: true, publishedAt: null },
      { tagName: 'v0.2.0', isDraft: false, publishedAt: '2026-11-03T10:00:00Z' },
    ])).toBe('2026-11-03');
    expect(previousReleaseDate([])).toBeNull();
  });
});

describe('expectedRunName', () => {
  it('names the run by version and sha', () => expect(expectedRunName('0.2.0', 'abc')).toBe('desktop-release v0.2.0 abc'));
});

describe('verifyDraft', () => {
  const assets = ['ASCENT-Setup.exe', 'ASCENT-Setup.exe.blockmap', 'latest.yml', 'release.json', 'ASCENT-pack.zip', 'pack.json', 'ASCENT-phone.zip', 'phone.json'].map((name) => ({ name }));
  it('expects exactly the eight release assets: the installer, its blockmap and feed, release.json, the game pack and the phone pack with their manifests', () => {
    expect([...RELEASE_ASSETS].sort()).toEqual(['ASCENT-Setup.exe', 'ASCENT-Setup.exe.blockmap', 'ASCENT-pack.zip', 'ASCENT-phone.zip', 'latest.yml', 'pack.json', 'phone.json', 'release.json']);
  });
  for (const pack of ['ASCENT-pack.zip', 'pack.json', 'ASCENT-phone.zip', 'phone.json']) {
    it(`refuses a draft without ${pack}`, () => {
      const v = verifyDraft({ ...good, assets: assets.filter((a) => a.name !== pack) }, { sha: 'abc' });
      expect(v).toMatchObject({ ok: false, reason: expect.stringContaining(pack) });
      expect(v.reason).toContain('expected eight');
    });
  }
  const good = { isDraft: true, targetCommitish: 'abc', assets };
  it('accepts the exact draft', () => expect(verifyDraft(good, { sha: 'abc' }).ok).toBe(true));
  it('refuses a wrong sha', () => expect(verifyDraft({ ...good, targetCommitish: 'zzz' }, { sha: 'abc' }).ok).toBe(false));
  it('refuses a published release', () => expect(verifyDraft({ ...good, isDraft: false }, { sha: 'abc' }).ok).toBe(false));
  it('refuses a missing asset', () => expect(verifyDraft({ ...good, assets: assets.slice(1) }, { sha: 'abc' })).toMatchObject({ ok: false, reason: expect.stringContaining('ASCENT-Setup.exe') }));
  it('refuses an extra asset', () => expect(verifyDraft({ ...good, assets: [...assets, { name: 'x.zip' }] }, { sha: 'abc' }).ok).toBe(false));
  it('refuses no release', () => expect(verifyDraft(null, { sha: 'abc' }).ok).toBe(false));
});

describe('packFeedProblem', () => {
  const good = {
    version: '0.2.31', runtime: 1, file: 'ASCENT-pack.zip', size: 10, sha512: 'abc=',
    files: [{ path: 'dist/index.html', size: 3, sha256: 'ff' }, { path: 'shell/main.cjs', size: 2, sha256: 'ee' }],
  };
  it('is null for a valid pack.json naming the shipped version', () => expect(packFeedProblem(JSON.stringify(good), '0.2.31')).toBeNull());
  it('names the version the feed reports when it is another one', () => {
    expect(packFeedProblem(JSON.stringify({ ...good, version: '0.2.30' }), '0.2.31')).toContain('0.2.30');
  });
  it('refuses text that is not JSON', () => expect(packFeedProblem('<html>Not Found</html>', '0.2.31')).toMatch(/JSON/));
  it('refuses empty text', () => expect(packFeedProblem('', '0.2.31')).not.toBeNull());
  it('refuses a bad shape', () => {
    expect(packFeedProblem(JSON.stringify({ ...good, file: 'other.zip' }), '0.2.31')).toMatch(/valid/);
    expect(packFeedProblem(JSON.stringify({ ...good, files: [{ path: '../evil', size: 1, sha256: 'a' }] }), '0.2.31')).toMatch(/valid/);
    expect(packFeedProblem(JSON.stringify({ version: '0.2.31' }), '0.2.31')).toMatch(/valid/);
    expect(packFeedProblem('[]', '0.2.31')).toMatch(/valid/);
  });
});

describe('packZipProblem (the published zip is the size pack.json names)', () => {
  const packText = JSON.stringify({ version: '0.2.31', runtime: 1, file: 'ASCENT-pack.zip', size: 470_000_000, sha512: 'abc=', files: [] });
  const assets = (size: number) => [{ name: 'ASCENT-Setup.exe', size: 5 }, { name: 'ASCENT-pack.zip', size }, { name: 'pack.json', size: 9 }];
  it('is null when the release asset has exactly the manifest size', () => expect(packZipProblem(assets(470_000_000), packText)).toBeNull());
  it('names both sizes on a mismatch', () => {
    const p = packZipProblem(assets(469_999_999), packText);
    expect(p).toContain('469999999');
    expect(p).toContain('470000000');
  });
  it('refuses a release without exactly one zip, and a pack.json it cannot read', () => {
    expect(packZipProblem([{ name: 'ASCENT-Setup.exe', size: 5 }], packText)).toMatch(/0 ASCENT-pack\.zip/);
    expect(packZipProblem([...assets(1), { name: 'ASCENT-pack.zip', size: 1 }], packText)).toMatch(/2 ASCENT-pack\.zip/);
    expect(packZipProblem(null, packText)).not.toBeNull();
    expect(packZipProblem(assets(1), 'garbage')).toMatch(/JSON/);
    expect(packZipProblem(assets(1), '{}')).toMatch(/size/);
  });
});

describe('R-LAUNCHER-11: a ship brings its own launcher pictures', () => {
  it('refuses a commit whose launcher pictures are the previous release\'s', () => {
    const why = launcherArtProblem({ keep: false, prevTag: 'v0.2.30', changed: ['packages/ui/src/styles.css'] });
    expect(why).toMatch(/have not changed since v0\.2\.30/);
    expect(why).toMatch(/npm run launcher:art/);
    expect(why).toMatch(/--keep-launcher-art/);
    expect(launcherArtProblem({ keep: false, prevTag: 'v0.2.30', changed: [] })).toBeTruthy();
  });
  it('passes once the generated picture file differs from the previous release', () => {
    expect(launcherArtProblem({ keep: false, prevTag: 'v0.2.30', changed: ['apps/web/public/launcher/a.webp', LAUNCHER_ART_FILE] })).toBeNull();
  });
  it('new picture files alone do not pass: the wired file is the proof', () => {
    expect(launcherArtProblem({ keep: false, prevTag: 'v0.2.30', changed: ['apps/web/public/launcher/a.webp'] })).toBeTruthy();
  });
  it('never blocks a first release, an unreadable diff, or --keep-launcher-art', () => {
    expect(launcherArtProblem({ keep: false, prevTag: null, changed: [] })).toBeNull();
    expect(launcherArtProblem({ keep: false, prevTag: 'v0.2.30', changed: null })).toBeNull();
    expect(launcherArtProblem({ keep: true, prevTag: 'v0.2.30', changed: [] })).toBeNull();
  });
  it('the file ship looks for is the one the picture script writes, and it exists', () => {
    expect(existsSync(new URL('../../../' + LAUNCHER_ART_FILE, import.meta.url))).toBe(true);
    expect(readFileSync(new URL('../../../scripts/launcher-art.mjs', import.meta.url), 'utf8')).toContain("'packages', 'ui', 'src', 'launcherArt.ts'");
  });
  it('--keep-launcher-art is a known flag, off by default', () => {
    expect(parseArgs([]).keepArt).toBe(false);
    expect(parseArgs(['--keep-launcher-art'])).toMatchObject({ keepArt: true, error: null });
  });
});

describe('parseArgs', () => {
  it('defaults to patch', () => expect(parseArgs([])).toMatchObject({ bump: 'patch', dry: false, resume: false, error: null }));
  it('takes --minor, --major, --dry-run, --resume', () => {
    expect(parseArgs(['--minor']).bump).toBe('minor');
    expect(parseArgs(['--major', '--dry-run'])).toMatchObject({ bump: 'major', dry: true });
    expect(parseArgs(['--resume']).resume).toBe(true);
  });
  it('rejects unknown arguments and conflicts', () => {
    expect(parseArgs(['--bump', 'minor']).error).toMatch(/unknown/);
    expect(parseArgs(['--wat']).error).toMatch(/unknown/);
    expect(parseArgs(['--minor', '--major']).error).toBeTruthy();
    expect(parseArgs(['--resume', '--minor']).error).toBeTruthy();
  });
});

describe('pickNewRun', () => {
  const t = 'desktop-release v0.2.0 abc';
  it('ignores an old same-title run', () => expect(pickNewRun([{ databaseId: 5, displayTitle: t }], t, [5])).toBeNull());
  it('picks the new run over the old one', () => expect(pickNewRun([{ databaseId: 5, displayTitle: t }, { databaseId: 9, displayTitle: t }], t, [5])).toBe(9));
  it('ignores other titles and no match gives null', () => {
    expect(pickNewRun([{ databaseId: 9, displayTitle: 'other' }], t, [])).toBeNull();
    expect(pickNewRun([], t, [])).toBeNull();
  });
});

describe('allowedOriginsProblem', () => {
  it('unset or empty is fine', () => { expect(allowedOriginsProblem(undefined)).toBeNull(); expect(allowedOriginsProblem('')).toBeNull(); });
  it('a list with app://ascent is fine', () => expect(allowedOriginsProblem('https://a.app, app://ascent')).toBeNull());
  it('a list without it is refused', () => expect(allowedOriginsProblem('https://a.app')).toMatch(/app:\/\/ascent/));
});

describe('R-SHIP-INSTALL-01: a ship never downloads ffmpeg', () => {
  const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
  const read = (f: string) => readFileSync(path.join(root, f), 'utf8').replace(/\r\n/g, '\n');

  it('the install env keeps everything else and names an existing file', () => {
    const env = installEnv({ A: '1' }, process.execPath);
    expect(env).toEqual({ A: '1', FFMPEG_BIN: process.execPath });
    expect(existsSync(env.FFMPEG_BIN!)).toBe(true);
  });

  it('ffmpeg-static takes that file as installed and downloads nothing', () => {
    const dir = path.dirname(createRequire(import.meta.url).resolve('ffmpeg-static/package.json'));
    // an unreachable download host: anything but an early exit fails
    const env = { ...installEnv(process.env, process.execPath), FFMPEG_BINARIES_URL: 'http://127.0.0.1:9' };
    const out = execFileSync(process.execPath, ['install.js'], { cwd: dir, env: env as NodeJS.ProcessEnv, encoding: 'utf8' });
    expect(out).toContain('installed already');
    // control: a file that does not exist makes it try the download, so the override is what stopped it above
    const missing = { ...env, FFMPEG_BIN: path.join(dir, 'no-such-file') };
    expect(() => execFileSync(process.execPath, ['install.js'], { cwd: dir, env: missing as NodeJS.ProcessEnv, stdio: 'pipe' })).toThrow();
  });

  it('ship.mjs and every install step of the installer workflow skip it', () => {
    expect(read('scripts/ship.mjs')).toContain("run('npm ci --no-audit --no-fund', WT, installEnv(process.env, process.execPath));");
    const steps = read('.github/workflows/desktop-release.yml').split(/\n {6}- /).filter((s) => /\bnpm (ci|i|install)\b/.test(s.replace(/#.*/g, '')));
    expect(steps.length).toBe(2);
    for (const s of steps) expect(s).toContain('FFMPEG_BIN: ${{ github.workspace }}/package.json');
  });
});

/**
 * THE POOL RE-SCORE (R-STRENGTH-RESCORE-01, owner 2026-12-01: "build the re-score into ship ascent"). A recorded
 * board's strength score is saved at upload and never recomputed, so a release that changes combat must re-score the
 * pool. These pin when a ship decides to, and that "cannot tell" always means yes.
 */
describe('ship checks the pack feed after it publishes', () => {
  const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
  const ship = readFileSync(path.join(root, 'scripts', 'ship.mjs'), 'utf8').replace(/\r\n/g, '\n');
  it('fetches releases/latest/download/pack.json and dies unless packFeedProblem passes, after the latest.yml check', () => {
    expect(ship).toContain('`https://github.com/${REPO}/releases/latest/download/pack.json`');
    expect(ship).toContain('packText = res.ok ? await res.text() : null;');
    expect(ship).toContain('packFeedProblem(packText, plan.version)');
    const feed = ship.indexOf('✓ latest.yml reports');
    const pack = ship.indexOf('✓ pack.json reports');
    expect(feed).toBeGreaterThan(0);
    expect(pack).toBeGreaterThan(feed);
    expect(ship.slice(feed, pack)).toContain('The release IS published; check it by hand');
    expect(ship.indexOf('✓ SHIPPED ASCENT')).toBeGreaterThan(pack);
  });
  it('then compares the published ASCENT-pack.zip asset size with that pack.json, and dies on a mismatch', () => {
    const pack = ship.indexOf('✓ pack.json reports');
    const zip = ship.indexOf('✓ ASCENT-pack.zip matches pack.json');
    expect(zip).toBeGreaterThan(pack);
    const between = ship.slice(pack, zip);
    expect(between).toContain("gh(['release', 'view', `v${plan.version}`, '--repo', REPO, '--json', 'assets'])");
    expect(between).toContain('packZipProblem(released?.assets, packText)');
    expect(between).toContain('The release IS published; check it by hand');
    expect(ship.indexOf('✓ SHIPPED ASCENT')).toBeGreaterThan(zip);
  });
  it('the dry-run plan names the pack feed check', () => {
    const dry = ship.slice(ship.indexOf('DRY RUN:'), ship.indexOf('process.exit(0)', ship.indexOf('DRY RUN:')));
    expect(dry).toContain('${PACK_FEED}');
  });
});

describe('the pool re-score decision', () => {
  const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
  const read = (f: string) => readFileSync(path.join(root, f), 'utf8').replace(/\r\n/g, '\n');

  it('a combat file is anything under core or content, plus the files a test fight runs through in sim', () => {
    expect(combatFilesChanged([
      'packages/core/src/combat/simulate.ts', 'packages/content/src/cards/set2/demons.ts', 'packages/sim/src/boardSide.ts',
      'packages/sim/src/lobby/strengthReference.v2.json', 'packages/sim/src/reducer.ts', 'packages/ui/src/Unit.tsx', 'scripts/ship.mjs',
    ])).toEqual(['packages/core/src/combat/simulate.ts', 'packages/content/src/cards/set2/demons.ts', 'packages/sim/src/boardSide.ts', 'packages/sim/src/lobby/strengthReference.v2.json']);
  });
  it('tests and docs never count, and Windows separators are read', () => {
    expect(combatFilesChanged(['packages/core/src/combat/simulate.test.ts', 'packages/content/src/sets.test.tsx', 'packages/core/src/README.md'])).toEqual([]);
    expect(combatFilesChanged(['packages\\core\\src\\rng.ts', ' packages/content/src/runes.ts '])).toEqual(['packages/core/src/rng.ts', 'packages/content/src/runes.ts']);
    expect(combatFilesChanged(null)).toEqual([]);
  });
  it('new round sets count: the round scores the medal limits read are fought against them (R-LOBBY-23)', () => {
    const cascades = ['packages/sim/src/lobby/strengthReference.set5.v1.json', 'packages/sim/src/lobby/strengthReference.rounds.set5.v1.json'];
    expect(combatFilesChanged(cascades)).toEqual(cascades);
    expect(combatFilesChanged(['packages/sim/src/lobby/strengthReference.rounds.v1.json'])).toEqual(['packages/sim/src/lobby/strengthReference.rounds.v1.json']);
    const place = ['packages/sim/src/lobby/strengthReference.set8.v1.json', 'packages/sim/src/lobby/strengthSets.ts'];
    expect(combatFilesChanged(place)).toEqual(place); // a location scored later needs no edit here (R-SEASON-05)
  });
  it('every listed sim file exists (a rename must update the list, or the re-score silently stops covering it)', () => {
    for (const f of COMBAT_FILES) expect(existsSync(path.join(root, f)), f).toBe(true);
  });

  it('runs when a combat file changed since the previous release, and says which', () => {
    const p = rescorePlan({ enabled: true, prevTag: 'v0.2.22', changed: ['packages/core/src/combat/bladeMastery.ts', 'packages/ui/src/patchNotes.ts'] });
    expect(p.run).toBe(true);
    expect(p.why).toContain('v0.2.22');
    expect(p.why).toContain('packages/core/src/combat/bladeMastery.ts');
  });
  it('is skipped when nothing that can change a fight differs', () => {
    expect(rescorePlan({ enabled: true, prevTag: 'v0.2.22', changed: ['packages/ui/src/patchNotes.ts', 'packages/core/src/a.test.ts'] }).run).toBe(false);
    expect(rescorePlan({ enabled: true, prevTag: 'v0.2.22', changed: [] }).run).toBe(false);
  });
  it('unknown means yes: no previous release, or a change list that could not be read', () => {
    expect(rescorePlan({ enabled: true, prevTag: null, changed: [] }).run).toBe(true);
    expect(rescorePlan({ enabled: true, prevTag: undefined, changed: null }).run).toBe(true);
    expect(rescorePlan({ enabled: true, prevTag: 'v0.2.22', changed: null }).run).toBe(true);
  });
  it('--no-rescore turns it off, whatever changed', () => {
    expect(parseArgs([]).rescore).toBe(true);
    expect(parseArgs(['--no-rescore'])).toMatchObject({ rescore: false, error: null });
    expect(rescorePlan({ enabled: false, prevTag: 'v0.2.22', changed: ['packages/core/src/rng.ts'] }).run).toBe(false);
  });

  it('a resumed ship keeps the release it compares with; an older saved state has none (so it re-scores)', () => {
    const saved = { sha: 'abc123', version: '0.2.1', workerUrl: 'https://w', hubUrl: 'https://h', contentRevision: 'r1' };
    expect(resumeState({ ...saved, prevTag: 'v0.2.0' }, new Date()).prevTag).toBe('v0.2.0');
    expect(resumeState(saved, new Date()).prevTag).toBeUndefined();
    expect(rescorePlan({ enabled: true, prevTag: resumeState(saved, new Date()).prevTag, changed: null }).run).toBe(true);
  });

  it('a re-score left undone is carried on to the next release, with that release\'s commit', () => {
    const b = { version: '0.2.2', sha: 'b' };
    expect(owedRescore(null, { run: false, why: 'x' }, b)).toBeNull();
    expect(owedRescore(null, { run: true, why: 'x' }, b)).toEqual({ ...b, why: 'x' });
    expect(owedRescore({ version: '0.2.1', sha: 'a', why: 'x' }, { run: false, why: 'y' }, b)).toEqual({ ...b, why: 'still owed from v0.2.1: x' });
  });

  it('the file goes under supabase/ (db:apply takes only those) and is named for the version', () => {
    expect(rescoreFile('0.2.23')).toBe('supabase/backfill/rescore-v0.2.23.sql');
    expect(() => rescoreFile('latest')).toThrow();
    expect(() => rescoreFile('0.2.23; drop')).toThrow();
  });
  it('the generated file is git-ignored', () => {
    expect(read('.gitignore')).toMatch(/^supabase\/backfill\/rescore\*\.sql$/m);
  });

  it('reads .env text and passes on only the three backend settings', () => {
    expect(parseEnvText('A=1\r\n# note\n\nB="x y"\nC=\'q\'\nnot a pair\n=empty')).toEqual({ A: '1', B: 'x y', C: 'q' });
    expect(rescoreEnv('VITE_SUPABASE_URL=https://db\nVITE_SUPABASE_ANON_KEY=pub\nVITE_OTHER=1', 'SUPABASE_SERVICE_ROLE_KEY=svc\nCLOUDFLARE_API_TOKEN=cf'))
      .toEqual({ VITE_SUPABASE_URL: 'https://db', VITE_SUPABASE_ANON_KEY: 'pub', SUPABASE_SERVICE_ROLE_KEY: 'svc' });
    expect(rescoreEnv('', null)).toEqual({});
  });

  it('ship.mjs leaves the re-score to its own job, only after the release is published and the saved state is removed', () => {
    const ship = read('scripts/ship.mjs');
    const published = ship.indexOf("'--draft=false'");
    const stateGone = ship.indexOf('rmSync(STATE');
    const step = ship.indexOf('owedRescore(before');
    expect(published).toBeGreaterThan(-1);
    expect(stateGone).toBeGreaterThan(published);
    expect(step).toBeGreaterThan(stateGone);
    const tail = ship.slice(stateGone);
    expect(tail).not.toMatch(/\bdie\(|process\.exit\(/); // nothing after the release may fail the ship or ask for a resume
    expect(tail).toContain('npm run ship:rescore');
    expect(read('scripts/ship-rescore.mjs')).toContain('npm run db:apply --');
  });
});

describe('R-SHIP-NOTES-01: the release notes are built from the game\x27s own patch notes', () => {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const ui = path.join(here, '..', '..', '..', 'packages', 'ui', 'src');

  it('the file the ship rewrites still holds the glob call', () => {
    const src = readFileSync(path.join(ui, PATCH_NOTE_GLOB_FILE), 'utf8');
    const out = staticPatchNoteGlob(src, ['a.ts', 'b.ts']);
    expect(out).not.toBeNull();
    expect(out).toContain("import * as __pn1 from './patch-notes/b.ts';");
    expect(out).not.toContain('import.meta.glob');
  });

  it('a file without the call is reported, not rewritten', () => expect(staticPatchNoteGlob('export const x = 1;', ['a.ts'])).toBeNull());

  it('the real bundle the ship makes carries every note file', async () => {
    const esbuild = createRequire(path.join(here, '..', 'package.json'))('esbuild');
    const tmp = mkdtempSync(path.join(os.tmpdir(), 'ascent-ship-test-'));
    try {
      const u = ui.replaceAll('\\', '/');
      const entry = path.join(tmp, 'entry.ts');
      writeFileSync(entry, `export { PATCH_NOTES } from '${u}/patchNotes';\nexport { notesSince } from '${u}/updateNotes';\n`);
      const out = path.join(tmp, 'notes.mjs');
      await esbuild.build({ entryPoints: [entry], bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'silent', plugins: [patchNoteGlobPlugin({ readdirSync, readFileSync, path })] });
      // Run it in plain Node, as the ship does: vitest's own import() quietly fills in import.meta.glob, which is how a
      // second glob call passed here and then stopped the v0.2.45 ship at its last step.
      expect(readFileSync(out, 'utf8')).not.toMatch(/import\.meta\.glob\(/);
      const noteCount = execFileSync(process.execPath, ['--input-type=module', '-e', `const m = await import(${JSON.stringify(pathToFileURL(out).href)}); console.log(m.PATCH_NOTES.length)`], { encoding: 'utf8' });
      expect(Number(noteCount)).toBeGreaterThan(0);
      const mod = await import(pathToFileURL(out).href);
      const files = readdirSync(path.join(ui, 'patch-notes')).filter((f) => f.endsWith('.ts'));
      expect(files.length).toBeGreaterThan(0);
      const newest = files.map((f) => f.slice(0, 10)).sort().at(-1);
      expect(mod.PATCH_NOTES[0].date >= newest).toBe(true);
      expect(Array.isArray(mod.notesSince(mod.PATCH_NOTES, null))).toBe(true);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  }, 60000);

  it('a bundle that never meets the call fails instead of dropping the new notes', async () => {
    const esbuild = createRequire(path.join(here, '..', 'package.json'))('esbuild');
    const tmp = mkdtempSync(path.join(os.tmpdir(), 'ascent-ship-test-'));
    try {
      const entry = path.join(tmp, 'entry.ts');
      writeFileSync(entry, 'export const x = 1;\n');
      await expect(esbuild.build({ entryPoints: [entry], bundle: true, format: 'esm', platform: 'node', outfile: path.join(tmp, 'o.mjs'), logLevel: 'silent', plugins: [patchNoteGlobPlugin({ readdirSync, readFileSync, path })] })).rejects.toThrow(/glob call moved/);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });
});

describe('R-SHIP-NOTES-02: a release lists the notes added since the previous release, none twice', () => {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const root = path.join(here, '..', '..', '..');
  const ui = path.join(root, 'packages', 'ui', 'src');
  // What `git diff --name-status --diff-filter=A v0.2.30 v0.2.31 -- packages/ui/src/patch-notes` printed, plus lines
  // the filter would never print but the parser must still refuse.
  const DIFF = [
    'A\tpackages/ui/src/patch-notes/2026-12-09-thin-minion-frames.ts',
    'A\tpackages/ui/src/patch-notes/2026-12-08-settings-follow-account.ts',
    'A\tpackages/ui/src/patch-notes/2026-12-09-classic-minion-frames.ts',
    'M\tpackages/ui/src/patch-notes/2026-12-08-music-quieter.ts',
    'M\tpackages/ui/src/patch-notes/README.md',
    'A\tpackages/ui/src/patch-notes/notes.md',
    'A\tpackages/ui/src/patchNotes.ts',
    'A\tpackages/ui/src/patch-notes/deeper/2026-12-09-nested.ts',
    '',
  ].join('\n');

  it('takes only the note files the diff reports as added', () => {
    expect(addedPatchNoteFiles(DIFF)).toEqual(['2026-12-08-settings-follow-account.ts', '2026-12-09-classic-minion-frames.ts', '2026-12-09-thin-minion-frames.ts']);
    expect(addedPatchNoteFiles(DIFF.replaceAll('\n', '\r\n'))).toHaveLength(3);
    expect(addedPatchNoteFiles('')).toEqual([]); // a release with no new notes lists none
    expect(addedPatchNoteFiles(null)).toBeNull(); // unknown: the caller picks by date
    expect(addedPatchNoteFiles(undefined)).toBeNull();
  });

  it('a release does not repeat the one before it (v0.2.31 listed 6 notes v0.2.30 already had)', () => {
    const note = (date: string, text: string, details?: string[]) => ({ default: { date, category: 'Systems', text, ...(details ? { details } : {}) } });
    const modules = {
      './patch-notes/2026-12-08-music-quieter.ts': note('2026-12-08', 'Music is 20% quieter.'), // shipped in the earlier release
      './patch-notes/2026-12-08-settings-follow-account.ts': note('2026-12-08', 'Your settings now follow your account.', ['You need to be signed in.']),
      './patch-notes/2026-12-09-classic-minion-frames.ts': note('2026-12-09', 'New setting: Minion frames.'),
      './patch-notes/2026-12-09-thin-minion-frames.ts': note('2026-12-09', 'Minion frames are now a thin metal ring.'),
    };
    const notes = notesFromFiles(modules, addedPatchNoteFiles(DIFF) ?? []);
    // Newest date first, file name order inside a date: the Patch Notes screen's order.
    expect(notes.map((n) => n.changes[0].text)).toEqual(['New setting: Minion frames.', 'Minion frames are now a thin metal ring.', 'Your settings now follow your account.']);
    const body = releaseNotesMarkdown(notes);
    expect(body).not.toContain('Music is 20% quieter.');
    expect(body).toContain('- Your settings now follow your account.\n  - You need to be signed in.');
  });

  it('a file that is not a note, or is not there, is left out; no added file means the plain line', () => {
    const modules = { './patch-notes/a.ts': { default: { date: '2026-12-09', category: 'Balance', text: 'x' } }, './patch-notes/b.ts': {} };
    expect(notesFromFiles(modules, ['a.ts', 'b.ts', 'gone.ts'])).toEqual([{ date: '2026-12-09', changes: [{ category: 'Balance', text: 'x' }] }]);
    expect(notesFromFiles(null, ['a.ts'])).toEqual([]);
    expect(releaseNotesMarkdown(notesFromFiles(modules, []))).toContain('ASCENT');
  });

  it('the folder the ship diffs is where the note files are', () => {
    expect(existsSync(path.join(root, PATCH_NOTES_DIR, 'README.md'))).toBe(true);
    expect(readdirSync(path.join(root, PATCH_NOTES_DIR)).some((n) => /^\d{4}-\d{2}-\d{2}-.+\.ts$/.test(n))).toBe(true);
  });

  it('the bundle the ship makes hands back the real note files by name', async () => {
    const esbuild = createRequire(path.join(here, '..', 'package.json'))('esbuild');
    const tmp = mkdtempSync(path.join(os.tmpdir(), 'ascent-ship-test-'));
    try {
      const u = ui.replaceAll('\\', '/');
      const entry = path.join(tmp, 'entry.ts');
      writeFileSync(entry, `export { PATCH_NOTE_MODULES } from '${u}/patchNoteFiles';\n`);
      const out = path.join(tmp, 'notes.mjs');
      await esbuild.build({ entryPoints: [entry], bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'silent', plugins: [patchNoteGlobPlugin({ readdirSync, readFileSync, path })] });
      const mod = await import(pathToFileURL(out).href);
      const files = readdirSync(path.join(ui, 'patch-notes')).filter((n) => n.endsWith('.ts')).sort();
      const notes = notesFromFiles(mod.PATCH_NOTE_MODULES, files);
      expect(notes).toHaveLength(files.length); // every real file is a note the ship can list
      expect(notes[0].date >= notes[notes.length - 1].date).toBe(true);
      const one = notesFromFiles(mod.PATCH_NOTE_MODULES, [files[0]]);
      expect(one).toHaveLength(1);
      expect(readFileSync(path.join(ui, 'patch-notes', files[0]), 'utf8')).toContain(one[0].date);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  }, 60000);

  it('ship.mjs picks by added files and by date only when the previous release is unknown', () => {
    const ship = readFileSync(path.join(root, 'scripts', 'ship.mjs'), 'utf8');
    expect(ship).toContain("['diff', '--name-status', '--diff-filter=A', tag, sha, '--', PATCH_NOTES_DIR]");
    expect(ship).toContain('const added = plan.prevTag ? notesAddedSince(plan.prevTag, plan.sha) : null;');
    expect(ship).toContain('added ? notesFromFiles(mod.PATCH_NOTE_MODULES, added) : mod.notesSince(mod.PATCH_NOTES, sinceDate)');
    expect(ship).toContain("export { PATCH_NOTE_MODULES } from '${ui}/patchNoteFiles';");
  });
});

describe('R-SHIP-PARALLEL-01: what may happen before the tests are green', () => {
  it('the newest verify decides, and anything unfinished is waiting', () => {
    const v = (id: number, status: string, conclusion: string | null) => ({ id, name: 'verify', status, conclusion });
    expect(verifyState([])).toBe('waiting');
    expect(verifyState([v(1, 'in_progress', null)])).toBe('waiting');
    expect(verifyState([v(1, 'completed', 'failure'), v(2, 'completed', 'success')])).toBe('green');
    expect(verifyState([v(2, 'completed', 'cancelled'), v(1, 'completed', 'success')])).toBe('red');
    expect(verifyState([{ id: 9, name: 'checks', status: 'completed', conclusion: 'success' }])).toBe('waiting');
  });
  it('only a Worker known to be new is deployed early, and only beside an unchanged hub', () => {
    const p = { workerUrl: 'w', contentRevision: 'r', hubCurrent: true };
    expect(earlyStart({ ...p, workerLive: false })).toBe('deploy');
    expect(earlyStart({ ...p, workerLive: true })).toBe('build');
    expect(earlyStart({ ...p, workerLive: null })).toBe('wait');
    expect(earlyStart({ ...p, workerLive: false, hubCurrent: false })).toBe('wait');
    expect(earlyStart(null)).toBe('wait');
  });
  it('publish needs green tests, updated servers and a passed build, all three', () => {
    for (const verify of ['green', 'red', 'waiting']) for (const build of ['passed', 'failed', 'running']) for (const serversPending of [true, false]) {
      expect(shipGate({ verify, build, serversPending }) === 'publish').toBe(verify === 'green' && build === 'passed' && !serversPending);
    }
    expect(runState({ status: 'completed', conclusion: 'cancelled' })).toBe('failed');
  });
});

describe('R-SHIP-COMMIT-01: which commit', () => {
  it('--green and --commit are parsed, and never mixed with each other or with --resume', () => {
    expect(parseArgs([])).toMatchObject({ green: false, commit: null, error: null });
    expect(parseArgs(['--green'])).toMatchObject({ green: true, error: null });
    expect(parseArgs(['--commit', 'abc1234', '--minor'])).toMatchObject({ commit: 'abc1234', bump: 'minor', error: null });
    for (const bad of [['--commit'], ['--commit', '--green'], ['--commit', 'main'], ['--green', '--commit', 'abc1234'], ['--resume', '--green']]) expect(parseArgs(bad).error, bad.join(' ')).toBeTruthy();
  });
});
