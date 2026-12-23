# 2026-12-21: Shop buffs are purple mist (R-SHOP-STIR-01, R-SHOP-STIR-02)

Owner, on the six locked concepts: "Okay, I want to build all of those into the game now."

## What shipped

Every buff a spell or a minion gives to Shop minions, replacing the `shop-buff-purple` burst where the six apply.

- **While shopping** (R-SHOP-STIR-01): two tendrils to one minion, or a pair for each card in the Shop, from the pointer (a spell) or from
  just above the giver. The sim says who gave what: `packages/sim/src/shopStir.ts` diffs the offers around each source and stamps
  `RunState.shopStirFx`. `ui/src/shopStir/stirShop.ts` turns that into plays and withholds each number until its own strike.
- **In a fight** (R-SHOP-STIR-02): the word Shop, one circle or three, and the real amounts, above the giver; the light along the Shop's
  half of the board as it lands. `fightPlan.ts` (where and when, pure), `fightDraw.ts` (the picture), `edgeLight.ts` (the approved
  shader, line for line), `fightFx.ts` (the pooled play).

## The non-obvious parts

- **Hank had no signal.** `grantRightmostSlotBuff` now emits an `sc` (`+4/+3 right-most Shop minion`), as `gainTavernBuy` already did.
- **A Shop-buff `sc` is a silent rider** (`combatBeats.ts` `isRider`): it joins the beat right before it. Alone it was its own beat about
  1080 ms after the death, when the row had closed up over the place the giver fell. Echo fights got shorter for it (19.6 s to 18.7 s
  with two Malphas); Rally fights are unchanged (20.6 s).
- **The rows are closer than in the sketch** (230 px against 277 at 1920x1080). The pop-up is held under the opponents' numbers first,
  so it overlaps the top of a giver that is still standing. Its drawing is 0.87 of the card scale, which makes the medallions
  exactly the size of a card's own badge.
- **The medallions are on the `above` canvas.** On an Echo the skull burst and the DOM damage number sit exactly where they land.
- **The edge light samples three baked maps** (75 KB together) over one box of the board art, and works in the sketch's own 1920x1080
  frame, so only the box is measured (once a play, off `.boardbg--combat`'s own CSS variables). If `playingboard-combat.webp` is ever
  redrawn, the maps must be baked again.
- **Kept as they were**: Quest rewards, runes, Ancients, hero powers, Equipment, and Enigma, which has its own Shop burst.
- **Contract Butcher** kept its burst at first and switched to the mist the same day (owner: "Switch Butcher"). Its three
  `shop-buff-shout` rows are gone, so its Shout now has the ordinary Shout glow, and the pop-up when it fires in a fight.
- **The first play of a session.** Linking a shader is not enough: the graphics card finishes it at the first real draw, so
  `warmDraw.ts` draws each stage once into a 16 px texture at boot. The struck card's flash copied the tribe's own frame picture, about
  25 ms for the first of each tribe; `frameShape.ts` keeps one small outline per shape instead. What is left on a fresh browser is
  about 55 ms the first time any effect lifts a card onto its own layer (`moveCard`), which every effect that moves a card shares.
