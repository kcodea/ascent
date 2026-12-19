/**
 * The game pack in the release workflow (.github/workflows/desktop-release.yml): CI builds ASCENT-pack.zip + pack.json
 * from the same dist and shell bundle the installer holds, proves the real built app runs from a pack and falls back to
 * its built-in files from a broken one, and publishes both files with the installer. The workflow cannot run locally,
 * so its load-bearing lines are pinned here.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { RELEASE_ASSETS } from './ship/shipLib.mjs';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const workflow = readFileSync(path.join(root, '.github', 'workflows', 'desktop-release.yml'), 'utf8').replace(/\r\n/g, '\n');
const steps = workflow.split(/\n {6}- /);
const step = (name: string) => {
  const found = steps.filter((s) => s.startsWith(`name: ${name}\n`));
  expect(found, `exactly one step named "${name}"`).toHaveLength(1);
  return found[0]!;
};
const at = (name: string) => steps.findIndex((s) => s.startsWith(`name: ${name}\n`));

describe('desktop-release.yml: the game pak (R-DESKTOP-PAK-01)', () => {
  it('packs the web build in place after release.json, before the installer and the game pack take the folder', () => {
    const s = step('Pack the game files into one file (game.pak)');
    expect(s).toContain('node apps/desktop/gamePak.cjs apps/web/dist');
    expect(s).toContain('test -f apps/web/dist/game.pak');
    expect(s).toContain('test -f apps/web/dist/release.json'); // the artifact upload still finds it
    expect(at('Pack the game files into one file (game.pak)')).toBeGreaterThan(at('Write release.json'));
    expect(at('Pack the game files into one file (game.pak)')).toBeLessThan(at('Build the installer'));
    expect(at('Pack the game files into one file (game.pak)')).toBeLessThan(at('Build the game pack'));
  });

  it('every smoke must have been served from the pak, built-in and from a game pack', () => {
    expect(step('Smoke-test the unpacked app')).toContain('r.pakFiles > 1000 && r.fromPak > 0');
    expect(step('Smoke-test the launcher')).toContain('r.fromPak > 0');
    const pack = step('Smoke-test the game pack');
    expect(pack).toContain('r.fromPak > 0');
    expect(pack).toContain('dist/game.pak');
  });
});

describe('desktop-release.yml: the game pack', () => {
  it('builds the pack after the launcher smoke: dist + the shell bundle minus boot.cjs and package.json, zipped, then pack.json', () => {
    const s = step('Build the game pack');
    expect(s).toContain('shell: bash');
    expect(s).toContain('cp -R apps/web/dist pack-out/stage/dist');
    expect(s).toContain('cp -R apps/desktop/build/. pack-out/stage/shell/');
    expect(s).toContain('rm -f pack-out/stage/shell/boot.cjs pack-out/stage/shell/package.json');
    expect(s).toMatch(/cd pack-out\/stage && 7z a -tzip -mx=1 [^\n]*\.\.\/ASCENT-pack\.zip dist shell/);
    expect(s).toContain('node apps/desktop/packBuild.cjs pack-out/stage pack-out/ASCENT-pack.zip "$BUILD_VERSION"');
    expect(s).toContain('validPackJson');
    expect(at('Build the game pack')).toBeGreaterThan(at('Smoke-test the launcher'));
  });

  it('pack smoke: the built app runs from a newer pack (no ASCENT_NO_UPDATE), and the game loading clears the start count', () => {
    const s = step('Smoke-test the game pack');
    expect(s).toContain('shell: bash');
    expect(s).toContain('7z x');
    expect(s).toContain('PACK_SMOKE_VERSION=');
    expect(s).toContain('ASCENT_PACKS_DIR=');
    expect(s).toContain('ASCENT_SMOKE=launcher');
    expect(s).not.toContain('ASCENT_NO_UPDATE');
    expect(s).toContain("r.ranFrom === 'pack'");
    expect(s).toContain('r.version === process.env.V2');
    expect(s).toContain('boot.json');
    expect(at('Smoke-test the game pack')).toBeGreaterThan(at('Build the game pack'));
  });

  it('broken-pack smoke: a pack whose main.cjs throws is retired and the relaunched app runs its built-in files', () => {
    const s = step('Smoke-test the broken-pack fallback');
    expect(s).toContain('shell: bash');
    expect(s).toContain("throw new Error('broken pack');");
    expect(s).not.toContain('ASCENT_NO_UPDATE');
    expect(s).toContain("r.ranFrom === 'built-in'");
    expect(s).toContain('r.version === process.env.BUILD_VERSION');
    expect(s).toContain('current.json');
    // the first process relaunches and exits without a report: wait for the relaunched one's
    expect(s).toMatch(/for i in \$\(seq 1 300\)/);
    expect(at('Smoke-test the broken-pack fallback')).toBeGreaterThan(at('Smoke-test the game pack'));
  });

  it('installer test: the real installer runs before anything is uploaded (R-DESKTOP-PACKS-DIR-01)', () => {
    const name = 'Test the installer (choose a folder, update, uninstall)';
    expect(step(name)).toContain('run: ./apps/desktop/installerTest.ps1');
    expect(at(name)).toBeGreaterThan(at('Smoke-test the broken-pack fallback'));
    expect(at(name)).toBeLessThan(steps.findIndex((s) => s.startsWith('uses: actions/upload-artifact@v4')));
  });

  it('uploads both smoke reports with the installer, and the pack as its own artifact only for a publish or keepPack run', () => {
    const uploads = steps.filter((s) => s.startsWith('uses: actions/upload-artifact@v4'));
    expect(uploads).toHaveLength(3); // installer + smoke reports, the game pack, the phone pack (R-MOBILE-PACK-01)
    expect(uploads[2]).toContain('if: ${{ inputs.publish || inputs.keepPack }}');
    expect(uploads[2]).toContain('phone-out/ASCENT-phone.zip');
    expect(uploads[1]).not.toContain('phone-out');
    expect(uploads[0]).toContain('smoke-pack.json');
    expect(uploads[0]).toContain('smoke-broken-pack.json');
    expect(uploads[0]).not.toContain('ASCENT-pack.zip');
    expect(uploads[1]).toContain('if: ${{ inputs.publish || inputs.keepPack }}');
    expect(uploads[1]).toContain('name: ascent-pack-${{ env.BUILD_VERSION }}');
    expect(uploads[1]).toContain('pack-out/ASCENT-pack.zip');
    expect(uploads[1]).toContain('pack-out/pack.json');
  });

  it('keepPack: a dispatch input (default false) that keeps the pack artifact for hand-testing, without publishing anything', () => {
    const inputs = workflow.slice(workflow.indexOf('workflow_dispatch:'), workflow.indexOf('pull_request:'));
    expect(inputs).toMatch(/\n {6}keepPack: \{ description: 'Also upload the game pack as an artifact \(for hand-testing updates\)', required: false, type: boolean, default: false \}\n/);
    // keepPack never reaches the publish job: only inputs.publish creates a release.
    const publish = workflow.slice(workflow.indexOf('\n  publish:'));
    expect(publish).not.toContain('keepPack');
    expect(publish).toContain('if: ${{ inputs.publish }}');
  });

  it('the publish job attaches exactly the release assets ship expects (RELEASE_ASSETS)', () => {
    const publish = workflow.slice(workflow.indexOf('\n  publish:'));
    expect(publish).toContain('name: ascent-installer-${{ inputs.version }}');
    expect(publish).toContain('name: ascent-pack-${{ inputs.version }}');
    const create = publish.slice(publish.indexOf('gh release create'));
    const files = [...create.matchAll(/^\s+(out\/\S+|pack\/\S+|phone\/\S+)/gm)].map((m) => path.posix.basename(m[1]!.replace(/\s*\\$/, '')));
    expect(files.sort()).toEqual([...RELEASE_ASSETS].sort());
  });
});
