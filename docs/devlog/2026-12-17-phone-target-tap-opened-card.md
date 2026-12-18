# Phone: picking a target also opened the card (R-TOUCH-TAPINSPECT-01)

Owner: "Targeting earwing with a brood whelps shout caused this view to open". Shouts, Equipment and hero powers alike.

**Cause:** the tap-to-enlarge check read `body.aiming` at the click. A Shout's aim resolves on pointerdown and the others on
pointerup, so by the click the aim was over and the tap looked ordinary.

**Fix:** `touchInput.ts` records at the press (capture phase, before the aim handles it) whether an aim was live, and that tap
never enlarges. Anything else that must know what a tap MEANT should read the press, not the click.
