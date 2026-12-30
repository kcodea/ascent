# Releasing the phone apps

How the iOS and Android apps get built, signed and onto the stores' test tracks. Rule `R-MOBILE-STORE-01`.

## Two different releases

| | What it is | How often | How |
|---|---|---|---|
| **The game** | The phone pack (`ASCENT-phone.zip`), the same game as the PC release | Every release | `npm run ship` ("Ship Ascent"). Phones pick it up from the release feed; no store involved |
| **The app** | The shell (`apps/mobile`): a small native app that downloads the game | Rarely: only when `MOBILE_RUNTIME` changes, or a store asks for a rebuild | The `mobile-release` workflow below, then a person promotes the build in the store |

So a normal game update never needs this document.

## Running it

GitHub > Actions > **mobile-release** > Run workflow.

| Input | Meaning |
|---|---|
| platform | `both`, `android` or `ios` |
| appVersion | The version shown in the stores, `x.y.z`. Raise it for every store release |
| upload | Off: build and keep the signed file as an artifact. On: also send it to TestFlight / Google Play internal testing |

The build number is the workflow's run number, so it rises by itself. The workflow **never publishes to the public**:
on Google it creates a draft release on the internal testing track; on Apple the build appears in TestFlight. A person
promotes it from there.

A pull request that touches the apps runs both builds unsigned, with no secrets, to catch a broken release build.

## The Xcode version (iPhone)

Apple decides which iOS SDK an upload must be built with. From April 2027 that is the **iOS 27 SDK (Xcode 27)**, so both
phone workflows run on GitHub's `xcode-27` machine, and `mobile-release` stops at its first check if the SDK is older
(R-MOBILE-SDK-01). `macos-latest` is not used: it still carries Xcode 26. Capacitor 9 asks for Xcode 27 as well.

When Apple's next warning comes (usually once a year): change the label in `mobile-release.yml` and `mobile.yml`, the
number in the "Toolchain" check, and `release.test.ts`. The pull request then builds the app unsigned and opens it in a
simulator. Builds already uploaded are not affected.

## One-time setup: the nine secrets

Repository > Settings > Secrets and variables > Actions > New repository secret. **Mike does these**: they are the
keys to the store accounts, and none of them should ever be pasted into a chat or committed.

### Android (four secrets + one for upload)

1. **Make the upload key** (once, on your PC; needs Java's `keytool`, which Android Studio or any JDK includes):

   ```
   keytool -genkeypair -v -keystore ascent-upload.jks -alias ascent-upload -keyalg RSA -keysize 2048 -validity 10000
   ```

   It asks for a password and your name. **Keep `ascent-upload.jks` and its password somewhere safe outside the
   repository** (a password manager). With Play App Signing (the default for new apps) Google holds the real signing
   key, so a lost upload key can be reset through Play support; it is still a nuisance.

2. Turn the file into text for the secret (PowerShell):

   ```powershell
   [Convert]::ToBase64String([IO.File]::ReadAllBytes("ascent-upload.jks")) | Set-Clipboard
   ```

3. Add the secrets:

   | Secret | Value |
   |---|---|
   | `ANDROID_KEYSTORE_BASE64` | The clipboard from step 2 |
   | `ANDROID_KEYSTORE_PASSWORD` | The keystore password |
   | `ANDROID_KEY_ALIAS` | `ascent-upload` |
   | `ANDROID_KEY_PASSWORD` | The key password (the same as the keystore password unless you chose another) |

4. **For uploading** (`PLAY_SERVICE_ACCOUNT_JSON`): in the Play Console, Setup > API access, link a Google Cloud
   project, create a service account, give it the "Release to testing tracks" permission for ASCENT, and download its
   JSON key. Paste the whole file as the secret. Google's API refuses the first upload of a brand-new app: **the very
   first build has to be uploaded by hand** in the Play Console (download the `.aab` artifact from a run with upload
   off). After that the workflow can upload.

### iPhone (four secrets)

Apple signing is automatic: Xcode on GitHub's Mac creates the certificate and profile itself using an API key, so no
certificate is stored anywhere.

1. In App Store Connect: Users and Access > Integrations > App Store Connect API > Team Keys > **+**. Name it
   "GitHub release", access **Admin** (automatic signing needs to create certificates; App Manager is not enough for
   that). Download the `.p8` file. It can be downloaded once only.
2. Add the secrets:

   | Secret | Value |
   |---|---|
   | `ASC_KEY_ID` | The Key ID shown beside the key (10 characters) |
   | `ASC_ISSUER_ID` | The Issuer ID at the top of that page |
   | `ASC_KEY_P8` | The whole contents of the `.p8` file, including the BEGIN and END lines |
   | `APPLE_TEAM_ID` | developer.apple.com > Account > Membership details > Team ID (10 characters) |

3. In App Store Connect, create the app record first (My Apps > **+** > New App, bundle id `com.kcodea.ascent`). An
   upload for a bundle id with no app record is rejected. The bundle id itself is registered under Certificates,
   Identifiers & Profiles > Identifiers.

## What has and has not been proven

- **Proven in CI:** both apps build in their Release configuration, unsigned (the pull request run).
- **Proven 2026-12-15:** iPhone signing (run 49626545750). The archive is left unsigned and the export signs it for the
  App Store: signing the archive asks Apple for a development profile, which needs a registered device.
- **Not proven:** Android signing, and uploading to Google Play.
- The iOS build is iPhone-only for now (`TARGETED_DEVICE_FAMILY=1`): iPads run it in the iPhone compatibility view,
  and the App Store does not ask for iPad screenshots. Remove that override to support iPad properly.

## When to bump `MOBILE_RUNTIME`

Any change to the native app that a game pack could depend on (a new plugin, a Capacitor upgrade, a changed setting in
`capacitor.config.ts`). `apps/mobile/runtime.test.ts` fails until the lock is updated and tells you what to write.
After a bump: release the new app to the stores FIRST, wait for it to be available, and only then ship a game that
names the new runtime. Phones on the old app are told to update in the store and keep playing the game they have.
