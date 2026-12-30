# The iPhone app is built with Xcode 27 (R-MOBILE-SDK-01)

Apple's notice on build 29 (ITMS-90725): it used the iOS 26.5 SDK, and from April 2027 uploads need the iOS 27 SDK.

- The workflows asked for `macos-latest`, which is macOS 26 with Xcode 26 and has no Xcode 27. GitHub puts Xcode 27 on its own
  machine, labelled `xcode-27`. Both phone workflows now name it, and the release stops first thing on an older SDK.
- No app change was needed: the shell already had the scene life cycle that apps built with this SDK must have, and Capacitor 9
  is compiled from source, so no prebuilt framework carries an older SDK. `MOBILE_RUNTIME` is unchanged.
- That life cycle rule is enforced by iOS when the app opens, not by the compiler, so `mobile.yml` now also opens the app in an
  iOS 27 simulator and fails if it closes within 20 seconds.
- Not proven by a pull request: signing and the TestFlight upload on this machine. That needs a run started by hand.
