# 2026-12-05 — MMR table retune: 2nd / 3rd pay less, Ascendant's middle costs more

Owner: "2nd and 3rd place shouldn't be as rewarding as first place, and in ascendant, lets drop 4th place to 3 mmr
gained, 5th to -24, 6th to -56, 7th to -90". Picked 0.5x / 0.25x of 1st for 2nd / 3rd (was 0.7x / 0.4x) at every
medal, and Duos follows the solo table (still averaged in pairs).

| Medal | 1st | 2nd | 3rd | 4th | 5th | 6th | 7th | 8th |
|---|---|---|---|---|---|---|---|---|
| Bronze | +100 | +50 | +25 | +15 | -9 | -24 | -42 | -60 |
| Silver | +90 | +45 | +23 | +14 | -11 | -28 | -49 | -70 |
| Gold | +80 | +40 | +20 | +12 | -12 | -32 | -56 | -80 |
| Platinum | +70 | +35 | +18 | +11 | -14 | -36 | -63 | -90 |
| Diamond | +60 | +30 | +15 | +9 | -15 | -40 | -70 | -100 |
| Ascendant | +50 | +25 | +13 | +3 | -24 | -56 | -90 | -110 |

Duos 1st-4th: Bronze 75/20/-17/-51, Silver 68/19/-20/-60, Gold 60/16/-22/-68, Platinum 53/15/-25/-77,
Diamond 45/12/-28/-85, Ascendant 38/8/-40/-100.

Three copies moved together: `RANK_RULES` / `DUOS_RANK_RULES` (`packages/sim/src/rank.ts`), the Edge Function's
`_shared/lobbyRating.ts`, and a NEW migration `2026-12-25-mmr-table-retune.sql` that replaces `settle_rank` and
`settle_duos_rank` (the 2026-12-02 files are already applied, so they are left as history). The parity test now reads
the settle functions from the retune file. Rules version stays 2 on purpose: bumping it would refuse old clients and any
result still queued on a device. Deploy order: `docs/rank-season-runbook.md` §6e.
