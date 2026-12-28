# Runeforged medallions

Mike designed new Attack and Health milestone art: crossed swords and layered hearts behind one shared ring. Rule: R-MEDALLION-RING-01.
Masters: `C:\Game Assets\Ascent Art\UI\{Attack,Health} Medallions\final` (1120 px, 8 px per badge px).

- **One geometry.** The game file is the middle 768 px of a master at 512 px: a 96 px square at card size, ring in the exact centre. So all
  tiers share one scale (1.6), and `RING_ART` in `milestoneCoin.ts` is one entry instead of four.
- **The number did not change** (26 px, same nudge, same colours). The art moved around it.
- **Lock In** now flies one sword (tiers 2 and 3) or a crossed pair (4 to 6), and a heart's two lobes and point. `partAngles` must match the
  art, and `medallionRing.test.ts` checks the pictures themselves.
- **Neighbours.** The art reaches up to 40 px beside the number (24 before). On a seven-minion row it covered the last digit of the next
  Health number, so the board rows step both badges in by 3.5% of the card, as phones already did by 3%. The hand is unchanged.
- The dev tuner's saved values moved to a new key (`ascent.milestoneframe.v2`): dials saved for the old art would misplace the new.
- **Number edge, on trial.** Mike picked a thin dark outline with a hard lower edge (R-MEDALLION-NUMBER-EDGE-01) but may not keep it. To go back:
  the "Number edge" switch in the Milestone Badges dev panel (this browser only), or `numEdge: 0` in `milestoneFrameConfig.ts` for everyone.
- **Original grey badge, on trial.** A switch in the same panel (`plainOriginal`, ships off) puts the old plain ring back for stats under 50. It
  swaps the art in CSS, which the Swap Portal's canvas copy of a card cannot see: if it stays, replace `milestone-{atk,hp}-1.webp` themselves.
