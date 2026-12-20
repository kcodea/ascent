# 2026-12-19: Grim's Skull Breaks (R-GRIM-SKULL-01)

Owner, on the private concept page: "For Grim, let's use the skull breaks with Bone and Bell" (with the effect about 30% smaller and
softer, and the bell about 50% quieter, than the first version shown).

## What shipped

Grim's Echo no longer throws the Beast ribbon. The game's purple Echo skull plays as before. On its burst his card burns away in
green, the bone mask cut from his own art rises out of his slot, its eyes catch fire, it cracks and shatters, and one shard flies to
each Beast. The numbers go up as the shards land.

- `grimSkull/skullDraw.ts`: the picture and every time in it, a pure function of `t` in card units.
- `grimSkull/maskMesh.ts`: the mask (`mask.webp`), whole or cut into pieces, as one instanced draw.
- `grimSkull/skullFx.ts`: the pooled play. `grimSkull/shopSkulls.ts`: a Shop action's Echoes, read back out of its buff records.
- `choreo/grimSkull.ts`: which combat events are his Echo, and the beat waits around them.
- `sfx.grimSkull`: Bone and Bell.

## The non-obvious parts

- **In a fight, one Echo of his = one Beast `tribeAura` event**, logged even when there is no Beast to give to, then the buffs that leave
  him. A Beast that arrives later gets a lone buff with no `tribeAura` before it, so it never raises the mask and keeps its ribbon.
- **The death beat is timed to the purple skull's burst** (450 ms), and his card is held whole until then. His empty slot stays open
  (`holdslot`) until his last Echo has landed, or the row would close under the mask.
- **The killing blow's number used to sit on top of the mask** for the first 450 ms of it. It now fades by the burst, for a Grim only.
- **The purple skull did not follow combat speed.** `pixiFx.deathrattle` takes a rate now; only Grim passes one.
- **The Shop commits everything at once.** A Beast given to twice in one action means the Echo went off again, so those gifts are played
  as a second mask, and the number is stepped. The records leave the giver out, so a Grim that still stands has his own share read
  off his stats.
- **In the Shop the row closed 300 ms after a destroy, before the mask was up**, so it rose over his neighbours' numbers. `holdSlides`
  (`rowSlide.ts`) keeps that commit's slide waiting until the shards have landed. The slide owns `translate`, so a struck card that is
  waiting to slide is only punched in by scale: a jolt with `translate` snapped it into the closed row.
- **In the Shop the shards deliver the numbers** (`breakSkull`'s `onHit`), not a timed hold. A Shop action's commit is a long frame, the
  effect clock cuts long frames short, and a hold on the wall clock then rolled the numbers before the hit.
- **End of Turn hands gains out one at a time**, so the mask goes up on the Echo and each gain joins it.
- **His sounds load with his card** (`CARD_FX_CLIPS`), not for every game: as shared clips they pushed a phone's sound
  memory 1% over budget. `grim-eyes-ignite` is the first 0.3 s of `fireworks-ignite`, the only part he uses.

- **The concept's sound levels were too loud for the game** (owner: "all of these new effects that we've added so far feel a bit
  loud"). Bone and Bell measured -18.2 dB against about -20 to -27 for the other special effects, so all four gains in
  `skullMix.ts` are 0.46 of the first build (about -24.3 dB). The balance and the timing are the picked ones.

- **A Sylus repeat is one more mask, as his ring closes** (2026-12-20, after Sylus and Drakko landed). Four things had to agree:
  - In the Shop, Sylus's plan and Grim's both held the same numbers. Now the Sylus (or Drakko) plan owns a repeat's numbers and lets
    them go as the shards land; Grim's side only raises the mask (`splitShopGifts`).
  - At End of Turn a repeat's gains were credited to Sylus, so no mask broke. `echoOwner` credits them to the minion whose Echo it is,
    for every card. The turn also waits for the last shards.
  - Sylus's purple skull popped up over the first mask. He now stirs once that mask has broken (`SKULL_AGAIN_MS`).
  - In a fight, a Rally that set the Echo off (Echohorn) is logged again between the ring and the gains, and its beat made the second
    mask 350 ms late. It takes no time now (`GrimFire.again`).

- **Brakka's Clean Cut can be what kills him.** The halves then are his card leaving, so `burnGrim` neither holds the card whole nor
  burns it when it finds `data-cut`; the mask rises as usual.

## Not covered

- Destroyed in the Shop, his card leaves with the Shop's own destroy pop instead of burning away in green.
- Nobody has listened to the new sound level in the game yet.
- A Drakko repeat that sets him off in the Shop is tested on its plan, not filmed.
- Armadiyo gives the same kind of gift and keeps the stock ribbon.
