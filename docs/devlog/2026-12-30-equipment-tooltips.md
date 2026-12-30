# Equipment tooltips say each thing once

Casey, on the Gilded Pourman's Keg: "text here is biffed, maybe others are too?" All Equipment shares one tip, so all of it was:
"· gilded" was a loose text node that the tip's flex column put on its own line, and charges, Gold and Amplified were joined with dots.

The tip is now `packages/ui/src/EquipTip.tsx` and wears the hero power tip's title band and footer. Rule R-TEXT-EQUIP-TIP-01.

All 40-odd Equipment texts were read in the slot. Only Disperse needed new words: "this minion" means nothing on a slot, so the slot
names Everything. Its card still says "this minion". Discover and tribe names without `**` are fine: `mdBold` colours them.
