# 2026-12-07: the Sports and Stained Glass packs were missing most of their sets

Owner: "why do i only see 1 unit in the sports pack", "and only ten in the stained glass pack".

**Cause.** When the style packs got member lists (#3031, R-PROG-PACK-31), `themed-sports` got only Volleyball Matron
plus the basketball and baseball attacks, and `themed-stained-glass` only six of the forty Stained Glass skins plus a frame,
a plate and two others. An audit of every "the X set" batch against `PACK_STYLE_MEMBERS` found no other gaps.

**Fix.** All of skins batch 28 (30 Sports skins) joins `themed-sports` (3 -> 32, then 47) and all of batch 29 (40 Stained Glass
skins) joins `themed-stained-glass` (10 -> 44). New rule R-PROG-PACK-41; `packStyleMembers.test.ts` pins both batches.
Then, owner: "add the older sports and glass skins too". Sports also gets twelve older sports skins (Slam Dunk Sylus,
Tee Time Sylus, Golf Midas, Boxing Brewer, Boxer Knocked, Serverchef, Surf Day Albus, Soul Surf Wayfinder, Leg Day Darah,
Superfan Paragon, Superfan Warhorn, Mascot Scalefeather) and the Golazo, Top Rope and Ping Pong attacks (32 -> 47); Stained
Glass stays at 44: owner, "ONLY stained glass", so Glass Guardian (a crystal sculpture) and the two Blown Glass skins
are out. The three fan skins (Superfan Paragon, Superfan Warhorn, Mascot Scalefeather) are in by the owner's pick. Left out as off-theme: Crowd Surf Drakko (a concert)
and Fourth Wall (a screen-shatter attack).

**To go live:** deploy `progression-inventory` (the catalog sync writes `pack_styles`). No SQL, no client release: the
art already ships.
