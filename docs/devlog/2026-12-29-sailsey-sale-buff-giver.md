# Sailsey's sale buff is shown from Sailsey

Michael: "it seems like the buff itself effect is going off when selling a unit with sailsey with other dwarves on the board".

The board's `minionSold` watchers were the one buff dispatch that did not run inside `captureBuffFx`. With no record, the Shop
reads any raised minion as having buffed itself, so every Dwarf played `self-buff-burst`. The loop now captures, like the sold
minion's own `onSell` does. It is older than the effects overhaul; the new self-buff look made it easy to see.

A sweep of every minion through sales, Refreshes, buys, plays and a spell cast found two cards with the gap: Sailsey and Hank Pepe.
Rule: R-FX-SALE-GIVER-01.

Michael then: "it shoudl be the tribe buff animation, the shine one". Her own gain is now part of that one Dwarf effect
(`sharesTribeGift`), so she no longer adds the self-buff rings. Only Sailsey changed; other givers that raise themselves too still add them.
