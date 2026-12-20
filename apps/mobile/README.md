# apps/mobile: the iOS + Android app shell

The store apps are a thin [Capacitor](https://capacitorjs.com) shell. **The shell holds no game.** It downloads the
phone pack on first launch and runs it in a web view, the same way the desktop app runs a game pack
(`apps/desktop`). Rule: `R-MOBILE-SHELL-01`. Plan: `docs/superpowers/plans/2026-12-10-mobile-apps.md`.

Why no game inside: the phone build is about 290 MB and Google Play's base install limit is 200 MB. It also makes
the install path and the update path the same code.

## What is here

| Path | What |
|---|---|
| `index.html`, `src/boot.ts` | The boot page: the only web page built into the app. Reads the feed, downloads, hands over |
| `src/phonePack.ts` | The pure rules: what a phone manifest is, where it is read from, what the shell does with it |
| `mobileRuntime.ts`, `runtime.lock.json`, `runtime.test.ts` | `MOBILE_RUNTIME`, the native shell's version, and the lock that forces a bump |
| `capacitor.config.ts` | App id, the two page origins, the updater's settings |
| `android/`, `ios/` | The native projects (generated once by Capacitor, then ours) |
| `test/` | The emulator test and its stand-in release feed |

The game's side is one small file, `packages/ui/src/mobileShell.ts`.

One small plugin of our own, `GameScreen` (`CapacitorView.swift`, `GameScreenPlugin.java`, R-MOBILE-PLAYING-01): the game
tells it when a game is on screen, and the screen then stays on. On iPhone it always takes two swipes to leave the app.

## The release feed

Each release publishes two more files beside the desktop pack:

```
phone.json         { "version": "0.3.1", "runtime": 1, "file": "ASCENT-phone.zip", "size": 305000000, "sha256": "<hex>" }
ASCENT-phone.zip   the phone build of the game, index.html at the zip's root
```

- "Latest" is read from `https://github.com/kcodea/ascent/releases/latest/download/phone.json`.
- The zip comes from that version's own release: `.../releases/download/v<version>/ASCENT-phone.zip`.
- The shell checks the zip's SHA-256 and refuses a mismatch.
- Built by `pack/phonePackBuild.mjs` in `.github/workflows/desktop-release.yml`, from the same web build as the desktop
  release, minus every full-size image that has a phone copy (about 477 MB down to 290 MB). `npm run ship` requires
  both files on the release and checks them after publishing (R-MOBILE-PACK-01).

## The rules

- **A pack installs only on its own runtime.** `phone.json.runtime` must equal the app's `MOBILE_RUNTIME`. A newer
  pack tells the player to update in the store; an older one says "not published yet".
- **A pack must say it started.** The game calls `confirmShellBoot()` first thing (`apps/web/src/main.tsx`). A pack
  that has not within 30 seconds is rolled back by the shell.
- **A broken pack is not downloaded forever.** After two installs of one version that both came back to the boot
  page, the boot page stops and asks.
- **The download asks first.** A store build shows the size and a Download button. Only the CI test build starts by
  itself.
- **Nothing is sent to the update plugin's vendor**: no update checks, channels or statistics (`capacitor.config.ts`,
  pinned by `runtime.test.ts`).

## Permanent choices

Changing any of these after an app is published signs every player out and loses their local save:

| | Value |
|---|---|
| App id | `com.kcodea.ascent` |
| iOS page origin | `app://ascent` (the same as the desktop app) |
| Android page origin | `https://ascent` |

## Working on it

```
npm run build -w apps/mobile        # the boot page, into apps/mobile/www
npm run typecheck -w apps/mobile
npx vitest run apps/mobile
```

Building the apps needs Java + the Android SDK (Android) or a Mac (iOS), so that happens in CI:
`.github/workflows/mobile.yml` builds both, and boots the Android app in an emulator against a stand-in feed to prove
download, checksum, hand-over, the store answer, offline and rollback. It needs Node 24 (the Capacitor CLI does);
the rest of the repo stays on Node 20. The debug APK is an artifact of that run (`ASCENT-shell-android`).

**Changing anything native** (a Capacitor or plugin version, `capacitor.config.ts`, the manifests, `Info.plist`):
bump `MOBILE_RUNTIME`. `runtime.test.ts` fails until you do and prints the new lock values.

## Not done yet

- The game checking for a newer pack while it runs, and the "update ready" notice.
- Signing, TestFlight and the Play internal track.
- Native niceties: pausing music in the background, the Android back button, haptics, real
  icons and splash art, native storage for the sign-in session.
- Nothing has run on a real phone. iOS has only been compiled.
