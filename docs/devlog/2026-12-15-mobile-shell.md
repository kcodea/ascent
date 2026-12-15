# The phone app shell (R-MOBILE-SHELL-01)

**Owner ask (2026-12-15):** "Yes, start it", on the real iOS + Android app shell and the download-and-update system.
The throwaway spike (`spike/mobile-capacitor`, never merged) had proved both apps build on GitHub with no Mac, and
that the phone build is 291 MB, over Google Play's 200 MB base-install limit.

## The shape

The store app is a thin Capacitor 9 shell that holds **no game**. Its one built-in page (`apps/mobile/src/boot.ts`)
reads `phone.json` from the same GitHub release feed the desktop app uses, downloads `ASCENT-phone.zip`, checks its
SHA-256 and hands the web view to it. The install path and the update path are the same code. Details and the rules:
`apps/mobile/README.md`.

- **Update library:** `@capgo/capacitor-updater` in manual, self-hosted mode. It was chosen because it downloads
  from any URL with a checksum, rolls back a pack that never reports ready, and has a per-file manifest mode we can
  use later so an update downloads only what changed. Its update, channel and statistics endpoints are all set to
  empty: nothing goes to the vendor (pinned by `runtime.test.ts`).
- **`MOBILE_RUNTIME`** mirrors the desktop `RUNTIME`: a pack installs only on its own runtime. `runtime.test.ts`
  hashes the hand-written native inputs and the pinned library versions, so a native change cannot ship without a bump.
- **`phone.json` is read natively** (`CapacitorHttp`): GitHub's download host sends no CORS headers, so the page's
  `fetch` cannot read it.
- **`resetWhenUpdate: false`:** a store update must not throw away a 300 MB download. The runtime number decides
  whether the pack still fits.

## The game's side

One file, `packages/ui/src/mobileShell.ts`, which imports nothing and reads the bridge the shell injects:

- `confirmShellBoot()` is called first thing in `apps/web/src/main.tsx`. Without it the shell rolls the pack back.
- `isMobileShell()` forces the phone art path (`phoneArt.ts`: the pack has no full-size art, so even a stored
  "full" override loses), counts the app as a touch device (`deviceClass.ts`: the spike's emulator reported a mouse
  pointer and was classed as a desktop), and makes email sign-in use the code (`remoteBoards.ts`: Android's origin
  is https but is not an address anyone can open).
- `https://ascent` (Android) joins both Worker allow-lists and `HUB_PAGE_ORIGINS`. iOS uses `app://ascent`, already
  listed for the desktop app. They take effect on the next Worker deploy.

## CI

`.github/workflows/mobile.yml`, on its own Node 24 (the Capacitor CLI needs it; the rest of CI stays on Node 20),
only when `apps/mobile` changes, and not a required check. It builds the Android debug APK and an unsigned iOS
simulator build, then boots the Android app in an emulator against a stand-in feed (`test/fakeFeed.mjs`) and reads
the device log: first launch downloads and runs the pack, second launch starts in it with the feed offline, a wrong
checksum is refused, a newer-runtime pack is not downloaded, no network is reported, and a pack that never confirms
is rolled back (reported, not yet enforced).

## What this does NOT do yet

- The release pipeline does not build or publish the phone pack, so a real install has nothing to download.
- The running game does not check for a newer pack.
- No signing, TestFlight or Play track. Nothing has run on a real phone; iOS has only been compiled.
- `apps/mobile` is not in the root `typecheck` (its own job runs it), to keep the required check on Node 20.

## Gotchas

- `cap sync ios` fails on Windows (it creates a symlink). CI runs it on the Mac runner; `cap sync android` works here.
- ESLint must ignore `apps/mobile/www`, `android` and `ios`: a local sync copies the built boot page into them.
- The emulator runner executes its `script:` one line at a time, so the test lives in a bash file.
