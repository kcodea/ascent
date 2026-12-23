# Phone app: card plates vanished (R-MOBILE-ART-01)

Owner, on the iPhone app running v0.2.36: "Card plates aren't showing. Why".

**Cause, two parts.** The phone pack leaves out every original that has a phone copy. `cardPlateLook.ts` built its
addresses from `BASE_URL`, so the two interiors big enough to get a copy (water, frosted) pointed at files that were not
in the app. Then `Card.tsx` kept one module-wide flag: the first plate that failed switched plates off on every card for
the session, which is why Ironwood, whose files were all there, showed none.

**Also found:** the chest opening art and the open Versus seat's outline asked for originals the same way.

**Why nothing caught it:** the web test link ships both sizes, and the guard test had card plates on its allow-list
("no phone copy"), which stopped being true.

**Trap:** `apps/web/publicArt.ts` collects literal picture paths for the loading screen. Writing the plate path as one
template put ~250 plates in it, for desktop too. The folder stays in its own constant and a test pins that.

**To check a phone pack:** stage it with `apps/mobile/pack/phonePackBuild.mjs stage`, serve that folder with
`window.Capacitor.isNativePlatform` faked to true, and log every 404.
