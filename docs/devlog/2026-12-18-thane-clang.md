# 2026-12-18: Lieutenant Thane's Clang (R-THANE-CLANG-01)

Owner, after several rounds on the private concept page: "build the clang version into the game" (version 5A).

## What shipped

Thane's Rally no longer throws the Dwarf tendril. His great sword, cut from his own art, swings round once, stops dead with a
clang and sparks, and a wave of golden light rolls down the row to the minions he gives Attack. Each number goes up as the wave
strikes it.

- `thaneClang/clangDraw.ts`: the picture and every time in it, a pure function of `t` in card units.
- `thaneClang/swordMesh.ts`: the sword (`greatsword.webp`) as one instanced draw: shadow, light, steel.
- `thaneClang/clangFx.ts`: the pooled play, and `askClang` for the phases that hand out one gain at a time.
- `choreo/thaneClang.ts`: which combat buffs are his.
- `sfx.thaneClang`: the owner's picks, the metal swoosh and the heavy clang, once per swing.
- `fireMesh.ts` gained a holy gold fuel with strip shapes (compiled only for that fuel), `cardCut.ts` an un-tilted card reader.

## The non-obvious parts

- **In combat the swing starts where the wind-up's buffs already fired** (`onWindupBuffs`), and the wind-up then holds 1100 ms. Two
  swings fit in that; each further one holds the strike back 480 ms more (`clangWindupExtraMs`).
- **He is leaning back when he swings** (the lunge rotates and scales the unit), so his card is read un-tilted (`levelBox`) and his
  white hot copy is turned to match.
- **End of Turn hands out a beat's gains 45 ms apart**, so "everything in one task is one swing" (the Soul Edge and Imp grin rule)
  split one swing into two. An ally asked for in the first 170 ms now joins the swing already under way.
- **A hold placed before the new total renders shows the old total minus the gain for a frame** (2 read 0). The hold and the
  End of Turn projection now land in one commit (`flushSync`, only on the tick that placed a Thane hold). The Imp grin and the Soul Edge
  place their holds the same way and were left alone.

## Not covered

- Levels were set by matching the mix to the existing effects; nobody has heard them in the game yet.
- Another minion that copies his Rally keeps its own ribbon.
