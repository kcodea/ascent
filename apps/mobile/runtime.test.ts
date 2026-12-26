import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { MOBILE_RUNTIME } from './mobileRuntime';

/**
 * THE MOBILE RUNTIME LOCK (R-MOBILE-SHELL-01), the phone twin of apps/desktop/runtime.test.ts.
 *
 * A phone pack is installed only on an app whose MOBILE_RUNTIME equals the pack's. So anything that changes the
 * NATIVE app must change that number, or an over-the-air pack could land on a shell that cannot run it. This test
 * fails when a native input changes without a bump: bump MOBILE_RUNTIME, then copy the values it prints into
 * runtime.lock.json.
 */
const read = (rel: string): string => readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8');
const lock = JSON.parse(read('./runtime.lock.json')) as { runtime: number; capacitor: string; updater: string; nativeInputs: string };
const pkg = JSON.parse(read('./package.json')) as { dependencies: Record<string, string>; devDependencies: Record<string, string> };

/** The hand-written native inputs. Generated files (the synced plugin lists) follow the package versions above. */
export const NATIVE_INPUTS = [
  'capacitor.config.ts',
  'android/variables.gradle',
  'android/app/build.gradle',
  'android/app/src/main/AndroidManifest.xml',
  'android/app/src/main/java/com/kcodea/ascent/MainActivity.java',
  'ios/App/App/Info.plist',
  'android/app/src/main/java/com/kcodea/ascent/GameScreenPlugin.java',
  'ios/App/App/AppDelegate.swift',
  'ios/App/App/App.swift',
  'ios/App/App/CapacitorView.swift',
  'ios/App/App/CrashNotes.swift',
  'ios/ExportOptions.plist',
] as const;

function hashNativeInputs(): string {
  const h = createHash('sha256');
  for (const f of NATIVE_INPUTS) h.update(`${f}\n`).update(read(`./${f}`).replace(/\r\n/g, '\n')).update('\n');
  return h.digest('hex');
}

