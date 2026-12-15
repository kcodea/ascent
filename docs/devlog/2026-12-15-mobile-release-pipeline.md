# The phone apps' signing and upload pipeline (R-MOBILE-STORE-01)

**Owner ask (2026-12-15):** work through the remaining mobile list overnight; this is its "signing and upload
pipelines" item. Full guide: `docs/mobile-release.md`.

- `.github/workflows/mobile-release.yml`: hand-started. Android builds a signed app bundle and can upload it to Play's
  internal testing track as a draft; iOS archives with Xcode's automatic signing through an App Store Connect API key
  (no certificate stored anywhere, no Mac needed) and can upload to TestFlight.
- A pull request touching the apps runs both builds in Release, unsigned. That is the only part proven so far.
- `build.gradle`: version code and name from `-PascentVersionCode/-PascentVersionName`; a release signing config
  that reads the keystore from the environment and is skipped when there is none.
- `Info.plist`: `ITSAppUsesNonExemptEncryption = false` (plain HTTPS only), so TestFlight does not ask every upload.

## Defaults chosen without the owner

- **iPhone only** (`TARGETED_DEVICE_FAMILY=1` on the release build): no iPad screenshots or iPad layout work at launch.
- **Android release not minified**: the emulator test runs the debug build, so a release-only breakage from code
  shrinking would go unseen. The shell is tiny either way.
- **Uploads are drafts on test tracks only.** Promotion to the public stays a manual step.

## Known unknowns for the first signed run

- Apple's privacy manifest check at upload (`PrivacyInfo.xcprivacy`).
- Whether the API key's automatic signing needs the bundle id registered by hand first.
- Google refuses API uploads until one build has been uploaded by hand.
