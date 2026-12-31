import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/**
 * RELEASING THE PHONE APPS (R-MOBILE-STORE-01, owner 2026-12-15: "do everything you can ... until that list is done",
 * the list naming "Signing and upload pipelines for TestFlight and Google Play's test track"). Pins:
 *  - the release workflow only ever starts by hand, and only ever reaches the stores' TEST tracks;
 *  - no key lives in the repository: signing material comes from secrets and is removed after use;
 *  - a pull request builds both apps unsigned, with no secrets;
 *  - the store version and build number come from the workflow, never from a file someone forgot to edit.
 */
const read = (rel: string): string => readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8').replace(/\r\n/g, '\n');
const wf = read('../../.github/workflows/mobile-release.yml');
const gradle = read('./android/app/build.gradle');

describe('the phone app release workflow', () => {
  it('starts by hand, or unsigned on a pull request, and never on a push or a schedule', () => {
    const on = wf.slice(wf.indexOf('\non:\n'), wf.indexOf('\nrun-name:'));
    expect(on).toContain('workflow_dispatch:');
    expect(on).toContain('pull_request:');
    expect(on).not.toMatch(/^\s+push:|^\s+schedule:/m);
    expect(wf).toContain("SIGNED: ${{ github.event_name == 'workflow_dispatch' && 'yes' || 'no' }}");
  });

  it('uploads only when asked, only signed, and only to the test tracks', () => {
    expect(wf).toContain("if: ${{ env.SIGNED == 'yes' && inputs.upload }}");
    expect(wf).toContain('track: internal');
    expect(wf).toContain('status: draft');
    expect(wf).not.toMatch(/track:\s*production/);
    expect(wf).toContain("DESTINATION: ${{ inputs.upload && 'upload' || 'export' }}");
    expect(wf).toContain('upload: { description:');
    expect(wf).toMatch(/upload: \{[^}]*default: false \}/);
  });

  it('every secret is read from the repository secrets, checked first, and the key files are removed afterwards', () => {
    for (const s of ['ANDROID_KEYSTORE_BASE64', 'ANDROID_KEYSTORE_PASSWORD', 'ANDROID_KEY_ALIAS', 'ANDROID_KEY_PASSWORD', 'PLAY_SERVICE_ACCOUNT_JSON', 'APPLE_TEAM_ID', 'ASC_KEY_ID', 'ASC_ISSUER_ID', 'ASC_KEY_P8']) {
      expect(wf, s).toContain(`secrets.${s}`);
      expect(read('../../docs/mobile-release.md'), s).toContain(`\`${s}\``);
    }
    expect(wf.match(/name: Check the secrets/g)).toHaveLength(2);
    expect(wf).toContain('rm -f "$RUNNER_TEMP/ascent-upload.jks"');
    expect(wf).toContain('rm -rf "$RUNNER_TEMP/asc"');
    expect(wf).toMatch(/name: Remove the keystore\n\s+if: \$\{\{ always\(\)/);
    expect(wf).toMatch(/name: Remove the key\n\s+if: \$\{\{ always\(\)/);
  });

  it('a pull request needs no secret: the signed steps are all gated', () => {
    const steps = wf.split('\n      - ').filter((s) => /secrets\./.test(s) && !s.startsWith('uses: r0adkll'));
    for (const s of steps) expect(s.split('\n')[0] + ' / ' + (/if: (.*)/.exec(s)?.[1] ?? 'NO IF'), s.split('\n')[0]).toMatch(/SIGNED == 'yes'|Build the app bundle/);
    expect(wf).toContain('CODE_SIGNING_ALLOWED=NO build');
  });

  it('the archive is unsigned and the export signs for the App Store, so no registered device is needed', () => {
    const archive = wf.slice(wf.indexOf('- name: Archive'), wf.indexOf('- name: Export'));
    expect(archive).toContain('CODE_SIGNING_ALLOWED=NO archive');
    expect(archive).not.toContain('-allowProvisioningUpdates');
    const exp = wf.slice(wf.indexOf('- name: Export'), wf.indexOf('- name: Remove the key\n'));
    expect(exp).toContain('-exportArchive');
    expect(exp).toContain('-allowProvisioningUpdates');
    // An app with entitlements would lose them in an unsigned archive: there must be none.
    expect(read('./ios/App/App.xcodeproj/project.pbxproj')).not.toContain('CODE_SIGN_ENTITLEMENTS');
  });

  it('the version and build number come from the workflow', () => {
    expect(wf).toContain('-PascentVersionName="$APP_VERSION" -PascentVersionCode="$BUILD_NUMBER"');
    expect(wf).toContain('MARKETING_VERSION="$APP_VERSION" CURRENT_PROJECT_VERSION="$BUILD_NUMBER"');
    expect(gradle).toContain("versionCode((project.findProperty('ascentVersionCode') ?: '1') as int)");
    expect(gradle).toContain("versionName((project.findProperty('ascentVersionName') ?: '0.0.0') as String)");
  });
});

describe('the iPhone app is built with the iOS SDK Apple accepts (R-MOBILE-SDK-01)', () => {
  const shell = read('../../.github/workflows/mobile.yml');
  const iosJob = (yml: string): string => yml.slice(yml.indexOf('\n  ios:\n'));

  it('both workflows name an Xcode 27 machine, never whatever `macos-latest` is that day', () => {
    for (const yml of [wf, shell]) {
      expect(iosJob(yml)).toMatch(/^ {4}runs-on: xcode-27$/m);
      expect(yml).not.toMatch(/runs-on:.*macos-latest/);
    }
  });

  it('the release stops on an older SDK before anything is built, signed or uploaded', () => {
    const job = iosJob(wf);
    const check = job.indexOf('[ "${sdk%%.*}" -ge 27 ] ||');
    expect(check).toBeGreaterThan(-1);
    for (const later of ['npm ci', 'name: Archive', 'name: Export']) expect(job.indexOf(later), later).toBeGreaterThan(check);
  });

  it('the app has the scene life cycle iOS 27 needs, and CI opens it to prove it stays open', () => {
    expect(read('./ios/App/App/Info.plist')).toContain('<key>UIApplicationSceneManifest</key>');
    expect(read('./ios/App/App/AppDelegate.swift')).toContain('configurationForConnecting');
    expect(iosJob(shell)).toContain('xcrun simctl launch');
    expect(iosJob(shell)).toContain('kill -0 "$pid" ||');
  });
});

describe('no key in the repository', () => {
  it('the Android signing config reads only the environment', () => {
    expect(gradle).toContain("def ks = System.getenv('ASCENT_KEYSTORE_FILE')");
    expect(gradle).toContain("if (System.getenv('ASCENT_KEYSTORE_FILE')) signingConfig signingConfigs.release");
    expect(gradle).not.toMatch(/storePassword\s+['"]/);
    expect(gradle).not.toMatch(/keyPassword\s+['"]/);
  });

  it('the iOS export signs automatically and holds only placeholders', () => {
    const plist = read('./ios/ExportOptions.plist');
    expect(plist).toContain('<string>app-store-connect</string>');
    expect(plist).toContain('<string>automatic</string>');
    expect(plist).toContain('__TEAM_ID__');
    expect(plist).toContain('__DESTINATION__');
  });

  it('the app declares it uses only exempt encryption (plain HTTPS)', () => {
    expect(read('./ios/App/App/Info.plist')).toMatch(/<key>ITSAppUsesNonExemptEncryption<\/key>\s*<false\/>/);
  });
});
