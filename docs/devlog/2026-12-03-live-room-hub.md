# 2026-12-03 — Live Games becomes a broadcast hub (featured game, Hot right now, grid)

Owner ask (via the coordinator): build the approved "Concept 5 · Auto-Director" Live Games list, with "some logic"
for a focused game. First of the stacked `feat/live-room` PRs (list, then the spectate rail + HUD, then settings and
pop-ups, then social).

- **Heat order** (`live/liveRoom.ts`, R-LIVE-ROOM-FEATURED-01): Final Two > fewest players left > highest round >
  highest rank (division, points, rating) > most watchers > game id. The featured game holds 30 s unless it ends or a
  Final Two appears. The same comparator will drive the rail's HOTTEST tab, Prev/Next and Auto-follow.
- **Moments** (R-LIVE-ROOM-EVENTS-01) come only from listing deltas: knockout, final two, triple, fight. Triples need
  one new OPTIONAL status field, `triples` (the run's `triplesMade`), plus `foeHero` for the banner's second portrait.
  Both ride the status the listing already carries; `parseGameStatus` keeps them, older clients send neither, and the
  Worker passes the status through opaque (`liveCore` / `liveDirCore`), so **no server change**.
- **One shared poll** (`live/liveRoomStore.ts`, R-LIVE-ROOM-POLL-01): a lease-counted 10 s directory read with the old
  backoff. The page and (next PR) the watch screen's rail share it; nothing else streams.
- **Page** (`partyHome/pages/LiveGamesPh.tsx`, `live/liveRoom.css`): banner, Hot right now (auto-fit grid), Every live
  game grid with See all and paging past 30. Kit tokens only, static paint, one-shot hover transforms.
- **DEV harness**: `?fakeLiveRoom=1` serves a moving fake directory (`live/liveRoomDev.ts`, dynamic import behind
  `import.meta.env.DEV`); `window.__liveRoomStep()` steps it for screenshot runs.

Verified: `liveRoom.test.ts` (order, hold, deltas, Hot cards, optional field), `gamesPages.test.tsx`, the live
status tests; typecheck + lint. Screenshots at 1280 / 1600 / 2560 and a landscape phone (844x390).

Judgement calls to confirm: the banner shows the featured player's own Health / Armor / tier / place rather than the
mockup's two-sided Health bar (the listing does not carry the foe's Health); Big fight pop-ups default OFF.
