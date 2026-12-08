/**
 * The launcher page ships inside the desktop app: scripts/bundle-shell.mjs stages it into apps/desktop/build/launcher/,
 * scripts/package-desktop.mjs (the local zip) copies that into resources/app/launcher/, and electron-builder (the CI
 * installer) takes build/ whole. Pinned here: the files are named in both scripts, the retired updating page is gone,
 * every local file the page refers to exists, and the page's Content Security Policy is the locked one.
 */
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const desktop = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(desktop, '..', '..');
const launcher = path.join(desktop, 'launcher');
const read = (p: string) => readFileSync(p, 'utf8');

const bundleShell = read(path.join(root, 'scripts', 'bundle-shell.mjs'));
const packageDesktop = read(path.join(root, 'scripts', 'package-desktop.mjs'));
const workflow = read(path.join(root, '.github', 'workflows', 'desktop-release.yml'));
const html = read(path.join(launcher, 'launcher.html'));
const css = read(path.join(launcher, 'launcher.css'));

describe('launcher packaging', () => {
  it('bundle-shell copies the launcher page, its art, its sounds and its fonts', () => {
    for (const name of ['launcher.html', 'launcher.css', 'launcher.js', 'render.js', 'launch.js', 'sound.js', 'launcherPreload.cjs', "'art'", "'audio'", "'fonts'"]) {
      expect(bundleShell, name).toContain(name);
    }
    expect(bundleShell).toContain("'launcher'");
  });

  it('the app entry is boot.cjs, bundled beside main.cjs (the shell entry) and packWorker.cjs (the pack download worker)', () => {
    expect(bundleShell).toContain("for (const name of ['boot.cjs', 'main.cjs', 'packWorker.cjs'])");
    expect(bundleShell).toContain('entryPoints: [path.join(desktop, name)]');
    expect(bundleShell).toContain('outfile: path.join(out, name)');
    expect(bundleShell).toMatch(/main: 'boot\.cjs'/);
    expect(packageDesktop).toMatch(/for \(const f of \['boot\.cjs', 'main\.cjs', 'packWorker\.cjs', 'preload\.cjs', 'icon\.png'\]\)/);
    expect(packageDesktop).toMatch(/main: 'boot\.cjs'/);
    expect(packageDesktop).not.toMatch(/main: 'main\.cjs'/);
  });

  it('package-desktop copies build/launcher', () => {
    expect(packageDesktop).toMatch(/cp\(path\.join\(shellBuild, 'launcher'\), path\.join\(appDir, 'launcher'\), \{ recursive: true \}\)/);
    expect(workflow).toContain('apps/desktop/build/launcher/launcher.html');
  });

  it('nothing still refers to the retired updating page', () => {
    for (const src of [bundleShell, packageDesktop, workflow]) {
      expect(src).not.toContain('updating.html');
      expect(src).not.toContain('updatingPreload');
    }
  });

  it('every local file the page refers to exists', () => {
    const refs = [
      ...[...html.matchAll(/\s(?:src|href)="([^"]+)"/g)].map((m) => m[1]),
      ...[...css.matchAll(/url\(\s*['"]?([^'")]+)['"]?\s*\)/g)].map((m) => m[1]),
    ];
    const local = refs.filter((r) => !r.startsWith('app://ascent/'));
    expect(local.length).toBeGreaterThanOrEqual(5);
    for (const r of local) {
      expect(r, r).not.toMatch(/^[a-z]+:/i);
      expect(existsSync(path.join(launcher, r)), r).toBe(true);
    }
    // the defaults render.js gives a tile without a picture
    const { DEFAULT_PICTURES } = createRequire(import.meta.url)('./launcher/render.js') as { DEFAULT_PICTURES: Record<string, string> };
    expect(Object.keys(DEFAULT_PICTURES).sort()).toEqual(['Balance', 'Systems']);
    for (const p of Object.values(DEFAULT_PICTURES)) expect(existsSync(path.join(launcher, p)), p).toBe(true);
    expect(existsSync(path.join(launcher, 'fonts', 'OFL.txt'))).toBe(true);
  });

  it("the launcher's sounds are the game's own clips, byte for byte", () => {
    const { SOUNDS } = createRequire(import.meta.url)('./launcher/sound.js') as { SOUNDS: Record<string, { src: string; volume: number }> };
    expect(Object.keys(SOUNDS).sort()).toEqual(['click', 'enter']);
    const gameAudio = path.join(root, 'packages', 'ui', 'src', 'audio');
    for (const { src } of Object.values(SOUNDS)) {
      expect(src).toMatch(/^audio\/[A-Za-z]+\.mp3$/);
      expect(readFileSync(path.join(launcher, src)).equals(readFileSync(path.join(gameAudio, path.basename(src)))), src).toBe(true);
    }
    expect(path.basename(SOUNDS.click!.src)).toBe('clickthock.mp3');
    expect(path.basename(SOUNDS.enter!.src)).toBe('combatStart.mp3');
  });

  it('the page is locked down', () => {
    const csp = html.match(/<meta http-equiv="Content-Security-Policy" content="([^"]*)">/);
    expect(csp?.[1]).toBe("default-src 'none'; img-src 'self' app://ascent; style-src 'self'; script-src 'self'; font-src 'self'; media-src 'self'");
    expect(html).not.toMatch(/<script>|<style|\sstyle="|\son[a-z]+="|\stitle="/i);
  });
});
