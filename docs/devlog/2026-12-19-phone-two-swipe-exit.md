# iPhone app: two swipes to leave, and the screen stays on during a game

Owner: "when I swipe cards from the bottom, the iPhone treats it like I'm swiping out of the app".

- iOS never lets an app switch the swipe off. It can only be deferred: the first swipe goes to the app, a second one leaves.
- SwiftUI owns our window, so the deferral has to be SwiftUI's (`defersSystemGestures`), not only the view controller's.
- Do not also hide the home bar: iOS then takes the first swipe itself and ignores the deferral.
- It is on everywhere in the app. First built for games only; the owner then asked for "no matter where you are in the app".
- Nothing kept the screen awake before. The game now tells the shell when one is on screen (`GameScreen.setPlaying`: past hero
  select, menu shut), on Android too. Android has no such deferral.

`MOBILE_RUNTIME` is 2. Release the new app FIRST, then ship a game: a pack for runtime 2 does not install on the old app, and
the new app does not install a pack for runtime 1.