describe('the mobile runtime lock', () => {
  const now = { runtime: MOBILE_RUNTIME, capacitor: pkg.dependencies['@capacitor/core'], updater: pkg.dependencies['@capgo/capacitor-updater'], nativeInputs: hashNativeInputs() };
  const hint = `A native input changed. Bump MOBILE_RUNTIME in mobileRuntime.ts, then set runtime.lock.json to:\n${JSON.stringify(now, null, 2)}`;

  it('MOBILE_RUNTIME is a positive whole number and matches the lock', () => {
    expect(Number.isInteger(MOBILE_RUNTIME) && MOBILE_RUNTIME >= 1).toBe(true);
    expect(MOBILE_RUNTIME, hint).toBe(lock.runtime);
  });

  it('the native libraries are pinned to exact versions, all on the locked Capacitor', () => {
    for (const dep of ['@capacitor/core', '@capacitor/android', '@capacitor/ios']) expect(pkg.dependencies[dep], `${dep}\n${hint}`).toBe(lock.capacitor);
    expect(pkg.devDependencies['@capacitor/cli'], hint).toBe(lock.capacitor);
    expect(pkg.dependencies['@capgo/capacitor-updater'], hint).toBe(lock.updater);
    for (const v of [lock.capacitor, lock.updater]) expect(v, 'an exact version, not a range').toMatch(/^\d+\.\d+\.\d+$/);
  });

  it('the native projects and the app config are unchanged since the lock', () => {
    expect(now.nativeInputs, hint).toBe(lock.nativeInputs);
  });

  it('the app keeps its permanent identity: the bundle id and the two page origins', () => {
    const cfg = read('./capacitor.config.ts');
    expect(cfg).toContain("appId: 'com.kcodea.ascent'");
    expect(cfg).toContain("iosScheme: 'app'");
    expect(cfg).toContain("androidScheme: 'https'");
    expect(cfg).toContain("hostname: 'ascent'");
    expect(read('./android/app/build.gradle')).toContain('applicationId "com.kcodea.ascent"');
  });

  it('the app always holds back the swipe home, and keeps the screen on only while a game says so (R-MOBILE-PLAYING-01)', () => {
    const ios = read('./ios/App/App/CapacitorView.swift');
    const android = read('./android/app/src/main/java/com/kcodea/ascent/GameScreenPlugin.java');
    expect(ios).toContain('.defersSystemGestures(on: .bottom)');
    expect(ios).toContain('UIApplication.shared.isIdleTimerDisabled = on');
    expect(ios).not.toContain('prefersHomeIndicatorAutoHidden'); // iOS ignores the deferral when the bar hides itself
    expect(android).toContain('clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)');
    // the name and method the game calls (packages/ui/src/mobileShell.ts)
    expect(ios).toContain('let jsName = "GameScreen"');
    expect(android).toContain('@CapacitorPlugin(name = "GameScreen")');
    for (const src of [ios, android]) expect(src).toContain('setPlaying');
    expect(read('./android/app/src/main/java/com/kcodea/ascent/MainActivity.java')).toContain('registerPlugin(GameScreenPlugin.class)');
  });

  it('the iPhone app notes the phone\'s memory and heat for a crash report, only while it is in use (R-MOBILE-CRASH-NOTES-01)', () => {
    const notes = read('./ios/App/App/CrashNotes.swift');
    const project = read('./ios/App/App.xcodeproj/project.pbxproj');
    expect(project.match(/CrashNotes\.swift in Sources \*\//g), 'the file is compiled').toHaveLength(2);
    expect(read('./ios/App/App/AppDelegate.swift')).toContain('CrashNotes.shared.start()');
    // the name the game calls (packages/ui/src/mobileShell.ts readShellCrashNotes)
    expect(read('./ios/App/App/CapacitorView.swift')).toContain('CAPPluginMethod(name: "crashNotes"');
    expect(notes).toContain('didReceiveMemoryWarningNotification');
    expect(notes).toMatch(/didEnterBackgroundNotification[^}]*stopSampling\(\)/);
    // the last run is read BEFORE this run writes over it
    expect(notes.indexOf('self.previous = try?')).toBeLessThan(notes.indexOf('self.add("launch")'));
  });

  it('the iPhone app reads WebKit\'s own reason for closing the page, from its own log only (R-MOBILE-CRASH-NOTES-01)', () => {
    const notes = read('./ios/App/App/CrashNotes.swift');
    expect(notes).toContain('OSLogStore(scope: .currentProcessIdentifier)');
    expect(notes).toContain('"com.apple.WebKit"');
    const telling = /telling = \[(.*)\]/.exec(notes)![1]!;
    expect(telling).toContain('"processDidTerminate"');
    expect(telling, 'WebKit writes "reason=" for ordinary drawing too').not.toContain('"reason="');
    expect(notes, 'the store hands back the whole session').toContain('where entry.date >= oldest');
    // a slow log never costs the other notes: the app answers before the page stops waiting
    const logWait = Number(/logWait: TimeInterval = (\d+)/.exec(notes)![1]), pageWait = Number(/readShellCrashNotes\(timeoutMs = ([\d_]+)\)/.exec(read('../../packages/ui/src/mobileShell.ts'))![1]!.replace(/_/g, ''));
    expect(logWait * 1000).toBeLessThan(pageWait);
    expect(notes).toContain('total_uncompressed_pages_in_compressor');
  });

  it('the update plugin talks to nobody but our release feed', () => {
    const cfg = read('./capacitor.config.ts');
    expect(cfg).toContain('autoUpdate: false');
    for (const key of ['updateUrl', 'channelUrl', 'statsUrl']) expect(cfg, key).toContain(`${key}: ''`);
    expect(cfg).toContain('resetWhenUpdate: false');
    // the built-in version carries the runtime number to the running game
    expect(cfg).toContain('version: `${MOBILE_RUNTIME}.0.0`,');
    // and because it is not a game version, the plugin must not compare a pack's version with it
    expect(cfg).toContain('builtinMinimum: false,');
    // https for every download, except in the CI test build, which is switched by an env var no release sets
    expect(cfg).toContain('httpsOnly: !TEST_BUILD,');
    expect(cfg).toContain("const TEST_BUILD = process.env.ASCENT_SHELL_TEST === '1';");
    for (const wf of ['desktop-release.yml', 'ci.yml']) expect(read(`../../.github/workflows/${wf}`), wf).not.toContain('ASCENT_SHELL_TEST');
  });
});
