# The phone app's update notice (R-MOBILE-UPDATE-01)

**Owner ask (2026-12-15):** "ok start on the update notice". The shell (R-MOBILE-SHELL-01) downloads the game once;
this is how a phone gets the NEXT release without a store update.

## How it works

- `packages/ui/src/mobileUpdate.ts` (imports nothing native, like `mobileShell.ts`): reads `phone.json` through the
  shell's native HTTP plugin, compares it with the running pack's version (`CapacitorUpdater.current()`) and the app's
  runtime, and holds one small state: `current | available | downloading | ready | store | failed | off`.
- `MobileUpdateNotice.tsx`: the desktop notice's plate and spot under START. Tap to download, then tap to restart.
  Mounted only in PartyHome, so a restart can never land mid-match.
- A finished download is handed to the shell with `next()`: it is used at the next cold start even if the player
  never taps. The tap calls `set()`, which reloads into it now.
- **The app's runtime number reaches the game as the shell's built-in version** (`version: "<runtime>.0.0"` in
  `capacitor.config.ts`, read with `getBuiltinVersion()`). It comes from native code, so it is right even after a
  store update that kept the old downloaded game.

## Decisions made without the owner (flagged in the PR)

- **It asks before downloading.** 270 MB on mobile data without asking is a bad surprise, and the app cannot tell
  Wi-Fi from mobile data without another native plugin. The desktop app downloads silently; the phone does not.
- **No forced update.** A phone can keep playing an old version offline or in solo modes. Online modes already refuse
  an engine that is too old.
- **No patch note**: no player has the phone app yet.

## Proof

- 15 unit tests drive the module against a fake shell bridge.
- The emulator test now bundles THIS module into its stand-in pack (`test/updaterEntry.ts`) and proves, on a real
  Android web view: up to date says nothing; a newer pack is seen, downloaded, switched to and starts; a newer game
  for a newer app is not installed.

## Gotchas

- `capacitor.config.ts` cannot `import` another .ts file (the Capacitor CLI compiles that one file only); it reads
  `mobileRuntime.ts` as text.
- The pack and the boot page share an origin, so the test build's feed address is handed over in localStorage
  (`ascent.shell.feed`); a store build's boot page removes the key.
