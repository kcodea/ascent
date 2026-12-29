# Update pages on the site

Kevin asked for public patch notes on projectascent.app that play as you scroll, in the spirit of Deadlock's major update pages, and built so each
major patch adds to them. `apps/site/README.md` ("Patch notes") says how to add one.

- One folder per update, `apps/site/updates/<name>/update.json`, rendered at build time. Drafts are in dev and preview builds only.
- Depth runs on CSS scroll timelines where the browser has them, so a phone moves it off the main thread. `scroll.ts` does the same in a loop
  elsewhere, plus the mouse and the pinned Core. The first version used the loop everywhere and lagged behind a finger.
- On a tall screen a painting shows only its middle third, so `patch.css` pulls each location's side pieces into view.
- Shards & Stories is a draft. It lists the six returning heroes (#3418) and two Undead, Rallying Wraith and Haunted, that Kevin committed on the
  season planner on 2026-12-28 and that are not in the game yet. `updates.test.ts` refuses `live: true` until they are.
